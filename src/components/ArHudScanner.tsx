"use client"

import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactNode, type RefObject } from "react"
import { Check, ImagePlus, ScanLine, X } from "lucide-react"
import { FrozenFocusOverlay } from "@/components/FrozenFocusOverlay"
import { InferenceMonitor } from "@/components/InferenceMonitor"
import { InventoryTray } from "@/components/InventoryTray"
import { ScannerHudChrome, type HudListItem } from "@/components/ScannerHudChrome"
import { isFirebaseConfigured } from "@/lib/firebase"
import {
  collectVisionIngredient,
  confirmIngredient,
  ingredientsMatch,
  normalizeCanonicalName,
  removeIngredient,
  upsertManualIngredient,
  type IngredientMemory,
} from "@/lib/inventory/inventory-store"
import { loadInventory, loadMealPlan, saveInventory } from "@/lib/storage/indexed-db"
import type { MealPlan } from "@/lib/types/meal-workflow"
import {
  captureVideoSnapshot,
  loadImageFileSnapshot,
  runCloudFocusScan,
  type CloudFocusItem,
  type FrozenSnapshot,
} from "@/lib/vision/cloud-focus-scan"
import type { FoodDetection, FoodDetector } from "@/lib/vision/food-detector"
import {
  MediaPipeFoodDetector,
  SUPPORTED_FOOD_ITEMS,
} from "@/lib/vision/mediapipe-food-detector"
import { ObjectTracker, type TrackedFoodObject } from "@/lib/vision/object-tracker"
import { HudOverlayRenderer, type HudTrackInput } from "@/lib/vision/overlay"

import { SMART_FRIDGE_LOCK_CONFIDENCE, SmartFridgeDetector } from "@/lib/vision/smart-fridge-detector"

const DETECTION_INTERVAL_MS = 100
const AUTO_SCAN_HINT_DELAY_MS = 4_000
const MAX_UNDO_STEPS = 20

function stopTracks(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop())
}

function summarizeTracks(tracks: readonly TrackedFoodObject[]) {
  return tracks
    .map((track) => `${track.trackId}:${track.label}:${track.isLocked ? "1" : "0"}:${track.isOccluded ? "1" : "0"}`)
    .join("|")
}

function resolveHudTracks(
  tracks: readonly TrackedFoodObject[],
  collectedIds: ReadonlySet<string>,
  planIngredientIds: ReadonlySet<string>,
): HudTrackInput[] {
  return tracks.map((track) => {
    const canonical = normalizeCanonicalName(track.label)
    const matchState = !track.isLocked
      ? "scanning"
      : planIngredientIds.has(canonical)
        ? "matched"
        : "extra"
    return {
      track,
      matchState,
      collected: collectedIds.has(canonical),
    }
  })
}

function describeCameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return "Camera access was denied. Allow it in your browser settings and try again."
    }
    if (error.name === "NotFoundError") {
      return "No camera was found. Connect a camera and try again."
    }
    if (error.name === "NotReadableError") {
      return "The camera could not start. Close other apps using it and try again."
    }
  }
  return "The camera could not start. Check your camera and try again."
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback)
  window.addEventListener("offline", callback)
  return () => {
    window.removeEventListener("online", callback)
    window.removeEventListener("offline", callback)
  }
}

function getOnlineSnapshot() {
  return typeof navigator !== "undefined" ? navigator.onLine : true
}

const settingsAction = "min-h-11 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-45"

function ScannerSheet({ dialogRef, title, children }: {
  dialogRef: RefObject<HTMLDialogElement | null>
  title: string
  children: ReactNode
}) {
  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border border-[#315442] bg-[#101d17] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-[#effaf5] shadow-2xl backdrop:bg-black/60 sm:inset-0 sm:m-auto sm:max-w-lg sm:rounded-3xl sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">{title}</h2>
        <button type="button" aria-label={"Close " + title.toLowerCase()} onClick={() => dialogRef.current?.close()}
          className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function ArHudScanner() {
  const inventoryDialogRef = useRef<HTMLDialogElement>(null)
  const settingsDialogRef = useRef<HTMLDialogElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const detectorRef = useRef<FoodDetector | null>(null)
  const focusDetectorRef = useRef<FoodDetector | null>(null)
  const trackerRef = useRef(new ObjectTracker())
  const overlayRef = useRef(new HudOverlayRenderer())
  const isDetectingRef = useRef(false)
  const tracksRef = useRef<TrackedFoodObject[]>([])
  const inventoryRef = useRef<IngredientMemory[]>([])
  const collectedIdsRef = useRef<Set<string>>(new Set())
  const planIngredientIdsRef = useRef<Set<string>>(new Set())
  const canvasSizeRef = useRef({ width: 0, height: 0 })
  const lastSummaryRef = useRef("")
  const mountedRef = useRef(true)
  const requestRef = useRef(0)
  const [status, setStatus] = useState<"idle" | "starting" | "live">("idle")
  const [modelStatus, setModelStatus] = useState<"idle" | "loading" | "ready" | "error">("idle")
  const lite0 = useSyncExternalStore(subscribeOnline, () => new URLSearchParams(location.search).get("detector") === "lite0", () => false)
  const modelName = lite0 ? "EfficientDet-Lite0" : "Smart Fridge YOLO11n"
  const [fridgeLabels, setFridgeLabels] = useState<readonly string[]>([])
  const labels = lite0 ? SUPPORTED_FOOD_ITEMS.map(item => item.displayName) : fridgeLabels
  const [timings, setTimings] = useState("")
  const [detectMs, setDetectMs] = useState<number | null>(null)
  const [mirrored, setMirrored] = useState(false)
  const readMirrored = useEffectEvent(() => mirrored)
  const [trackedItems, setTrackedItems] = useState<TrackedFoodObject[]>([])
  const [inventory, setInventory] = useState<IngredientMemory[]>([])
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(null)
  const [undoStack, setUndoStack] = useState<IngredientMemory[][]>([])
  const [isInventoryLoaded, setIsInventoryLoaded] = useState(false)
  const [focusBusy, setFocusBusy] = useState(false)
  const [showAutoScanHint, setShowAutoScanHint] = useState(false)
  const [focusNotice, setFocusNotice] = useState("")
  const [focusDetections, setFocusDetections] = useState<FoodDetection[]>([])
  const [frozenSnapshot, setFrozenSnapshot] = useState<FrozenSnapshot | null>(null)
  const isFrozen = frozenSnapshot !== null
  const [frozenSourceType, setFrozenSourceType] = useState<"camera" | "upload">("camera")
  const [cloudFocusBusy, setCloudFocusBusy] = useState(false)
  const [cloudFocusItems, setCloudFocusItems] = useState<CloudFocusItem[]>([])
  const [cloudFocusLatencyMs, setCloudFocusLatencyMs] = useState<number | null>(null)
  const cloudFocusAbortRef = useRef<AbortController | null>(null)
  const [error, setError] = useState("")
  const [modelError, setModelError] = useState("")
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true)

  useEffect(() => {
    mountedRef.current = true

    void Promise.all([loadInventory(), loadMealPlan()])
      .then(([savedInventory, savedPlan]) => {
        if (!mountedRef.current) return
        inventoryRef.current = savedInventory
        collectedIdsRef.current = new Set(savedInventory.map((item) => item.id))
        setInventory(savedInventory)
        if (savedPlan) {
          setMealPlan(savedPlan)
          planIngredientIdsRef.current = new Set(
            savedPlan.requiredIngredients.map((item) =>
              normalizeCanonicalName(item.canonicalName),
            ),
          )
        }
      })
      .catch(() => {
        // Continue with empty in-memory inventory if IndexedDB is blocked.
      })
      .finally(() => {
        if (mountedRef.current) setIsInventoryLoaded(true)
      })

    return () => {
      mountedRef.current = false
      requestRef.current += 1
      cloudFocusAbortRef.current?.abort()
      stopTracks(streamRef.current)
      detectorRef.current?.dispose()
      detectorRef.current = null
      focusDetectorRef.current?.dispose()
      focusDetectorRef.current = null
    }
  }, [])

  function commitInventory(
    updater: (prev: readonly IngredientMemory[]) => IngredientMemory[],
    recordUndo = true,
  ) {
    const prev = inventoryRef.current
    const next = updater(prev)
    if (recordUndo) {
      setUndoStack((stack) => [...stack.slice(-(MAX_UNDO_STEPS - 1)), [...prev]])
    }
    inventoryRef.current = next
    collectedIdsRef.current = new Set(next.map((item) => item.id))
    setInventory(next)
    void saveInventory(next).catch(() => {
      // Keep UI responsive even if storage quota/IndexedDB fails.
    })
  }

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const width = Math.max(0, rect.width)
      const height = Math.max(0, rect.height)

      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvasSizeRef.current = { width, height }

      const ctx = canvas.getContext("2d")
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
    }

    syncCanvasSize()
    const observer = new ResizeObserver(syncCanvasSize)
    observer.observe(container)

    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (status !== "live" || modelStatus !== "ready" || isFrozen || !isInventoryLoaded) return

    let active = true
    let rafId = 0
    let lastVideoTime = -1
    let lastDetectAt = 0
    let fpsWindowStart = performance.now()
    let lastAutoCollectAt = fpsWindowStart
    let latestDetectionMs: number | null = null
    let hintShown = false
    const latencies: number[] = []
    let warmed = false
    let detectFrameCount = 0
    let canvasFrameCount = 0
    const tracker = trackerRef.current
    const overlay = overlayRef.current

    const step = (now: number) => {
      if (!active) return

      const video = videoRef.current
      const detector = detectorRef.current
      if (
        video &&
        detector &&
        !isDetectingRef.current &&
        !cloudFocusAbortRef.current &&
        video.currentTime !== lastVideoTime &&
        now - lastDetectAt >= (detector instanceof SmartFridgeDetector ? 1000 / 15 : DETECTION_INTERVAL_MS) &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0
      ) {
        isDetectingRef.current = true
        lastDetectAt = now
        lastVideoTime = video.currentTime
        const detectStart = performance.now()

        void detector
          .detect(video, now)
          .then((detections) => {
            if (!active || cloudFocusAbortRef.current) return
            const finishedAt = performance.now()
            detectFrameCount += 1
            const latency = finishedAt - detectStart
            if (warmed) {
              latencies.push(latency)
              if (latencies.length > 300) latencies.shift()
            }
            warmed = true
            latestDetectionMs = Math.round(latency)
            const previousTracks = tracksRef.current
            const lockConfidence = detector instanceof SmartFridgeDetector ? SMART_FRIDGE_LOCK_CONFIDENCE : 0
            const nextTracks = tracker.update(detections, detectStart, lockConfidence)
            tracksRef.current = nextTracks

            const lockedTracks = nextTracks.filter((track) =>
              track.isLocked && !track.isOccluded &&
              !previousTracks.some((prev) => prev.trackId === track.trackId && prev.isLocked),
            )
            if (lockedTracks.length > 0) {
              let working = inventoryRef.current
              let anyAdded = false
              const nowMs = Date.now()
              for (const track of lockedTracks) {
                const res = collectVisionIngredient(working, {
                  label: track.label,
                  displayName: track.displayName,
                  timestamp: nowMs,
                })
                if (res.added) {
                  working = res.items
                  anyAdded = true
                }
              }
              if (anyAdded) {
                commitInventory(() => working, true)
                lastAutoCollectAt = finishedAt
                if (hintShown) {
                  hintShown = false
                  setShowAutoScanHint(false)
                }
              }
            }

            const summary = summarizeTracks(nextTracks)
            if (summary !== lastSummaryRef.current) {
              lastSummaryRef.current = summary
              setTrackedItems(nextTracks)
            }
          })
          .catch((cause) => {
            if (active && !cloudFocusAbortRef.current && detector instanceof SmartFridgeDetector) {
              clearLiveTracks()
              setModelError(String(cause))
              setModelStatus("error")
            }
          })
          .finally(() => {
            isDetectingRef.current = false
          })
      }

      const canvas = canvasRef.current
      const ctx = canvas?.getContext("2d")
      if (ctx && video && !cloudFocusAbortRef.current && video.videoWidth > 0 && video.videoHeight > 0) {
        canvasFrameCount += 1
        overlay.render(
          ctx,
          resolveHudTracks(
            tracksRef.current,
            collectedIdsRef.current,
            planIngredientIdsRef.current,
          ),
          {
            videoWidth: video.videoWidth,
            videoHeight: video.videoHeight,
            canvasWidth: canvasSizeRef.current.width,
            canvasHeight: canvasSizeRef.current.height,
            objectFit: "contain",
            mirrored: readMirrored(),
          },
          now,
        )
      }

      if (!hintShown && warmed && now - lastAutoCollectAt >= AUTO_SCAN_HINT_DELAY_MS) {
        hintShown = true
        setShowAutoScanHint(true)
      }

      if (now - fpsWindowStart >= 1000) {
        setDetectMs(latestDetectionMs)
        const sorted = [...latencies].sort((a,b) => a-b)
        if (sorted.length) {
          const percentile = (q: number) => Math.round(sorted[Math.ceil(sorted.length * q) - 1])
          setTimings(`p50 ${percentile(0.5)} / p95 ${percentile(0.95)} ms`)
        }
        const elapsedSec = (now - fpsWindowStart) / 1000
        window.dispatchEvent(
          new CustomEvent("flowsense:fps", {
            detail: {
              detectFps: Math.round((detectFrameCount / elapsedSec) * 10) / 10,
              canvasFps: Math.round((canvasFrameCount / elapsedSec) * 10) / 10,
            },
          }),
        )
        fpsWindowStart = now
        detectFrameCount = 0
        canvasFrameCount = 0
      }

      rafId = window.requestAnimationFrame(step)
    }

    rafId = window.requestAnimationFrame(step)

    return () => {
      active = false
      window.cancelAnimationFrame(rafId)
      window.dispatchEvent(
        new CustomEvent("flowsense:fps", {
          detail: { detectFps: null, canvasFps: null },
        }),
      )
    }
  }, [status, modelStatus, isFrozen, isInventoryLoaded])

  function clearLiveTracks() {
    trackerRef.current.reset()
    overlayRef.current.reset()
    tracksRef.current = []
    lastSummaryRef.current = ""
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (ctx) {
      ctx.clearRect(0, 0, canvasSizeRef.current.width, canvasSizeRef.current.height)
    }
    setTrackedItems([])
    setDetectMs(null)
    setShowAutoScanHint(false)
  }

  function stopCamera() {
    requestRef.current += 1
    stopTracks(streamRef.current)
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    clearLiveTracks()
    setFocusBusy(false)
    setFocusNotice("")
    setFocusDetections([])
    setStatus("idle")
  }

  async function ensureDetectorReady() {
    setModelError("")
    setModelStatus((prev) => (prev === "ready" ? prev : "loading"))
    try {
      if (!detectorRef.current) {
        detectorRef.current = lite0 ? new MediaPipeFoodDetector({ modelVariant: "lite0" }) : new SmartFridgeDetector()
      }
      const detector = detectorRef.current
      await detector.initialize()
      if (mountedRef.current && detector instanceof SmartFridgeDetector) setFridgeLabels(detector.supportedLabels)
      if (mountedRef.current) {
        setModelStatus("ready")
      }
    } catch (cause) {
      if (!mountedRef.current) return
      detectorRef.current?.dispose()
      detectorRef.current = null
      setModelStatus("error")
      setModelError(`Could not load ${modelName}: ${String(cause)}`)
    }
  }

  async function startCamera() {
    setError("")
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access requires a supported browser on HTTPS or localhost.")
      return
    }

    const request = ++requestRef.current
    setStatus("starting")
    const detectorPromise = ensureDetectorReady()

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      })
      const video = videoRef.current
      if (request !== requestRef.current || !video) {
        stopTracks(stream)
        return
      }

      streamRef.current = stream
      video.srcObject = stream
      await video.play()
      if (request === requestRef.current) setStatus("live")
      await detectorPromise
    } catch (cause) {
      if (request !== requestRef.current) return
      stopCamera()
      setError(describeCameraError(cause))
    }
  }

  async function runFocusScan() {
    const video = videoRef.current
    if (!video || status !== "live" || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return
    }

    const request = requestRef.current
    const isCurrent = () => mountedRef.current && requestRef.current === request
    setFocusBusy(true)
    setFocusNotice("")
    setFocusDetections([])
    try {
      if (!focusDetectorRef.current) {
        focusDetectorRef.current = new MediaPipeFoodDetector({
          modelVariant: "lite2",
          scoreThreshold: 0.35,
        })
      }
      await focusDetectorRef.current.initialize()
      if (!isCurrent()) return
      const detections = await focusDetectorRef.current.detect(video, performance.now())
      if (!isCurrent()) return

      if (detections.length === 0) {
        setFocusNotice("Focus Scan did not recognize a supported item. Add it manually from Items.")
      } else {
        setFocusDetections(detections)
      }
    } catch {
      if (isCurrent()) {
        setFocusNotice("Focus Scan could not run on this frame. You can add items manually from Items.")
      }
    } finally {
      if (isCurrent()) setFocusBusy(false)
    }
  }

  function clearFrozenFocus() {
    cloudFocusAbortRef.current?.abort()
    cloudFocusAbortRef.current = null
    setFrozenSnapshot(null)
    setCloudFocusBusy(false)
    setCloudFocusItems([])
    setCloudFocusLatencyMs(null)
  }

  function handleConfirmCloudFocusBatch(selected: CloudFocusItem[]) {
    if (selected.length === 0) return
    const now = Date.now()
    commitInventory((prev) =>
      selected.reduce(
        (acc, item) =>
          upsertManualIngredient(acc, {
            name: item.displayName,
            quantity: item.quantity,
            unit: item.unit,
            timestamp: now,
            source: "vision",
          }),
        [...prev],
      ),
    )
    setFocusNotice(
      `Added ${selected.map((i) => `${i.displayName} (${i.quantity} ${i.unit})`).join(", ")} to Inventory.`,
    )
    clearFrozenFocus()
  }

  async function analyzeFrozenSnapshot(
    snapshot: FrozenSnapshot,
    sourceType: "camera" | "upload",
  ) {
    cloudFocusAbortRef.current?.abort()
    const controller = new AbortController()
    cloudFocusAbortRef.current = controller

    clearLiveTracks()
    setFocusNotice("")
    setFocusDetections([])
    setFrozenSourceType(sourceType)
    setFrozenSnapshot(snapshot)
    setCloudFocusItems([])
    setCloudFocusLatencyMs(null)

    if (!isOnline) {
      setCloudFocusBusy(false)
      setFocusNotice("Offline — AI Focus Scan (Cloud Vision) requires an internet connection.")
      return
    }
    if (!isFirebaseConfigured()) {
      setCloudFocusBusy(false)
      setFocusNotice("Firebase is not configured in .env.local for AI Focus Scan.")
      return
    }

    setCloudFocusBusy(true)

    try {
      const result = await runCloudFocusScan(snapshot, { signal: controller.signal })
      if (!mountedRef.current || controller.signal.aborted) return
      setCloudFocusItems(result.items)
      setCloudFocusLatencyMs(result.latencyMs)
      if (result.items.length === 0) {
        setFocusNotice("AI Focus Scan found no food ingredients in this photo. Try another photo or add manually.")
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return
      if (mountedRef.current) {
        setFocusNotice(
          cause instanceof Error
            ? `AI Focus Scan failed: ${cause.message}`
            : "AI Focus Scan could not analyze this frame. You can add items manually from Items.",
        )
      }
    } finally {
      if (mountedRef.current && !controller.signal.aborted) {
        setCloudFocusBusy(false)
      }
    }
  }

  async function runAiFocusScan() {
    const video = videoRef.current
    if (!video || status !== "live" || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return
    }
    if (!isOnline) {
      setFocusNotice("Offline — AI Focus Scan (Cloud Vision) requires an internet connection.")
      return
    }
    if (!isFirebaseConfigured()) {
      setFocusNotice("Firebase is not configured in .env.local for AI Focus Scan.")
      return
    }

    const snapshot = captureVideoSnapshot(video, mirrored)
    if (!snapshot) {
      setFocusNotice("Could not capture a camera frame. Please try again.")
      return
    }

    await analyzeFrozenSnapshot(snapshot, "camera")
  }

  async function handleUploadImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    const snapshot = await loadImageFileSnapshot(file)
    if (!snapshot) {
      setFocusNotice("Could not read this image file. Please select a valid JPG, PNG, or WebP photo.")
      return
    }

    await analyzeFrozenSnapshot(snapshot, "upload")
  }

  function handleUndo() {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack
      const previous = stack[stack.length - 1]
      inventoryRef.current = previous
      collectedIdsRef.current = new Set(previous.map((item) => item.id))
      setInventory(previous)
      void saveInventory(previous).catch(() => {})
      return stack.slice(0, -1)
    })
  }

  const confirmedItems = useMemo(
    () => inventory.filter((item) => item.status === "confirmed"),
    [inventory],
  )

  const confirmedIds = useMemo(
    () => new Set(confirmedItems.map((item) => normalizeCanonicalName(item.canonicalName))),
    [confirmedItems],
  )

  const matchesConfirmed = useMemo(() => {
    const idList = Array.from(confirmedIds)
    return (planCanonical: string) => idList.some((id) => ingredientsMatch(id, planCanonical))
  }, [confirmedIds])

  const missingPlanItems = useMemo(() => {
    if (!mealPlan) return []
    return mealPlan.requiredIngredients.filter(
      (req) => !matchesConfirmed(normalizeCanonicalName(req.canonicalName)),
    )
  }, [mealPlan, matchesConfirmed])

  const matchedPlanCount = mealPlan
    ? mealPlan.requiredIngredients.length - missingPlanItems.length
    : 0

  const hudListItems = useMemo<HudListItem[]>(() => {
    const planRows: HudListItem[] = (mealPlan?.requiredIngredients ?? []).map((req) => {
      const canonical = normalizeCanonicalName(req.canonicalName)
      return {
        id: `plan-${canonical}`,
        canonicalName: canonical,
        displayName: req.displayName,
        quantity: req.quantity,
        unit: req.unit,
        quantityLabel: `${req.quantity} ${req.unit}`,
        confirmed: matchesConfirmed(canonical),
      }
    })

    const planCanonicals = (mealPlan?.requiredIngredients ?? []).map((req) =>
      normalizeCanonicalName(req.canonicalName),
    )

    const extraRows: HudListItem[] = confirmedItems
      .filter((item) => !planCanonicals.some((p) => ingredientsMatch(p, item.canonicalName)))
      .map((item) => {
        const qty = item.confirmedQuantity ?? item.estimatedCount ?? 1
        const unit = item.unit ?? "pcs"
        return {
          id: `extra-${item.id}`,
          canonicalName: normalizeCanonicalName(item.canonicalName),
          displayName: item.displayName,
          quantity: qty,
          unit,
          quantityLabel: `${qty} ${unit}`,
          confirmed: true,
          isExtra: true,
        }
      })

    return [...planRows, ...extraRows]
  }, [mealPlan, matchesConfirmed, confirmedItems])

  function handleToggleHudListItem(item: HudListItem) {
    if (!item.confirmed) {
      commitInventory((prev) =>
        upsertManualIngredient(prev, {
          name: item.displayName,
          quantity: item.quantity,
          unit: item.unit,
          timestamp: Date.now(),
          source: "manual",
        }),
      )
      return
    }

    commitInventory((prev) =>
      prev.filter((inv) => !ingredientsMatch(inv.canonicalName, item.canonicalName)),
    )
  }

  const canCloudFocus = isOnline && isFirebaseConfigured()
  const autoScanHint = showAutoScanHint && modelStatus === "ready" && !focusBusy && focusDetections.length === 0
    ? canCloudFocus
      ? "Move closer and hold steady, or tap AI Focus for cooked dishes and missed ingredients."
      : "Move closer and hold steady, or try Focus Scan for missed ingredients."
    : ""
  const sourceLabel = modelStatus === "ready"
    ? isOnline ? "On-device vision" : "On-device · Offline"
    : modelStatus === "loading" ? "Starting recognition…" : modelStatus === "error" ? "Recognition unavailable" : "Camera live"

  function handleShutter() {
    if (status === "idle") void startCamera()
    else if (status === "starting") stopCamera()
    else if (canCloudFocus) void runAiFocusScan()
    else void runFocusScan()
  }

  return (
    <section aria-label="Camera" data-camera-workspace>
      <div
        ref={containerRef}
        className="relative grid h-[calc(100dvh-6.5rem)] min-h-[350px] max-h-[820px] w-full place-items-center overflow-hidden rounded-2xl border border-[#254036] bg-[#0b100d] sm:h-[calc(100dvh-8rem)] sm:min-h-[460px]"
      >
        <video
          ref={videoRef}
          muted
          playsInline
          aria-label="Live camera preview"
          aria-hidden={status !== "live"}
          className={`absolute inset-0 h-full w-full object-contain ${
            mirrored ? "-scale-x-100" : ""
          }`}
        />
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleUploadImageChange}
          aria-label="Upload local food photo"
          className="hidden"
        />
        {status !== "live" && (
          <div className="relative z-10 grid justify-items-center gap-3 px-6 text-center">
            <ScanLine className="size-12 text-[#78f5b8]/55" aria-hidden="true" />
            <p className="text-lg font-extrabold text-[#effaf5]" role="status">
              {status === "starting" ? "Waiting for camera access…" : "Ready to scan?"}
            </p>
            {status === "idle" && !error && (
              <p className="max-w-[26ch] text-sm text-[#b0c5b8]">
                Start your camera or upload a photo from your device to scan ingredients.
              </p>
            )}
            {status === "idle" && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="glass-hud inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#effaf5] transition hover:bg-[#243e32]"
              >
                <ImagePlus className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
                Upload Photo
              </button>
            )}
            {error && <p className="max-w-[32ch] text-sm text-red-300" role="alert">{error}</p>}
          </div>
        )}
        {!frozenSnapshot && (
          <ScannerHudChrome
            cameraStatus={status}
            confirmed={mealPlan ? matchedPlanCount : confirmedIds.size}
            target={mealPlan?.requiredIngredients.length ?? 0}
            totalInventoryCount={inventory.length}
            pendingInventoryCount={inventory.length - confirmedItems.length}
            listItems={hudListItems}
            sourceLabel={sourceLabel}
            cloudFocus={canCloudFocus}
            focusBusy={focusBusy || cloudFocusBusy}
            onToggleListItem={handleToggleHudListItem}
            onShutter={handleShutter}
            onUploadImage={() => fileInputRef.current?.click()}
            onInventory={() => inventoryDialogRef.current?.showModal()}
            onSettings={() => settingsDialogRef.current?.showModal()}
          />
        )}
        {frozenSnapshot && (
          <FrozenFocusOverlay
            key={frozenSnapshot.dataUrl}
            snapshot={frozenSnapshot}
            sourceType={frozenSourceType}
            cameraLive={status === "live"}
            isScanning={cloudFocusBusy}
            items={cloudFocusItems}
            latencyMs={cloudFocusLatencyMs}
            notice={focusNotice}
            onConfirmSelected={handleConfirmCloudFocusBatch}
            onResumeLive={clearFrozenFocus}
            onUploadAnother={() => fileInputRef.current?.click()}
          />
        )}
        {!frozenSnapshot && status === "live" && (focusNotice || modelError || autoScanHint || focusDetections.length > 0) && (
          <div className="glass-hud absolute inset-x-3 bottom-30 z-10 mx-auto max-h-[32%] max-w-lg space-y-3 overflow-y-auto rounded-xl p-3">
            {modelError && <p className="text-sm text-amber-200" role="alert">{modelError}</p>}
            {focusNotice && <p className="text-xs font-medium text-[#78f5b8]" role="status">{focusNotice}</p>}
            {autoScanHint && <p className="text-xs text-[#caddd1]" role="status">{autoScanHint}</p>}
            {focusDetections.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-emerald-300">
                    Focus Scan found {focusDetections.length} item(s) — confirm to add:
                  </p>
                  <button
                    type="button"
                    onClick={() => setFocusDetections([])}
                    className="text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {focusDetections.map((det, idx) => (
                    <button
                      key={`${det.label}-${idx}`}
                      type="button"
                      onClick={() => {
                        commitInventory((prev) =>
                          upsertManualIngredient(prev, {
                            name: det.displayName,
                            quantity: 1,
                            unit: "pcs",
                            timestamp: Date.now(),
                            source: "vision",
                          }),
                        )
                        setFocusDetections((prev) => prev.filter((_, i) => i !== idx))
                      }}
                      className="rounded-lg border border-emerald-300/30 bg-emerald-950/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-900/50"
                    >
                      + Add {det.displayName} ({Math.round(det.confidence * 100)}%)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ScannerSheet dialogRef={inventoryDialogRef} title="Items">
        {mealPlan && missingPlanItems.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Missing from plan ({missingPlanItems.length})
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {missingPlanItems.map((item) => (
                <button
                  key={item.canonicalName}
                  type="button"
                  onClick={() =>
                    commitInventory((prev) =>
                      upsertManualIngredient(prev, {
                        name: item.displayName,
                        quantity: item.quantity,
                        unit: item.unit,
                        timestamp: Date.now(),
                        source: "manual",
                      }),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-950/20 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-900/30"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {item.displayName} ({item.quantity} {item.unit})
                </button>
              ))}
            </div>
          </div>
        )}
        <InventoryTray
          items={inventory}
          canUndo={undoStack.length > 0}
          isLoaded={isInventoryLoaded}
          onConfirm={(id, quantity, unit) =>
            commitInventory((prev) => confirmIngredient(prev, id, { quantity, unit }))
          }
          onUpdateQuantity={(id, quantity, unit) =>
            commitInventory(
              (prev) =>
                prev.map((item) =>
                  item.id === id ? { ...item, confirmedQuantity: quantity, unit } : item,
                ),
              false,
            )
          }
          onRemove={(id) => commitInventory((prev) => removeIngredient(prev, id))}
          onAddManual={(name, quantity, unit) =>
            commitInventory((prev) =>
              upsertManualIngredient(prev, {
                name,
                quantity,
                unit,
                timestamp: Date.now(),
                source: "manual",
              }),
            )
          }
          onUndo={handleUndo}
          onReset={() => commitInventory(() => [])}
        />
      </ScannerSheet>

      <ScannerSheet dialogRef={settingsDialogRef} title="Scanner settings">
        <p className="mt-2 text-sm text-[#caddd1]">{isOnline ? "Online" : "Offline"} · {modelName}</p>
        <p className="mt-1 text-sm text-[#a1b6ab]">
          {canCloudFocus ? "AI Focus sends one camera frame to Gemini Cloud. Local focus runs on this device." : "Focus scan runs on this device."}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className={settingsAction} onClick={() => setMirrored((value) => !value)} aria-pressed={mirrored}>
            Mirror: {mirrored ? "On" : "Off"}
          </button>
          <a className={settingsAction} href={lite0 ? "/scan" : "/scan?detector=lite0"}>
            Use {lite0 ? "Smart Fridge" : "Lite0"}
          </a>
          {canCloudFocus && status === "live" && (
            <button type="button" className={settingsAction} disabled={focusBusy} onClick={() => {
              settingsDialogRef.current?.close()
              void runFocusScan()
            }}>Local focus</button>
          )}
          {status !== "idle" && (
            <button type="button" className={settingsAction} onClick={() => {
              settingsDialogRef.current?.close()
              stopCamera()
            }}>Stop camera</button>
          )}
        </div>
        <InferenceMonitor embedded />
        <details className="mt-4">
          <summary className="cursor-pointer py-2 text-sm font-bold">Recognition details</summary>
          {detectMs !== null && <p className="text-xs text-[#a1b6ab]">{detectMs} ms · {timings}</p>}
          <div className="mt-6 rounded-xl border border-white/10 bg-[#171e19] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-zinc-200">
                Active tracks ({trackedItems.length})
              </h2>
              <span className="text-xs text-zinc-400">
                IoU 0.35 · 300ms buffer · 750ms lock
              </span>
            </div>
            {trackedItems.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-400">
                {status === "live"
                  ? "Point the camera at a supported food item to see live tracks."
                  : "Start the camera to track supported food items."}
              </p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Active food tracks">
                {trackedItems.map((track) => (
                  <li
                    key={track.trackId}
                    className="rounded-md border border-white/10 bg-[#111713] px-3 py-1.5 text-xs text-zinc-200"
                  >
                    <span className="font-medium">{track.displayName}</span>
                    <span className="ml-2 text-zinc-400">
                      {track.estimatedCaloriesPerServing != null && `~${track.estimatedCaloriesPerServing} kcal / ${track.standardServing}`}
                    </span>
                    <span
                      className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        track.isLocked
                          ? "bg-emerald-400/20 text-emerald-300"
                          : "bg-zinc-700/60 text-zinc-300"
                      }`}
                    >
                      {track.isLocked ? "Locked" : "Scanning"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="mt-4 rounded-xl border border-white/10 bg-[#171e19] p-4">
            <h2 className="text-sm font-medium text-zinc-200">
              Supported food labels ({labels.length})
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {modelName} labels appear when loaded. Calorie figures are estimates per standard serving.
            </p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Supported food labels">
              {labels.map((label) => (
                <li
                  key={label}
                  className="rounded-md border border-white/10 bg-[#111713] px-2.5 py-1 text-xs text-zinc-200"
                >
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </details>
      </ScannerSheet>
    </section>
  )
}

"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { ArrowRight, Check, Wifi, WifiOff } from "lucide-react"
import { InventoryTray } from "@/components/InventoryTray"
import {
  collectVisionIngredient,
  confirmIngredient,
  normalizeCanonicalName,
  removeIngredient,
  upsertManualIngredient,
  type IngredientMemory,
} from "@/lib/inventory/inventory-store"
import { loadInventory, loadMealPlan, saveInventory } from "@/lib/storage/indexed-db"
import type { MealPlan } from "@/lib/types/meal-workflow"
import type { FoodDetection, FoodDetector } from "@/lib/vision/food-detector"
import {
  MediaPipeFoodDetector,

  SUPPORTED_FOOD_ITEMS,
} from "@/lib/vision/mediapipe-food-detector"
import { ObjectTracker, type TrackedFoodObject } from "@/lib/vision/object-tracker"
import { HudOverlayRenderer, type HudTrackInput } from "@/lib/vision/overlay"

import { SmartFridgeDetector } from "@/lib/vision/smart-fridge-detector"

const DETECTION_INTERVAL_MS = 100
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

export function ArHudScanner() {
  const containerRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const detectorRef = useRef<FoodDetector | null>(null)
  const focusDetectorRef = useRef<FoodDetector | null>(null)
  const trackerRef = useRef(new ObjectTracker())
  const overlayRef = useRef(new HudOverlayRenderer())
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
  const [trackedItems, setTrackedItems] = useState<TrackedFoodObject[]>([])
  const [inventory, setInventory] = useState<IngredientMemory[]>([])
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(null)
  const [undoStack, setUndoStack] = useState<IngredientMemory[][]>([])
  const [isInventoryLoaded, setIsInventoryLoaded] = useState(false)
  const [focusBusy, setFocusBusy] = useState(false)
  const [focusNotice, setFocusNotice] = useState("")
  const [focusDetections, setFocusDetections] = useState<FoodDetection[]>([])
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
    if (status !== "live" || modelStatus !== "ready") return

    let active = true
    let rafId = 0
    let lastVideoTime = -1
    let lastDetectAt = 0
    let isDetecting = false
    let fpsWindowStart = performance.now()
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
        !isDetecting &&
        video.currentTime !== lastVideoTime &&
        now - lastDetectAt >= (detector instanceof SmartFridgeDetector ? 1000 / 15 : DETECTION_INTERVAL_MS) &&
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0
      ) {
        isDetecting = true
        lastDetectAt = now
        lastVideoTime = video.currentTime
        const detectStart = performance.now()

        void detector
          .detect(video, now)
          .then((detections) => {
            if (!active) return
            const finishedAt = performance.now()
            detectFrameCount += 1
            const latency = finishedAt - detectStart
            if (warmed) {
              latencies.push(latency)
              if (latencies.length > 300) latencies.shift()
            }
            warmed = true
            setDetectMs(Math.round(latency))
            const nextTracks = tracker.update(detections, detectStart, detector instanceof SmartFridgeDetector ? 0.65 : 0)
            tracksRef.current = nextTracks

            const lockedTracks = nextTracks.filter((track) => track.isLocked)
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
              }
            }

            const summary = summarizeTracks(nextTracks)
            if (summary !== lastSummaryRef.current) {
              lastSummaryRef.current = summary
              setTrackedItems(nextTracks)
            }
          })
          .catch((cause) => {
            if (active && detector instanceof SmartFridgeDetector) {
              setModelError(String(cause))
              setModelStatus("error")
            }
          })
          .finally(() => {
            isDetecting = false
          })
      }

      const canvas = canvasRef.current
      const ctx = canvas?.getContext("2d")
      if (ctx && video && video.videoWidth > 0 && video.videoHeight > 0) {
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
            mirrored,
          },
          now,
        )
      }

      if (now - fpsWindowStart >= 1000) {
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
  }, [status, modelStatus, mirrored])

  function stopCamera() {
    requestRef.current += 1
    stopTracks(streamRef.current)
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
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
      const detections = await focusDetectorRef.current.detect(video, performance.now())
      if (!mountedRef.current) return

      if (detections.length === 0) {
        setFocusNotice("Focus Scan did not recognize a supported item. Add it manually below.")
      } else {
        setFocusDetections(detections)
      }
    } catch {
      if (mountedRef.current) {
        setFocusNotice("Focus Scan could not run on this frame. You can add items manually below.")
      }
    } finally {
      if (mountedRef.current) setFocusBusy(false)
    }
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

  const confirmedIds = useMemo(
    () =>
      new Set(
        inventory
          .filter((item) => item.status === "confirmed")
          .map((item) => normalizeCanonicalName(item.canonicalName)),
      ),
    [inventory],
  )

  const missingPlanItems = useMemo(() => {
    if (!mealPlan) return []
    return mealPlan.requiredIngredients.filter(
      (req) => !confirmedIds.has(normalizeCanonicalName(req.canonicalName)),
    )
  }, [mealPlan, confirmedIds])

  const matchedPlanCount = mealPlan
    ? mealPlan.requiredIngredients.length - missingPlanItems.length
    : 0

  return (
    <section aria-label="Camera">
      <div
        ref={containerRef}
        className="relative grid h-[70dvh] min-h-[420px] max-h-[840px] w-full place-items-center overflow-hidden rounded-xl border border-white/10 bg-[#0b100d]"
      >
        <video
          ref={videoRef}
          muted
          playsInline
          aria-label="Live camera preview"
          className={`absolute inset-0 h-full w-full object-contain ${
            mirrored ? "-scale-x-100" : ""
          }`}
        />
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
        {status !== "live" && (
          <p className="relative px-5 text-center text-sm text-zinc-300" role="status">
            {status === "starting" ? "Waiting for camera access…" : "Camera is off."}
          </p>
        )}
      </div>
      {error && <p className="mt-3 text-sm text-red-300" role="alert">{error}</p>}
      {modelError && <p className="mt-2 text-sm text-amber-300" role="alert">{modelError}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={status === "idle" ? startCamera : stopCamera}
          className="rounded-lg bg-emerald-300 px-5 py-3 font-semibold text-emerald-950 hover:bg-emerald-200"
        >
          {status === "idle" ? "Start camera" : status === "starting" ? "Cancel" : "Stop camera"}
        </button>
        <button
          type="button"
          onClick={() => setMirrored((prev) => !prev)}
          aria-pressed={mirrored}
          className="rounded-lg border border-white/15 bg-[#171e19] px-4 py-3 text-sm font-medium text-zinc-200 hover:bg-white/10"
        >
          {mirrored ? "Mirror: On" : "Mirror: Off"}
        </button>
        <button
          type="button"
          onClick={() => void runFocusScan()}
          disabled={status !== "live" || focusBusy}
          className="rounded-lg border border-emerald-300/40 bg-emerald-950/50 px-4 py-3 text-sm font-medium text-emerald-200 hover:bg-emerald-900/50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {focusBusy ? "Focus Scanning…" : "Focus Scan (1 frame)"}
        </button>
        <a href={lite0 ? "/scan" : "/scan?detector=lite0"} className="rounded-lg border border-white/15 px-4 py-3 text-sm">
          Switch to {lite0 ? "Smart Fridge" : "Lite0"}
        </a>
        <span>{modelName}</span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
            isOnline
              ? "border-emerald-400/25 bg-emerald-950/30 text-emerald-200"
              : "border-amber-400/30 bg-amber-950/30 text-amber-200"
          }`}
        >
          {isOnline ? (
            <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {isOnline ? "Online" : "Offline (local vision active)"}
        </span>
        <span className="text-sm text-zinc-300" role="status">
          {modelStatus === "loading" && "Loading local vision model…"}
          {modelStatus === "ready" &&
            `Local food detector ready (${modelName}${detectMs !== null ? ` · ${detectMs} ms · ${timings}` : ""})`}
          {modelStatus === "idle" && "Vision model loads when camera starts"}
          {modelStatus === "error" && "Vision model unavailable"}
        </span>
      </div>

      {(focusNotice || focusDetections.length > 0) && (
        <div className="mt-4 rounded-xl border border-emerald-400/25 bg-[#171e19] p-4" role="status">
          {focusNotice && <p className="text-xs text-zinc-300">{focusNotice}</p>}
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

      <div className="mt-6 rounded-xl border border-white/10 bg-[#171e19] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              {mealPlan
                ? `Shopping Progress (${matchedPlanCount}/${mealPlan.requiredIngredients.length} confirmed)`
                : "Ready to adapt your menu?"}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {mealPlan
                ? "Green AR boxes match your meal plan. Amber boxes are extra ingredients."
                : "Create a meal plan in Plan or proceed to Adapt with your confirmed inventory."}
            </p>
          </div>
          <Link
            href="/adapt"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-300 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-200"
          >
            Finish Shopping
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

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
      </div>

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
    </section>
  )
}

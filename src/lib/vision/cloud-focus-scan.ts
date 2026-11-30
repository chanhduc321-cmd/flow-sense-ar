import {
  getGenerativeModel,
  InferenceMode,
  ThinkingLevel,
  type GenerationConfig,
} from "firebase/ai"
import { getCloudModelName, getFirebaseAI } from "@/lib/firebase"
import { normalizeCanonicalName } from "@/lib/inventory/inventory-store"
import { loadTelemetry, saveTelemetry } from "@/lib/storage/indexed-db"
import type { TelemetryStats } from "@/lib/types/meal-workflow"

export type FrozenSnapshot = {
  dataUrl: string
  base64: string
  mimeType: "image/jpeg"
  width: number
  height: number
}

/** Normalized [ymin, xmin, ymax, xmax] in 0..1000 Gemini Vision coordinates. */
export type Box2D = [number, number, number, number]

export type CloudFocusItem = {
  id: string
  displayName: string
  canonicalName: string
  quantity: number
  unit: string
  box2d?: Box2D
  boxes: Box2D[]
}

export type CloudFocusScanResult = {
  items: CloudFocusItem[]
  latencyMs: number
}

const DEFAULT_TIMEOUT_MS = 90_000
const MAX_SNAPSHOT_WIDTH = 960

export function captureVideoSnapshot(
  video: HTMLVideoElement,
  mirrored = false,
): FrozenSnapshot | null {
  const srcW = video.videoWidth
  const srcH = video.videoHeight
  if (!srcW || !srcH) return null

  const scale = srcW > MAX_SNAPSHOT_WIDTH ? MAX_SNAPSHOT_WIDTH / srcW : 1
  const width = Math.round(srcW * scale)
  const height = Math.round(srcH * scale)

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  if (mirrored) {
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(video, 0, 0, width, height)

  const dataUrl = canvas.toDataURL("image/jpeg", 0.82)
  const base64 = dataUrl.split(",")[1] ?? ""
  if (!base64) return null

  return { dataUrl, base64, mimeType: "image/jpeg", width, height }
}

export async function loadImageFileSnapshot(file: File): Promise<FrozenSnapshot | null> {
  if (!file.type.startsWith("image/")) return null

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error("Could not decode image file"))
      el.src = objectUrl
    })

    const srcW = img.naturalWidth
    const srcH = img.naturalHeight
    if (!srcW || !srcH) return null

    const scale = srcW > MAX_SNAPSHOT_WIDTH ? MAX_SNAPSHOT_WIDTH / srcW : 1
    const width = Math.round(srcW * scale)
    const height = Math.round(srcH * scale)

    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) return null

    ctx.drawImage(img, 0, 0, width, height)

    const dataUrl = canvas.toDataURL("image/jpeg", 0.82)
    const base64 = dataUrl.split(",")[1] ?? ""
    if (!base64) return null

    return { dataUrl, base64, mimeType: "image/jpeg", width, height }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function parseBox2d(value: unknown): Box2D | undefined {
  if (!Array.isArray(value) || value.length !== 4) return undefined
  const nums = value.map((v) => Number(v))
  if (nums.some((n) => !Number.isFinite(n))) return undefined
  const [ymin, xmin, ymax, xmax] = nums.map((n) => Math.max(0, Math.min(1000, n)))
  if (ymax <= ymin || xmax <= xmin) return undefined
  return [ymin, xmin, ymax, xmax]
}

function parseFocusScanResponse(rawText: string): CloudFocusItem[] {
  const cleaned = rawText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
  const start = cleaned.indexOf("{")
  const end = cleaned.lastIndexOf("}")
  if (start === -1 || end === -1 || end <= start) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned.slice(start, end + 1))
  } catch {
    return []
  }

  const rawItems =
    parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown }).items)
      ? (parsed as { items: unknown[] }).items
      : []

  const byCanonical = new Map<string, CloudFocusItem>()

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const entry = rawItems[idx]
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>

    const rawDisplay = typeof obj.displayName === "string" ? obj.displayName.trim() : ""
    const rawCanonical = typeof obj.canonicalName === "string" ? obj.canonicalName.trim() : ""
    const displayName = rawDisplay || rawCanonical
    const canonicalName = normalizeCanonicalName(rawCanonical || displayName)
    if (!canonicalName) continue

    const rawQty = Number(obj.quantity)
    const quantity = Number.isFinite(rawQty) && rawQty > 0 ? Math.round(rawQty * 10) / 10 : 1
    const unit =
      typeof obj.unit === "string" && obj.unit.trim() ? obj.unit.trim().toLowerCase() : "pcs"
    const box = parseBox2d(obj.box2d)

    const existing = byCanonical.get(canonicalName)
    if (existing) {
      existing.quantity = Math.round((existing.quantity + quantity) * 10) / 10
      if (box) existing.boxes.push(box)
      continue
    }

    byCanonical.set(canonicalName, {
      id: `${canonicalName}-${idx}`,
      displayName: displayName[0] ? displayName[0].toUpperCase() + displayName.slice(1) : displayName,
      canonicalName,
      quantity,
      unit,
      box2d: box,
      boxes: box ? [box] : [],
    })
  }

  return Array.from(byCanonical.values()).slice(0, 12)
}

async function recordCloudFocusTelemetry(latencyMs: number): Promise<void> {
  try {
    const current = (await loadTelemetry()) ?? {
      onDeviceCount: 0,
      cloudCount: 0,
      cacheHits: 0,
      lastInferenceSource: null,
      lastLatencyMs: null,
    }
    const next: TelemetryStats = {
      ...current,
      cloudCount: current.cloudCount + 1,
      lastInferenceSource: "in_cloud",
      lastLatencyMs: latencyMs,
    }
    await saveTelemetry(next)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("flowsense:telemetry", { detail: next }))
    }
  } catch {
    // Telemetry must never block Focus Scan results.
  }
}

export async function runCloudFocusScan(
  snapshot: FrozenSnapshot,
  options: { signal?: AbortSignal } = {},
): Promise<CloudFocusScanResult> {
  const started = performance.now()
  const ai = getFirebaseAI({ requireAppCheck: true })
  const cloudModel = getCloudModelName()
  const generationConfig: GenerationConfig = {
    responseMimeType: "application/json",
    thinkingConfig: cloudModel.includes("gemini-2.5")
      ? { thinkingBudget: 0 }
      : { thinkingLevel: ThinkingLevel.LOW },
  }

  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: cloudModel,
      generationConfig,
    },
  })

  const prompt = [
    "Identify all distinct food ingredients or grocery items visible in this image.",
    "Return ONLY valid JSON without markdown fences:",
    '{"items":[{"displayName":"string","canonicalName":"lowercase singular","quantity":1,"unit":"pcs|g|kg|cup|bunch|pack|bottle","box2d":[ymin,xmin,ymax,xmax]}]}',
    "Rules:",
    "- box2d coordinates must be integers from 0 to 1000 in [ymin, xmin, ymax, xmax] order.",
    "- Estimate visible quantity conservatively (default 1).",
    "- Ignore hands, tables, bags, and non-food objects. Return {\"items\":[]} if no food is visible.",
  ].join("\n")

  const controller = new AbortController()
  const onAbort = () => controller.abort(options.signal?.reason)
  options.signal?.addEventListener("abort", onAbort, { once: true })
  const timer = setTimeout(() => controller.abort(new DOMException("Focus Scan timed out", "TimeoutError")), DEFAULT_TIMEOUT_MS)

  let result
  try {
    result = await model.generateContent(
      [
        prompt,
        {
          type: "inlineData",
          inlineData: {
            mimeType: snapshot.mimeType,
            data: snapshot.base64,
          },
        },
      ],
      { signal: controller.signal },
    )
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener("abort", onAbort)
  }

  const latencyMs = Math.round(performance.now() - started)
  const items = parseFocusScanResponse(result.response.text())
  await recordCloudFocusTelemetry(latencyMs)

  return { items, latencyMs }
}

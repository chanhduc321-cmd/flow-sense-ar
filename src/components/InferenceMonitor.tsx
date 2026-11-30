"use client"

import { useEffect, useState, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import { Activity, ChevronDown, ChevronUp, Cpu, Cloud, HardDrive, Wifi, WifiOff } from "lucide-react"
import { ROUTING_EVENT, type RoutingEventDetail } from "@/lib/ai-router"
import { checkNanoAvailability, type NanoAvailability } from "@/lib/firebase"
import { loadTelemetry } from "@/lib/storage/indexed-db"
import type { TelemetryStats } from "@/lib/types/meal-workflow"

export const TELEMETRY_EVENT = "flowsense:telemetry"
export const FPS_EVENT = "flowsense:fps"

type FpsSnapshot = {
  detectFps: number | null
  canvasFps: number | null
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

const REQUIRED_OFFLINE_ROUTES = ["/", "/plan", "/scan", "/adapt", "/cook"] as const
const REQUIRED_OFFLINE_ASSETS = [
  "/fridge-detector.mjs",
  "/fridge/model.onnx",
  "/fridge/classes.txt",
  "/fridge/ort.webgpu.min.mjs",
  "/fridge/ort-wasm-simd-threaded.jsep.mjs",
  "/fridge/ort-wasm-simd-threaded.jsep.wasm",
  "/mediapipe/efficientdet_lite0.tflite",
  "/mediapipe/wasm/vision_wasm_internal.wasm",
] as const

const EMPTY_STATS: TelemetryStats = {
  onDeviceCount: 0,
  cloudCount: 0,
  cacheHits: 0,
  lastInferenceSource: null,
  lastLatencyMs: null,
}

export function FloatingInferenceMonitor() {
  const pathname = usePathname()
  return pathname === "/scan" ? null : <InferenceMonitor />
}

export function InferenceMonitor({ embedded = false }: { embedded?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const [stats, setStats] = useState<TelemetryStats>(EMPTY_STATS)
  const [nanoAvailability, setNanoAvailability] = useState<NanoAvailability>("unsupported")
  const [fps, setFps] = useState<FpsSnapshot>({ detectFps: null, canvasFps: null })
  const [lastRouting, setLastRouting] = useState<RoutingEventDetail | null>(null)
  const [offlineReady, setOfflineReady] = useState(false)
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true)

  useEffect(() => {
    let active = true

    async function verifyCacheReadiness(): Promise<boolean> {
      if (!("caches" in window)) return false
      try {
        const [routeMatches, assetMatches] = await Promise.all([
          Promise.all(
            REQUIRED_OFFLINE_ROUTES.map((route) => caches.match(route, { ignoreVary: true })),
          ),
          Promise.all(
            REQUIRED_OFFLINE_ASSETS.map((asset) => caches.match(asset, { ignoreVary: true })),
          ),
        ])
        const ready = routeMatches.every(Boolean) && assetMatches.every(Boolean)
        if (active) setOfflineReady(ready)
        return ready
      } catch {
        return false
      }
    }

    let pollTimer: number | null = null

    async function checkOfflineCache() {
      if (!("serviceWorker" in navigator)) return
      try {
        await navigator.serviceWorker.register("/sw.js")
        if (await verifyCacheReadiness()) return
        await navigator.serviceWorker.ready
        if (await verifyCacheReadiness()) return
        pollTimer = window.setInterval(() => {
          void verifyCacheReadiness().then((ready) => {
            if (ready && pollTimer !== null) {
              window.clearInterval(pollTimer)
              pollTimer = null
            }
          })
        }, 2500)
      } catch {
        // Ignore service worker registration errors in unsupported contexts.
      }
    }

    const onControllerChange = () => {
      void verifyCacheReadiness()
    }

    void checkOfflineCache()
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange)
    }
    void loadTelemetry()
      .then((saved) => {
        if (active && saved) setStats(saved)
      })
      .catch(() => {})
    void checkNanoAvailability()
      .then((status) => {
        if (active) setNanoAvailability(status)
      })
      .catch(() => {})

    const onTelemetry = (event: Event) => {
      const detail = (event as CustomEvent<TelemetryStats>).detail
      if (detail) setStats(detail)
    }

    const onFps = (event: Event) => {
      const detail = (event as CustomEvent<FpsSnapshot>).detail
      if (detail) setFps(detail)
    }

    const onRouting = (event: Event) => {
      const detail = (event as CustomEvent<RoutingEventDetail>).detail
      if (detail) setLastRouting(detail)
    }

    window.addEventListener(TELEMETRY_EVENT, onTelemetry)
    window.addEventListener(FPS_EVENT, onFps)
    window.addEventListener(ROUTING_EVENT, onRouting)

    return () => {
      active = false
      if (pollTimer !== null) window.clearInterval(pollTimer)
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange)
      }
      window.removeEventListener(TELEMETRY_EVENT, onTelemetry)
      window.removeEventListener(FPS_EVENT, onFps)
      window.removeEventListener(ROUTING_EVENT, onRouting)
    }
  }, [])

  const sourceLabel =
    stats.lastInferenceSource === "on_device"
      ? "On-device (Nano)"
      : stats.lastInferenceSource === "in_cloud"
        ? "Cloud (Gemini)"
        : "None yet"

  return (
    <aside
      aria-label="Hybrid AI Inference Monitor"
      className={`glass-hud rounded-2xl ${embedded ? "mt-4 w-full" : "fixed right-3 bottom-3 z-40 w-[calc(100vw-1.5rem)] max-w-sm sm:right-4 sm:bottom-4"}`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs text-zinc-200 hover:bg-white/5"
      >
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
          <span className="font-semibold">Inference Monitor</span>
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
              isOnline ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/20 text-amber-200"
            }`}
          >
            {isOnline ? <Wifi className="h-2.5 w-2.5" /> : <WifiOff className="h-2.5 w-2.5" />}
            {isOnline ? "Online" : "Offline"}
          </span>
          {offlineReady && (
            <span className="inline-flex items-center gap-1 rounded bg-sky-400/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
              <HardDrive className="h-2.5 w-2.5" />
              Cached
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-zinc-400" aria-hidden="true" />
        ) : (
          <ChevronUp className="h-4 w-4 text-zinc-400" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-white/10 px-3.5 py-3 text-xs">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
            <div>
              <dt className="text-[11px] text-zinc-400">Inference source</dt>
              <dd className="mt-0.5 flex items-center gap-1 font-medium text-zinc-100">
                {stats.lastInferenceSource === "on_device" && (
                  <Cpu className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                )}
                {stats.lastInferenceSource === "in_cloud" && (
                  <Cloud className="h-3 w-3 text-sky-300" aria-hidden="true" />
                )}
                {sourceLabel}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-zinc-400">Nano availability</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">{nanoAvailability}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-zinc-400">On-device calls</dt>
              <dd className="mt-0.5 font-medium text-emerald-300">{stats.onDeviceCount}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-zinc-400">Cloud calls</dt>
              <dd className="mt-0.5 font-medium text-sky-300">{stats.cloudCount}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-zinc-400">Last latency</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">
                {stats.lastLatencyMs !== null ? `${stats.lastLatencyMs} ms` : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-zinc-400">Cache hits</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">{stats.cacheHits}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-zinc-400">Detection FPS</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">
                {fps.detectFps !== null ? `${fps.detectFps} fps` : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-zinc-400">Canvas FPS</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">
                {fps.canvasFps !== null ? `${fps.canvasFps} fps` : "—"}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[11px] text-zinc-400">Last routing decision</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">
                {lastRouting
                  ? `${lastRouting.decision.badgeLabel} · Score ${lastRouting.decision.complexityScore}/100${
                      lastRouting.didFallback ? " (Auto-fallback)" : ""
                    }`
                  : "None yet"}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[11px] text-zinc-400">Offline readiness</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">
                {offlineReady
                  ? "Ready — app shell, WASM & vision models cached"
                  : "Caching local assets in background…"}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </aside>
  )
}

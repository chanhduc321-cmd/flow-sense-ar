"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Check, Cpu, Cloud, RefreshCw, Sparkles, WifiOff } from "lucide-react"
import {
  adaptMenuLocally,
  computeAdaptationCacheKey,
  computeMissingIngredients,
  getConfirmedInventory,
} from "@/lib/ai-router"
import { evaluateContext } from "@/lib/context-evaluator"
import {
  checkNanoAvailability,
  initializeNanoOnUserAction,
  isFirebaseConfigured,
  type NanoAvailability,
} from "@/lib/firebase"
import type { IngredientMemory } from "@/lib/inventory/inventory-store"
import { RoutingStatusBar, useRoutingPrefs } from "@/components/RoutingStatusBar"
import {
  loadAdaptation,
  loadInventory,
  loadMealPlan,
  saveAdaptation,
} from "@/lib/storage/indexed-db"
import {
  SAMPLE_MEAL_PLAN,
  type InferenceSourceLabel,
  type MealPlan,
  type MenuAdaptation,
} from "@/lib/types/meal-workflow"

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

export function AdaptWorkspace() {
  const searchParams = useSearchParams()
  const mockNano = searchParams.get("mockNano") === "1"

  const [plan, setPlan] = useState<MealPlan>(SAMPLE_MEAL_PLAN)
  const [isSamplePlan, setIsSamplePlan] = useState(true)
  const [inventory, setInventory] = useState<IngredientMemory[]>([])
  const [adaptation, setAdaptation] = useState<MenuAdaptation | null>(null)
  const [inferenceSource, setInferenceSource] = useState<InferenceSourceLabel | null>(null)
  const [didFallback, setDidFallback] = useState(false)
  const [latencyMs, setLatencyMs] = useState<number | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [nanoStatus, setNanoStatus] = useState<NanoAvailability>("unsupported")
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null)
  const { cloudConsent, preference, grantCloudConsent, updatePreference } = useRoutingPrefs()
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true)
  const [isRunning, setIsRunning] = useState(false)
  const [isInitializingNano, setIsInitializingNano] = useState(false)
  const [error, setError] = useState("")
  const [lastAdaptedKey, setLastAdaptedKey] = useState("")

  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    void Promise.all([loadMealPlan(), loadInventory(), loadAdaptation(), checkNanoAvailability()])
      .then(([savedPlan, savedInventory, savedAdaptation, availability]) => {
        if (savedPlan) {
          setPlan(savedPlan)
          setIsSamplePlan(false)
        }
        setInventory(savedInventory)
        if (
          savedAdaptation &&
          (!savedPlan || !savedAdaptation.planId || savedAdaptation.planId === savedPlan.id)
        ) {
          setAdaptation(savedAdaptation)
        }
        setNanoStatus(availability)
      })
      .catch(() => {
        // Keep defaults if storage or availability check fails.
      })

    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const isActivelyDownloading = isInitializingNano && nanoStatus === "downloading"
  const displayedNanoLabel =
    nanoStatus === "available"
      ? "available"
      : isActivelyDownloading
        ? "downloading"
        : nanoStatus === "downloadable"
          ? "not downloaded"
          : "unsupported"

  const confirmedInventory = useMemo(() => getConfirmedInventory(inventory), [inventory])
  const pendingCount = inventory.length - confirmedInventory.length
  const missingIngredients = useMemo(
    () => computeMissingIngredients(plan, confirmedInventory),
    [plan, confirmedInventory],
  )
  const routingDecision = useMemo(
    () =>
      evaluateContext({
        task: "adapt",
        isOnline,
        nanoStatus,
        cloudConsent,
        preference,
        missingCount: missingIngredients.length,
        totalRequiredCount: plan.requiredIngredients.length,
      }),
    [isOnline, nanoStatus, cloudConsent, preference, missingIngredients.length, plan.requiredIngredients.length],
  )
  const currentKey = useMemo(
    () => computeAdaptationCacheKey(plan, confirmedInventory, routingDecision.mode ?? "only_on_device"),
    [plan, confirmedInventory, routingDecision.mode],
  )
  const hasInventoryChanged = lastAdaptedKey !== "" && currentKey !== lastAdaptedKey

  async function handlePrepareNano() {
    setError("")
    setIsInitializingNano(true)
    setDownloadProgress(0)
    try {
      const status = await initializeNanoOnUserAction((percent) => {
        setDownloadProgress(percent)
      })
      setNanoStatus(status)
      if (status === "unsupported" || status === "unavailable") {
        setError(
          "Gemini Nano is unavailable on this browser/device. Use Desktop Chrome with Prompt API enabled, or enable Cloud fallback when online.",
        )
      }
    } catch {
      setError("Could not initialize the on-device Gemini Nano model.")
    } finally {
      setIsInitializingNano(false)
      setDownloadProgress(null)
    }
  }

  async function handleRequestAdaptation() {
    setError("")
    if (!mockNano && routingDecision.action === "blocked_offline") {
      setError(routingDecision.reason)
      return
    }
    if (!mockNano && routingDecision.action === "needs_cloud_consent") {
      setError("Please grant one-time Cloud AI permission above to adapt without local Gemini Nano.")
      return
    }
    if (!mockNano && !isFirebaseConfigured()) {
      setError("Firebase configuration is missing in .env.local.")
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setIsRunning(true)
    try {
      const result = await adaptMenuLocally(plan, inventory, {
        decision: routingDecision,
        isOnline,
        mockNano,
        signal: controller.signal,
      })

      if (controller.signal.aborted) return
      setAdaptation(result.adaptation)
      setInferenceSource(result.inferenceSource)
      setDidFallback(result.didFallback)
      setLatencyMs(result.latencyMs)
      setFromCache(result.fromCache)
      setLastAdaptedKey(currentKey)
      await saveAdaptation(result.adaptation)
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return
      const message =
        cause instanceof Error
          ? cause.message
          : "Menu adaptation failed. Check Nano availability or switch to Auto Hybrid."
      setError(message)
    } finally {
      if (!controller.signal.aborted) {
        setIsRunning(false)
      }
    }
  }

  async function handleAcceptAdaptation() {
    if (!adaptation) return
    const accepted: MenuAdaptation = { ...adaptation, accepted: true }
    setAdaptation(accepted)
    await saveAdaptation(accepted)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#254036] bg-[#101d17] p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-zinc-100">
              On-device Model (Gemini Nano):
            </span>
            <span
              className={`rounded-md px-2 py-0.5 text-xs font-semibold uppercase ${
                displayedNanoLabel === "available"
                  ? "bg-emerald-400/20 text-emerald-300"
                  : displayedNanoLabel === "not downloaded" || displayedNanoLabel === "downloading"
                    ? "bg-amber-400/20 text-amber-300"
                    : "bg-zinc-700/60 text-zinc-300"
              }`}
            >
              {displayedNanoLabel}
            </span>
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 text-xs font-medium text-amber-200">
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                Offline
              </span>
            )}
            {mockNano && (
              <span className="rounded-md bg-purple-400/20 px-2 py-0.5 text-xs font-semibold text-purple-200">
                SIMULATED (?mockNano=1)
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400">
            {downloadProgress !== null
              ? `Downloading on-device model… ${downloadProgress}%`
              : displayedNanoLabel === "not downloaded"
                ? "Model not downloaded yet — click 'Prepare Gemini Nano' to download, or enable Cloud fallback."
                : displayedNanoLabel === "unsupported"
                  ? "On-device Nano is unsupported or unavailable on this browser. Enable Cloud fallback when online."
                  : "Primary offline adaptation uses ONLY_ON_DEVICE on Desktop Chrome."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePrepareNano()}
            disabled={isInitializingNano}
            className="rounded-lg border border-white/15 bg-[#111713] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50"
          >
            {isInitializingNano ? "Preparing Nano…" : "Prepare Gemini Nano"}
          </button>
          <button
            type="button"
            onClick={() => void handleRequestAdaptation()}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-200 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {isRunning ? "Adapting…" : "Adapt Menu"}
          </button>
        </div>
      </div>

      <RoutingStatusBar
        decision={routingDecision}
        nanoStatus={nanoStatus}
        preference={preference}
        onPreferenceChange={updatePreference}
        onGrantCloudConsent={grantCloudConsent}
        extraNote={
          hasInventoryChanged ? (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Inventory changed — click Adapt Menu
            </span>
          ) : undefined
        }
      />

      {error && (
        <p className="rounded-lg border border-red-400/30 bg-red-950/30 p-3 text-sm text-red-200" role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-[#254036] bg-[#101d17] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-100">
              Original Meal Plan {isSamplePlan ? "(Sample for M3)" : ""}
            </h2>
            <span className="text-xs text-zinc-400">{plan.servings} servings</span>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-zinc-200">
            {plan.menu.map((dish) => (
              <li key={dish.name} className="rounded-lg bg-[#111713] p-2.5">
                <p className="font-medium">{dish.name}</p>
                <p className="text-xs text-zinc-400">{dish.description}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs font-medium text-amber-300">
            Missing ({missingIngredients.length}):{" "}
            {missingIngredients.length > 0 ? missingIngredients.join(", ") : "None"}
          </p>
        </section>

        <section className="rounded-2xl border border-[#254036] bg-[#101d17] p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-100">
              Confirmed Inventory ({confirmedInventory.length})
            </h2>
            <Link href="/scan" className="text-xs text-emerald-300 hover:underline">
              Back to Scan
            </Link>
          </div>
          {pendingCount > 0 && (
            <p className="mt-2 text-xs text-amber-300">
              {pendingCount} detected item(s) still awaiting confirmation in Scan.
            </p>
          )}
          {confirmedInventory.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-400">
              No confirmed ingredients yet. Scan or add ingredients in Market mode first.
            </p>
          ) : (
            <ul className="mt-3 flex flex-wrap gap-2">
              {confirmedInventory.map((item) => (
                <li
                  key={item.id}
                  className="rounded-md border border-emerald-400/20 bg-[#111713] px-2.5 py-1 text-xs text-zinc-200"
                >
                  {item.displayName} · {item.confirmedQuantity ?? item.estimatedCount ?? 1}{" "}
                  {item.unit ?? "pcs"}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {adaptation && (
        <section
          aria-label="Menu adaptation result"
          className="rounded-xl border border-emerald-400/25 bg-[#171e19] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-zinc-100">Menu Adaptation</h2>
              {inferenceSource && (
                <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-xs font-medium text-zinc-200">
                  {inferenceSource === "on_device" ? (
                    <Cpu className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  ) : (
                    <Cloud className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  )}
                  {inferenceSource === "on_device"
                    ? "On-device (Gemini Nano)"
                    : inferenceSource === "in_cloud"
                      ? didFallback
                        ? "Cloud (Auto-fallback · PREFER_ON_DEVICE)"
                        : "Cloud (Gemini)"
                      : "SIMULATED"}
                  {fromCache ? " · Cached" : latencyMs !== null ? ` · ${latencyMs} ms` : ""}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleAcceptAdaptation()}
                disabled={adaptation.accepted}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-300 px-3.5 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-200 disabled:bg-emerald-950/40 disabled:text-emerald-300"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {adaptation.accepted ? "Accepted & Saved" : "Accept Adaptation"}
              </button>
              {adaptation.accepted && (
                <Link
                  href="/cook"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/40 bg-emerald-950/40 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50"
                >
                  Continue to Cook →
                </Link>
              )}
            </div>
          </div>

          <p className="mt-3 text-sm text-zinc-200">{adaptation.explanation}</p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Suggested Dishes
              </h3>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-zinc-200">
                {adaptation.suggestedDishes.map((dish) => (
                  <li key={dish}>{dish}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Substitutions
              </h3>
              {adaptation.substitutions.length === 0 ? (
                <p className="mt-2 text-xs text-zinc-400">No substitutions needed.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs text-zinc-200">
                  {adaptation.substitutions.map((sub, idx) => (
                    <li key={`${sub.missingIngredient}-${idx}`} className="rounded bg-[#111713] p-2">
                      <span className="font-medium">{sub.missingIngredient}</span> →{" "}
                      <span className="text-emerald-300">{sub.replacement}</span>
                      {sub.reason && <p className="mt-0.5 text-zinc-400">{sub.reason}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}

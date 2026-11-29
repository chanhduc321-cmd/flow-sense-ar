"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import Link from "next/link"
import { ArrowRight, Cloud, Cpu, RefreshCw, Sparkles, WifiOff } from "lucide-react"
import { RoutingStatusBar, useRoutingPrefs } from "@/components/RoutingStatusBar"
import { generateInitialPlan } from "@/lib/ai-router"
import { evaluateContext } from "@/lib/context-evaluator"
import {
  checkNanoAvailability,
  isFirebaseConfigured,
  type NanoAvailability,
} from "@/lib/firebase"
import { loadMealPlan, saveMealPlan } from "@/lib/storage/indexed-db"
import type { InferenceSourceLabel, MealPlan } from "@/lib/types/meal-workflow"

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

export function PlanWorkspace() {
  const [servings, setServings] = useState("2")
  const [budget, setBudget] = useState("")
  const [prepTimeMinutes, setPrepTimeMinutes] = useState("30")
  const [preferences, setPreferences] = useState("")
  const [plan, setPlan] = useState<MealPlan | null>(null)
  const [inferenceSource, setInferenceSource] = useState<InferenceSourceLabel | null>(null)
  const [isBasicLocalDraft, setIsBasicLocalDraft] = useState(false)
  const [nanoStatus, setNanoStatus] = useState<NanoAvailability>("unsupported")
  const [latencyMs, setLatencyMs] = useState<number | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState("")
  const { cloudConsent, preference, grantCloudConsent, updatePreference } = useRoutingPrefs()
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    void Promise.all([loadMealPlan(), checkNanoAvailability()])
      .then(([saved, availability]) => {
        setNanoStatus(availability)
        if (!saved) return
        setPlan(saved)
        setServings(String(saved.servings))
        if (saved.budget) setBudget(saved.budget)
        if (saved.prepTimeMinutes) setPrepTimeMinutes(String(saved.prepTimeMinutes))
        if (saved.preferences) setPreferences(saved.preferences)
      })
      .catch(() => {
        // Continue with empty form if IndexedDB is unavailable.
      })

    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const parsedServings = Number.parseInt(servings, 10)
  const parsedPrepTime = Number.parseInt(prepTimeMinutes, 10)
  const constraintCount =
    (budget.trim() ? 1 : 0) + (preferences.trim() ? 1 : 0) + (prepTimeMinutes.trim() ? 1 : 0)

  const routingDecision = useMemo(
    () =>
      evaluateContext({
        task: "plan",
        isOnline,
        nanoStatus,
        cloudConsent,
        preference,
        constraintCount,
        servings: Number.isFinite(parsedServings) ? parsedServings : 2,
      }),
    [isOnline, nanoStatus, cloudConsent, preference, constraintCount, parsedServings],
  )

  async function runPlanGeneration(preferCloudEnrich = false) {
    const decision = preferCloudEnrich
      ? evaluateContext({
          task: "plan",
          isOnline,
          nanoStatus,
          cloudConsent: "granted",
          preference: "auto",
          constraintCount,
          servings: Number.isFinite(parsedServings) ? parsedServings : 2,
          preferCloudEnrich: true,
        })
      : routingDecision

    if (decision.action === "blocked_offline") {
      setError(decision.reason)
      return
    }
    if (decision.action === "needs_cloud_consent") {
      setError("Please grant one-time Cloud AI permission above to generate a meal plan.")
      return
    }
    if (!isFirebaseConfigured()) {
      setError("Firebase is not configured in .env.local.")
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setError("")
    setIsRunning(true)

    try {
      const result = await generateInitialPlan(
        {
          servings: Number.isFinite(parsedServings) && parsedServings > 0 ? parsedServings : 2,
          budget: budget.trim() || undefined,
          prepTimeMinutes:
            Number.isFinite(parsedPrepTime) && parsedPrepTime > 0 ? parsedPrepTime : undefined,
          preferences: preferences.trim() || undefined,
        },
        { signal: controller.signal, decision },
      )
      setPlan(result.plan)
      setInferenceSource(result.inferenceSource)
      setIsBasicLocalDraft(result.isBasicLocalDraft)
      setLatencyMs(result.latencyMs)
      await saveMealPlan(result.plan)
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate meal plan. Please try again.",
      )
    } finally {
      setIsRunning(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await runPlanGeneration(false)
  }

  return (
    <section aria-label="Meal Planning">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Plan · Cloud Meal Planning
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Define servings, budget, prep time, and preferences. Gemini Cloud generates your initial menu and shopping checklist.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[#171e19] px-3 py-1.5 text-xs text-zinc-300">
          {isOnline ? (
            <>
              <Cloud className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              Online · Cloud Ready
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Offline · Waiting for connectivity
            </>
          )}
        </div>
      </div>

      <div className="mt-4">
        <RoutingStatusBar
          decision={routingDecision}
          nanoStatus={nanoStatus}
          preference={preference}
          onPreferenceChange={updatePreference}
          onGrantCloudConsent={grantCloudConsent}
        />
      </div>

      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="mt-4 rounded-xl border border-white/10 bg-[#171e19] p-5"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-medium text-zinc-300">Servings (people)</span>
            <input
              type="number"
              min={1}
              max={20}
              value={servings}
              onChange={(event) => setServings(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-sm text-zinc-100 focus:border-emerald-300 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-300">Budget (optional)</span>
            <input
              type="text"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              placeholder="e.g. $20 or 200k VND"
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-300 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-zinc-300">Prep time (minutes)</span>
            <input
              type="number"
              min={5}
              max={240}
              value={prepTimeMinutes}
              onChange={(event) => setPrepTimeMinutes(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-sm text-zinc-100 focus:border-emerald-300 focus:outline-none"
            />
          </label>
        </div>

        <label className="mt-4 block">
          <span className="text-xs font-medium text-zinc-300">
            Food preferences & dietary notes (optional)
          </span>
          <input
            type="text"
            value={preferences}
            onChange={(event) => setPreferences(event.target.value)}
            placeholder="e.g. Quick stir-fry, high protein, lots of vegetables"
            className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-300 focus:outline-none"
          />
        </label>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isRunning || routingDecision.action === "blocked_offline"}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-300 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRunning ? (
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            {isRunning
              ? "Generating plan…"
              : routingDecision.isBasicLocalDraft
                ? "Generate Local Draft (Nano)"
                : "Generate Meal Plan"}
          </button>

          {plan && isBasicLocalDraft && isOnline && (
            <button
              type="button"
              onClick={() => void runPlanGeneration(true)}
              disabled={isRunning}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-300/40 bg-sky-950/40 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50"
            >
              <Cloud className="h-4 w-4" aria-hidden="true" />
              Enrich with Cloud
            </button>
          )}

          {plan && (
            <Link
              href="/scan"
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-300/40 bg-emerald-950/40 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-900/50"
            >
              Start Market Scan
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {plan && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#171e19] px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              {inferenceSource === "on_device" ? (
                <>
                  <Cpu className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span className="font-semibold text-emerald-200">
                    Inference source: On-device (Gemini Nano · Basic Draft)
                  </span>
                </>
              ) : (
                <>
                  <Cloud className="h-4 w-4 text-sky-300" aria-hidden="true" />
                  <span className="font-semibold text-sky-200">
                    Inference source: Cloud (Gemini · ONLY_IN_CLOUD)
                  </span>
                </>
              )}
              {latencyMs !== null && <span className="text-zinc-400">· {latencyMs} ms</span>}
            </div>
            <span className="text-zinc-400">
              Saved locally · {plan.servings} serving(s)
              {plan.prepTimeMinutes ? ` · ~${plan.prepTimeMinutes} min` : ""}
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#171e19] p-5">
              <h2 className="text-sm font-semibold text-zinc-100">
                Recommended Menu ({plan.menu.length})
              </h2>
              <ul className="mt-3 space-y-3">
                {plan.menu.map((dish) => (
                  <li
                    key={dish.name}
                    className="rounded-lg border border-white/10 bg-[#111713] p-3"
                  >
                    <p className="text-sm font-medium text-emerald-200">{dish.name}</p>
                    <p className="mt-1 text-xs text-zinc-300">{dish.description}</p>
                    {dish.ingredients.length > 0 && (
                      <p className="mt-2 text-[11px] text-zinc-400">
                        Key ingredients: {dish.ingredients.join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#171e19] p-5">
              <h2 className="text-sm font-semibold text-zinc-100">
                Shopping Checklist ({plan.requiredIngredients.length})
              </h2>
              <ul className="mt-3 space-y-2">
                {plan.requiredIngredients.map((item) => (
                  <li
                    key={item.canonicalName}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-[#111713] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-zinc-100">{item.displayName}</span>
                    <span className="text-zinc-400">
                      {item.quantity} {item.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

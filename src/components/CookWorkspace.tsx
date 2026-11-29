"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { ChefHat, Clock, Cloud, Cpu, RefreshCw, Sparkles, WifiOff } from "lucide-react"
import { RoutingStatusBar, useRoutingPrefs } from "@/components/RoutingStatusBar"
import { generateFinalCookingPlan, getConfirmedInventory } from "@/lib/ai-router"
import { evaluateContext } from "@/lib/context-evaluator"
import {
  checkNanoAvailability,
  isFirebaseConfigured,
  type NanoAvailability,
} from "@/lib/firebase"
import type { IngredientMemory } from "@/lib/inventory/inventory-store"
import {
  loadAdaptation,
  loadCookingPlan,
  loadInventory,
  loadMealPlan,
  saveCookingPlan,
} from "@/lib/storage/indexed-db"
import {
  SAMPLE_MEAL_PLAN,
  type CookingPlan,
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

export function CookWorkspace() {
  const [plan, setPlan] = useState<MealPlan>(SAMPLE_MEAL_PLAN)
  const [isSamplePlan, setIsSamplePlan] = useState(true)
  const [inventory, setInventory] = useState<IngredientMemory[]>([])
  const [adaptation, setAdaptation] = useState<MenuAdaptation | null>(null)
  const [cookingPlan, setCookingPlan] = useState<CookingPlan | null>(null)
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
    void Promise.all([
      loadMealPlan(),
      loadInventory(),
      loadAdaptation(),
      loadCookingPlan(),
      checkNanoAvailability(),
    ])
      .then(([savedPlan, savedInventory, savedAdaptation, savedCookingPlan, availability]) => {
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
        if (
          savedCookingPlan &&
          (!savedPlan || !savedCookingPlan.planId || savedCookingPlan.planId === savedPlan.id)
        ) {
          setCookingPlan(savedCookingPlan)
        }
        setNanoStatus(availability)
      })
      .catch(() => {
        // Keep defaults if IndexedDB fails.
      })

    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const confirmedInventory = useMemo(() => getConfirmedInventory(inventory), [inventory])

  const routingDecision = useMemo(
    () =>
      evaluateContext({
        task: "cook",
        isOnline,
        nanoStatus,
        cloudConsent,
        preference,
        servings: plan.servings,
      }),
    [isOnline, nanoStatus, cloudConsent, preference, plan.servings],
  )

  async function handleGenerateCookingPlan(preferCloudEnrich = false) {
    const decision = preferCloudEnrich
      ? evaluateContext({
          task: "cook",
          isOnline,
          nanoStatus,
          cloudConsent: "granted",
          preference: "auto",
          servings: plan.servings,
          preferCloudEnrich: true,
        })
      : routingDecision

    if (decision.action === "blocked_offline") {
      setError(decision.reason)
      return
    }
    if (decision.action === "needs_cloud_consent") {
      setError("Please grant one-time Cloud AI permission above to generate a cooking plan.")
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
      const result = await generateFinalCookingPlan(plan, inventory, adaptation, {
        signal: controller.signal,
        decision,
      })
      setCookingPlan(result.cookingPlan)
      setInferenceSource(result.inferenceSource)
      setIsBasicLocalDraft(result.isBasicLocalDraft)
      setLatencyMs(result.latencyMs)
      await saveCookingPlan(result.cookingPlan)
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate final cooking plan. Please try again.",
      )
    } finally {
      setIsRunning(false)
    }
  }

  return (
    <section aria-label="Final Cooking Plan">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#fff3dc] sm:text-4xl">
            Cook · Final Cooking Plan
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Synthesizes your original plan, confirmed pantry inventory, and accepted on-device adaptation into a step-by-step timeline.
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

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-[#171e19] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Original Plan
            </h2>
            <Link href="/plan" className="text-xs text-emerald-300 hover:underline">
              Edit Plan
            </Link>
          </div>
          <p className="mt-2 text-sm font-medium text-zinc-100">
            {plan.menu.map((d) => d.name).join(" · ")}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {isSamplePlan ? "Sample plan" : "Saved plan"} · {plan.servings} serving(s)
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#171e19] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Confirmed Inventory
            </h2>
            <Link href="/scan" className="text-xs text-emerald-300 hover:underline">
              Back to Scan
            </Link>
          </div>
          <p className="mt-2 text-sm font-medium text-zinc-100">
            {confirmedInventory.length} confirmed item(s)
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {confirmedInventory.length > 0
              ? confirmedInventory.map((i) => i.displayName).join(", ")
              : "No confirmed items yet."}
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#171e19] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Accepted Adaptation
            </h2>
            <Link href="/adapt" className="text-xs text-emerald-300 hover:underline">
              Review Adapt
            </Link>
          </div>
          {adaptation?.accepted ? (
            <>
              <p className="mt-2 text-sm font-medium text-emerald-200">
                Accepted ({adaptation.suggestedDishes.join(", ")})
              </p>
              <p className="mt-1 text-xs text-zinc-400">{adaptation.explanation}</p>
            </>
          ) : (
            <p className="mt-2 text-xs text-zinc-400">
              No accepted adaptation yet. Cloud will plan from your original menu and confirmed inventory.
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleGenerateCookingPlan(false)}
          disabled={isRunning || routingDecision.action === "blocked_offline"}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-300 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isRunning ? (
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          {isRunning
            ? "Building cooking plan…"
            : routingDecision.isBasicLocalDraft
              ? "Generate Local Draft (Nano)"
              : "Generate Final Cooking Plan"}
        </button>

        {cookingPlan && isBasicLocalDraft && isOnline && (
          <button
            type="button"
            onClick={() => void handleGenerateCookingPlan(true)}
            disabled={isRunning}
            className="inline-flex items-center gap-2 rounded-lg border border-sky-300/40 bg-sky-950/40 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50"
          >
            <Cloud className="h-4 w-4" aria-hidden="true" />
            Enrich with Cloud
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {cookingPlan && (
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
            <div className="flex items-center gap-2 text-zinc-300">
              <Clock className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              <span>
                {cookingPlan.servings} serving(s) · ~{cookingPlan.totalEstimatedMinutes} min total
              </span>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#171e19] p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <ChefHat className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                Final Menu & Recipes
              </h2>
              <div className="mt-3 space-y-4">
                {cookingPlan.finalMenu.map((dish) => (
                  <div
                    key={dish.name}
                    className="rounded-lg border border-white/10 bg-[#111713] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-medium text-emerald-200">{dish.name}</h3>
                      <span className="text-[11px] text-zinc-400">
                        {dish.servings} serving(s)
                      </span>
                    </div>
                    {dish.description && (
                      <p className="mt-1 text-xs text-zinc-300">{dish.description}</p>
                    )}
                    {dish.instructions.length > 0 && (
                      <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-xs text-zinc-300">
                        {dish.instructions.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#171e19] p-5">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Preparation Timeline
                </h2>
                <ol className="mt-3 space-y-2">
                  {cookingPlan.timeline.map((step) => (
                    <li
                      key={`${step.step}-${step.timeRange}`}
                      className="rounded-lg border border-white/10 bg-[#111713] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-emerald-300">{step.timeRange}</span>
                        {step.dish && <span className="text-zinc-400">{step.dish}</span>}
                      </div>
                      <p className="mt-1 text-zinc-200">{step.action}</p>
                    </li>
                  ))}
                </ol>
              </div>

              {cookingPlan.taskDependencies.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#171e19] p-5">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Task Dependencies
                  </h2>
                  <ul className="mt-3 space-y-2 text-xs">
                    {cookingPlan.taskDependencies.map((dep) => (
                      <li
                        key={dep.task}
                        className="rounded-lg border border-white/10 bg-[#111713] px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-zinc-100">{dep.task}</span>
                          <span className="text-zinc-400">{dep.durationMinutes} min</span>
                        </div>
                        <p className="mt-1 text-zinc-400">
                          {dep.dependsOn.length > 0
                            ? `After: ${dep.dependsOn.join(", ")}`
                            : "Can start immediately"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {cookingPlan.additionalIngredients.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-[#171e19] p-5">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Additional Ingredients Needed
                  </h2>
                  <ul className="mt-3 space-y-2 text-xs">
                    {cookingPlan.additionalIngredients.map((item) => (
                      <li
                        key={item.name}
                        className="rounded-lg border border-white/10 bg-[#111713] px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-amber-200">{item.name}</span>
                          <span className="text-zinc-300">
                            {item.quantity} {item.unit}
                          </span>
                        </div>
                        {item.reason && <p className="mt-1 text-zinc-400">{item.reason}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {cookingPlan.notes && (
            <p className="rounded-xl border border-white/10 bg-[#171e19] px-4 py-3 text-xs text-zinc-300">
              {cookingPlan.notes}
            </p>
          )}
        </div>
      )}
    </section>
  )
}

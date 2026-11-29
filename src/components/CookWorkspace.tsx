"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Cloud,
  Cpu,
  Hash,
  History,
  Loader2,
  Sparkles,
  Trophy,
} from "lucide-react"
import { CongratulationModal, SessionHistoryModal } from "@/components/CookSessionModals"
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
  loadTelemetry,
  loadUserProfile,
  resetActiveSession,
  saveCookingPlan,
} from "@/lib/storage/indexed-db"
import {
  SAMPLE_MEAL_PLAN,
  type CookingPlan,
  type InferenceSourceLabel,
  type MealPlan,
  type MenuAdaptation,
  type TelemetryStats,
  type UserProfile,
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
  const router = useRouter()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [plan, setPlan] = useState<MealPlan>(SAMPLE_MEAL_PLAN)
  const [isSamplePlan, setIsSamplePlan] = useState(true)
  const [inventory, setInventory] = useState<IngredientMemory[]>([])
  const [adaptation, setAdaptation] = useState<MenuAdaptation | null>(null)
  const [cookingPlan, setCookingPlan] = useState<CookingPlan | null>(null)
  const [telemetry, setTelemetry] = useState<TelemetryStats | null>(null)
  const [inferenceSource, setInferenceSource] = useState<InferenceSourceLabel | null>(null)
  const [isBasicLocalDraft, setIsBasicLocalDraft] = useState(false)
  const [nanoStatus, setNanoStatus] = useState<NanoAvailability>("unsupported")
  const [latencyMs, setLatencyMs] = useState<number | null>(null)
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState("")

  const [activeTab, setActiveTab] = useState<"process" | "details">("process")
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set())
  const [historyOpen, setHistoryOpen] = useState(false)
  const [congratsOpen, setCongratsOpen] = useState(false)

  const { cloudConsent, preference, grantCloudConsent, updatePreference } = useRoutingPrefs()
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    void Promise.all([
      loadMealPlan(),
      loadInventory(),
      loadAdaptation(),
      loadCookingPlan(),
      loadUserProfile(),
      loadTelemetry(),
      checkNanoAvailability(),
    ])
      .then(
        ([
          savedPlan,
          savedInventory,
          savedAdaptation,
          savedCookingPlan,
          savedProfile,
          savedTelemetry,
          availability,
        ]) => {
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
          if (savedProfile) setProfile(savedProfile)
          if (savedTelemetry) setTelemetry(savedTelemetry)
          setNanoStatus(availability)
        },
      )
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

  const isLocalRoute =
    routingDecision.mode === "only_on_device" || routingDecision.mode === "prefer_on_device"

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
      setDoneSteps(new Set())
      setActiveTab("process")
      await saveCookingPlan(result.cookingPlan)
      const latestTelemetry = await loadTelemetry().catch(() => null)
      if (latestTelemetry) setTelemetry(latestTelemetry)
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

  function toggleStep(stepNumber: number) {
    setDoneSteps((prev) => {
      const next = new Set(prev)
      if (next.has(stepNumber)) next.delete(stepNumber)
      else next.add(stepNumber)
      return next
    })
  }

  async function handleOpenHistory() {
    const latest = await loadTelemetry().catch(() => null)
    if (latest) setTelemetry(latest)
    setCongratsOpen(false)
    setHistoryOpen(true)
  }

  async function handleFinishSession() {
    const latest = await loadTelemetry().catch(() => null)
    if (latest) setTelemetry(latest)
    setCongratsOpen(true)
  }

  async function handleStartNewPlan() {
    await resetActiveSession()
    setCongratsOpen(false)
    router.push("/plan")
  }

  const totalSteps = cookingPlan?.timeline.length ?? 0
  const completedCount = doneSteps.size
  const processPct = totalSteps > 0 ? Math.min(100, Math.round((completedCount / totalSteps) * 100)) : 0

  return (
    <section aria-label="Cook Execution" className="mx-auto max-w-4xl space-y-5">
      {/* Compact Header + Action Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#fff3dc] sm:text-4xl">
            Let&apos;s cook.
          </h1>
          {/* Compact Session Summary Strip (replaces 3 verbose boxes) */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
            <Link
              href="/plan"
              className="inline-flex items-center gap-1 rounded-full border border-[#315442] bg-[#142a20] px-2.5 py-1 font-mono font-bold text-[#78f5b8] hover:bg-[#1c382b]"
            >
              <Hash className="h-3 w-3" aria-hidden="true" />
              {plan.id}
            </Link>
            <Link
              href="/scan"
              className="rounded-full border border-[#254036] bg-[#101d17] px-2.5 py-1 font-semibold text-[#effaf5] hover:border-[#315442]"
            >
              {confirmedInventory.length} confirmed item(s)
            </Link>
            <Link
              href="/adapt"
              className="rounded-full border border-[#254036] bg-[#101d17] px-2.5 py-1 font-semibold text-[#a1b6ab] hover:text-[#effaf5]"
            >
              {adaptation?.accepted ? "Adapted ✓" : "Original plan"}
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleOpenHistory()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#254036] bg-[#101d17] px-3.5 py-2.5 text-xs font-bold text-[#effaf5] hover:border-[#315442] hover:bg-[#162920]"
          >
            <History className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
            History
          </button>

          <button
            type="button"
            onClick={() => void handleGenerateCookingPlan(false)}
            disabled={isRunning || routingDecision.action === "blocked_offline"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-4 py-2.5 text-xs font-extrabold text-[#092818] transition hover:bg-[#a1ffca] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            {isRunning
              ? "Building steps…"
              : cookingPlan
                ? "Regenerate"
                : routingDecision.isBasicLocalDraft
                  ? "Create Local Draft"
                  : "Generate Cooking Plan"}
          </button>

          {cookingPlan && isBasicLocalDraft && isOnline && (
            <button
              type="button"
              onClick={() => void handleGenerateCookingPlan(true)}
              disabled={isRunning}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300/40 bg-sky-950/40 px-3.5 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50"
            >
              <Cloud className="h-4 w-4" aria-hidden="true" />
              Enrich with Cloud
            </button>
          )}
        </div>
      </div>

      <RoutingStatusBar
        decision={routingDecision}
        nanoStatus={nanoStatus}
        preference={preference}
        onPreferenceChange={updatePreference}
        onGrantCloudConsent={grantCloudConsent}
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {/* Animated Thinking Card while generating */}
      {isRunning && (
        <section
          aria-live="polite"
          className="rounded-2xl border border-[#315442] bg-[#101d17] p-6"
        >
          <div className="flex items-center gap-3.5">
            <span className="relative inline-grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[#78f5b8]/40 bg-[#142a20] text-[#78f5b8]">
              <span className="absolute inset-0 animate-ping rounded-2xl bg-[#78f5b8]/20" />
              {isLocalRoute ? (
                <Cpu className="relative h-5 w-5" aria-hidden="true" />
              ) : (
                <Cloud className="relative h-5 w-5 text-sky-300" aria-hidden="true" />
              )}
            </span>
            <div>
              <p className="text-sm font-bold text-[#effaf5]">
                {isLocalRoute
                  ? "Gemini Nano is drafting local cooking steps…"
                  : "Gemini Cloud is sequencing your cooking timeline…"}
              </p>
              <p className="mt-0.5 text-xs text-[#a1b6ab]">
                Combining plan, {confirmedInventory.length} confirmed item(s)
                {adaptation?.accepted ? ", and your accepted adaptation" : ""}
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-2.5">
            <div className="h-12 animate-pulse rounded-xl bg-[#0c1712]" />
            <div className="h-12 animate-pulse rounded-xl bg-[#0c1712]" />
            <div className="h-12 animate-pulse rounded-xl bg-[#0c1712]" />
          </div>
        </section>
      )}

      {/* Empty prompt card before generating */}
      {!cookingPlan && !isRunning && (
        <div className="rounded-2xl border border-dashed border-[#254036] bg-[#101d17]/60 p-8 text-center">
          <ChefHat className="mx-auto h-9 w-9 text-[#78f5b8]/75" aria-hidden="true" />
          <p className="mt-3 text-base font-bold text-[#effaf5]">Ready to build your cooking steps</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#a1b6ab]">
            Tap <strong>Generate Cooking Plan</strong> above to turn your confirmed ingredients into
            an interactive step-by-step checklist.
          </p>
        </div>
      )}

      {/* Clean Interactive Process View */}
      {cookingPlan && !isRunning && (
        <div className="space-y-4">
          {/* Progress Bar + Tab Switcher */}
          <div className="rounded-2xl border border-[#254036] bg-[#101d17] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                {inferenceSource === "on_device" ? (
                  <Cpu className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
                ) : (
                  <Cloud className="h-4 w-4 text-sky-300" aria-hidden="true" />
                )}
                <span className="font-bold text-[#effaf5]">
                  {cookingPlan.finalMenu.map((d) => d.name).join(" · ")}
                </span>
                <span className="tabular-nums text-[#a1b6ab]">
                  · ~{cookingPlan.totalEstimatedMinutes} min
                  {latencyMs !== null ? ` · ${latencyMs} ms` : ""}
                </span>
              </div>

              <div
                role="tablist"
                aria-label="Cooking view"
                className="inline-flex rounded-xl border border-[#254036] bg-[#0c1712] p-0.5 text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "process"}
                  onClick={() => setActiveTab("process")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    activeTab === "process"
                      ? "bg-[#142a20] text-[#78f5b8]"
                      : "text-[#a1b6ab] hover:text-[#effaf5]"
                  }`}
                >
                  Process ({completedCount}/{totalSteps})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "details"}
                  onClick={() => setActiveTab("details")}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    activeTab === "details"
                      ? "bg-[#142a20] text-[#78f5b8]"
                      : "text-[#a1b6ab] hover:text-[#effaf5]"
                  }`}
                >
                  Recipes &amp; Details
                </button>
              </div>
            </div>

            <div className="mt-3">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#0c1712]">
                <div
                  className="h-full rounded-full bg-[#78f5b8] transition-[width] duration-300"
                  style={{ width: `${processPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Tab 1: Interactive Step-by-Step Process */}
          {activeTab === "process" && (
            <div className="space-y-3">
              <ol className="space-y-2.5">
                {cookingPlan.timeline.map((step) => {
                  const isDone = doneSteps.has(step.step)
                  return (
                    <li key={`${step.step}-${step.timeRange}`}>
                      <button
                        type="button"
                        onClick={() => toggleStep(step.step)}
                        aria-pressed={isDone}
                        className={`flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                          isDone
                            ? "border-[#315442] bg-[#142a20]/50 opacity-75"
                            : "border-[#254036] bg-[#101d17] hover:border-[#315442]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 inline-grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-extrabold transition ${
                            isDone
                              ? "bg-[#78f5b8] text-[#092818]"
                              : "bg-[#1d382a] text-[#78f5b8]"
                          }`}
                        >
                          {isDone ? <Check className="h-4 w-4" aria-hidden="true" /> : step.step}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-semibold ${
                              isDone ? "text-[#a1b6ab] line-through" : "text-[#effaf5]"
                            }`}
                          >
                            {step.action}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#a1b6ab]">
                            <span className="inline-flex items-center gap-1 font-medium text-[#baf5d2]">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {step.timeRange}
                            </span>
                            {step.dish && (
                              <span className="rounded-md bg-[#0c1712] px-2 py-0.5 text-[#a1b6ab]">
                                {step.dish}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ol>

              {/* Finish & QC Trigger */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#315442] bg-[#142a20]/60 p-4">
                <p className="text-xs text-[#caddd1]">
                  {completedCount === totalSteps && totalSteps > 0
                    ? "All steps checked! Ready to close out this session."
                    : `Tap steps as you cook (${completedCount}/${totalSteps} done), then finish when ready.`}
                </p>
                <button
                  type="button"
                  onClick={() => void handleFinishSession()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-5 py-2.5 text-sm font-extrabold text-[#092818] hover:bg-[#a1ffca]"
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                  Finish Cooking
                </button>
              </div>
            </div>
          )}

          {/* Tab 2: Recipes, Additional Ingredients & Dependencies */}
          {activeTab === "details" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#254036] bg-[#101d17] p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#effaf5]">
                  <ChefHat className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
                  Recipes ({cookingPlan.finalMenu.length})
                </h2>
                <div className="mt-3 space-y-3">
                  {cookingPlan.finalMenu.map((dish) => (
                    <div
                      key={dish.name}
                      className="rounded-xl border border-[#254036] bg-[#0c1712] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#78f5b8]">{dish.name}</h3>
                        <span className="text-[11px] text-[#a1b6ab]">{dish.servings} servings</span>
                      </div>
                      {dish.description && (
                        <p className="mt-1 text-xs text-[#caddd1]">{dish.description}</p>
                      )}
                      {dish.instructions.length > 0 && (
                        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-[#a1b6ab]">
                          {dish.instructions.map((step, i) => (
                            <li key={`${dish.name}-${i}`}>{step}</li>
                          ))}
                        </ol>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                {cookingPlan.additionalIngredients.length > 0 && (
                  <div className="rounded-2xl border border-[#254036] bg-[#101d17] p-5">
                    <h2 className="text-sm font-bold text-amber-200">
                      Pantry Staples / Additional Items
                    </h2>
                    <ul className="mt-3 space-y-2 text-xs">
                      {cookingPlan.additionalIngredients.map((item) => (
                        <li
                          key={item.name}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#0c1712] px-3 py-2"
                        >
                          <span className="font-semibold text-[#effaf5]">{item.name}</span>
                          <span className="tabular-nums text-[#a1b6ab]">
                            {item.quantity} {item.unit}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {cookingPlan.taskDependencies.length > 0 && (
                  <div className="rounded-2xl border border-[#254036] bg-[#101d17] p-5">
                    <h2 className="text-sm font-bold text-[#effaf5]">Task Dependencies</h2>
                    <ul className="mt-3 space-y-2 text-xs">
                      {cookingPlan.taskDependencies.map((dep) => (
                        <li
                          key={dep.task}
                          className="rounded-lg bg-[#0c1712] px-3 py-2 text-[#caddd1]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#effaf5]">{dep.task}</span>
                            <span className="tabular-nums text-[#78f5b8]">
                              {dep.durationMinutes} min
                            </span>
                          </div>
                          {dep.dependsOn.length > 0 && (
                            <p className="mt-0.5 text-[11px] text-[#a1b6ab]">
                              After: {dep.dependsOn.join(", ")}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {cookingPlan.notes && (
                  <div className="rounded-2xl border border-[#254036] bg-[#101d17] p-4 text-xs text-[#caddd1]">
                    <span className="inline-flex items-center gap-1 font-bold text-[#78f5b8]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Chef&apos;s Note:
                    </span>{" "}
                    {cookingPlan.notes}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <SessionHistoryModal
        open={historyOpen}
        plan={plan}
        isSamplePlan={isSamplePlan}
        confirmedInventory={confirmedInventory}
        adaptation={adaptation}
        cookingPlan={cookingPlan}
        cookSource={inferenceSource}
        telemetry={telemetry}
        onClose={() => setHistoryOpen(false)}
      />

      {cookingPlan && (
        <CongratulationModal
          open={congratsOpen}
          profile={profile}
          plan={plan}
          cookingPlan={cookingPlan}
          completedSteps={completedCount}
          telemetry={telemetry}
          onClose={() => setCongratsOpen(false)}
          onOpenHistory={() => void handleOpenHistory()}
          onStartNewPlan={() => void handleStartNewPlan()}
        />
      )}
    </section>
  )
}

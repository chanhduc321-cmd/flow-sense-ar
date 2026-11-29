"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import Link from "next/link"
import {
  ArrowRight,
  ChefHat,
  Cloud,
  Cpu,
  Hash,
  House,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Sparkles,
  User,
  Wrench,
} from "lucide-react"
import { ProfileOnboardingModal } from "@/components/ProfileOnboardingModal"
import { RoutingStatusBar, useRoutingPrefs } from "@/components/RoutingStatusBar"
import { generateInitialPlan } from "@/lib/ai-router"
import { evaluateContext } from "@/lib/context-evaluator"
import {
  checkNanoAvailability,
  isFirebaseConfigured,
  type NanoAvailability,
} from "@/lib/firebase"
import {
  loadMealPlan,
  loadUserProfile,
  resetActiveSession,
  saveMealPlan,
} from "@/lib/storage/indexed-db"
import type { InferenceSourceLabel, MealPlan, UserProfile } from "@/lib/types/meal-workflow"

const PLAN_TYPES = [
  { id: "meal", label: "Meal Plan", description: "Menu, quantities & shopping list", Icon: ChefHat, enabled: true },
  { id: "retail", label: "Retail Audit", description: "Coming soon", Icon: PackageCheck, enabled: false },
  { id: "field", label: "Field QA", description: "Coming soon", Icon: Wrench, enabled: false },
  { id: "home", label: "Home Inventory", description: "Coming soon", Icon: House, enabled: false },
] as const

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
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const [servings, setServings] = useState(2)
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
  const resultRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    void Promise.all([loadMealPlan(), loadUserProfile(), checkNanoAvailability()])
      .then(([saved, savedProfile, availability]) => {
        setNanoStatus(availability)
        if (savedProfile) setProfile(savedProfile)
        if (saved) {
          setPlan(saved)
          setServings(saved.servings)
          if (saved.budget) setBudget(saved.budget)
          if (saved.prepTimeMinutes) setPrepTimeMinutes(String(saved.prepTimeMinutes))
          if (saved.preferences) setPreferences(saved.preferences)
          return
        }
        if (savedProfile) {
          setServings(savedProfile.defaultServings)
          if (savedProfile.defaultBudget) setBudget(savedProfile.defaultBudget)
          if (savedProfile.dietaryPreferences) setPreferences(savedProfile.dietaryPreferences)
        }
      })
      .catch(() => {
        // Continue with defaults if IndexedDB is unavailable.
      })

    return () => {
      abortRef.current?.abort()
    }
  }, [])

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
        servings,
      }),
    [isOnline, nanoStatus, cloudConsent, preference, constraintCount, servings],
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
          servings,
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
          servings,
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
      requestAnimationFrame(() => {
        resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
      setError(
        err instanceof Error ? err.message : "Could not generate meal plan. Please try again.",
      )
    } finally {
      setIsRunning(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await runPlanGeneration(false)
  }

  async function handleStartNewPlan() {
    await resetActiveSession()
    setPlan(null)
    setInferenceSource(null)
    setIsBasicLocalDraft(false)
    setLatencyMs(null)
  }

  return (
    <section aria-label="Create a plan" className="mx-auto max-w-4xl space-y-6">
      {/* Greeting & Page Intro matching demo */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          {profile?.displayName && (
            <p className="text-sm font-bold text-[#78f5b8]">Hi, {profile.displayName}.</p>
          )}
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-[#fff3dc] sm:text-5xl">
            Ready to make a plan?
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#a1b6ab] sm:text-base">
            Choose your workflow type and basic details. FlowSense builds a structured plan and
            checklist ready for the AR scanner.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setProfileModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#254036] bg-[#101d17] px-3.5 py-2 text-xs font-semibold text-[#effaf5] hover:border-[#315442] hover:bg-[#162920]"
        >
          <User className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
          {profile ? "Edit profile" : "Set profile"}
        </button>
      </div>

      {/* Active Plan Resume Strip (shown when user returns with an existing Plan ID) */}
      {plan && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#315442] bg-[#142a20]/70 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#78f5b8]/15 px-2 py-0.5 font-mono font-bold text-[#78f5b8]">
              <Hash className="h-3 w-3" aria-hidden="true" />
              {plan.id}
            </span>
            <span className="text-[#effaf5]">
              Active plan · {plan.menu.map((d) => d.name).join(" · ")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/scan"
              className="inline-flex items-center gap-1 rounded-lg bg-[#78f5b8] px-3 py-1.5 font-bold text-[#092818] hover:bg-[#a1ffca]"
            >
              Continue Scan
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => void handleStartNewPlan()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#254036] px-2.5 py-1.5 font-semibold text-[#a1b6ab] hover:bg-[#101d17] hover:text-[#effaf5]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              New Plan
            </button>
          </div>
        </div>
      )}

      <RoutingStatusBar
        decision={routingDecision}
        nanoStatus={nanoStatus}
        preference={preference}
        onPreferenceChange={updatePreference}
        onGrantCloudConsent={grantCloudConsent}
      />

      {/* Plan Form */}
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-5 rounded-2xl border border-[#254036] bg-[#101d17] p-5 sm:p-7"
      >
        {/* Plan Type selector */}
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#a1b6ab]">
            Plan Type
          </span>
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-4">
            {PLAN_TYPES.map(({ id, label, description, Icon, enabled }) => (
              <button
                key={id}
                type="button"
                disabled={!enabled}
                aria-pressed={enabled}
                className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                  enabled
                    ? "border-[#78f5b8]/60 bg-[#142a20] text-[#effaf5]"
                    : "cursor-not-allowed border-[#254036] bg-[#0c1712]/60 text-[#6e877a] opacity-65"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <Icon
                    className={`h-4 w-4 ${enabled ? "text-[#78f5b8]" : "text-[#6e877a]"}`}
                    aria-hidden="true"
                  />
                  {!enabled && (
                    <span className="rounded-full border border-[#254036] bg-[#101d17] px-2 py-0.5 text-[10px] font-semibold">
                      Soon
                    </span>
                  )}
                </div>
                <span className="mt-2 text-xs font-bold">{label}</span>
                <span className="mt-0.5 text-[11px] text-[#a1b6ab]">{description}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Basic Details + Stepper */}
        <div className="grid gap-4 border-t border-[#254036] pt-5 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-[#254036] bg-[#0c1712] px-3.5 py-2.5">
            <span className="text-xs font-bold text-[#effaf5]">Servings</span>
            <div className="inline-flex items-center rounded-lg border border-[#315442] bg-[#101d17]">
              <button
                type="button"
                aria-label="Decrease servings"
                disabled={servings <= 1}
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                className="h-9 w-9 text-base font-bold text-[#effaf5] hover:bg-[#1a3327] disabled:opacity-40"
              >
                −
              </button>
              <span className="tabular-nums w-8 text-center text-sm font-bold text-[#effaf5]">
                {servings}
              </span>
              <button
                type="button"
                aria-label="Increase servings"
                disabled={servings >= 12}
                onClick={() => setServings((s) => Math.min(12, s + 1))}
                className="h-9 w-9 text-base font-bold text-[#effaf5] hover:bg-[#1a3327] disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-bold text-[#effaf5]">Prep time (min)</span>
            <input
              type="number"
              min={5}
              max={240}
              value={prepTimeMinutes}
              onChange={(event) => setPrepTimeMinutes(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#254036] bg-[#0c1712] px-3.5 py-2.5 text-sm text-[#effaf5] focus:border-[#78f5b8] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="flex items-baseline justify-between text-xs font-bold text-[#effaf5]">
              Budget
              <small className="font-normal text-[#a1b6ab]">Optional</small>
            </span>
            <input
              type="text"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              placeholder="e.g. $15, 200k VND"
              className="mt-1.5 w-full rounded-xl border border-[#254036] bg-[#0c1712] px-3.5 py-2.5 text-sm text-[#effaf5] placeholder:text-[#6e877a] focus:border-[#78f5b8] focus:outline-none"
            />
          </label>
        </div>

        <label className="block">
          <span className="flex items-baseline justify-between text-xs font-bold text-[#effaf5]">
            Description / Preferences
            <small className="font-normal text-[#a1b6ab]">Optional</small>
          </span>
          <textarea
            rows={2}
            value={preferences}
            onChange={(event) => setPreferences(event.target.value)}
            placeholder="e.g. Quick weeknight dinner, high protein, kid-friendly, no spicy food…"
            className="mt-1.5 w-full rounded-xl border border-[#254036] bg-[#0c1712] px-3.5 py-2.5 text-sm text-[#effaf5] placeholder:text-[#6e877a] focus:border-[#78f5b8] focus:outline-none"
          />
        </label>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isRunning || routingDecision.action === "blocked_offline"}
            className="inline-flex items-center gap-2 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-5 py-3 text-sm font-extrabold text-[#092818] transition hover:bg-[#a1ffca] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isRunning ? (
              <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            {isRunning
              ? "Creating plan…"
              : routingDecision.isBasicLocalDraft
                ? "Create Local Draft (Nano)"
                : "Create Plan"}
          </button>

          {plan && isBasicLocalDraft && isOnline && (
            <button
              type="button"
              onClick={() => void runPlanGeneration(true)}
              disabled={isRunning}
              className="inline-flex items-center gap-2 rounded-xl border border-sky-300/40 bg-sky-950/40 px-4 py-3 text-sm font-bold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50"
            >
              <Cloud className="h-4 w-4" aria-hidden="true" />
              Enrich with Cloud
            </button>
          )}
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {/* Review Plan Card matching demo Review screen */}
      {plan && (
        <div ref={resultRef} className="scroll-mt-20 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#254036] bg-[#101d17] px-4 py-3 text-xs">
            <div className="flex items-center gap-2">
              {inferenceSource === "on_device" ? (
                <>
                  <Cpu className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
                  <span className="font-bold text-[#78f5b8]">
                    On-device (Gemini Nano · Basic Draft)
                  </span>
                </>
              ) : (
                <>
                  <Cloud className="h-4 w-4 text-sky-300" aria-hidden="true" />
                  <span className="font-bold text-sky-200">
                    Cloud (Gemini · ONLY_IN_CLOUD)
                  </span>
                </>
              )}
              {latencyMs !== null && <span className="tabular-nums text-[#a1b6ab]">· {latencyMs} ms</span>}
            </div>
            <span className="tabular-nums text-[#a1b6ab]">
              <strong className="font-mono text-[#78f5b8]">#{plan.id}</strong> · Dinner for{" "}
              {plan.servings}
              {plan.prepTimeMinutes ? ` · ~${plan.prepTimeMinutes} min` : ""}
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#254036] bg-[#101d17] p-5">
              <span className="inline-flex rounded-full border border-[#315442] bg-[#142a20] px-3 py-1 text-xs font-bold text-[#baf5d2]">
                Dinner for {plan.servings}
              </span>
              <h2 className="mt-3 text-lg font-extrabold text-[#effaf5]">
                Recommended Menu ({plan.menu.length})
              </h2>
              <ul className="mt-3 space-y-3">
                {plan.menu.map((dish) => (
                  <li
                    key={dish.name}
                    className="rounded-xl border border-[#254036] bg-[#0c1712] p-3.5"
                  >
                    <p className="text-sm font-bold text-[#78f5b8]">{dish.name}</p>
                    <p className="mt-1 text-xs text-[#caddd1]">{dish.description}</p>
                    {dish.ingredients.length > 0 && (
                      <p className="mt-2 text-[11px] text-[#a1b6ab]">
                        Key ingredients: {dish.ingredients.join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[#254036] bg-[#101d17] p-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#effaf5]">
                  Shopping list ({plan.requiredIngredients.length})
                </h2>
                <ul className="mt-3 divide-y divide-[#254036]">
                  {plan.requiredIngredients.map((item) => (
                    <li
                      key={item.canonicalName}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="text-[#effaf5]">{item.displayName}</span>
                      <strong className="tabular-nums text-xs font-bold text-[#baf5d2]">
                        {item.quantity} {item.unit}
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href="/scan"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-5 py-3 text-sm font-extrabold text-[#092818] hover:bg-[#a1ffca]"
              >
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                Start scanning
              </Link>
            </div>
          </div>
        </div>
      )}

      <ProfileOnboardingModal
        open={profileModalOpen}
        initialProfile={profile}
        onClose={() => setProfileModalOpen(false)}
        onComplete={(updated) => {
          setProfile(updated)
          if (!plan) {
            setServings(updated.defaultServings)
            if (updated.defaultBudget) setBudget(updated.defaultBudget)
            if (updated.dietaryPreferences) setPreferences(updated.dietaryPreferences)
          }
          setProfileModalOpen(false)
        }}
      />
    </section>
  )
}

"use client"

import { useEffect } from "react"
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Cloud,
  Cpu,
  Hash,
  History,
  Layers3,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from "lucide-react"
import type { IngredientMemory } from "@/lib/inventory/inventory-store"
import type {
  CookingPlan,
  InferenceSourceLabel,
  MealPlan,
  MenuAdaptation,
  TelemetryStats,
  UserProfile,
} from "@/lib/types/meal-workflow"

type CongratulationModalProps = {
  open: boolean
  profile: UserProfile | null
  plan: MealPlan
  cookingPlan: CookingPlan
  completedSteps: number
  telemetry: TelemetryStats | null
  onClose: () => void
  onOpenHistory: () => void
  onStartNewPlan: () => void
}

export function CongratulationModal({
  open,
  profile,
  plan,
  cookingPlan,
  completedSteps,
  telemetry,
  onClose,
  onOpenHistory,
  onStartNewPlan,
}: CongratulationModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const totalSteps = cookingPlan.timeline.length

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="congrats-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060d09]/85 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#315442] bg-[#101d17] p-6 text-center shadow-2xl">
        <div className="mx-auto inline-grid h-14 w-14 place-items-center rounded-2xl border border-[#78f5b8]/40 bg-[#142a20] text-[#78f5b8] shadow-[0_0_24px_rgba(120,245,184,0.2)]">
          <Trophy className="h-7 w-7" aria-hidden="true" />
        </div>

        <h2 id="congrats-title" className="mt-4 text-2xl font-extrabold text-[#fff3dc]">
          Congratulations{profile?.displayName ? `, ${profile.displayName}` : ""}!
        </h2>
        <p className="mt-1.5 text-sm text-[#a1b6ab]">
          You completed your FlowSense AR closed-loop session from Plan to Plate.
        </p>

        {/* QC Session Summary */}
        <dl className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border border-[#254036] bg-[#0c1712] p-3.5 text-left text-xs">
          <div>
            <dt className="text-[#a1b6ab]">Active Plan</dt>
            <dd className="mt-0.5 font-mono font-bold text-[#78f5b8]">#{plan.id}</dd>
          </div>
          <div>
            <dt className="text-[#a1b6ab]">Steps Completed</dt>
            <dd className="tabular-nums mt-0.5 font-bold text-[#effaf5]">
              {completedSteps} / {totalSteps} steps
            </dd>
          </div>
          <div>
            <dt className="text-[#a1b6ab]">Dishes Prepared</dt>
            <dd className="mt-0.5 truncate font-bold text-[#effaf5]">
              {cookingPlan.finalMenu.map((d) => d.name).join(", ")}
            </dd>
          </div>
          <div>
            <dt className="text-[#a1b6ab]">Hybrid AI Calls</dt>
            <dd className="tabular-nums mt-0.5 font-bold text-[#effaf5]">
              {telemetry
                ? `${telemetry.onDeviceCount} Nano · ${telemetry.cloudCount} Cloud`
                : "Recorded locally"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#315442] bg-[#142a20] px-4 py-2.5 text-xs font-bold text-[#effaf5] hover:bg-[#1c382b]"
          >
            <History className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
            View History
          </button>
          <button
            type="button"
            onClick={onStartNewPlan}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-4 py-2.5 text-xs font-extrabold text-[#092818] hover:bg-[#a1ffca]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Start New Plan
          </button>
        </div>
      </div>
    </div>
  )
}

type SessionHistoryModalProps = {
  open: boolean
  plan: MealPlan
  isSamplePlan: boolean
  confirmedInventory: readonly IngredientMemory[]
  adaptation: MenuAdaptation | null
  cookingPlan: CookingPlan | null
  cookSource: InferenceSourceLabel | null
  telemetry: TelemetryStats | null
  onClose: () => void
}

export function SessionHistoryModal({
  open,
  plan,
  isSamplePlan,
  confirmedInventory,
  adaptation,
  cookingPlan,
  cookSource,
  telemetry,
  onClose,
}: SessionHistoryModalProps) {
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const visionCount = confirmedInventory.filter((i) => i.source === "vision").length
  const manualCount = confirmedInventory.length - visionCount

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060d09]/85 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#315442] bg-[#101d17] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-grid h-9 w-9 place-items-center rounded-xl border border-[#305440] bg-[#142b20] text-[#78f5b8]">
              <History className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="history-title" className="text-base font-extrabold text-[#fff3dc]">
                Session History &amp; AI Audit Trail
              </h2>
              <p className="text-xs text-[#a1b6ab]">
                Plan → Sense → Adapt → Execute ·{" "}
                <span className="font-mono text-[#78f5b8]">#{plan.id}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close history"
            className="rounded-lg p-1.5 text-[#a1b6ab] hover:bg-[#1a2f25] hover:text-[#effaf5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mt-5 space-y-3 text-xs">
          <li className="rounded-xl border border-[#254036] bg-[#0c1712] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#78f5b8]">
                <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                01 · Plan
              </span>
              <span className="text-[11px] text-[#a1b6ab]">
                {isSamplePlan ? "Sample fixture" : "Saved Plan"} · {plan.servings} servings
              </span>
            </div>
            <p className="mt-1.5 font-semibold text-[#effaf5]">
              {plan.menu.map((d) => d.name).join(" · ")}
            </p>
            <p className="mt-0.5 text-[#a1b6ab]">
              {plan.requiredIngredients.length} required ingredients generated
            </p>
          </li>

          <li className="rounded-xl border border-[#254036] bg-[#0c1712] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#78f5b8]">
                <Layers3 className="h-3.5 w-3.5" aria-hidden="true" />
                02 · Sense (AR Vision &amp; Inventory)
              </span>
              <span className="tabular-nums text-[11px] text-[#a1b6ab]">
                {confirmedInventory.length} confirmed
              </span>
            </div>
            <p className="mt-1.5 text-[#effaf5]">
              {confirmedInventory.length > 0
                ? confirmedInventory.map((i) => i.displayName).join(", ")
                : "No ingredients confirmed yet"}
            </p>
            {confirmedInventory.length > 0 && (
              <p className="mt-0.5 text-[#a1b6ab]">
                {visionCount} via AR/Focus Vision · {manualCount} via 1-tap/manual
              </p>
            )}
          </li>

          <li className="rounded-xl border border-[#254036] bg-[#0c1712] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#78f5b8]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                03 · Adapt (Hybrid Nano / Cloud)
              </span>
              <span className="text-[11px] text-[#a1b6ab]">
                {adaptation?.accepted ? "Accepted ✓" : adaptation ? "Generated" : "Skipped"}
              </span>
            </div>
            <p className="mt-1.5 text-[#effaf5]">
              {adaptation?.accepted
                ? adaptation.suggestedDishes.join(" · ")
                : "Proceeded directly with original plan & confirmed inventory."}
            </p>
          </li>

          <li className="rounded-xl border border-[#254036] bg-[#0c1712] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#78f5b8]">
                <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
                04 · Execute (Cook Plan)
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#a1b6ab]">
                {cookSource === "on_device" ? (
                  <>
                    <Cpu className="h-3 w-3 text-[#78f5b8]" /> On-device Nano
                  </>
                ) : cookingPlan ? (
                  <>
                    <Cloud className="h-3 w-3 text-sky-300" /> Gemini Cloud
                  </>
                ) : (
                  "Not generated yet"
                )}
              </span>
            </div>
            {cookingPlan ? (
              <p className="mt-1.5 flex items-center gap-2 text-[#effaf5]">
                <Clock className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
                {cookingPlan.timeline.length} steps · ~{cookingPlan.totalEstimatedMinutes} min total
              </p>
            ) : (
              <p className="mt-1.5 text-[#a1b6ab]">Click Generate Cooking Plan to build steps.</p>
            )}
          </li>
        </ol>

        {telemetry && (
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#315442] bg-[#142a20]/60 p-3 text-center text-xs">
            <div>
              <p className="text-[10px] uppercase text-[#a1b6ab]">On-device</p>
              <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#78f5b8]">
                {telemetry.onDeviceCount}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#a1b6ab]">Cloud</p>
              <p className="tabular-nums mt-0.5 text-sm font-extrabold text-sky-300">
                {telemetry.cloudCount}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#a1b6ab]">Cache hits</p>
              <p className="tabular-nums mt-0.5 text-sm font-extrabold text-[#effaf5]">
                {telemetry.cacheHits}
              </p>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#78f5b8] px-4 py-2 text-xs font-extrabold text-[#092818] hover:bg-[#a1ffca]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

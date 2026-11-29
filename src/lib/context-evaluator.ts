import { InferenceMode } from "firebase/ai"
import type { NanoAvailability } from "@/lib/firebase"

export type OrchestratedTaskType = "plan" | "adapt" | "cook"
export type RoutingPreference = "auto" | "strict_on_device"
export type CloudConsentState = "granted" | "unset"
export type RoutingAction = "execute" | "needs_cloud_consent" | "blocked_offline"
export type RoutingTier = "cloud_only_device" | "local_hybrid" | "auto_orchestrated"

export type ContextEvaluationInput = {
  task: OrchestratedTaskType
  isOnline: boolean
  nanoStatus: NanoAvailability
  cloudConsent: CloudConsentState
  preference: RoutingPreference
  /** Optional signals used to compute complexity score (0..100). */
  missingCount?: number
  totalRequiredCount?: number
  constraintCount?: number
  servings?: number
  preferCloudEnrich?: boolean
}

export type RoutingDecision = {
  task: OrchestratedTaskType
  action: RoutingAction
  mode: InferenceMode | null
  complexityScore: number
  tier: RoutingTier
  isBasicLocalDraft: boolean
  badgeLabel: string
  reason: string
}

const CLOUD_CONSENT_KEY = "flowsense:cloud-consent"
const ROUTING_PREF_KEY = "flowsense:routing-preference"
export const PREFS_CHANGE_EVENT = "flowsense:routing-prefs"

const COMPLEXITY_CLOUD_THRESHOLD = 50

const TASK_BASE_SCORE: Record<OrchestratedTaskType, number> = {
  adapt: 25,
  plan: 65,
  cook: 75,
}

export function computeComplexityScore(input: {
  task: OrchestratedTaskType
  missingCount?: number
  totalRequiredCount?: number
  constraintCount?: number
  servings?: number
  preferCloudEnrich?: boolean
}): number {
  let score = TASK_BASE_SCORE[input.task]

  const missingCount = input.missingCount ?? 0
  const totalRequired = input.totalRequiredCount ?? 0
  const missingRatio = totalRequired > 0 ? missingCount / totalRequired : 0

  if (input.task === "adapt" && (missingCount >= 4 || missingRatio >= 0.5)) {
    score += 25
  }

  if ((input.constraintCount ?? 0) >= 2 || (input.servings ?? 0) >= 5) {
    score += 10
  }

  if (input.preferCloudEnrich) {
    score += 25
  }

  return Math.max(0, Math.min(100, Math.round(score)))
}

export function evaluateContext(input: ContextEvaluationInput): RoutingDecision {
  const complexityScore = computeComplexityScore(input)
  const nanoReady = input.nanoStatus === "available"

  // Tier 1: Device does not have an available on-device Nano model.
  if (!nanoReady) {
    if (!input.isOnline) {
      return {
        task: input.task,
        action: "blocked_offline",
        mode: null,
        complexityScore,
        tier: "cloud_only_device",
        isBasicLocalDraft: false,
        badgeLabel: "Offline · Nano unavailable",
        reason: "Offline and this browser does not have Gemini Nano ready.",
      }
    }

    if (input.cloudConsent !== "granted") {
      return {
        task: input.task,
        action: "needs_cloud_consent",
        mode: InferenceMode.ONLY_IN_CLOUD,
        complexityScore,
        tier: "cloud_only_device",
        isBasicLocalDraft: false,
        badgeLabel: "Cloud Permission Needed",
        reason: "On-device Nano is unavailable. Allow Cloud AI once to continue.",
      }
    }

    return {
      task: input.task,
      action: "execute",
      mode: InferenceMode.ONLY_IN_CLOUD,
      complexityScore,
      tier: "cloud_only_device",
      isBasicLocalDraft: false,
      badgeLabel: "Cloud · Device lacks Nano",
      reason: "On-device Nano unavailable; routed to Gemini Cloud (consent granted).",
    }
  }

  // Tier 2: Nano is ready, and either offline or user locked strict on-device.
  if (!input.isOnline || input.preference === "strict_on_device") {
    const isBasicLocalDraft = input.task === "plan" || input.task === "cook"
    return {
      task: input.task,
      action: "execute",
      mode: InferenceMode.ONLY_ON_DEVICE,
      complexityScore,
      tier: "local_hybrid",
      isBasicLocalDraft,
      badgeLabel: isBasicLocalDraft
        ? "On-Device · Basic Local Draft"
        : input.isOnline
          ? "On-Device · Strict Local"
          : "On-Device · Offline",
      reason: !input.isOnline
        ? isBasicLocalDraft
          ? "Offline — running compact Gemini Nano draft locally."
          : "Offline — running Gemini Nano on-device with zero network."
        : "Strict On-Device preference active — running Gemini Nano locally.",
    }
  }

  // Tier 3: Nano is ready + Online + Auto Hybrid orchestration.
  if (complexityScore >= COMPLEXITY_CLOUD_THRESHOLD) {
    return {
      task: input.task,
      action: "execute",
      mode: InferenceMode.ONLY_IN_CLOUD,
      complexityScore,
      tier: "auto_orchestrated",
      isBasicLocalDraft: false,
      badgeLabel: input.preferCloudEnrich
        ? "Cloud · Enriched"
        : "Cloud · High Complexity",
      reason: input.preferCloudEnrich
        ? `User requested Cloud enrichment (score ${complexityScore}/100).`
        : `High complexity task (score ${complexityScore}/100) — Cloud recommended.`,
    }
  }

  return {
    task: input.task,
    action: "execute",
    mode: InferenceMode.PREFER_ON_DEVICE,
    complexityScore,
    tier: "auto_orchestrated",
    isBasicLocalDraft: false,
    badgeLabel: "On-Device · Prefer Nano",
    reason: `Low complexity (score ${complexityScore}/100) — Nano first with Cloud auto-fallback.`,
  }
}

export function getCloudConsent(): CloudConsentState {
  if (typeof window === "undefined") return "unset"
  try {
    return window.localStorage.getItem(CLOUD_CONSENT_KEY) === "granted" ? "granted" : "unset"
  } catch {
    return "unset"
  }
}

export function setCloudConsent(state: CloudConsentState): void {
  if (typeof window === "undefined") return
  try {
    if (state === "granted") {
      window.localStorage.setItem(CLOUD_CONSENT_KEY, "granted")
    } else {
      window.localStorage.removeItem(CLOUD_CONSENT_KEY)
    }
    window.dispatchEvent(new Event(PREFS_CHANGE_EVENT))
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

export function getRoutingPreference(): RoutingPreference {
  if (typeof window === "undefined") return "auto"
  try {
    return window.localStorage.getItem(ROUTING_PREF_KEY) === "strict_on_device"
      ? "strict_on_device"
      : "auto"
  } catch {
    return "auto"
  }
}

export function setRoutingPreference(pref: RoutingPreference): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(ROUTING_PREF_KEY, pref)
    window.dispatchEvent(new Event(PREFS_CHANGE_EVENT))
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

export function subscribeRoutingPrefs(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(PREFS_CHANGE_EVENT, callback)
  window.addEventListener("storage", callback)
  return () => {
    window.removeEventListener(PREFS_CHANGE_EVENT, callback)
    window.removeEventListener("storage", callback)
  }
}

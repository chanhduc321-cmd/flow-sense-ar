"use client"

import { useSyncExternalStore } from "react"
import { Cloud, Cpu, ShieldCheck, WifiOff } from "lucide-react"
import {
  getCloudConsent,
  getRoutingPreference,
  setCloudConsent,
  setRoutingPreference,
  subscribeRoutingPrefs,
  type CloudConsentState,
  type RoutingDecision,
  type RoutingPreference,
} from "@/lib/context-evaluator"
import type { NanoAvailability } from "@/lib/firebase"

export function useRoutingPrefs(): {
  cloudConsent: CloudConsentState
  preference: RoutingPreference
  grantCloudConsent: () => void
  updatePreference: (pref: RoutingPreference) => void
} {
  const cloudConsent = useSyncExternalStore(
    subscribeRoutingPrefs,
    getCloudConsent,
    (): CloudConsentState => "unset",
  )
  const preference = useSyncExternalStore(
    subscribeRoutingPrefs,
    getRoutingPreference,
    (): RoutingPreference => "auto",
  )

  return {
    cloudConsent,
    preference,
    grantCloudConsent: () => setCloudConsent("granted"),
    updatePreference: (pref) => setRoutingPreference(pref),
  }
}

type RoutingStatusBarProps = {
  decision: RoutingDecision
  nanoStatus: NanoAvailability
  preference: RoutingPreference
  onPreferenceChange: (pref: RoutingPreference) => void
  onGrantCloudConsent: () => void
  /** Optional extra note shown on the right (e.g. inventory change warning). */
  extraNote?: React.ReactNode
}

export function RoutingStatusBar({
  decision,
  nanoStatus,
  preference,
  onPreferenceChange,
  onGrantCloudConsent,
  extraNote,
}: RoutingStatusBarProps) {
  const isLocal =
    decision.mode === "only_on_device" || decision.mode === "prefer_on_device"
  const isBlocked = decision.action === "blocked_offline"
  const needsConsent = decision.action === "needs_cloud_consent"

  const badgeTone = isBlocked
    ? "bg-red-500/15 text-red-200 border-red-400/30"
    : needsConsent
      ? "bg-amber-400/15 text-amber-200 border-amber-400/30"
      : isLocal
        ? "bg-emerald-400/15 text-emerald-200 border-emerald-400/30"
        : "bg-sky-400/15 text-sky-200 border-sky-400/30"

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#254036] bg-[#101d17] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold ${badgeTone}`}
          >
            {isBlocked ? (
              <WifiOff className="h-3 w-3" aria-hidden="true" />
            ) : needsConsent ? (
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            ) : isLocal ? (
              <Cpu className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Cloud className="h-3 w-3" aria-hidden="true" />
            )}
            {decision.badgeLabel}
          </span>
          <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
            Score {decision.complexityScore}/100
          </span>
          <span className="text-zinc-400">{decision.reason}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {extraNote}
          {nanoStatus === "available" && (
            <div
              role="group"
              aria-label="Hybrid routing preference"
              className="inline-flex rounded-lg border border-white/10 bg-[#111713] p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => onPreferenceChange("auto")}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  preference === "auto"
                    ? "bg-emerald-400/20 text-emerald-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Auto Hybrid
              </button>
              <button
                type="button"
                onClick={() => onPreferenceChange("strict_on_device")}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  preference === "strict_on_device"
                    ? "bg-emerald-400/20 text-emerald-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Strict Local
              </button>
            </div>
          )}
        </div>
      </div>

      {needsConsent && (
        <div
          role="region"
          aria-label="Cloud AI permission"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-950/25 px-4 py-3 text-xs text-amber-100"
        >
          <p>
            This browser does not have on-device Gemini Nano ready. Grant one-time permission to
            process requests with <strong>Firebase Gemini Cloud</strong>?
          </p>
          <button
            type="button"
            onClick={onGrantCloudConsent}
            className="rounded-lg bg-amber-300 px-3 py-1.5 font-semibold text-amber-950 hover:bg-amber-200"
          >
            Allow Cloud AI (Once)
          </button>
        </div>
      )}
    </div>
  )
}

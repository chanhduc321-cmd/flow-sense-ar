"use client"

import { useEffect, useState, type FormEvent } from "react"
import { ArrowRight, User, X } from "lucide-react"
import { saveUserProfile } from "@/lib/storage/indexed-db"
import type { UserProfile } from "@/lib/types/meal-workflow"

type ProfileOnboardingModalProps = {
  open: boolean
  initialProfile?: UserProfile | null
  onClose: () => void
  onComplete: (profile: UserProfile) => void
}

export function ProfileOnboardingModal({
  open,
  initialProfile,
  onClose,
  onComplete,
}: ProfileOnboardingModalProps) {
  const [displayName, setDisplayName] = useState(initialProfile?.displayName ?? "")
  const [defaultServings, setDefaultServings] = useState(
    String(initialProfile?.defaultServings ?? 2),
  )
  const [dietaryPreferences, setDietaryPreferences] = useState(
    initialProfile?.dietaryPreferences ?? "",
  )
  const [defaultBudget, setDefaultBudget] = useState(initialProfile?.defaultBudget ?? "")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, onClose])

  if (!open) return null

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const parsed = Number.parseInt(defaultServings, 10)
      const profile: UserProfile = {
        displayName: displayName.trim() || "Chef",
        defaultServings: Number.isFinite(parsed) && parsed > 0 ? parsed : 2,
        dietaryPreferences: dietaryPreferences.trim(),
        defaultBudget: defaultBudget.trim(),
        updatedAt: Date.now(),
      }
      await saveUserProfile(profile)
      onComplete(profile)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060d09]/80 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#315442] bg-[#101d17] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-grid h-10 w-10 place-items-center rounded-xl border border-[#305440] bg-[#142b20] text-[#78f5b8]">
              <User className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="profile-modal-title" className="text-lg font-extrabold text-[#fff3dc]">
                {initialProfile ? "Update your profile" : "Welcome to FlowSense AR"}
              </h2>
              <p className="text-xs text-[#a1b6ab]">
                Saved locally to personalize your plans and resume sessions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#a1b6ab] hover:bg-[#1a2f25] hover:text-[#effaf5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-4">
          <label className="block">
            <span className="flex items-baseline justify-between text-xs font-bold text-[#effaf5]">
              What should we call you?
              <small className="font-normal text-[#a1b6ab]">Optional</small>
            </span>
            <input
              type="text"
              autoFocus
              maxLength={40}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="e.g. Alex"
              className="mt-1.5 w-full rounded-xl border border-[#315442] bg-[#0c1712] px-3.5 py-2.5 text-sm text-[#effaf5] placeholder:text-[#6e877a] focus:border-[#78f5b8] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-bold text-[#effaf5]">Default servings</span>
              <input
                type="number"
                min={1}
                max={20}
                value={defaultServings}
                onChange={(event) => setDefaultServings(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#315442] bg-[#0c1712] px-3.5 py-2.5 text-sm text-[#effaf5] focus:border-[#78f5b8] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="flex items-baseline justify-between text-xs font-bold text-[#effaf5]">
                Budget
                <small className="font-normal text-[#a1b6ab]">Optional</small>
              </span>
              <input
                type="text"
                value={defaultBudget}
                onChange={(event) => setDefaultBudget(event.target.value)}
                placeholder="e.g. $20"
                className="mt-1.5 w-full rounded-xl border border-[#315442] bg-[#0c1712] px-3.5 py-2.5 text-sm text-[#effaf5] placeholder:text-[#6e877a] focus:border-[#78f5b8] focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="flex items-baseline justify-between text-xs font-bold text-[#effaf5]">
              Dietary preferences
              <small className="font-normal text-[#a1b6ab]">Optional</small>
            </span>
            <input
              type="text"
              value={dietaryPreferences}
              onChange={(event) => setDietaryPreferences(event.target.value)}
              placeholder="e.g. High protein, low oil, no peanuts"
              className="mt-1.5 w-full rounded-xl border border-[#315442] bg-[#0c1712] px-3.5 py-2.5 text-sm text-[#effaf5] placeholder:text-[#6e877a] focus:border-[#78f5b8] focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#254036] px-4 py-2.5 text-xs font-semibold text-[#a1b6ab] hover:bg-[#162920] hover:text-[#effaf5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-5 py-2.5 text-xs font-extrabold text-[#092818] hover:bg-[#a1ffca] disabled:opacity-50"
            >
              Continue
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

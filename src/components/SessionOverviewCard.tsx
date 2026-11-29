"use client"

import { useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowRight, Check, Hash, RotateCcw, User } from "lucide-react"
import { normalizeCanonicalName, type IngredientMemory } from "@/lib/inventory/inventory-store"
import {
  loadAdaptation,
  loadInventory,
  loadMealPlan,
  loadUserProfile,
  resetActiveSession,
  saveUserProfile,
  SESSION_EVENT,
} from "@/lib/storage/indexed-db"
import type { MealPlan, MenuAdaptation, UserProfile } from "@/lib/types/meal-workflow"

export function SessionOverviewCard() {
  const [loaded, setLoaded] = useState(false)
  const [plan, setPlan] = useState<MealPlan | null>(null)
  const [inventory, setInventory] = useState<IngredientMemory[]>([])
  const [adaptation, setAdaptation] = useState<MenuAdaptation | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [editingProfile, setEditingProfile] = useState(false)

  const [displayName, setDisplayName] = useState("")
  const [defaultServings, setDefaultServings] = useState("2")
  const [dietaryPreferences, setDietaryPreferences] = useState("")
  const [defaultBudget, setDefaultBudget] = useState("")
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    let active = true

    async function loadAll() {
      try {
        const [savedPlan, savedInv, savedAdapt, savedProfile] = await Promise.all([
          loadMealPlan(),
          loadInventory(),
          loadAdaptation(),
          loadUserProfile(),
        ])
        if (!active) return
        setPlan(savedPlan)
        setInventory(savedInv)
        setAdaptation(
          savedPlan && savedAdapt && (!savedAdapt.planId || savedAdapt.planId === savedPlan.id)
            ? savedAdapt
            : null,
        )
        setProfile(savedProfile)
        if (savedProfile) {
          setDisplayName(savedProfile.displayName)
          setDefaultServings(String(savedProfile.defaultServings))
          setDietaryPreferences(savedProfile.dietaryPreferences)
          setDefaultBudget(savedProfile.defaultBudget)
        }
      } catch {
        // Ignore IndexedDB errors.
      } finally {
        if (active) setLoaded(true)
      }
    }

    void loadAll()
    const onSession = () => {
      void loadAll()
    }
    window.addEventListener(SESSION_EVENT, onSession)
    return () => {
      active = false
      window.removeEventListener(SESSION_EVENT, onSession)
    }
  }, [])

  if (!loaded) return null

  const confirmedIds = new Set(
    inventory
      .filter((item) => item.status === "confirmed")
      .map((item) => normalizeCanonicalName(item.canonicalName)),
  )
  const totalRequired = plan?.requiredIngredients.length ?? 0
  const confirmedRequired = plan
    ? plan.requiredIngredients.filter((req) =>
        confirmedIds.has(normalizeCanonicalName(req.canonicalName)),
      ).length
    : 0

  const nextStep = !plan
    ? { href: "/plan", label: "Create Plan" }
    : adaptation?.accepted
      ? { href: "/cook", label: "Continue to Cook" }
      : confirmedIds.size > 0
        ? { href: "/adapt", label: "Continue to Adapt" }
        : { href: "/scan", label: "Continue Market Scan" }

  async function handleSaveProfile(event: FormEvent) {
    event.preventDefault()
    const parsed = Number.parseInt(defaultServings, 10)
    const next: UserProfile = {
      displayName: displayName.trim() || "Chef",
      defaultServings: Number.isFinite(parsed) && parsed > 0 ? parsed : 2,
      dietaryPreferences: dietaryPreferences.trim(),
      defaultBudget: defaultBudget.trim(),
      updatedAt: Date.now(),
    }
    await saveUserProfile(next)
    setProfile(next)
    setEditingProfile(false)
    setSavedNotice(true)
    window.setTimeout(() => setSavedNotice(false), 2000)
  }

  async function handleResetSession() {
    await resetActiveSession()
    setPlan(null)
    setInventory([])
    setAdaptation(null)
  }

  const showProfileForm = editingProfile || !profile

  return (
    <div className="mt-8 grid gap-4 lg:grid-cols-2">
      {plan && (
        <section
          aria-label="Active Plan Session"
          className="rounded-xl border border-emerald-400/30 bg-emerald-950/20 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400/15 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-200">
              <Hash className="h-3.5 w-3.5" aria-hidden="true" />
              Active Plan · {plan.id}
            </span>
            <button
              type="button"
              onClick={() => void handleResetSession()}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              New Plan
            </button>
          </div>
          <p className="mt-3 text-sm font-medium text-zinc-100">
            {profile?.displayName ? `Welcome back, ${profile.displayName}. ` : ""}
            {plan.menu.map((d) => d.name).join(" · ")}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {confirmedRequired}/{totalRequired} required ingredients confirmed · {plan.servings}{" "}
            serving(s)
            {adaptation?.accepted ? " · Adaptation accepted" : ""}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href={nextStep.href}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-300 px-4 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-200"
            >
              {nextStep.label}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/plan"
              className="inline-flex items-center rounded-lg border border-white/15 bg-[#171e19] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              View Plan
            </Link>
          </div>
        </section>
      )}

      <section
        aria-label="User Profile Onboarding"
        className={`rounded-xl border border-white/10 bg-[#171e19] p-5 ${plan ? "" : "lg:col-span-2"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-zinc-100">
              {profile ? `Profile · ${profile.displayName}` : "Quick Profile Setup (Optional)"}
            </h2>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                <Check className="h-3 w-3" aria-hidden="true" />
                Saved locally
              </span>
            )}
          </div>
          {profile && !editingProfile && (
            <button
              type="button"
              onClick={() => setEditingProfile(true)}
              className="text-xs text-emerald-300 hover:underline"
            >
              Edit Profile
            </button>
          )}
        </div>

        {!showProfileForm && profile ? (
          <p className="mt-2 text-xs text-zinc-400">
            Default: <strong className="text-zinc-200">{profile.defaultServings} servings</strong>
            {profile.defaultBudget ? ` · Budget: ${profile.defaultBudget}` : ""}
            {profile.dietaryPreferences ? ` · Preferences: ${profile.dietaryPreferences}` : ""}
            {" "}— automatically pre-filled in Plan.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-3 grid gap-3 sm:grid-cols-4">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name (e.g. Alex)"
              aria-label="Display name"
              className="rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-300 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={defaultServings}
              onChange={(e) => setDefaultServings(e.target.value)}
              placeholder="Servings"
              aria-label="Default servings"
              className="rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-xs text-zinc-100 focus:border-emerald-300 focus:outline-none"
            />
            <input
              type="text"
              value={dietaryPreferences}
              onChange={(e) => setDietaryPreferences(e.target.value)}
              placeholder="Diet / taste (e.g. high protein)"
              aria-label="Dietary preferences"
              className="rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-300 focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={defaultBudget}
                onChange={(e) => setDefaultBudget(e.target.value)}
                placeholder="Budget (optional)"
                aria-label="Default budget"
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-300 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-300 px-3 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-200"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Hash, User } from "lucide-react"
import {
  loadMealPlan,
  loadUserProfile,
  SESSION_EVENT,
} from "@/lib/storage/indexed-db"

type SessionSnapshot = {
  planId: string | null
  displayName: string
}

export function ActiveSessionPill() {
  const [session, setSession] = useState<SessionSnapshot>({
    planId: null,
    displayName: "",
  })

  useEffect(() => {
    let active = true

    async function refresh() {
      try {
        const [plan, profile] = await Promise.all([loadMealPlan(), loadUserProfile()])
        if (!active) return
        setSession({
          planId: plan?.id ?? null,
          displayName: profile?.displayName?.trim() ?? "",
        })
      } catch {
        // Ignore IndexedDB errors in restricted contexts.
      }
    }

    void refresh()
    const onSession = () => {
      void refresh()
    }
    window.addEventListener(SESSION_EVENT, onSession)
    return () => {
      active = false
      window.removeEventListener(SESSION_EVENT, onSession)
    }
  }, [])

  if (!session.planId && !session.displayName) return null

  return (
    <Link
      href="/plan"
      className="inline-flex items-center gap-1.5 rounded-full border border-[#315442] bg-[#142a20] px-2.5 py-1 text-xs text-[#baf5d2] hover:bg-[#1a372a]"
      title="View active plan & profile"
    >
      {session.displayName && (
        <span className="hidden items-center gap-1 text-[#effaf5] sm:inline-flex">
          <User className="h-3 w-3 text-[#78f5b8]" aria-hidden="true" />
          {session.displayName}
        </span>
      )}
      {session.displayName && session.planId && (
        <span className="hidden text-[#5a7969] sm:inline" aria-hidden="true">
          ·
        </span>
      )}
      {session.planId && (
        <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold">
          <Hash className="h-3 w-3 text-[#78f5b8]" aria-hidden="true" />
          {session.planId}
        </span>
      )}
    </Link>
  )
}

"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight } from "lucide-react"
import { ProfileOnboardingModal } from "@/components/ProfileOnboardingModal"
import { loadUserProfile } from "@/lib/storage/indexed-db"

type GetStartedButtonProps = {
  label?: string
  className?: string
  showArrow?: boolean
  onBeforeNavigate?: () => void
}

export function GetStartedButton({
  label = "Get started",
  className = "inline-flex items-center gap-2 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-5 py-3 text-sm font-bold text-[#092818] transition hover:bg-[#a1ffca]",
  showArrow = true,
  onBeforeNavigate,
}: GetStartedButtonProps) {
  const router = useRouter()
  const [modalOpen, setModalOpen] = useState(false)

  async function handleClick() {
    try {
      const existing = await loadUserProfile()
      if (existing) {
        onBeforeNavigate?.()
        router.push("/plan")
        return
      }
    } catch {
      // Fall through to modal if IndexedDB read fails.
    }
    setModalOpen(true)
  }

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={className}>
        {label}
        {showArrow && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
      </button>
      <ProfileOnboardingModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onComplete={() => {
          setModalOpen(false)
          onBeforeNavigate?.()
          router.push("/plan")
        }}
      />
    </>
  )
}

"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Aperture, Home, Menu, X } from "lucide-react"
import { ActiveSessionPill } from "@/components/ActiveSessionPill"
import { GetStartedButton } from "@/components/GetStartedButton"

const LANDING_SECTIONS = [
  { href: "#product", label: "Product" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#use-cases", label: "Use cases" },
  { href: "#about", label: "About" },
] as const

const WORKFLOW_STEPS = [
  { href: "/plan", label: "Plan" },
  { href: "/scan", label: "Scan" },
  { href: "/adapt", label: "Adapt" },
  { href: "/cook", label: "Cook" },
] as const

export function SiteHeader() {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [menuOpen])

  const isAppRoute = WORKFLOW_STEPS.some((step) => pathname.startsWith(step.href))

  // App mode header (/plan, /scan, /adapt, /cook) — direct step navigation + Home
  if (isAppRoute) {
    return (
      <header className="sticky top-0 z-30 border-b border-[#20352b] bg-[#0c1712]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <Link
            href="/"
            aria-label="Back to Home"
            title="Home"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#254036] bg-[#101d17] px-2.5 text-xs font-bold text-[#effaf5] transition hover:border-[#315442] hover:bg-[#142a20] hover:text-[#78f5b8]"
          >
            <Home className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
            <span className="hidden sm:inline">Home</span>
          </Link>

          <nav
            aria-label="Workflow steps"
            className="hud-scroll flex items-center gap-1 overflow-x-auto rounded-full border border-[#254036] bg-[#101d17] p-1"
          >
            {WORKFLOW_STEPS.map((step, index) => {
              const active = pathname.startsWith(step.href)
              return (
                <Link
                  key={step.href}
                  href={step.href}
                  aria-current={active ? "step" : undefined}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold transition sm:px-3.5 sm:text-xs ${
                    active
                      ? "bg-[#78f5b8] text-[#092818] shadow-sm"
                      : "text-[#a1b6ab] hover:bg-[#142a20] hover:text-[#effaf5]"
                  }`}
                >
                  <span className="hidden opacity-70 sm:inline">{index + 1}.</span>
                  <span>{step.label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="flex shrink-0 items-center justify-end gap-2">
            {pathname !== "/scan" && <ActiveSessionPill />}
          </div>
        </div>
      </header>
    )
  }

  // Landing mode header (/) — matches demo LandingHeader
  return (
    <header className="sticky top-0 z-30 border-b border-[#20352b] bg-[#0c1712]/95 backdrop-blur">
      <div className="mx-auto grid h-[72px] max-w-6xl grid-cols-[1fr_auto] items-center gap-4 px-4 sm:px-6 md:grid-cols-[1fr_auto_1fr]">
        <Link
          href="/"
          onClick={() => setMenuOpen(false)}
          className="inline-flex items-center gap-2.5 justify-self-start text-lg font-extrabold tracking-tight text-[#effaf5]"
        >
          <span className="inline-grid h-9 w-9 place-items-center rounded-xl border border-[#28503b] bg-[#142c20] text-[#78f5b8]">
            <Aperture className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="whitespace-nowrap">
            FlowSense <em className="not-italic text-[#78f5b8]">AR</em>
          </span>
        </Link>

        <nav aria-label="Landing navigation" className="hidden items-center gap-1 md:flex">
          {LANDING_SECTIONS.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="rounded-xl border border-transparent px-3.5 py-2 text-sm font-semibold text-[#b1c5ba] transition hover:border-[#294c3a] hover:bg-[#142a20] hover:text-[#78f5b8]"
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="flex items-center justify-end gap-2">
          <div className="hidden md:block">
            <GetStartedButton
              label="Get started"
              showArrow={false}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-4 py-2 text-sm font-bold text-[#092818] transition hover:bg-[#a1ffca]"
            />
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-menu"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-grid h-10 w-10 place-items-center rounded-xl border border-[#254036] bg-[#101d17] text-[#effaf5] hover:bg-[#1a2f25] md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-nav-menu"
          aria-label="Mobile navigation"
          className="border-t border-[#254036] bg-[#101d17] px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {LANDING_SECTIONS.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#b1c5ba] hover:bg-[#142a20] hover:text-[#78f5b8]"
              >
                {label}
              </a>
            ))}
            <div className="mt-2 pt-2 border-t border-[#254036]">
              <GetStartedButton
                label="Get started"
                onBeforeNavigate={() => setMenuOpen(false)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-4 py-2.5 text-sm font-bold text-[#092818] hover:bg-[#a1ffca]"
              />
            </div>
          </div>
        </nav>
      )}
    </header>
  )
}

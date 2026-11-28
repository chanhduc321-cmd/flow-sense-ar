import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { InferenceMonitor } from "@/components/InferenceMonitor"
import "./globals.css"

export const metadata: Metadata = {
  title: "FlowSense AR",
  description: "See what you have. Know what to do. Plan → Sense → Adapt powered by on-device and cloud AI.",
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-white/10">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
            <Link href="/" className="font-semibold tracking-tight">FlowSense AR</Link>
            <nav aria-label="Main navigation" className="flex items-center gap-5 text-sm">
              <Link href="/" className="text-zinc-300 hover:text-white">Overview</Link>
              <Link href="/plan" className="text-zinc-300 hover:text-white">Plan</Link>
              <Link href="/scan" className="text-zinc-300 hover:text-white">Scan</Link>
              <Link href="/adapt" className="text-zinc-300 hover:text-white">Adapt</Link>
              <Link href="/cook" className="text-zinc-300 hover:text-white">Cook</Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 sm:py-8">{children}</main>
        <InferenceMonitor />
      </body>
    </html>
  )
}

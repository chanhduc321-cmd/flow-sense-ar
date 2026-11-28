import { Suspense } from "react"
import { AdaptWorkspace } from "@/components/AdaptWorkspace"

export default function AdaptPage() {
  return (
    <>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Adapt Menu</h1>
        <p className="text-sm text-zinc-300">
          On-device Gemini Nano adapts your meal plan to confirmed ingredients.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-zinc-400">Loading adaptation workspace…</p>}>
        <AdaptWorkspace />
      </Suspense>
    </>
  )
}

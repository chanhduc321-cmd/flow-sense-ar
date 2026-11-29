import Link from "next/link"

const phases = [
  {
    step: "01 · Plan",
    vertical: "Meal Plan",
    description:
      "Define intent and constraints. Context Evaluator routes complex synthesis to Gemini Cloud or a compact local Nano draft when offline.",
  },
  {
    step: "02 · Sense",
    vertical: "Market AR",
    description:
      "Capture real-world signals via on-device computer vision. AR HUD tracks items and requires human confirmation to prevent false positives.",
  },
  {
    step: "03 · Adapt",
    vertical: "Local Nano",
    description:
      "Compare confirmed reality against the plan using PREFER_ON_DEVICE Gemini Nano — fast, private, and fully functional without internet.",
  },
  {
    step: "04 · Execute",
    vertical: "Cook Timeline",
    description:
      "Merge original intent, confirmed inventory, and accepted adaptations into a structured execution timeline with optional Cloud enrichment.",
  },
  {
    step: "05 · QC",
    vertical: "Verify & Telemetry",
    description:
      "Close the loop with transparent inference telemetry, routing scores, and human-verified outcomes ready to feed the next cycle.",
  },
]

const reusableDomains = [
  "Retail Shelf Audit",
  "Field Service & Maintenance",
  "Factory Defect QA",
  "Home Healthcare Triage",
]

export default function Home() {
  return (
    <>
      <p className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200">
        Hybrid AI Closed-Loop Engine · Demo Vertical #1: Culinary &amp; Market Prep
      </p>
      <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight sm:text-6xl">
        See what you have.<br />Know what to do.
      </h1>
      <p className="mt-4 max-w-2xl text-zinc-400">
        FlowSense AR is a context-aware Hybrid AI orchestration backbone (<span className="text-zinc-200">Plan → Sense → Adapt → Execute → QC</span>) powered by Firebase AI Logic, MediaPipe AR, and Gemini Nano — demonstrated first on real-world grocery shopping and cooking.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link
          href="/plan"
          className="inline-flex rounded-lg bg-emerald-300 px-5 py-3 font-semibold text-emerald-950 hover:bg-emerald-200"
        >
          Start meal plan
        </Link>
        <Link
          href="/scan"
          className="inline-flex rounded-lg border border-white/15 bg-[#171e19] px-5 py-3 font-semibold text-zinc-100 hover:bg-white/10"
        >
          Open camera scanner
        </Link>
      </div>
      <ol className="mt-14 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
        {phases.map(({ step, vertical, description }) => (
          <li key={step} className="bg-[#171e19] p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              {step}
            </p>
            <h2 className="mt-1 font-semibold text-zinc-100">{vertical}</h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">{description}</p>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#171e19]/70 px-5 py-3.5 text-xs text-zinc-400">
        <span>
          <strong className="text-zinc-200">Reusable Backbone:</strong> Swap the vision model and prompts to deploy the same offline-first loop for:
        </span>
        <ul className="flex flex-wrap gap-2">
          {reusableDomains.map((domain) => (
            <li
              key={domain}
              className="rounded-md border border-white/10 bg-[#111713] px-2.5 py-1 text-[11px] text-zinc-200"
            >
              {domain}
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

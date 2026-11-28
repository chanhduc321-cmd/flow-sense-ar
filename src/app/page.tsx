import Link from "next/link"

const phases = [
  { name: "Plan", description: "Define your intent — people, budget, preferences. Cloud AI generates your menu and shopping list." },
  { name: "Market", description: "Sweep your camera across available ingredients. AR vision collects and confirms what you actually have." },
  { name: "Adapt", description: "On-device Gemini Nano compares your inventory to the plan and suggests alternatives — even offline." },
  { name: "Cook", description: "Cloud AI merges your original plan, confirmed inventory, and accepted adaptation into a cooking timeline." },
]

export default function Home() {
  return (
    <>
      <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-6xl">
        See what you have.<br />Know what to do.
      </h1>
      <p className="mt-4 max-w-xl text-zinc-400">
        FlowSense AR combines real-time computer vision, on-device Gemini Nano, and cloud AI into one seamless workflow.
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
      <ol className="mt-14 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
        {phases.map(({ name, description }) => (
          <li key={name} className="bg-[#171e19] p-5">
            <h2 className="font-semibold">{name}</h2>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">{description}</p>
          </li>
        ))}
      </ol>
    </>
  )
}

import Link from "next/link"
import {
  Check,
  ChefHat,
  Cpu,
  Layers3,
  PackageCheck,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react"
import { GetStartedButton } from "@/components/GetStartedButton"

const capabilities = [
  {
    title: "2-Tier Hybrid Vision",
    description:
      "Smart Fridge YOLO11n runs 30 grocery classes locally in a 60 FPS Web Worker. Escalate to 1-frame Freeze Frame Gemini Vision (box2d) whenever an item is outside the local model.",
    Icon: ScanLine,
  },
  {
    title: "Confirmed Inventory Memory",
    description:
      "IoU tracking and a human-in-the-loop confirmation boundary prevent false detections from polluting AI prompts. Persists locally in IndexedDB with your active Plan ID.",
    Icon: Layers3,
  },
  {
    title: "Context-Aware Hybrid AI",
    description:
      "Our 3-tier Context Evaluator scores task complexity (0–100) and automatically routes between on-device Gemini Nano (offline-ready) and Firebase Gemini Cloud.",
    Icon: Sparkles,
  },
]

const phases = [
  {
    step: "01 · Plan",
    vertical: "Define Intent",
    description:
      "Set servings, budget, and preferences. Routed to Gemini Cloud online or a compact Gemini Nano Local Draft offline.",
  },
  {
    step: "02 · Sense",
    vertical: "AR Vision",
    description:
      "Sweep your camera with 60 FPS local YOLO11n or freeze 1 frame with Gemini Vision bounding boxes to confirm reality.",
  },
  {
    step: "03 · Adapt",
    vertical: "Local Nano",
    description:
      "PREFER_ON_DEVICE Gemini Nano compares confirmed inventory against your plan and suggests substitutions — even without Wi-Fi.",
  },
  {
    step: "04 · Execute",
    vertical: "Cook Timeline",
    description:
      "Synthesize original intent, confirmed items, and accepted adaptations into a step-by-step execution timeline.",
  },
  {
    step: "05 · QC",
    vertical: "Telemetry & Audit",
    description:
      "Verify every decision with real SDK inference source badges, complexity scores, FPS, latency, and offline readiness.",
  },
]

const useCases = [
  {
    title: "Culinary & Market Prep",
    type: "Live Reference Vertical #1",
    description:
      "Plan a meal, scan available ingredients at the market or fridge, adapt offline when items are missing, and generate a cooking timeline.",
    Icon: ChefHat,
    href: "/plan",
    featured: true,
  },
  {
    title: "Retail Shelf Audit",
    type: "Backbone Vertical",
    description:
      "Swap FoodDetector for an SKU model to audit stock levels in low-signal aisles, adapt restock orders locally, and sync reports.",
    Icon: PackageCheck,
    featured: false,
  },
  {
    title: "Field Service & QA",
    type: "Backbone Vertical",
    description:
      "Guide technicians through inspection checklists offline with local defect detection and cloud escalation for complex anomalies.",
    Icon: Wrench,
    featured: false,
  },
]

const faqs = [
  {
    question: "Does FlowSense AR really work offline?",
    answer:
      "Yes. Our Service Worker precaches the app shell, Smart Fridge YOLO11n ONNX model, MediaPipe WASM, and routes. When Wi-Fi drops, camera scanning, inventory storage (IndexedDB), and on-device Gemini Nano adaptation continue working.",
  },
  {
    question: "What if my browser doesn't have Gemini Nano?",
    answer:
      "The 3-tier Context Evaluator detects Nano availability automatically. On non-Nano browsers, it asks for one-time Cloud AI permission (saved locally) and seamlessly falls back to Firebase Gemini Cloud (gemini-3.5-flash-lite, ~2s).",
  },
  {
    question: "How is my profile and Plan ID stored?",
    answer:
      "Your optional profile, active Plan ID, confirmed inventory, and adaptations are saved locally in your browser's IndexedDB. Returning later lets you resume right where you left off.",
  },
]

export default function Home() {
  return (
    <div className="space-y-14 sm:space-y-20">
      {/* 2-Column Hero matching demo/qa/reference.png */}
      <section className="grid items-center gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-[#315442] bg-[#142a20] px-3 py-1 text-xs font-semibold text-[#baf5d2]">
            <Cpu className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
            Hybrid AI Closed-Loop Backbone · Demo Vertical #1
          </p>
          <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-[#fff3dc] sm:text-5xl lg:text-6xl lg:leading-[1.05]">
            See what you have.
            <br />
            Know what to do.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#a1b6ab] sm:text-lg">
            Point your camera at what&apos;s in front of you. FlowSense AR combines real-time local
            computer vision, on-device <strong className="text-[#effaf5]">Gemini Nano</strong>, and{" "}
            <strong className="text-[#effaf5]">Firebase Gemini Cloud</strong> into one offline-ready
            workflow.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <GetStartedButton label="Get started" />
            <Link
              href="/scan"
              className="inline-flex items-center gap-2 rounded-xl border border-[#254036] bg-[#101d17] px-5 py-3 text-sm font-semibold text-[#effaf5] transition hover:border-[#315442] hover:bg-[#162920]"
            >
              Open camera scanner
            </Link>
          </div>
        </div>

        <figure className="m-0">
          <div className="relative aspect-[1.44] overflow-hidden rounded-2xl border border-[#4b6555] bg-[#101d17] shadow-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/scenes/counter-wide.webp"
              alt="FlowSense AR preview showing fresh tomatoes and eggs outlined with live ingredient checklist"
              className="h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080f0b]/60 via-transparent to-[#080f0b]/30"
            />
            {/* Sample AR corner brackets over tomatoes */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[24%] left-[18%] h-[42%] w-[36%] rounded-xl border-2 border-[#78f5b8]/85 shadow-[0_0_16px_rgba(120,245,184,0.3)]"
            >
              <span className="absolute -top-6 left-0 inline-flex items-center gap-1 rounded-md bg-[#78f5b8] px-2 py-0.5 text-[11px] font-bold text-[#092818]">
                <Check className="h-3 w-3" /> Tomato · Matched
              </span>
            </div>
            {/* Floating glass checklist preview */}
            <div
              aria-hidden="true"
              className="glass-hud absolute top-3 right-3 w-36 rounded-xl p-2.5 text-xs sm:top-4 sm:right-4 sm:w-40"
            >
              <p className="font-bold text-[#effaf5]">Ingredients</p>
              <ul className="mt-2 space-y-1.5 text-[11px]">
                <li className="flex items-center justify-between text-[#effaf5]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#78f5b8]" />
                    Tomato
                  </span>
                  <Check className="h-3 w-3 text-[#78f5b8]" />
                </li>
                <li className="flex items-center justify-between text-[#effaf5]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#78f5b8]" />
                    Eggs
                  </span>
                  <Check className="h-3 w-3 text-[#78f5b8]" />
                </li>
                <li className="flex items-center justify-between text-[#a1b6ab]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full border border-[#839b8e]" />
                    Apple
                  </span>
                </li>
              </ul>
            </div>
            {/* Bottom hybrid badge */}
            <div className="glass-hud absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold text-[#baf5d2]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
              60 FPS Local Vision + On-Device Nano
            </div>
          </div>
          <figcaption className="mt-2.5 flex items-center gap-2 text-xs text-[#a1b6ab]">
            <ScanLine className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
            Live camera preview — Kitchen &amp; Market vertical
          </figcaption>
        </figure>
      </section>

      {/* What FlowSense does */}
      <section id="product" className="scroll-mt-20 border-t border-[#254036] pt-10">
        <h2 className="text-2xl font-extrabold tracking-tight text-[#fff3dc] sm:text-3xl">
          What FlowSense does
        </h2>
        <ul className="mt-6 grid gap-6 sm:grid-cols-3">
          {capabilities.map(({ title, description, Icon }) => (
            <li key={title} className="border-t border-[#254036] pt-4">
              <Icon className="h-5 w-5 text-[#78f5b8]" aria-hidden="true" />
              <h3 className="mt-3 text-base font-bold text-[#effaf5]">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#a1b6ab]">{description}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works — 5-phase Closed Loop */}
      <section id="how-it-works" className="border-t border-[#254036] pt-10">
        <h2 className="text-2xl font-extrabold tracking-tight text-[#fff3dc] sm:text-3xl">
          How it works · Closed-Loop Backbone
        </h2>
        <ol className="mt-6 grid gap-px overflow-hidden rounded-2xl border border-[#254036] bg-[#254036] sm:grid-cols-2 lg:grid-cols-5">
          {phases.map(({ step, vertical, description }) => (
            <li key={step} className="bg-[#101d17] p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#78f5b8]">
                {step}
              </p>
              <h3 className="mt-1 font-bold text-[#effaf5]">{vertical}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#a1b6ab]">{description}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Use cases — Backbone Pitch */}
      <section id="use-cases" className="border-t border-[#254036] pt-10">
        <h2 className="text-2xl font-extrabold tracking-tight text-[#fff3dc] sm:text-3xl">
          Where you could use it
        </h2>
        <ul className="mt-6 grid gap-5 sm:grid-cols-3">
          {useCases.map(({ title, type, description, Icon, href, featured }) => (
            <li
              key={title}
              className={
                featured
                  ? "rounded-2xl border border-[#315442] bg-[#101d17] p-5"
                  : "border-t border-[#254036] pt-5"
              }
            >
              <div className="flex items-center gap-2">
                <Icon className="h-5 w-5 text-[#78f5b8]" aria-hidden="true" />
                <span className="text-xs font-medium text-[#a1b6ab]">{type}</span>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#effaf5]">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#a1b6ab]">{description}</p>
              {href && (
                <div className="mt-3">
                  <GetStartedButton
                    label="Try Kitchen vertical"
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-[#78f5b8] hover:underline"
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* About */}
      <section
        id="about"
        className="grid scroll-mt-20 gap-6 border-t border-[#254036] pt-10 lg:grid-cols-[0.8fr_1.2fr]"
      >
        <h2 className="text-2xl font-extrabold tracking-tight text-[#fff3dc] sm:text-3xl">
          About FlowSense AR
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-[#a1b6ab] sm:text-base">
          FlowSense AR helps you plan around what&apos;s actually in front of you. By uniting a
          60 FPS local computer vision worker, a 3-tier Context Evaluator, on-device Gemini Nano,
          and Firebase Gemini Cloud, the same closed-loop architecture stays fast, private, and
          resilient even when connectivity drops.
        </p>
      </section>

      {/* FAQ */}
      <section id="faq" className="grid gap-6 border-t border-[#254036] pt-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-[#fff3dc] sm:text-3xl">
            Frequently asked
          </h2>
          <p className="mt-2 text-sm text-[#a1b6ab]">
            Built for #BuildHybridAI 2026 with Firebase AI Logic, App Check, and Chrome Prompt API.
          </p>
        </div>
        <div className="divide-y divide-[#254036] border-t border-[#254036] lg:border-t-0">
          {faqs.map(({ question, answer }) => (
            <details key={question} className="group py-3.5">
              <summary className="cursor-pointer list-none font-bold text-[#effaf5] transition hover:text-[#78f5b8]">
                {question}
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-[#a1b6ab]">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="border-t border-[#254036] pt-8 pb-4 text-xs text-[#a1b6ab]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-[#effaf5]">
              FlowSense <span className="text-[#78f5b8]">AR</span>
            </p>
            <p className="mt-0.5">See what you have. Know what to do.</p>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-4 font-semibold text-[#effaf5]">
            <Link href="/plan" className="hover:text-[#78f5b8]">Plan</Link>
            <Link href="/scan" className="hover:text-[#78f5b8]">Scan</Link>
            <Link href="/adapt" className="hover:text-[#78f5b8]">Adapt</Link>
            <Link href="/cook" className="hover:text-[#78f5b8]">Cook</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}

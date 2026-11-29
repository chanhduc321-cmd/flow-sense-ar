# FlowSense AR

FlowSense AR is a Next.js (App Router, TypeScript, Tailwind CSS) **Context-Aware Hybrid AI Orchestration Backbone** built for the **#BuildHybridAI 2026 Firebase Hackathon**, combining real-time local computer vision, on-device Gemini Nano reasoning, and cloud-based Gemini synthesis into one closed-loop workflow:

**PLAN → SENSE → ADAPT → EXECUTE → QC**

> **Why a Backbone (not just a Food app)?**  
> Grocery shopping and meal prep (`/plan → /scan → /adapt → /cook`) is **Reference Vertical #1** — chosen because it is intuitive, visual, and easy to verify live offline. The underlying **Context Evaluator (`src/lib/context-evaluator.ts`)**, **Hybrid AI Router (`src/lib/ai-router.ts`)**, and **Edge Vision (`FoodDetector`)** are domain-agnostic and reusable for any offline-resilient edge workflow (retail shelf audits, field maintenance, factory defect QA, or home healthcare triage).

## Architecture

```text
┌───────────────────────────┐    IndexedDB     ┌──────────────────────────┐
│  /plan · PLAN             │ ── saveMealPlan ▶│  /scan · SENSE (AR CV)   │
│  Context Evaluator (0-100)│                  │  MediaPipe Lite0/2 + IoU │
│  Cloud or Nano Local Draft│                  │  Human-confirmed memory  │
└───────────────────────────┘                  └──────────────────────────┘
                                                            │
                                                     saveInventory()
                                                            ▼
┌───────────────────────────┐    IndexedDB     ┌──────────────────────────┐
│  /cook · EXECUTE + QC     │ ◀─ saveAdapt ─── │  /adapt · ADAPT (Hybrid) │
│  Cloud Enrich or Nano     │                  │  PREFER_ON_DEVICE (Nano  │
│  Telemetry + Audit Trail  │                  │  first, Cloud fallback)  │
└───────────────────────────┘                  └──────────────────────────┘
```

- **Context-Aware Orchestrator (`src/lib/context-evaluator.ts`):** Evaluates `(task, complexityScore 0–100, network, nanoStatus, cloudConsent, routingPreference)` across 3 tiers — 1-time Cloud consent on non-Nano devices, local/offline `ONLY_ON_DEVICE` (including compact Nano Basic Drafts for Plan & Cook), and online `PREFER_ON_DEVICE` / `ONLY_IN_CLOUD` auto-routing.
- **Local Vision:** `@mediapipe/tasks-vision` (`EfficientDet-Lite0` for realtime AR + `EfficientDet-Lite2` for 1-frame Focus Scan) behind the swappable `FoodDetector` interface, with IoU tracking (`0.35`, `300ms` persistence, `750ms` lock) and a HiDPI `requestAnimationFrame` HUD (`LERP 0.25`).
- **Persistent Inventory:** Canonical ingredient deduplication and user-confirmed quantities stored in IndexedDB (`nutrisight-ar`).
- **Hybrid AI Router (`src/lib/ai-router.ts`):**
  - `generateInitialPlan`: Context-routed `ONLY_IN_CLOUD` (default `gemini-3.5-flash-lite`, ~2s) + Firebase App Check (`ReCaptchaEnterpriseProvider`), or `ONLY_ON_DEVICE` Nano Basic Local Draft when offline with one-click *Enrich with Cloud*
  - `adaptMenuLocally`: Native `InferenceMode.PREFER_ON_DEVICE` (Nano first with SDK dynamic Cloud fallback) or `ONLY_ON_DEVICE` when offline/strict, plus `?mockNano=1` `SIMULATED` dev mode and `AbortController` + cache
  - `generateFinalCookingPlan`: Context-routed `ONLY_IN_CLOUD` (or offline Nano Basic Local Draft) merging original plan, confirmed inventory, and accepted adaptation
- **Offline & Telemetry:** Service Worker (`public/sw.js`) caches the app shell, MediaPipe WASM, and `.tflite` models; `InferenceMonitor` displays real inference source, last routing decision & complexity score, Nano availability, device/cloud counts, latency, cache hits, detection FPS, canvas FPS, and offline readiness.

## Local Setup

Requires **Node.js >= 20.9.0**.

```sh
npm install
npm run setup:vision
```

Copy `.env.example` to `.env.local` and configure your Firebase project keys (`NEXT_PUBLIC_FIREBASE_API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `APP_ID`, `RECAPTCHA_V3_SITE_KEY`, `CLOUD_MODEL`, and optional `NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN` for local development).

```sh
npm run dev
```

Open `http://localhost:3000` in **Desktop Chrome** (the primary Hybrid AI demonstration platform).

### Phone Camera Preview via HTTPS Tunnel (ngrok)

1. Point an HTTPS tunnel to port `3000`.
2. Set `NUTRISIGHT_DEV_TUNNEL_HOST=<your-tunnel-hostname>` in `.env.local`.
3. Restart `npm run dev` and open `/scan` over HTTPS.

## Verification

```sh
npm run typecheck
npm run lint
npm run build
```

- [Master specification](docs/master-specification.md)
- [Milestone checklists](docs/task/README.md)
- [Source structure](docs/source-structure.md)

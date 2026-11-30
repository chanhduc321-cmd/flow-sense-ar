# FlowSense AR — Offline-First Hybrid AI Workflow Backbone

> Built for **#BuildHybridAI 2026 — Google Firebase Hackathon**

**GitHub:** https://github.com/chanhduc321-cmd/flow-sense-ar

**Live Demo:** [flow-sense-ar.vercel.app](https://flow-sense-ar.vercel.app/)

**Video Demo (YouTube):** [Watch 2:10 Hybrid AI Online/Offline Demo](https://www.youtube.com/watch?v=Ap2MWHp73tY)

FlowSense AR is a Progressive Web App that unites **Firebase AI Logic** (Gemini Cloud + On-Device Gemini Nano), **Firebase App Check**, and **real-time edge computer vision** into one seamless, offline-resilient closed-loop workflow:

**PLAN → SENSE → ADAPT → EXECUTE → QC**

> **Why a Backbone (not just a Food app)?**  
> Culinary & Market Prep (`/plan → /scan → /adapt → /cook`) is **Reference Vertical #1** — chosen because it is intuitive, visual, and easy to verify live offline. The underlying **3-Tier Context Evaluator** (`src/lib/context-evaluator.ts`), **Hybrid AI Router** (`src/lib/ai-router.ts`), and pluggable **Edge Vision** (`FoodDetector`) are domain-agnostic and reusable for retail shelf audits, field maintenance, factory defect QA, or home healthcare triage.

![Firebase AI Logic](https://img.shields.io/badge/Firebase%20AI%20Logic-Hybrid-orange) ![Gemini Nano](https://img.shields.io/badge/Gemini%20Nano-On--Device-brightgreen) ![PWA](https://img.shields.io/badge/PWA-Offline--Ready-blue) ![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

---

## 🎯 The Problem

Real-world physical workflows (grocery shopping, retail shelf audits, field inspections) happen in **low-signal or offline environments** — yet most AI apps break the moment Wi-Fi drops, or burn cloud tokens streaming raw video frames for simple tasks.

**FlowSense AR solves this** by running **60 FPS local computer vision** and **on-device Gemini Nano** directly in the browser, escalating to **Firebase Gemini Cloud** only when task complexity or long-tail visual recognition genuinely calls for it — while keeping the user experience completely seamless across online and offline states.

---

## ✨ Key Features

### 🤖 3-Tier Context-Aware Hybrid AI Orchestrator
- **Complexity Scoring (`0–100`):** Pure `evaluateContext()` engine scores task complexity and routes dynamically across all official Firebase AI Logic modes (`ONLY_IN_CLOUD`, `ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`).
- **Tier 1 (Non-Nano Devices):** Requests one-time privacy-first Cloud AI consent (`localStorage`) and seamlessly runs on Firebase Gemini Cloud (`gemini-3.5-flash-lite`, ~2s).
- **Tier 2 (Nano Available + Offline / Strict Local):** Runs `ONLY_ON_DEVICE` with zero network or App Check dependency — including compact **Basic Local Drafts** for Plan & Cook with one-click **Enrich with Cloud** once online.
- **Tier 3 (Nano Available + Online + Auto Hybrid):** Low-complexity tasks run `PREFER_ON_DEVICE` (Nano first, SDK dynamic Cloud fallback); high-complexity synthesis routes to Cloud.
- **Firebase App Check:** Protected by `ReCaptchaEnterpriseProvider` on every Cloud request.

### 📷 2-Tier Hybrid Vision (Snapchat-Style AR HUD)
- **Tier 1 — Local Realtime AR (60 FPS, 100% Offline):** Runs **Smart Fridge YOLO11n ONNX** (30 real grocery classes, `10.13 MB`) inside a dedicated **Web Worker** (`public/fridge-detector.mjs`, WebGPU with WASM fallback) behind the swappable `FoodDetector` interface, with IoU tracking (`0.35`, `750 ms` stability lock) and human-in-the-loop confirmation.
- **Tier 2 — On-Demand AI Focus Scan (Freeze Frame + Gemini `box2d`):** Tap the central Snapchat-style shutter button to freeze 1 frame, send a compressed JPEG to `gemini-3.5-flash-lite` (`ONLY_IN_CLOUD`), draw `box2d` (`[ymin, xmin, ymax, xmax]`) bounding boxes on the frozen image, and review/adjust quantities (`− / +`) with checkboxes before adding to Inventory. When offline, the shutter automatically falls back to local **MediaPipe EfficientDet-Lite2** Focus Scan.
- **1-Tap Transparent Left Checklist:** Tap any item directly on the camera HUD to toggle confirmation without blocking the viewfinder.

### 🍳 Interactive Execution & QC Audit Trail
- **Persistent User Profile & Readable Plan ID (`#FS-MMDD-XXXX`):** Saved in IndexedDB so returning users resume right where they left off.
- **Interactive Cooking Process (`/cook`):** Tap-to-complete step timeline with progress bar, tucked-away *Recipes & Details* tab, **Finish Cooking** Congratulation QC summary, and **Session History** audit trail.
- **Real-Time `InferenceMonitor`:** Persistent expandable HUD displaying actual SDK `inferenceSource`, last routing decision & complexity score, Nano availability, on-device vs. cloud counts, latency, cache hits, detection/canvas FPS, and offline readiness.

### 📱 Offline-First Installable PWA
- Service Worker (`public/sw.js`, `flowsense-ar-v4`) precaches all 5 routes, their `/_next/static/` JS/CSS chunks, Smart Fridge ONNX, MediaPipe WASM/models, and local assets.
- Installable standalone web app via `/manifest.webmanifest`.

---

## 🛠️ Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9, Tailwind CSS v4
- **Hybrid AI & Security:** Firebase SDK v13 (`firebase/ai` `GoogleAIBackend`, `firebase/app-check` `ReCaptchaEnterpriseProvider`), Chrome Built-in AI (`LanguageModel` / Gemini Nano), `gemini-3.5-flash-lite`
- **Edge Computer Vision:** ONNX Runtime Web (`onnxruntime-web` WebGPU/WASM in Web Worker), MediaPipe Tasks Vision (`@mediapipe/tasks-vision`)
- **Offline Storage & PWA:** IndexedDB (`nutrisight-ar`), Service Worker (`public/sw.js`), Web App Manifest (`src/app/manifest.ts`)

---

## 🚀 Getting Started

### Prerequisites

1. **Node.js >= 20.9.0**
2. **Desktop Chrome** (primary platform for on-device Gemini Nano offline demo)
3. **Firebase Project** with **Firebase AI Logic** and **App Check (reCAPTCHA Enterprise)** enabled

### Installation

```bash
# Clone the repository
git clone https://github.com/chanhduc321-cmd/flow-sense-ar.git
cd flow-sense-ar

# Install dependencies
npm install

# Download Smart Fridge YOLO11n ONNX & MediaPipe WASM/models into public/
npm run setup:vision

# Configure environment variables
cp .env.example .env.local
# Edit .env.local with your Firebase & App Check keys

# Run development server
npm run dev
```

Open `http://localhost:3000` in Desktop Chrome.

### Environment Variables (`.env.local`)

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_RECAPTCHA_V3_SITE_KEY=
NEXT_PUBLIC_FIREBASE_CLOUD_MODEL=gemini-3.5-flash-lite
# Optional for local development on localhost:
NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN=
# Optional for phone camera testing via HTTPS tunnel (ngrok):
NUTRISIGHT_DEV_TUNNEL_HOST=
```

### Verification Commands

```bash
npm run typecheck
npm run lint
npm run build
```

---

## 📖 How to Use (Quick 5-Minute Test)

1. **Onboard & Plan (`/plan`):** Click **Get started** on `/`, optionally save your local profile, pick **Meal Plan**, set servings/preferences, and click **Create Plan** (generates `#FS-XXXX` in ~2s via `gemini-3.5-flash-lite`).
2. **Sense (`/scan`):** Tap the circular shutter to start the camera. Sweep over ingredients for **60 FPS YOLO11n AR**, tap items directly on the transparent left checklist, or tap **AI Focus** to freeze a frame and detect any ingredient with Gemini `box2d` bounding boxes.
3. **Adapt Offline (`/adapt`):** Disconnect Wi-Fi (or toggle **Network → Offline** in DevTools). Click **Adapt Menu** — **Gemini Nano (`ONLY_ON_DEVICE`)** adapts your menu and suggests substitutions completely offline, reflected live in `InferenceMonitor`.
4. **Execute & QC (`/cook`):** Reconnect Wi-Fi (or generate a local Nano draft offline), tap through the interactive cooking timeline, inspect **History** for the full Hybrid AI audit trail, and click **Finish Cooking**.

---

## 📁 Project Structure

```text
flow-sense-ar/
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Landing page (2-column hero, 5-phase backbone, FAQ)
│   │   ├── layout.tsx                       # Root layout, Nunito font, SiteHeader, InferenceMonitor
│   │   ├── manifest.ts                      # Installable PWA Web App Manifest
│   │   ├── plan/page.tsx                    # 01 · Plan route
│   │   ├── scan/page.tsx                    # 02 · Sense (AR Camera) route
│   │   ├── adapt/page.tsx                   # 03 · Adapt (Hybrid Nano/Cloud) route
│   │   └── cook/page.tsx                    # 04–05 · Execute & QC route
│   ├── components/
│   │   ├── SiteHeader.tsx                   # Dual-mode LandingHeader / AppHeader
│   │   ├── ProfileOnboardingModal.tsx       # Local UserProfile onboarding modal
│   │   ├── ActiveSessionPill.tsx            # Live User · #FS-XXXX header badge
│   │   ├── RoutingStatusBar.tsx             # Context Evaluator badge + 1-time Cloud consent
│   │   ├── PlanWorkspace.tsx                # Plan Type selector, stepper, Cloud/Nano generation
│   │   ├── ArHudScanner.tsx                 # Camera, YOLO11n/Lite0 loop, IoU tracker
│   │   ├── ScannerHudChrome.tsx             # Snapchat-style HUD + 1-tap transparent left list
│   │   ├── FrozenFocusOverlay.tsx           # Freeze Frame + Gemini box2d + quantity stepper
│   │   ├── InventoryTray.tsx                # Full inventory editor, manual add, undo, reset
│   │   ├── AdaptWorkspace.tsx               # Pantry coverage meter + animated AI Thinking Card
│   │   ├── CookWorkspace.tsx                # Interactive step checklist + Recipes tab
│   │   ├── CookSessionModals.tsx            # Congratulation QC modal & Session History audit trail
│   │   └── InferenceMonitor.tsx             # Real-time Hybrid AI & FPS telemetry panel
│   └── lib/
│       ├── context-evaluator.ts             # Pure 3-tier Context Evaluator & score (0–100)
│       ├── ai-router.ts                     # Firebase AI Logic hybrid router + telemetry
│       ├── ai-local-prompts.ts              # Compact Nano Basic Local prompts & parsers
│       ├── ai-rate-limiter.ts               # Client-side Cloud burst & 429 circuit breaker
│       ├── firebase.ts                      # Firebase App, App Check, Chrome Nano availability
│       ├── inventory/inventory-store.ts     # Canonical IDs, token matching, state transitions
│       ├── storage/indexed-db.ts            # IndexedDB persistence (nutrisight-ar)
│       └── vision/                          # FoodDetector, SmartFridgeDetector, MediaPipe, Cloud Focus, Tracker, Overlay
├── public/
│   ├── sw.js                                # Offline Service Worker (flowsense-ar-v4)
│   ├── fridge-detector.mjs                  # Dedicated YOLO11n Web Worker
│   ├── icon.svg                             # PWA app icon
│   └── scenes/counter-wide.webp             # Hero preview scene
├── scripts/setup-vision.mjs                 # Fetches ONNX + MediaPipe binaries locally
└── docs/                                    # Master spec, source structure, AI prompts & release checklist
```

---

## 📊 Measured Performance

- **Smart Fridge YOLO11n (Web Worker, Desktop Chrome smoke test — see [`docs/smart-fridge-trial.md`](docs/smart-fridge-trial.md)):** `42–50 ms` p50 latency · `9–11` detect FPS · **`60` Canvas FPS** (online and offline)
- **Cloud Plan / Focus Scan (`gemini-3.5-flash-lite`, manual verification):** ~`2 s` typical latency
- **On-Device Adaptation (Gemini Nano):** Verified working offline on Desktop Chrome; repeated identical inputs served from in-memory cache (`0 ms` cache hit)

---

## 🐛 Known Limitations

- **On-Device Gemini Nano:** Requires Desktop Chrome with Built-in AI (`LanguageModel`) available; non-Nano browsers automatically fall back to Firebase Gemini Cloud after one-time user consent.
- **Cloud Focus Scan (`box2d`):** Requires internet (`ONLY_IN_CLOUD`); when offline, the shutter falls back to local MediaPipe Lite2 Focus Scan while 30-class YOLO11n and the 1-tap checklist continue working.

---

## 🛣️ Roadmap

- [ ] Custom fine-tuned vertical `.onnx`/`.tflite` detectors plugged into `FoodDetector` for **Retail Shelf Audits** & **Field QA**
- [ ] Native `BarcodeDetector` fusion for packaged goods
- [ ] Post-execution photo verification in `05 · QC`

---

## 📄 License & Attribution

FlowSense AR source code is released under the [MIT License](LICENSE).

- **Smart Fridge YOLO11n weights** (downloaded locally via `npm run setup:vision`, not vendored in git): [`BeimingJingli/smart-fridge-yolo11n`](https://huggingface.co/BeimingJingli/smart-fridge-yolo11n) (AGPL-3.0; training dataset: fridge food images v14, CC BY 4.0).
- **MediaPipe EfficientDet models & WASM:** Google MediaPipe Tasks Vision (Apache-2.0).

---

## 🔗 Docs & References

- [Master Specification](docs/master-specification.md)
- [Source Structure](docs/source-structure.md)
- [AI Prompts](docs/ai-prompts.md)
- [Smart Fridge YOLO11n Trial](docs/smart-fridge-trial.md)

---

**Built for the #BuildHybridAI 2026 — Google Firebase Hackathon**

# FlowSense AR — Devpost Submission Draft (#BuildHybridAI 2026)

- **Live Demo:** https://flow-sense-ar.vercel.app
- **GitHub:** https://github.com/chanhduc321-cmd/flow-sense-ar
- **Video Demo (YouTube):** https://www.youtube.com/watch?v=Ap2MWHp73tY

## Tagline (≤ 60 chars)
**See what you have. Know what to do. Offline-first Hybrid AI.**

---

## Inspiration
Most AI apps break the moment you walk into a basement supermarket, a wet market, or a field site with flaky signal — or they burn cloud tokens streaming video frames for simple tasks. We built **FlowSense AR** around a simple question: *what if the user never had to worry about online vs. offline, or cloud vs. local models, because an intelligent orchestration layer chose the right model automatically?*

While our first reference vertical is **grocery shopping and meal preparation**, FlowSense AR is architected as a reusable **5-phase Hybrid AI Closed-Loop Backbone (`Plan → Sense → Adapt → Execute → QC`)** that can be re-targeted to retail shelf audits, field maintenance, factory defect QA, or home healthcare triage simply by swapping the vision model and prompts.

---

## What It Does
FlowSense AR guides a user through one continuous, session-persistent workflow (tracked by a persistent **User Profile** and human-readable **Plan ID** like `#FS-1129-A4F2` in IndexedDB):

1. **Plan (`/plan`):** Define servings, budget, prep time, and preferences (auto-prefilled from the user's local profile). Our **Context Evaluator** scores task complexity (`0–100`): online, it routes complex menu + shopping checklist synthesis to **Gemini Cloud (`gemini-3.5-flash-lite`, ~2s)**; offline on a Nano-capable browser, it generates a compact **Basic Local Draft** with **Gemini Nano** and offers a one-click **Enrich with Cloud** upgrade once connectivity returns.
2. **Sense (`/scan`):** Sweep your camera over real ingredients using our **2-tier Hybrid Vision stack**:
   - **Tier 1 (Local Realtime AR — 60 FPS HUD, 100% offline):** Runs a 30-class **Smart Fridge YOLO11n ONNX** model in a dedicated **Web Worker** (WebGPU with WASM fallback, ~42–50 ms p50) behind a swappable `FoodDetector` interface, with IoU tracking (`0.35`, `750 ms` stability lock), live HUD progress bar (`X/N collected`), and a collapsible floating checklist.
   - **Tier 2 (On-Demand AI Focus Scan — Freeze Frame + Gemini `box2d`):** Tap the central Snapchat-style shutter to freeze a frame, send a single compressed JPEG to `gemini-3.5-flash-lite` (`ONLY_IN_CLOUD`), draw **2D bounding boxes** (`[ymin, xmin, ymax, xmax]`) on the frozen snapshot, and adjust quantities (`− / +`) with checkboxes before adding to Inventory. When offline, the shutter automatically falls back to local MediaPipe Lite2 Focus Scan while YOLO11n + 1-tap checklist continue uninterrupted.
3. **Adapt (`/adapt`):** Compares confirmed inventory against the original plan using **Firebase AI Logic `InferenceMode.PREFER_ON_DEVICE`** (or strict `ONLY_ON_DEVICE` when offline). Gemini Nano suggests dish adaptations and ingredient substitutions locally with zero network latency — and automatically falls back to Cloud when online on non-Nano devices.
4. **Execute (`/cook`):** Synthesizes the original plan, confirmed pantry inventory, and accepted adaptation into a structured cooking timeline with task dependencies (Cloud online, or compact Nano Local Draft offline + *Enrich with Cloud*).
5. **QC & Transparency (`InferenceMonitor` + `RoutingStatusBar`):** Every AI action displays its real SDK `inferenceSource` (`on_device` vs `in_cloud`), complexity score (`0–100`), routing reason, latency, cache hits, detection/canvas FPS, and Service Worker offline readiness — with zero mocked metrics.

---

## How We Built It
- **Firebase AI Logic (`firebase/ai`):** Uses all three official hybrid inference modes (`ONLY_IN_CLOUD`, `ONLY_ON_DEVICE`, `PREFER_ON_DEVICE`) with `GoogleAIBackend` and **Firebase App Check (`ReCaptchaEnterpriseProvider`)** protecting every Cloud request.
- **3-Tier Context-Aware Orchestrator (`src/lib/context-evaluator.ts`):** Pure, testable routing engine evaluating `(task, complexityScore 0–100, network, nanoStatus, cloudConsent, routingPreference)`:
  - *Tier 1 (No Nano):* One-time privacy-first Cloud permission stored in `localStorage` → `ONLY_IN_CLOUD`.
  - *Tier 2 (Nano Ready + Offline / Strict Local):* `ONLY_ON_DEVICE` without touching App Check or network.
  - *Tier 3 (Nano Ready + Online + Auto Hybrid):* `score < 50` → `PREFER_ON_DEVICE` (SDK dynamic fallback); `score ≥ 50` → `ONLY_IN_CLOUD`.
- **Edge Computer Vision:** Next.js 16 (App Router, TypeScript, Tailwind CSS v4), ONNX Runtime WebGPU/WASM in a dedicated Web Worker (`SmartFridgeDetector` — 30 grocery classes, 10.13 MB) + MediaPipe Tasks Vision (`EfficientDet-Lite0/2`) behind the pluggable `FoodDetector` interface.
- **Offline-First Storage:** IndexedDB (`nutrisight-ar`) for User Profile, active Plan ID, confirmed inventory, adaptations, cooking plans, and real telemetry; Service Worker (`public/sw.js`) precaching app routes, ONNX/MediaPipe models, and WASM binaries.

---

## Challenges We Ran Into
- **Preventing false positives from poisoning AI context:** Raw object detection flickers when panning a camera. We introduced a `detected → confirmed` human-in-the-loop boundary with IoU locking (`750 ms`) so only confirmed inventory ever reaches Gemini Nano or Cloud.
- **Breaking out of COCO's 10-food-label limit without killing FPS:** Moving Smart Fridge YOLO11n (30 real grocery classes) into a dedicated Web Worker with `ImageBitmap` zero-copy transfer lifted the AR HUD from ~28 FPS to a smooth **60 FPS**, while pairing it with 1-frame Freeze Frame Gemini `box2d` Vision covers virtually any long-tail ingredient.
- **Reliable JSON from compact on-device models:** Gemini Nano has tighter context limits than Cloud models, so we separated compact local prompts and resilient fallback parsers (`src/lib/ai-local-prompts.ts`) from full Cloud schemas.

---

## Accomplishments That We're Proud Of
- **True offline continuity:** Turning off Wi-Fi mid-shopping keeps 60 FPS AR scanning, inventory persistence, and Gemini Nano menu adaptation running seamlessly — verified live on Desktop Chrome.
- **Honest, real-time hybrid telemetry:** Every badge and counter in `InferenceMonitor` reads the actual `result.response.inferenceSource` from Firebase AI Logic.
- **Reusable architecture:** The `Plan → Sense → Adapt → Execute → QC` backbone and `Context Evaluator` are decoupled from the culinary domain.

---

## What's Next
- Custom fine-tuned vertical `.tflite`/`.onnx` models plugged into `FoodDetector` for **Retail Shelf Audits** and **Field Service QA**.
- Barcode/OCR fusion via native browser APIs for packaged inventory.
- Expanded `QC` verification step capturing post-execution photos to close the continuous improvement loop.

---

## Attribution
- Smart Fridge YOLO11n weights (`BeimingJingli/smart-fridge-yolo11n`, AGPL-3.0; dataset: fridge food images v14, CC BY 4.0).

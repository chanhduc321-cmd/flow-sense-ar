# FlowSense AR source structure

The [master specification](master-specification.md) defines product behavior and acceptance criteria. This guide maps the implemented **Plan → Sense → Adapt → Execute → QC** architecture to source files so both humans and coding agents can navigate cleanly. See [README](../README.md) for local setup and [milestone checklists](task/README.md) for verification status.

## App Routes (`src/app/`)

| Path | Responsibility |
| --- | --- |
| [`src/app/layout.tsx`](../src/app/layout.tsx) | Root layout, `Nunito` font (`next/font/google`), metadata, `<SiteHeader />`, and global `<InferenceMonitor />`. |
| [`src/app/manifest.ts`](../src/app/manifest.ts) | PWA Web App Manifest (`/manifest.webmanifest`, standalone mode, theme `#0c1712`, icon `/icon.svg`). |
| [`src/app/page.tsx`](../src/app/page.tsx) | Product landing page at `/` (2-column hero, capabilities, 5-phase backbone, vertical use cases, about, FAQ, footer). |
| [`src/app/plan/page.tsx`](../src/app/plan/page.tsx) | **Plan** route (`/plan`) — Plan Type selector, user greeting, active `#PlanID` resume bar, and meal plan generation. |
| [`src/app/scan/page.tsx`](../src/app/scan/page.tsx) | **Sense** route (`/scan`) — Snapchat-style AR camera scanner, 1-tap transparent left checklist, and Freeze Frame AI Focus Scan. |
| [`src/app/adapt/page.tsx`](../src/app/adapt/page.tsx) | **Adapt** route (`/adapt`) — local-first menu adaptation (`PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`) with pantry coverage meter. |
| [`src/app/cook/page.tsx`](../src/app/cook/page.tsx) | **Execute & QC** route (`/cook`) — interactive step-by-step cooking process, recipes tab, Session History audit trail, and Congratulation modal. |
| [`src/app/globals.css`](../src/app/globals.css) | Tailwind v4 import, Smoked Forest Glass tokens (`.glass-hud`), `.hud-scroll`, and custom scrollbars. |

## UI Components (`src/components/`)

| Path | Responsibility |
| --- | --- |
| [`src/components/SiteHeader.tsx`](../src/components/SiteHeader.tsx) | Dual-mode header: `LandingHeader` on `/` (`Product · How it works · Use cases · About` + `GetStartedButton`) and 3-column `AppHeader` (`← Back · Step · ActiveSessionPill`) inside the app. |
| [`src/components/GetStartedButton.tsx`](../src/components/GetStartedButton.tsx) | Smart CTA that navigates to `/plan` if a `UserProfile` exists, or opens `ProfileOnboardingModal` otherwise. |
| [`src/components/ProfileOnboardingModal.tsx`](../src/components/ProfileOnboardingModal.tsx) | Accessible modal for saving/editing local `UserProfile` (`displayName`, `defaultServings`, `dietaryPreferences`, `defaultBudget`). |
| [`src/components/ActiveSessionPill.tsx`](../src/components/ActiveSessionPill.tsx) | Live header pill displaying current `User · #FS-XXXX` from IndexedDB (`SESSION_EVENT`). |
| [`src/components/PlanWorkspace.tsx`](../src/components/PlanWorkspace.tsx) | Plan Type selector (`Meal Plan` active, other verticals *Soon*), stepper form, Context Evaluator routing, Nano Basic Local draft + *Enrich with Cloud*, and Review card. |
| [`src/components/ArHudScanner.tsx`](../src/components/ArHudScanner.tsx) | Camera lifecycle, Smart Fridge YOLO11n / MediaPipe Lite0 detection loop, IoU tracker, HiDPI canvas HUD, 1-tap checklist toggling, and Cloud Focus Scan orchestration. |
| [`src/components/ScannerHudChrome.tsx`](../src/components/ScannerHudChrome.tsx) | Snapchat-style camera HUD overlay: top-left transparent `X/N` pill + 1-tap vertical checklist, top-right Settings gear, and bottom dock (Inventory · Circular Shutter · Done →). |
| [`src/components/FrozenFocusOverlay.tsx`](../src/components/FrozenFocusOverlay.tsx) | Frozen snapshot overlay drawing Gemini `box2d` bounding boxes + interactive Review dock (checkbox + `− / +` quantity stepper + batch confirm). |
| [`src/components/InventoryTray.tsx`](../src/components/InventoryTray.tsx) | Full inventory editor dialog: confirm pending detections, manual ingredient entry, quantity/unit edits, undo, and reset. |
| [`src/components/AdaptWorkspace.tsx`](../src/components/AdaptWorkspace.tsx) | Pantry coverage meter, Nano preparation, animated Hybrid AI Thinking Card, empty/all-ready guards, Skip to Cook escape hatch, and substitution review. |
| [`src/components/CookWorkspace.tsx`](../src/components/CookWorkspace.tsx) | Compact session summary strip, animated Thinking Card, `Process` interactive step checklist + `Recipes & Details` tab, and Finish Cooking trigger. |
| [`src/components/CookSessionModals.tsx`](../src/components/CookSessionModals.tsx) | `CongratulationModal` (QC session summary + Start New Plan) and `SessionHistoryModal` (`Plan → Sense → Adapt → Execute` AI audit trail). |
| [`src/components/RoutingStatusBar.tsx`](../src/components/RoutingStatusBar.tsx) | Shared `RoutingDecision` badge (`Mode · Score/100 · Reason`), 1-time Cloud consent banner, and `Auto Hybrid` / `Strict Local` toggle (`useRoutingPrefs`). |
| [`src/components/InferenceMonitor.tsx`](../src/components/InferenceMonitor.tsx) | Persistent expandable telemetry HUD showing real inference source, last routing decision, Nano availability, call counts, latency, FPS, and offline cache readiness. |

## Core Libraries (`src/lib/`)

| Path | Responsibility |
| --- | --- |
| [`src/lib/context-evaluator.ts`](../src/lib/context-evaluator.ts) | Pure 3-tier Context Evaluator (`evaluateContext`), complexity scoring (`0–100`), and `localStorage` persistence for Cloud consent & routing preference. |
| [`src/lib/ai-router.ts`](../src/lib/ai-router.ts) | Firebase AI Logic router (`generateInitialPlan`, `adaptMenuLocally`, `generateFinalCookingPlan`) with `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `ONLY_IN_CLOUD`, caching, `AbortController`, timeouts (`120s`), and telemetry/routing events. |
| [`src/lib/ai-local-prompts.ts`](../src/lib/ai-local-prompts.ts) | Compact Gemini Nano prompts and resilient fallback parsers for offline Basic Local Drafts (`Plan` & `Cook`). |
| [`src/lib/ai-rate-limiter.ts`](../src/lib/ai-rate-limiter.ts) | Client-side Cloud cooldown, per-minute/daily burst protection, and 429 circuit breaker. |
| [`src/lib/firebase.ts`](../src/lib/firebase.ts) | Firebase App, App Check (`ReCaptchaEnterpriseProvider`, localhost debug token support), `getAI` (`GoogleAIBackend`), default cloud model (`gemini-3.5-flash-lite`), and Chrome Prompt API Nano availability checks. |
| [`src/lib/types/meal-workflow.ts`](../src/lib/types/meal-workflow.ts) | Shared TypeScript types (`UserProfile`, `MealPlan`, `MenuAdaptation`, `CookingPlan`, `TelemetryStats`), `generateReadablePlanId()`, and sample plan fixture. |
| [`src/lib/inventory/inventory-store.ts`](../src/lib/inventory/inventory-store.ts) | Canonical ingredient normalization, deduplication, and `detected → confirmed` state transitions. |
| [`src/lib/storage/indexed-db.ts`](../src/lib/storage/indexed-db.ts) | IndexedDB (`nutrisight-ar`) persistence for User Profile, meal plans, inventory, adaptations, cooking plans, telemetry, and `resetActiveSession()`. |
| [`src/lib/vision/food-detector.ts`](../src/lib/vision/food-detector.ts) | Swappable `FoodDetector` interface and `FoodDetection` contract. |
| [`src/lib/vision/smart-fridge-detector.ts`](../src/lib/vision/smart-fridge-detector.ts) | Primary 30-class YOLO11n ONNX detector adapter communicating with the `public/fridge-detector.mjs` Web Worker. |
| [`src/lib/vision/mediapipe-food-detector.ts`](../src/lib/vision/mediapipe-food-detector.ts) | Fallback MediaPipe Tasks Vision adapter (`EfficientDet-Lite0` realtime + `EfficientDet-Lite2` Local Focus Scan). |
| [`src/lib/vision/cloud-focus-scan.ts`](../src/lib/vision/cloud-focus-scan.ts) | 1-frame `<video>` JPEG capture, multimodal `gemini-3.5-flash-lite` (`ONLY_IN_CLOUD`) call, `box2d` parsing & quantity aggregation, and Cloud telemetry recording. |
| [`src/lib/vision/object-tracker.ts`](../src/lib/vision/object-tracker.ts) | IoU (`0.35`) multi-frame object tracker with persistence (`300ms`) and stability lock (`750ms`). |
| [`src/lib/vision/overlay.ts`](../src/lib/vision/overlay.ts) | `object-fit` coordinate mapping, mirror handling, and LERP (`0.25`) AR HUD drawing. |

## Public Assets, Workers & Scripts

| Path | Responsibility |
| --- | --- |
| [`public/sw.js`](../public/sw.js) | Service Worker (`flowsense-ar-v7`) precaching all 5 app routes + their `/_next/static/` chunks & CSS fonts, isolating RSC payloads from HTML routes, plus Smart Fridge ONNX, MediaPipe WASM/models, and local images. |
| [`public/fridge-detector.mjs`](../public/fridge-detector.mjs) | Dedicated Web Worker running Smart Fridge YOLO11n (`model.onnx`, `0.45` preview confidence, IoU `0.45` NMS) via ONNX Runtime WebGPU/WASM. The tracker uses `0.65` confidence to lock. |
| [`public/icon.svg`](../public/icon.svg) & [`public/scenes/counter-wide.webp`](../public/scenes/counter-wide.webp) | PWA brand icon and hero preview scene image. |
| [`scripts/setup-vision.mjs`](../scripts/setup-vision.mjs) | Downloads Smart Fridge ONNX + MediaPipe `.tflite` models and copies WASM binaries into `public/fridge/` and `public/mediapipe/` (gitignored). |
| [`next.config.ts`](../next.config.ts) & [`eslint.config.mjs`](../eslint.config.mjs) | Next.js config (`allowedDevOrigins` for ngrok) and ESLint v9 flat config (ignoring `.next`, `public/mediapipe`, `public/fridge`, `demo`). |

## Module Boundaries

- **Routes & Workspaces:** Route files assemble workspaces; `ArHudScanner.tsx` coordinates camera + canvas while `ScannerHudChrome.tsx` and `FrozenFocusOverlay.tsx` own HUD presentation.
- **Vision Stack:** `FoodDetector` returns per-frame detections (`SmartFridgeDetector` or `MediaPipeFoodDetector`); `ObjectTracker` owns temporary visual track IDs; `overlay.ts` maps coordinates; `cloud-focus-scan.ts` handles on-demand multimodal snapshots.
- **Inventory & Session:** `inventory-store.ts` owns canonical ingredient IDs and confirmed quantities; `indexed-db.ts` persists User Profile, active `#PlanID`, and workflow state across reloads.
- **Hybrid AI Orchestration:** `context-evaluator.ts` computes pure 3-tier routing decisions and complexity scores; `ai-router.ts` executes Firebase AI Logic calls with `ai-rate-limiter.ts` protection and emits real telemetry/routing events.

## End-to-End Flow & AI Focus Scan Pipeline

The app header (`SiteHeader.tsx`) provides a Home link and direct 4-step navigation (`1. Plan · 2. Scan · 3. Adapt · 4. Cook`) so users can jump between phases without stepping backward sequentially.

```mermaid
flowchart TD
  Start(["Home /"]) --> Header["App Header: Home + Stepper (1.Plan · 2.Scan · 3.Adapt · 4.Cook)"]

  subgraph P1["1. Plan (/plan)"]
    PlanForm["Servings, prep time, budget, preferences"] --> PlanEval["Context Evaluator (0-100)"]
    PlanEval -->|"Text: Nano / Hybrid"| PlanAI["Generate Meal Plan + Required Ingredients"]
  end

  subgraph P2["2. Sense / Scan (/scan)"]
    ScanEntry{"Image source"}
    ScanEntry -->|"Live Camera"| LiveCam["Camera Live (YOLO11n / MediaPipe Lite0)"]
    LiveCam -->|"AI Focus Shutter"| CaptureCam["Capture 1 video frame"]
    ScanEntry -->|"Upload Photo (Local)"| UploadImg["Read & resize local image (max 960px JPEG)"]

    CaptureCam --> Phase1["Phase 1: Captured (Show image)"]
    UploadImg --> Phase1
    Phase1 -->|"~320ms"| Phase2["Phase 2: Scanning (Laser sweep + Gemini Cloud)"]
    Phase2 -->|"Done & >= 850ms"| Phase3["Phase 3: Detected (box2d overlays + Review Dock)"]
    Phase3 -->|"Select & adjust quantities"| SaveInv["Save Inventory (IndexedDB)"]

    LiveCam -->|"Offline / Local Focus"| LocalDetect["MediaPipe Lite2 / YOLO11n On-device"]
    LocalDetect --> SaveInv
  end

  subgraph P3["3. Adapt (/adapt)"]
    LoadInv["Compare Meal Plan vs Inventory"] --> AdaptEval["Context Evaluator (PREFER_ON_DEVICE)"]
    AdaptEval -->|"Prefer Gemini Nano (Text)"| AdaptAI["Suggest substitutions & pantry coverage"]
    AdaptEval -->|"Offline / Cloud Fallback"| AdaptAI
  end

  subgraph P4["4. Execute & QC (/cook)"]
    CookEval["Context Evaluator"] --> CookAI["Generate step-by-step cooking guide"]
    CookAI --> Checklist["Interactive step checklist + Session History"]
    Checklist --> Done(["Finish Cooking (Congratulation Modal)"])
  end

  Header --> P1
  PlanAI --> P2
  SaveInv --> P3
  AdaptAI --> P4
```

### Ephemeral Image Handling (No Firebase Storage)

- **In-flight inference only:** `runCloudFocusScan()` resizes the frame or uploaded image to at most `960px` wide (JPEG, `0.82` quality) and sends it as `inlineData` in `model.generateContent()` via Firebase AI Logic (`ONLY_IN_CLOUD`).
- **No cloud persistence:** Images are never uploaded to Firebase Storage or saved in Firestore.
- **Client lifecycle:** `frozenSnapshot` lives only in React state inside `ArHudScanner.tsx` while `FrozenFocusOverlay` is open and is cleared on `clearFrozenFocus()`. Only confirmed text inventory items (`name`, `quantity`, `unit`) are persisted in IndexedDB (`nutrisight-ar`).

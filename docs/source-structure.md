# FlowSense AR source structure

The [master specification](master-specification.md) defines product behavior and acceptance criteria. This guide maps the implemented **Plan → Sense → Adapt → Execute → QC** architecture to source files. See [README](../README.md) for local setup and [milestone checklists](task/README.md) for verification status.

## App Routes (`src/app/`)

| Path | Responsibility |
| --- | --- |
| [`src/app/layout.tsx`](../src/app/layout.tsx) | Root layout, metadata, top navigation, and global `InferenceMonitor`. |
| [`src/app/page.tsx`](../src/app/page.tsx) | Overview landing page introducing FlowSense AR as a 5-phase Hybrid AI Closed-Loop Engine (with Culinary & Market Prep as Demo Vertical #1). |
| [`src/app/plan/page.tsx`](../src/app/plan/page.tsx) | **Plan** route (`/plan`) — initial meal planning via Context Evaluator (Cloud or offline Nano local draft). |
| [`src/app/scan/page.tsx`](../src/app/scan/page.tsx) | **Sense** route (`/scan`) — live AR camera scanner, Focus Scan, and visual inventory confirmation. |
| [`src/app/adapt/page.tsx`](../src/app/adapt/page.tsx) | **Adapt** route (`/adapt`) — local-first menu adaptation (`PREFER_ON_DEVICE` / `ONLY_ON_DEVICE`). |
| [`src/app/cook/page.tsx`](../src/app/cook/page.tsx) | **Execute** route (`/cook`) — final cooking plan & timeline synthesis (Cloud or offline Nano local draft). |
| [`src/app/globals.css`](../src/app/globals.css) | Tailwind v4 import and global dark theme styles. |

## UI Components (`src/components/`)

| Path | Responsibility |
| --- | --- |
| [`src/components/PlanWorkspace.tsx`](../src/components/PlanWorkspace.tsx) | Plan input form, Context Evaluator routing, Nano Basic Local draft + *Enrich with Cloud*, and saved checklist view. |
| [`src/components/ArHudScanner.tsx`](../src/components/ArHudScanner.tsx) | Camera stream lifecycle, throttled MediaPipe detection, IoU tracker coordination, HiDPI canvas HUD, and 1-frame Focus Scan. |
| [`src/components/InventoryTray.tsx`](../src/components/InventoryTray.tsx) | Missing-items checklist, pending/confirmed inventory management, manual entry, quantity edits, undo, and reset. |
| [`src/components/AdaptWorkspace.tsx`](../src/components/AdaptWorkspace.tsx) | Nano model preparation, hybrid adaptation execution, substitution review, and acceptance flow. |
| [`src/components/CookWorkspace.tsx`](../src/components/CookWorkspace.tsx) | Final cooking plan generation, Cloud enrichment from local drafts, recipe cards, dependencies, and timeline view. |
| [`src/components/RoutingStatusBar.tsx`](../src/components/RoutingStatusBar.tsx) | Shared `RoutingDecision` badge (`Mode · Score/100 · Reason`), 1-time Cloud consent banner, and `Auto Hybrid` / `Strict Local` toggle (`useRoutingPrefs`). |
| [`src/components/InferenceMonitor.tsx`](../src/components/InferenceMonitor.tsx) | Persistent expandable telemetry HUD showing real inference source, last routing decision, Nano availability, call counts, latency, FPS, and offline cache readiness. |

## Core Libraries (`src/lib/`)

| Path | Responsibility |
| --- | --- |
| [`src/lib/context-evaluator.ts`](../src/lib/context-evaluator.ts) | Pure 3-tier Context Evaluator (`evaluateContext`), complexity scoring (`0–100`), and `localStorage` persistence for Cloud consent & routing preference. |
| [`src/lib/ai-router.ts`](../src/lib/ai-router.ts) | Firebase AI Logic router (`generateInitialPlan`, `adaptMenuLocally`, `generateFinalCookingPlan`) with `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `ONLY_IN_CLOUD`, caching, `AbortController`, timeouts, and telemetry/routing events. |
| [`src/lib/ai-local-prompts.ts`](../src/lib/ai-local-prompts.ts) | Compact Gemini Nano prompts and resilient fallback parsers for offline Basic Local Drafts (`Plan` & `Cook`). |
| [`src/lib/firebase.ts`](../src/lib/firebase.ts) | Firebase App, App Check (`ReCaptchaEnterpriseProvider`), `getAI` (`GoogleAIBackend`), default cloud model (`gemini-3.5-flash-lite`), and Chrome Prompt API Nano availability checks. |
| [`src/lib/types/meal-workflow.ts`](../src/lib/types/meal-workflow.ts) | Shared TypeScript types for MealPlan, MenuAdaptation, CookingPlan, TelemetryStats, and sample plan fixture. |
| [`src/lib/inventory/inventory-store.ts`](../src/lib/inventory/inventory-store.ts) | Canonical ingredient normalization, deduplication, and `detected → confirmed` state transitions. |
| [`src/lib/storage/indexed-db.ts`](../src/lib/storage/indexed-db.ts) | IndexedDB (`nutrisight-ar`) persistence for meal plans, inventory, adaptations, cooking plans, and telemetry. |
| [`src/lib/vision/food-detector.ts`](../src/lib/vision/food-detector.ts) | Swappable `FoodDetector` interface and `FoodDetection` contract. |
| [`src/lib/vision/mediapipe-food-detector.ts`](../src/lib/vision/mediapipe-food-detector.ts) | MediaPipe Tasks Vision adapter (`EfficientDet-Lite0` realtime + `EfficientDet-Lite2` Focus Scan) with food-label filtering. |
| [`src/lib/vision/object-tracker.ts`](../src/lib/vision/object-tracker.ts) | IoU (`0.35`) multi-frame object tracker with persistence (`300ms`) and stability lock (`750ms`). |
| [`src/lib/vision/overlay.ts`](../src/lib/vision/overlay.ts) | `object-fit` coordinate mapping, mirror handling, and LERP (`0.25`) AR HUD drawing. |

## Assets & Configuration

| Path | Responsibility |
| --- | --- |
| [`public/sw.js`](../public/sw.js) | Service Worker (`flowsense-ar-v2`) precaching app routes, MediaPipe WASM, and `.tflite` models for offline execution. |
| [`scripts/setup-vision.mjs`](../scripts/setup-vision.mjs) | Downloads MediaPipe `.tflite` models and copies WASM binaries into `public/mediapipe/` (gitignored). |
| [`next.config.ts`](../next.config.ts) | Next.js config including `allowedDevOrigins` for HTTPS tunnel mobile testing. |
| [`.env.example`](../.env.example) | Template for Firebase keys, App Check site key, and Cloud model name. |

## Module Boundaries

- **Routes & Workspaces:** Route files assemble workspaces; `ArHudScanner.tsx` owns camera and canvas scheduling.
- **Vision Stack:** `FoodDetector` returns per-frame detections; `ObjectTracker` owns temporary visual track IDs; `overlay.ts` maps coordinates to canvas.
- **Inventory:** `inventory-store.ts` owns canonical ingredient IDs and confirmed quantities; IndexedDB persists all workflow state across reloads.
- **Hybrid AI Orchestration:** `context-evaluator.ts` computes routing decisions purely from context; `ai-router.ts` executes Firebase AI Logic calls and emits measured telemetry and routing events.

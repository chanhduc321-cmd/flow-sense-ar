# PantryLens AR source structure

The [master specification](master-specification.md) defines product behavior and acceptance criteria. This guide maps that work to source files. The [README](../README.md) tracks implementation status and local setup.

## Current source

| Path | Responsibility |
| --- | --- |
| [`src/app/layout.tsx`](../src/app/layout.tsx) | Root layout, application metadata, and shared navigation. |
| [`src/app/page.tsx`](../src/app/page.tsx) | Overview route at `/`. |
| [`src/app/scan/page.tsx`](../src/app/scan/page.tsx) | Market camera entry point at `/scan`. |
| [`src/app/globals.css`](../src/app/globals.css) | Tailwind import and global styles. |
| [`src/components/ArHudScanner.tsx`](../src/components/ArHudScanner.tsx) | Client-side camera permission, video preview, and stream lifecycle. The phone preview has been tested through ngrok. |
| [`scripts/setup-vision.mjs`](../scripts/setup-vision.mjs) | Downloads EfficientDet-Lite0 and copies the installed MediaPipe package's WASM into `public/mediapipe/`. |
| [`next.config.ts`](../next.config.ts) | Configures the allowed development origin for the ngrok tunnel. |
| [`.env.example`](../.env.example) | Template for Firebase configuration and the cloud model name. |
| [`package.json`](../package.json) and [`package-lock.json`](../package-lock.json) | Dependencies and commands for development, typecheck, lint, build, and asset preparation. |

The vision setup script generates `public/mediapipe/efficientdet_lite0.tflite` and `public/mediapipe/wasm/`. These assets are gitignored.

## Planned source by milestone

| Milestone | Proposed path | Responsibility |
| --- | --- | --- |
| 1 · Camera and AR HUD | `src/lib/vision/food-detector.ts` | `FoodDetector` contract and the `FoodDetection` data returned to the scanner. |
| 1 · Camera and AR HUD | `src/lib/vision/mediapipe-food-detector.ts` | MediaPipe adapter, local model and WASM loading, food-label filtering, and video inference. |
| 1 · Camera and AR HUD | `src/lib/vision/object-tracker.ts` | IoU matching, temporary track IDs, and detection stability. |
| 1 · Camera and AR HUD | `src/lib/vision/overlay.ts` | Video-to-canvas coordinate mapping and bounding-box drawing. `ArHudScanner.tsx` owns the canvas and schedules rendering. |
| 2 · Visual Inventory | `src/lib/inventory/` | Canonical ingredient IDs, deduplication, quantity confirmation, and inventory actions. |
| 2 · Visual Inventory | `src/lib/storage/indexed-db.ts` | Local persistence, starting with the inventory and expanding to plans and settings as those features are implemented. |
| 3 · Gemini Nano | `src/lib/firebase.ts`, `src/lib/ai-router.ts`, `src/app/adapt/page.tsx` | Firebase initialization, on-device menu adaptation, and its route. |
| 4 · Gemini Cloud | `src/lib/ai-router.ts`, `src/app/plan/page.tsx`, `src/app/cook/page.tsx` | Initial meal planning and final cooking plans using the accepted adaptation and confirmed inventory. |
| 5 · Demo Polish | `src/components/InferenceMonitor.tsx`, `public/sw.js` | Inference telemetry UI and offline app asset caching. Verify offline readiness when testing Nano in Milestone 3. |

## Module boundaries

- Routes assemble screens. `ArHudScanner.tsx` manages the camera, passes sampled frames to the detector, and renders the current tracks.
- The detector returns labels, confidence, and boxes in video coordinates. Tracking assigns temporary IDs within the camera view. The overlay maps the boxes to the displayed video and canvas.
- Inventory uses canonical ingredient IDs and user-confirmed quantities. A stable track can suggest an inventory entry. Inventory persists through rescans and reloads independently of track IDs.
- The AI router receives the required plan, confirmed inventory, and accepted adaptation as explicit inputs. IndexedDB holds the application state.

## Where to resume

Continue Milestone 1 with the detector, then IoU tracking, then the canvas HUD. Verify the scanner end to end in desktop Chrome and check mobile camera behavior before starting Visual Inventory.

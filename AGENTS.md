# FlowSense AR

Read the [master specification](docs/master-specification.md) and [source structure](docs/source-structure.md) before changing product behavior. Follow the [milestone checklists](docs/task/README.md) and [improvement checklist](docs/improve/checklist.md), and verify changes against acceptance criteria before committing.

## Keep implementation simple

- **Build the smallest verifiable flow.** Introduce an abstraction, dependency, or extra layer only when it serves a current acceptance criterion, preserves a boundary required by the spec, or addresses a measured problem. Prefer direct calls and local logic by default. `FoodDetector` is a required boundary for replacing the vision model (`SmartFridgeDetector` YOLO11n Web Worker + `MediaPipeFoodDetector`).
- **Keep code close to its caller.** Keep route entry points in `src/app/` and scanner UI and coordination in `src/components/ArHudScanner.tsx` (with HUD chrome split into `ScannerHudChrome.tsx` and `FrozenFocusOverlay.tsx`). Put vision, inventory, context routing, and AI logic with distinct responsibilities in `src/lib/`. Keep camera, canvas, IndexedDB, and on-device APIs inside client components or client-side modules.
- **Give each kind of state one owner.** The detector returns per-frame observations. The tracker owns temporary visual IDs. The inventory owns persistent ingredient identities and confirmed quantities. `context-evaluator.ts` owns pure 3-tier routing decisions and complexity scoring (`0–100`). `ai-router.ts` executes Firebase AI Logic calls and emits real telemetry/routing events. Derive display values from their source state.
- **Use SDKs at their integration boundaries.** Check the installed MediaPipe, ONNX Runtime, and Firebase types and official documentation before using their APIs. Keep the AI router's functions named for the product workflows in the spec. Validate model output before using it as application data.
- **Measure before adding complexity for performance.** Throttle detection separately from canvas rendering. Keep Smart Fridge YOLO11n inference inside its dedicated Web Worker (`public/fridge-detector.mjs`).

## Verify the user flow

- Run `npm run typecheck`, `npm run lint`, and `npm run build` after implementation. Use desktop Chrome to verify camera and on-device behavior against the specification.
- Use `vercel:react-best-practices` when reviewing changes that span multiple TSX components. For the scanner, check state, effect cleanup, accessibility, and unnecessary renders.
- Use `vercel:verification` when checking a milestone end to end. Follow the milestone checklist for the expected behavior and the steps to verify it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

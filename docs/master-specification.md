# FlowSense AR — Hybrid AI Meal Planning & Visual Inventory

Build a Next.js (App Router, TypeScript, Tailwind CSS) web application named **FlowSense AR**, designed for the Google Firebase Hybrid AI Hackathon.

The application combines real-time computer vision, on-device Gemini Nano reasoning, and cloud-based Gemini planning into a continuous meal preparation workflow.

## 1. Product Workflow

Implement four connected phases:

**PLAN → MARKET → ADAPT → COOK**

### PLAN — Cloud Intelligence

The user provides:

- Number of people.
- Optional budget.
- Optional preparation time.
- Optional food preferences.

Gemini Cloud generates:

- Recommended menu.
- Recipes.
- Required ingredients.
- Estimated quantities.
- Shopping checklist.

Persist the original plan locally before entering Market mode.

### MARKET — Real-Time Visual Inventory

The user opens the camera and sweeps across available food ingredients.

The application must:

- Detect multiple supported food objects.
- Render real-time AR bounding boxes.
- Display food names and estimated calories per standard serving.
- Show whether an ingredient belongs to the original meal plan.
- Automatically collect stable ingredient detections into persistent inventory.
- Preserve collected ingredients after they leave the camera view.
- Allow manual confirmation, removal, and quantity adjustment.

### ADAPT — On-Device Gemini Nano

Use Gemini Nano to compare the original meal plan with the actual collected inventory.

Generate:

- Suggested dishes.
- Alternative menus.
- Ingredient substitutions.
- Missing ingredients.
- Short contextual recommendations.

This phase must function without an internet connection when the on-device model and application assets are ready.

### COOK — Cloud Intelligence

When connectivity is available, send the original plan, confirmed inventory, and accepted Nano suggestions to Gemini Cloud.

Generate a final cooking plan containing:

- Final menu.
- Recipe instructions.
- Confirmed serving sizes.
- Required additional ingredients.
- Cooking task dependencies.
- Estimated preparation timeline.

Do not regenerate the plan without using the existing application context.

## 2. Technology Stack

- Next.js App Router.
- TypeScript.
- Tailwind CSS.
- Firebase AI Logic SDK.
- Firebase App Check.
- @mediapipe/tasks-vision.
- lucide-react.
- IndexedDB for persistent local data.

Use a Firebase SDK version that supports Hybrid AI inference.

Configure Firebase in `src/lib/firebase.ts` using:

- `initializeApp`
- `initializeAppCheck`
- `ReCaptchaV3Provider`
- `getAI`
- `GoogleAIBackend`

Enable App Check debug mode only in development. Never commit debug tokens.

Configure the cloud model through environment variables.

Keep browser-specific APIs inside client components or client-side modules.

## 3. Local Computer Vision

Create an abstraction for object detection:

```typescript
interface FoodDetector {
  initialize(): Promise<void>;
  detect(
    frame: HTMLVideoElement,
    timestamp: number
  ): Promise<FoodDetection[]>;
  dispose(): void;
}
```

Implement MediaPipe EfficientDet-Lite0 as the initial detector.

Load model and WASM assets locally from:

- `/mediapipe/efficientdet_lite0.tflite`
- `/mediapipe/wasm/`

Use:

- VIDEO running mode.
- Initial confidence threshold of 0.45.
- Maximum 8 detection results.
- Supported food category filtering.

Do not assume that EfficientDet-Lite0 supports all food ingredients.

Expose the supported detection labels and keep the detector replaceable with a food-specific pretrained model.

Provide a manual Focus Scan or manual ingredient entry for unsupported objects.

Separate detection frequency from rendering frequency. Use throttling and a Web Worker where supported and beneficial.

## 4. Lightweight Object Tracking

Implement an IoU-based object tracker.

Requirements:

- Match objects across consecutive frames.
- Initial IoU threshold: 0.35.
- Initial persistence buffer: 300ms.
- Stable track IDs.
- Target lock after approximately 750ms of stable detection.
- Prevent duplicate collection across consecutive frames.
- Handle temporary disappearance and detection jitter.

Track IDs represent temporary visual objects, not persistent inventory identities.

Do not assume IoU tracking can identify the same physical object after it leaves and re-enters the camera.

## 5. Real-Time AR HUD

Create `src/components/ArHudScanner.tsx`.

Overlay a transparent canvas on the video stream.

Ensure correct coordinate mapping when the video is resized, mirrored, or displayed using object-fit.

Use requestAnimationFrame for smooth rendering.

Apply:

- Bounding box interpolation with initial LERP factor 0.25.
- Animated calorie number transitions.
- Smooth label appearance.
- Minimal visual clutter.

Implement four visual states:

1. **SCANNING**

   White corner brackets with a dark SCANNING label.

2. **MATCHED**

   Emerald-green bounding box with a two-pane label displaying estimated calories and ingredient name.

3. **EXTRA**

   Amber bounding box for detected ingredients that are outside the original meal plan.

4. **COLLECTED**

   Small checkmark indicating that an ingredient is already recorded in inventory.

Calories must be labeled as estimates based on a standard serving, not measurements of actual food weight.

Do not use allergy warnings or medical safety claims.

## 6. Continuous Visual Inventory

Create an independent inventory state store.

```typescript
type IngredientMemory = {
  id: string;
  canonicalName: string;
  displayName: string;
  firstSeenAt: number;
  lastSeenAt: number;
  estimatedCount?: number;
  confirmedQuantity?: number;
  unit?: string;
  status: "detected" | "confirmed";
  source: "vision" | "manual" | "ai";
};
```

Requirements:

- Collect ingredients after stable detection.
- Preserve inventory when the camera moves away.
- Deduplicate ingredients by canonical ingredient identity.
- Do not automatically accumulate quantities across camera sweeps.
- Allow users to confirm actual quantities.
- Persist inventory using IndexedDB.
- Restore inventory when the application reloads.
- Support undo, remove, and reset actions.

The inventory is the source of truth.

Do not use Gemini conversation history as an application database.

## 7. Hybrid AI Router

Create `src/lib/ai-router.ts`.

Implement three explicit inference functions:

```typescript
generateInitialPlan(input)
adaptMenuLocally(plan, inventory)
generateFinalCookingPlan(plan, inventory, adaptation)
```

### Cloud Planning

Use `InferenceMode.ONLY_IN_CLOUD`.

Responsibilities:

- Initial meal planning.
- Structured recipe generation.
- Quantity estimation.
- Final cooking timeline.

### On-Device Adaptation

Use `InferenceMode.ONLY_ON_DEVICE` for the primary offline adaptation flow.

Initialize the on-device model after explicit user interaction.

Display model availability and download progress.

Gemini Nano receives compact structured context containing:

- Original menu.
- Required ingredients.
- Actual confirmed inventory.
- Missing ingredients.
- User preferences.

Return structured JSON containing suggested dishes, substitutions, missing ingredients, and a concise explanation.

Trigger inference only when:

- The normalized inventory changes.
- The user explicitly requests suggestions.
- No equivalent inference is already running.

Debounce inventory updates, cache equivalent requests, and discard stale AI responses when the inventory changes during inference.

Use validated structured output and handle malformed model responses gracefully.

### Fallback Mode

For supported online experiences, optionally use `InferenceMode.PREFER_ON_DEVICE`.

Clearly disclose whether a response originated from the device or cloud using the SDK's actual inference source.

Never label cloud inference as on-device inference.

### Development Mock

Support `?mockNano=1` only for local UI development.

Always display a visible SIMULATED badge.

Mock responses must never count toward actual inference telemetry or hackathon benchmark results.

## 8. Offline Behavior

Store the following data locally:

- Original meal plan.
- Ingredient inventory.
- Accepted menu adaptations.
- Cooking plan.
- Application settings.

Cache essential application assets, model files, and WASM files for offline operation.

Provide an explicit offline readiness indicator.

When internet access is unavailable:

- Camera detection continues.
- AR HUD continues.
- Inventory collection continues.
- Gemini Nano adaptation continues if available.
- Cloud-only actions are disabled or marked as waiting for connectivity.

Do not silently fabricate AI results when the device model is unavailable.

## 9. UI/UX Design

Create a polished, modern camera-first interface.

Main navigation:

- Plan
- Scan
- Adapt
- Cook

Scanner screen:

- Large live camera view.
- Floating AR HUD.
- Inventory collection tray.
- Ingredient progress indicator.
- Estimated calorie information.
- Connection status.
- Actual inference source.
- Scan Now button.
- Finish Shopping button.

Use a responsive desktop-first layout with mobile camera support.

Desktop Chrome is the primary Hybrid AI demonstration platform.

Avoid unnecessary dashboards, excessive gradients, generic AI chat interfaces, and decorative complexity.

## 10. Hybrid AI Telemetry

Provide a compact expandable inference monitor displaying:

- Actual inference source.
- Model availability.
- On-device inference count.
- Cloud inference count.
- Inference latency.
- Detection FPS.
- Canvas FPS.
- Cache hits.
- Offline status.

Use measured values only.

Do not hardcode performance, cost savings, or accuracy claims.

## 11. Implementation Milestones

Implement incrementally.

### Milestone 1 — Camera and AR HUD

- Camera permission and video stream.
- Local object detection.
- Stable bounding boxes.
- Tracking.
- Canvas rendering.

### Milestone 2 — Visual Inventory

- Sweep scanning.
- Ingredient collection.
- Deduplication.
- Persistent memory.
- Manual quantity confirmation.

### Milestone 3 — Gemini Nano

- Actual on-device initialization.
- Structured menu suggestions.
- Inventory-driven inference.
- Offline verification.

### Milestone 4 — Gemini Cloud

- Initial meal planning.
- Final cooking plan.
- Shared context across AI stages.

### Milestone 5 — Demo Polish

- Responsive UI.
- Inference telemetry.
- Error handling.
- Offline demonstration.
- README and architecture documentation.

Do not implement authentication, payments, allergy detection, social features, or external calendar integrations.

## 12. Acceptance Criteria

The MVP is complete when:

1. The camera detects supported food objects and displays stable AR labels.
2. Sweeping the camera across multiple ingredients builds persistent inventory.
3. Previously collected ingredient types are not duplicated when rescanned.
4. Inventory remains available after leaving the camera view.
5. Gemini Nano generates a new menu suggestion from changed inventory without internet access.
6. Gemini Cloud generates an initial meal plan and a final cooking plan using the adapted context.
7. The interface accurately identifies actual on-device and cloud inference.
8. Unsupported ingredients and unavailable AI models have explicit fallback UX.
9. The application never represents estimated calories as measured nutritional values.

Prioritize working functionality and verified AI inference over feature quantity.

Before implementation, inspect the installed SDK APIs and official documentation. Do not invent unsupported APIs.

Implement and verify one milestone before proceeding to the next.
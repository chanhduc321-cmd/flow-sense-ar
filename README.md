# FlowSense AR

FlowSense AR is a Next.js (App Router, TypeScript, Tailwind CSS) web application built for the **#BuildHybridAI 2026 Firebase Hackathon**, combining real-time local computer vision, on-device Gemini Nano reasoning, and cloud-based Gemini planning into one continuous meal preparation workflow:

**PLAN → MARKET → ADAPT → COOK**

## Architecture

```text
┌─────────────────────┐      IndexedDB       ┌──────────────────────┐
│  /plan (Cloud AI)   │ ─── saveMealPlan ──▶ │   /scan (Market AR)  │
│  ONLY_IN_CLOUD      │                      │  MediaPipe Lite0/2   │
│  App Check Enabled  │                      │  IoU Tracker + HUD   │
└─────────────────────┘                      └──────────────────────┘
                                                        │
                                                 saveInventory()
                                                        ▼
┌─────────────────────┐      IndexedDB       ┌──────────────────────┐
│  /cook (Cloud AI)   │ ◀── saveAdaptation ─ │  /adapt (On-Device)  │
│  ONLY_IN_CLOUD      │                      │  ONLY_ON_DEVICE      │
│  Plan + Inv + Adapt │                      │  (or PREFER_ON_DEVICE│
└─────────────────────┘                      └──────────────────────┘
```

- **Local Vision:** `@mediapipe/tasks-vision` (`EfficientDet-Lite0` for realtime AR + `EfficientDet-Lite2` for 1-frame Focus Scan) behind the `FoodDetector` interface, with IoU tracking (`0.35`, `300ms` persistence, `750ms` lock) and a HiDPI `requestAnimationFrame` HUD (`LERP 0.25`).
- **Persistent Inventory:** Canonical ingredient deduplication and user-confirmed quantities stored in IndexedDB (`nutrisight-ar`).
- **Hybrid AI Router (`src/lib/ai-router.ts`):**
  - `generateInitialPlan`: `InferenceMode.ONLY_IN_CLOUD` + Firebase App Check (`ReCaptchaEnterpriseProvider`)
  - `adaptMenuLocally`: `InferenceMode.ONLY_ON_DEVICE` (with optional `PREFER_ON_DEVICE` fallback when online, `?mockNano=1` `SIMULATED` dev mode, and `AbortController` + cache)
  - `generateFinalCookingPlan`: `InferenceMode.ONLY_IN_CLOUD` using the original plan, confirmed inventory, and accepted adaptation
- **Offline & Telemetry:** Service Worker (`public/sw.js`) caches the app shell, MediaPipe WASM, and `.tflite` models; `InferenceMonitor` displays measured inference source, Nano availability, device/cloud counts, latency, cache hits, detection FPS, canvas FPS, and offline readiness.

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

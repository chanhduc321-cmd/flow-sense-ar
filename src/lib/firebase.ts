import { getAI, GoogleAIBackend, type AI } from "firebase/ai"
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app"
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check"

export type NanoAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable"
  | "unsupported"

type ChromeLanguageModelMonitor = {
  addEventListener: (
    type: "downloadprogress",
    listener: (event: { loaded?: number; total?: number }) => void,
  ) => void
}

type ChromeLanguageModelApi = {
  availability?: (options?: Record<string, unknown>) => Promise<string>
  create?: (options?: {
    monitor?: (monitor: ChromeLanguageModelMonitor) => void
  }) => Promise<{ destroy?: () => void }>
}

function getFirebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? "",
  }
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseConfig()
  return Boolean(cfg.apiKey && cfg.projectId && cfg.appId)
}

export function getCloudModelName(): string {
  return process.env.NEXT_PUBLIC_FIREBASE_CLOUD_MODEL?.trim() || "gemini-3.5-flash-lite"
}

let cachedApp: FirebaseApp | null = null
let cachedAppCheck: AppCheck | null = null
let cachedAi: AI | null = null

export function getFirebaseApp(): FirebaseApp {
  if (typeof window === "undefined") {
    throw new Error("Firebase client SDK can only be initialized in the browser.")
  }
  if (cachedApp) return cachedApp

  const config = getFirebaseConfig()
  if (!config.apiKey || !config.projectId || !config.appId) {
    throw new Error("Missing Firebase environment configuration in .env.local.")
  }

  cachedApp = getApps().length > 0 ? getApp() : initializeApp(config)
  return cachedApp
}

export function ensureAppCheckInitialized(): AppCheck | null {
  if (typeof window === "undefined") return null
  if (cachedAppCheck) return cachedAppCheck

  const siteKey = process.env.NEXT_PUBLIC_FIREBASE_RECAPTCHA_V3_SITE_KEY?.trim() ?? ""
  if (!siteKey) return null

  const isLocalhost =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
  if (process.env.NODE_ENV === "development" || isLocalhost) {
    const customDebugToken = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN?.trim()
    ;(self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      customDebugToken || true
  }

  const app = getFirebaseApp()
  cachedAppCheck = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    isTokenAutoRefreshEnabled: true,
  })
  return cachedAppCheck
}

export function getFirebaseAI(options?: { requireAppCheck?: boolean }): AI {
  const app = getFirebaseApp()
  if (options?.requireAppCheck !== false) {
    ensureAppCheckInitialized()
  }
  if (cachedAi) return cachedAi
  cachedAi = getAI(app, { backend: new GoogleAIBackend() })
  return cachedAi
}

function getChromeLanguageModel(): ChromeLanguageModelApi | null {
  if (typeof window === "undefined") return null
  const globalObj = window as unknown as {
    LanguageModel?: ChromeLanguageModelApi
    ai?: { languageModel?: ChromeLanguageModelApi }
  }
  return globalObj.LanguageModel ?? globalObj.ai?.languageModel ?? null
}

export async function checkNanoAvailability(): Promise<NanoAvailability> {
  const api = getChromeLanguageModel()
  if (!api?.availability) return "unsupported"

  try {
    const status = await api.availability({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    })
    if (
      status === "available" ||
      status === "downloadable" ||
      status === "downloading" ||
      status === "unavailable"
    ) {
      return status
    }
    return "unavailable"
  } catch {
    return "unsupported"
  }
}

export async function initializeNanoOnUserAction(
  onProgress?: (percent: number) => void,
): Promise<NanoAvailability> {
  const api = getChromeLanguageModel()
  if (!api?.create) return "unsupported"

  const session = await api.create({
    monitor(monitor) {
      monitor.addEventListener("downloadprogress", (event) => {
        if (!onProgress) return
        const total = event.total && event.total > 0 ? event.total : 1
        const loaded = event.loaded ?? 0
        onProgress(Math.min(100, Math.round((loaded / total) * 100)))
      })
    },
  })
  session.destroy?.()
  return checkNanoAvailability()
}

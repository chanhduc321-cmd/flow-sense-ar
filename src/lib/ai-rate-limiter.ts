const STORAGE_KEY = "flowsense:cloud-rate-limit:v1"

export const CLOUD_MIN_COOLDOWN_MS = 1_500
export const CLOUD_WINDOW_MINUTE_MS = 60_000
export const CLOUD_MAX_REQUESTS_PER_MINUTE = 6
export const CLOUD_WINDOW_DAY_MS = 86_400_000
export const CLOUD_MAX_REQUESTS_PER_DAY = 60
export const CLOUD_CIRCUIT_BREAKER_MS = 60_000

type RateLimitState = {
  timestamps: number[]
  cooldownUntil: number
}

export type CloudRateLimitReason =
  | "circuit_breaker"
  | "cooldown"
  | "minute_limit"
  | "daily_limit"

export class CloudRateLimitError extends Error {
  readonly reason: CloudRateLimitReason
  readonly retryAfterSeconds: number

  constructor(
    message: string,
    reason: CloudRateLimitReason,
    retryAfterSeconds: number,
  ) {
    super(message)
    this.name = "CloudRateLimitError"
    this.reason = reason
    this.retryAfterSeconds = retryAfterSeconds
  }
}

let memoryState: RateLimitState = {
  timestamps: [],
  cooldownUntil: 0,
}

function pruneState(state: RateLimitState, now: number): RateLimitState {
  const cutoff = now - CLOUD_WINDOW_DAY_MS
  return {
    timestamps: state.timestamps.filter(
      (ts) => typeof ts === "number" && Number.isFinite(ts) && ts > cutoff && ts <= now,
    ),
    cooldownUntil:
      typeof state.cooldownUntil === "number" && state.cooldownUntil > now
        ? state.cooldownUntil
        : 0,
  }
}

function readState(now = Date.now()): RateLimitState {
  if (typeof window === "undefined") {
    memoryState = pruneState(memoryState, now)
    return memoryState
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      memoryState = pruneState(memoryState, now)
      return memoryState
    }
    const parsed = JSON.parse(raw) as Partial<RateLimitState>
    const next = pruneState(
      {
        timestamps: Array.isArray(parsed.timestamps) ? parsed.timestamps : [],
        cooldownUntil: typeof parsed.cooldownUntil === "number" ? parsed.cooldownUntil : 0,
      },
      now,
    )
    memoryState = next
    return next
  } catch {
    memoryState = pruneState(memoryState, now)
    return memoryState
  }
}

function writeState(state: RateLimitState, now = Date.now()): void {
  const pruned = pruneState(state, now)
  memoryState = pruned
  if (typeof window === "undefined") return

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pruned))
  } catch {
    // Ignore storage quota or private-mode errors; memoryState still enforces limits.
  }
}

/**
 * Throws CloudRateLimitError if a Cloud AI call would exceed cooldown,
 * per-minute burst, daily cap, or an active 429 circuit breaker.
 */
export function assertCloudRateLimit(now = Date.now()): void {
  const state = readState(now)

  if (state.cooldownUntil > now) {
    const waitSec = Math.max(1, Math.ceil((state.cooldownUntil - now) / 1000))
    throw new CloudRateLimitError(
      `Cloud AI is temporarily paused after a rate-limit response. Please wait ${waitSec}s or switch to On-device Nano.`,
      "circuit_breaker",
      waitSec,
    )
  }

  const lastTimestamp = state.timestamps[state.timestamps.length - 1]
  if (lastTimestamp && now - lastTimestamp < CLOUD_MIN_COOLDOWN_MS) {
    const waitSec = Math.max(
      1,
      Math.ceil((CLOUD_MIN_COOLDOWN_MS - (now - lastTimestamp)) / 1000),
    )
    throw new CloudRateLimitError(
      `Please wait ${waitSec}s before sending another Cloud AI request.`,
      "cooldown",
      waitSec,
    )
  }

  const minuteCutoff = now - CLOUD_WINDOW_MINUTE_MS
  const recentMinute = state.timestamps.filter((ts) => ts > minuteCutoff)
  if (recentMinute.length >= CLOUD_MAX_REQUESTS_PER_MINUTE) {
    const oldestInMinute = recentMinute[0]
    const waitSec = Math.max(
      1,
      Math.ceil((oldestInMinute + CLOUD_WINDOW_MINUTE_MS - now) / 1000),
    )
    throw new CloudRateLimitError(
      `Cloud AI rate limit reached (max ${CLOUD_MAX_REQUESTS_PER_MINUTE}/min). Wait ${waitSec}s or switch to On-device Nano.`,
      "minute_limit",
      waitSec,
    )
  }

  if (state.timestamps.length >= CLOUD_MAX_REQUESTS_PER_DAY) {
    const oldestInDay = state.timestamps[0]
    const waitSec = Math.max(
      1,
      Math.ceil((oldestInDay + CLOUD_WINDOW_DAY_MS - now) / 1000),
    )
    throw new CloudRateLimitError(
      `Daily Cloud AI quota reached (${CLOUD_MAX_REQUESTS_PER_DAY}/24h). Please use On-device Nano.`,
      "daily_limit",
      waitSec,
    )
  }
}

export function recordCloudRequest(now = Date.now()): void {
  const state = readState(now)
  writeState(
    {
      ...state,
      timestamps: [...state.timestamps, now],
    },
    now,
  )
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const record = err as { status?: unknown; code?: unknown; message?: unknown }
  if (record.status === 429) return true

  const haystack = `${String(record.code ?? "")} ${String(record.message ?? "")}`.toLowerCase()
  return (
    haystack.includes("429") ||
    haystack.includes("resource_exhausted") ||
    haystack.includes("resource-exhausted") ||
    haystack.includes("quota") ||
    haystack.includes("rate limit") ||
    haystack.includes("too many requests")
  )
}

/**
 * Trips a 60s circuit breaker when Cloud AI returns 429 / quota exhaustion.
 */
export function tripCloudCircuitBreakerIfRateLimited(
  err: unknown,
  now = Date.now(),
): boolean {
  if (!isQuotaOrRateLimitError(err)) return false
  const state = readState(now)
  writeState(
    {
      ...state,
      cooldownUntil: Math.max(state.cooldownUntil, now + CLOUD_CIRCUIT_BREAKER_MS),
    },
    now,
  )
  return true
}

export function getCloudRateLimitStatus(now = Date.now()): {
  remainingMinute: number
  remainingDay: number
  cooldownSeconds: number
} {
  const state = readState(now)
  const minuteCount = state.timestamps.filter(
    (ts) => ts > now - CLOUD_WINDOW_MINUTE_MS,
  ).length

  return {
    remainingMinute: Math.max(0, CLOUD_MAX_REQUESTS_PER_MINUTE - minuteCount),
    remainingDay: Math.max(0, CLOUD_MAX_REQUESTS_PER_DAY - state.timestamps.length),
    cooldownSeconds:
      state.cooldownUntil > now
        ? Math.ceil((state.cooldownUntil - now) / 1000)
        : 0,
  }
}

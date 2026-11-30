import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  ThinkingLevel,
  type GenerationConfig,
} from "firebase/ai"
import {
  buildBasicLocalCookPrompt,
  buildBasicLocalPlanPrompt,
  LOCAL_COOK_RESPONSE_SCHEMA,
  LOCAL_PLAN_RESPONSE_SCHEMA,
  parseBasicLocalCookFallback,
  parseBasicLocalPlanFallback,
} from "@/lib/ai-local-prompts"
import {
  assertCloudRateLimit,
  recordCloudRequest,
  tripCloudCircuitBreakerIfRateLimited,
} from "@/lib/ai-rate-limiter"
import type { RoutingDecision } from "@/lib/context-evaluator"
import { getCloudModelName, getFirebaseAI } from "@/lib/firebase"
import {
  ingredientsMatch,
  normalizeCanonicalName,
  type IngredientMemory,
} from "@/lib/inventory/inventory-store"
import { loadTelemetry, saveTelemetry } from "@/lib/storage/indexed-db"
import {
  generateReadablePlanId,
  type AdaptationSubstitution,
  type AdditionalIngredient,
  type CookingPlan,
  type CookingPlanDish,
  type CookingTaskDependency,
  type CookingTimelineStep,
  type InferenceSourceLabel,
  type MealPlan,
  type MealPlanDish,
  type MealPlanIngredient,
  type MenuAdaptation,
  type PlanGenerationInput,
  type TelemetryStats,
} from "@/lib/types/meal-workflow"

export const ROUTING_EVENT = "flowsense:routing"

export type RoutingEventDetail = {
  decision: RoutingDecision
  actualSource: InferenceSourceLabel
  didFallback: boolean
}

function emitRoutingEvent(detail: RoutingEventDetail): void {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(ROUTING_EVENT, { detail }))
}

export type AdaptMenuOptions = {
  decision?: RoutingDecision
  allowCloudFallback?: boolean
  isOnline?: boolean
  mockNano?: boolean
  signal?: AbortSignal
}

export type AdaptMenuResult = {
  adaptation: MenuAdaptation
  inferenceSource: InferenceSourceLabel
  requestedMode: InferenceMode | "simulated"
  didFallback: boolean
  decision?: RoutingDecision
  latencyMs: number
  fromCache: boolean
}

const DEFAULT_TELEMETRY: TelemetryStats = {
  onDeviceCount: 0,
  cloudCount: 0,
  cacheHits: 0,
  lastInferenceSource: null,
  lastLatencyMs: null,
}

const DEFAULT_CLOUD_TIMEOUT_MS = 120_000
const DEFAULT_NANO_TIMEOUT_MS = 120_000

function createRequestSignal(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController()
  let timedOut = false

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason)
  }

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason)
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true })
    }
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new DOMException(`Request timed out after ${Math.round(timeoutMs / 1000)}s`, "TimeoutError"))
  }, timeoutMs)

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer)
      externalSignal?.removeEventListener("abort", onExternalAbort)
    },
  }
}

const adaptationCache = new Map<string, Omit<AdaptMenuResult, "fromCache" | "latencyMs">>()
const inFlightAdaptations = new Map<string, Promise<AdaptMenuResult>>()
const planCache = new Map<string, Omit<GeneratePlanResult, "latencyMs">>()
const inFlightPlans = new Map<string, Promise<GeneratePlanResult>>()
const cookingPlanCache = new Map<string, Omit<GenerateCookingPlanResult, "latencyMs">>()
const inFlightCookingPlans = new Map<string, Promise<GenerateCookingPlanResult>>()

export function getConfirmedInventory(
  inventory: readonly IngredientMemory[],
): IngredientMemory[] {
  return inventory.filter((item) => item.status === "confirmed")
}

export function computeMissingIngredients(
  plan: MealPlan,
  confirmedInventory: readonly IngredientMemory[],
): string[] {
  return plan.requiredIngredients
    .filter(
      (req) =>
        !confirmedInventory.some((item) =>
          ingredientsMatch(item.canonicalName, req.canonicalName),
        ),
    )
    .map((req) => `${req.displayName} (${req.quantity} ${req.unit})`)
}

export function computeAdaptationCacheKey(
  plan: MealPlan,
  confirmedInventory: readonly IngredientMemory[],
  modeKey: InferenceMode | boolean,
): string {
  const normalizedItems = [...confirmedInventory]
    .map((item) => ({
      id: normalizeCanonicalName(item.canonicalName),
      qty: item.confirmedQuantity ?? item.estimatedCount ?? 1,
      unit: item.unit ?? "pcs",
    }))
    .sort((a, b) => a.id.localeCompare(b.id))

  return JSON.stringify({
    planId: plan.id,
    menu: plan.menu.map((dish) => dish.name),
    items: normalizedItems,
    modeKey,
  })
}

function buildCompactAdaptationPrompt(
  plan: MealPlan,
  confirmedInventory: readonly IngredientMemory[],
  missingIngredients: readonly string[],
): string {
  const context = {
    originalMenu: plan.menu.map((d) => d.name),
    requiredIngredients: plan.requiredIngredients.map(
      (i) => `${i.displayName} (${i.quantity} ${i.unit})`,
    ),
    confirmedInventory: confirmedInventory.map(
      (i) => `${i.displayName} (${i.confirmedQuantity ?? i.estimatedCount ?? 1} ${i.unit ?? "pcs"})`,
    ),
    missingIngredients,
    preferences: plan.preferences ?? "None specified",
  }

  return [
    "You are a practical culinary assistant adapting a meal plan strictly to the user's confirmed ingredients.",
    "Rules:",
    "- STRICT: suggestedDishes and substitutions.replacement may ONLY use ingredients listed in confirmedInventory (plus basic water, salt, black pepper, and cooking oil). NEVER include any item from missingIngredients in suggestedDishes or as a replacement.",
    "- If core/primary ingredients are missing and confirmedInventory cannot make a full meal, suggest only a simple realistic dish made strictly from confirmedInventory (e.g. 'Sauteed Broccoli' if only Broccoli is confirmed) and explicitly advise buying the missing essentials in explanation.",
    "- If only secondary/supporting ingredients are missing, suggest practical substitutions strictly from confirmedInventory.",
    "Return ONLY valid JSON matching this exact schema without markdown fences:",
    "{",
    '  "suggestedDishes": ["string"],',
    '  "alternativeMenus": ["string"],',
    '  "substitutions": [{ "missingIngredient": "string", "replacement": "string", "reason": "string" }],',
    '  "missingIngredients": ["string"],',
    '  "explanation": "short 1-2 sentence explanation"',
    "}",
    "Context:",
    JSON.stringify(context),
  ].join("\n")
}

function extractJsonObject(rawText: string): string {
  const trimmed = rawText.trim()
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fencedMatch?.[1]) return fencedMatch[1].trim()

  const firstBrace = trimmed.indexOf("{")
  const lastBrace = trimmed.lastIndexOf("}")
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1)
  }
  return trimmed
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function toSubstitutions(value: unknown): AdaptationSubstitution[] {
  if (!Array.isArray(value)) return []
  const result: AdaptationSubstitution[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    if (
      typeof obj.missingIngredient === "string" &&
      typeof obj.replacement === "string"
    ) {
      result.push({
        missingIngredient: obj.missingIngredient.trim(),
        replacement: obj.replacement.trim(),
        reason: typeof obj.reason === "string" ? obj.reason.trim() : "",
      })
    }
  }
  return result
}

function parseAdaptationJson(
  rawText: string,
  fallbackMissing: readonly string[],
): MenuAdaptation {
  let parsed: unknown
  try {
    parsed = JSON.parse(extractJsonObject(rawText))
  } catch {
    throw new Error("The on-device model returned malformed JSON. Please try again.")
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Unexpected adaptation response format.")
  }

  const record = parsed as Record<string, unknown>
  const suggestedDishes = toStringArray(record.suggestedDishes)
  const alternativeMenus = toStringArray(record.alternativeMenus)
  const substitutions = toSubstitutions(record.substitutions)
  const missingIngredients = toStringArray(record.missingIngredients)
  const explanation =
    typeof record.explanation === "string" && record.explanation.trim()
      ? record.explanation.trim()
      : "Adapted menu based on your confirmed pantry inventory."

  if (suggestedDishes.length === 0 && alternativeMenus.length === 0 && substitutions.length === 0) {
    throw new Error("The model did not return actionable menu suggestions.")
  }

  return {
    createdAt: Date.now(),
    suggestedDishes,
    alternativeMenus,
    substitutions,
    missingIngredients: missingIngredients.length > 0 ? missingIngredients : [...fallbackMissing],
    explanation,
    accepted: false,
  }
}

async function recordRealTelemetry(
  source: Exclude<InferenceSourceLabel, "simulated">,
  latencyMs: number,
  cacheHit: boolean,
): Promise<void> {
  try {
    const current = (await loadTelemetry()) ?? DEFAULT_TELEMETRY
    const next: TelemetryStats = {
      onDeviceCount: current.onDeviceCount + (!cacheHit && source === "on_device" ? 1 : 0),
      cloudCount: current.cloudCount + (!cacheHit && source === "in_cloud" ? 1 : 0),
      cacheHits: current.cacheHits + (cacheHit ? 1 : 0),
      lastInferenceSource: source,
      lastLatencyMs: latencyMs,
    }
    await saveTelemetry(next)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("flowsense:telemetry", { detail: next }))
    }
  } catch {
    // Telemetry persistence must never block inference results.
  }
}

function buildSimulatedAdaptation(
  plan: MealPlan,
  confirmedInventory: readonly IngredientMemory[],
  missingIngredients: readonly string[],
): MenuAdaptation {
  const haveNames = confirmedInventory.map((item) => item.displayName)
  return {
    planId: plan.id,
    createdAt: Date.now(),
    suggestedDishes: [
      haveNames.length > 0
        ? `Quick ${haveNames.slice(0, 2).join(" & ")} Bowl`
        : plan.menu[0]?.name ?? "Simple Pantry Bowl",
    ],
    alternativeMenus: [
      `Adapted ${plan.servings}-serving menu using ${haveNames.join(", ") || "available items"}`,
    ],
    substitutions: missingIngredients.slice(0, 2).map((missing) => ({
      missingIngredient: missing,
      replacement: haveNames[0] ?? "Available seasonal produce",
      reason: "Simulated local suggestion for UI testing (?mockNano=1).",
    })),
    missingIngredients: [...missingIngredients],
    explanation:
      "Simulated adaptation generated for UI development (?mockNano=1). Not counted in real telemetry.",
    accepted: false,
  }
}

export async function adaptMenuLocally(
  plan: MealPlan,
  inventory: readonly IngredientMemory[],
  options: AdaptMenuOptions = {},
): Promise<AdaptMenuResult> {
  const confirmed = getConfirmedInventory(inventory)
  const missing = computeMissingIngredients(plan, confirmed)

  if (options.mockNano) {
    const started = performance.now()
    const adaptation = buildSimulatedAdaptation(plan, confirmed, missing)
    return {
      adaptation,
      inferenceSource: "simulated",
      requestedMode: "simulated",
      didFallback: false,
      decision: options.decision,
      latencyMs: Math.round(performance.now() - started),
      fromCache: false,
    }
  }

  const isOnline = options.isOnline ?? (typeof navigator !== "undefined" ? navigator.onLine : true)
  const effectiveMode: InferenceMode =
    options.decision?.mode ??
    (isOnline && options.allowCloudFallback
      ? InferenceMode.PREFER_ON_DEVICE
      : InferenceMode.ONLY_ON_DEVICE)
  const needsCloudCapability = effectiveMode !== InferenceMode.ONLY_ON_DEVICE
  const cacheKey = computeAdaptationCacheKey(plan, confirmed, effectiveMode)

  const cached = adaptationCache.get(cacheKey)
  if (cached) {
    console.info("[FlowSense AI · adaptMenuLocally] Cache hit", {
      inferenceSource: cached.inferenceSource,
      adaptation: cached.adaptation,
    })
    if (cached.inferenceSource !== "simulated") {
      await recordRealTelemetry(cached.inferenceSource, 0, true)
    }
    if (options.decision) {
      emitRoutingEvent({
        decision: options.decision,
        actualSource: cached.inferenceSource,
        didFallback: cached.didFallback,
      })
    }
    return {
      ...cached,
      decision: options.decision ?? cached.decision,
      latencyMs: 0,
      fromCache: true,
    }
  }

  const existingInFlight = inFlightAdaptations.get(cacheKey)
  if (existingInFlight) {
    return existingInFlight
  }

  const runPromise = (async (): Promise<AdaptMenuResult> => {
    const started = performance.now()
    const mayTargetCloud =
      effectiveMode === InferenceMode.ONLY_IN_CLOUD ||
      effectiveMode === InferenceMode.PREFER_IN_CLOUD
    if (mayTargetCloud) {
      assertCloudRateLimit()
      recordCloudRequest()
    }

    const ai = getFirebaseAI({ requireAppCheck: needsCloudCapability })
    const cloudModel = getCloudModelName()
    const model = getGenerativeModel(ai, {
      mode: effectiveMode,
      inCloudParams: {
        model: cloudModel,
        ...(needsCloudCapability
          ? { generationConfig: buildCloudJsonGenerationConfig(cloudModel) }
          : {}),
      },
    })

    const prompt = buildCompactAdaptationPrompt(plan, confirmed, missing)
    console.info("[FlowSense AI · adaptMenuLocally] Sending prompt", {
      mode: effectiveMode,
      prompt,
    })

    const reqSignal = createRequestSignal(
      options.signal,
      needsCloudCapability ? DEFAULT_CLOUD_TIMEOUT_MS : DEFAULT_NANO_TIMEOUT_MS,
    )
    let result
    try {
      result = await model.generateContent(prompt, {
        signal: reqSignal.signal,
      })
    } catch (err) {
      tripCloudCircuitBreakerIfRateLimited(err)
      if (reqSignal.didTimeout()) {
        throw new Error(
          needsCloudCapability
            ? "Hybrid adaptation timed out after 120s. Please try again."
            : "On-device Nano adaptation timed out after 120s. Check chrome://on-device-internals or switch to Auto Hybrid.",
        )
      }
      throw err
    } finally {
      reqSignal.cleanup()
    }

    if (options.signal?.aborted) {
      throw new DOMException("Aborted stale adaptation request", "AbortError")
    }

    const rawText = result.response.text()
    const latencyMs = Math.round(performance.now() - started)
    const actualSource: InferenceSourceLabel =
      result.response.inferenceSource === InferenceSource.IN_CLOUD
        ? "in_cloud"
        : "on_device"
    if (!mayTargetCloud && actualSource === "in_cloud") {
      recordCloudRequest()
    }
    const didFallback =
      effectiveMode === InferenceMode.PREFER_ON_DEVICE && actualSource === "in_cloud"

    console.info("[FlowSense AI · adaptMenuLocally] Response received", {
      requestedMode: effectiveMode,
      inferenceSource: actualSource,
      didFallback,
      latencyMs,
      usageMetadata: result.response.usageMetadata,
      rawText,
    })

    const adaptation: MenuAdaptation = {
      ...parseAdaptationJson(rawText, missing),
      planId: plan.id,
    }

    adaptationCache.set(cacheKey, {
      adaptation,
      inferenceSource: actualSource,
      requestedMode: effectiveMode,
      didFallback,
      decision: options.decision,
    })

    await recordRealTelemetry(actualSource, latencyMs, false)
    if (options.decision) {
      emitRoutingEvent({
        decision: options.decision,
        actualSource,
        didFallback,
      })
    }

    return {
      adaptation,
      inferenceSource: actualSource,
      requestedMode: effectiveMode,
      didFallback,
      decision: options.decision,
      latencyMs,
      fromCache: false,
    }
  })()

  inFlightAdaptations.set(cacheKey, runPromise)
  try {
    return await runPromise
  } finally {
    inFlightAdaptations.delete(cacheKey)
  }
}

export type GeneratePlanResult = {
  plan: MealPlan
  inferenceSource: InferenceSourceLabel
  isBasicLocalDraft: boolean
  decision?: RoutingDecision
  latencyMs: number
}

export type GenerateCookingPlanResult = {
  cookingPlan: CookingPlan
  inferenceSource: InferenceSourceLabel
  isBasicLocalDraft: boolean
  decision?: RoutingDecision
  latencyMs: number
}

function toPositiveNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value
  }
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value)
    if (Number.isFinite(parsed) && parsed > 0) return parsed
  }
  return fallback
}

function toMealPlanDishes(value: unknown): MealPlanDish[] {
  if (!Array.isArray(value)) return []
  const dishes: MealPlanDish[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    if (typeof obj.name !== "string" || !obj.name.trim()) continue
    dishes.push({
      name: obj.name.trim(),
      description:
        typeof obj.description === "string" && obj.description.trim()
          ? obj.description.trim()
          : "Balanced home-cooked dish.",
      ingredients: toStringArray(obj.ingredients),
    })
  }
  return dishes
}

function toMealPlanIngredients(value: unknown): MealPlanIngredient[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const ingredients: MealPlanIngredient[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    const rawName =
      typeof obj.displayName === "string" && obj.displayName.trim()
        ? obj.displayName.trim()
        : typeof obj.name === "string" && obj.name.trim()
          ? obj.name.trim()
          : ""
    if (!rawName) continue
    const canonicalName = normalizeCanonicalName(
      typeof obj.canonicalName === "string" && obj.canonicalName.trim()
        ? obj.canonicalName
        : rawName,
    )
    if (!canonicalName || seen.has(canonicalName)) continue
    seen.add(canonicalName)
    ingredients.push({
      canonicalName,
      displayName: rawName,
      quantity: toPositiveNumber(obj.quantity, 1),
      unit:
        typeof obj.unit === "string" && obj.unit.trim() ? obj.unit.trim() : "pcs",
    })
  }
  return ingredients
}

function parseInitialPlanJson(rawText: string, input: PlanGenerationInput): MealPlan {
  let parsed: unknown
  try {
    parsed = JSON.parse(extractJsonObject(rawText))
  } catch {
    throw new Error("Cloud model returned malformed meal plan JSON. Please try again.")
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Unexpected meal plan response format.")
  }

  const record = parsed as Record<string, unknown>
  const menu = toMealPlanDishes(record.menu)
  const requiredIngredients = toMealPlanIngredients(record.requiredIngredients)

  if (menu.length === 0 || requiredIngredients.length === 0) {
    throw new Error("Cloud model did not return a complete menu and ingredient list.")
  }

  const rawChecklist = toStringArray(record.shoppingChecklist)
  const shoppingChecklist =
    rawChecklist.length > 0
      ? rawChecklist
      : requiredIngredients.map(
          (item) => `${item.quantity} ${item.unit} ${item.displayName}`,
        )

  return {
    id: generateReadablePlanId(),
    createdAt: Date.now(),
    servings: input.servings,
    budget: input.budget?.trim() || undefined,
    prepTimeMinutes: input.prepTimeMinutes,
    preferences: input.preferences?.trim() || undefined,
    menu,
    requiredIngredients,
    shoppingChecklist,
  }
}

function buildCloudJsonGenerationConfig(modelName: string): GenerationConfig {
  return {
    responseMimeType: "application/json",
    thinkingConfig: modelName.includes("gemini-2.5")
      ? { thinkingBudget: 0 }
      : { thinkingLevel: ThinkingLevel.LOW },
  }
}

export async function generateInitialPlan(
  input: PlanGenerationInput,
  options: { signal?: AbortSignal; decision?: RoutingDecision; bypassCache?: boolean } = {},
): Promise<GeneratePlanResult> {
  const effectiveMode = options.decision?.mode ?? InferenceMode.ONLY_IN_CLOUD
  const useLocalBasic = effectiveMode === InferenceMode.ONLY_ON_DEVICE
  const cacheKey = JSON.stringify({
    servings: input.servings,
    budget: input.budget?.trim() ?? "",
    prepTimeMinutes: input.prepTimeMinutes ?? null,
    preferences: input.preferences?.trim() ?? "",
    effectiveMode,
  })

  const cached = options.bypassCache ? undefined : planCache.get(cacheKey)
  if (cached) {
    console.info("[FlowSense AI · generateInitialPlan] Cache hit", {
      inferenceSource: cached.inferenceSource,
      planId: cached.plan.id,
    })
    if (cached.inferenceSource !== "simulated") {
      await recordRealTelemetry(cached.inferenceSource, 0, true)
    }
    if (options.decision) {
      emitRoutingEvent({
        decision: options.decision,
        actualSource: cached.inferenceSource,
        didFallback: false,
      })
    }
    return {
      ...cached,
      decision: options.decision ?? cached.decision,
      latencyMs: 0,
    }
  }

  const existingInFlight = inFlightPlans.get(cacheKey)
  if (existingInFlight) {
    return existingInFlight
  }

  const runPromise = (async (): Promise<GeneratePlanResult> => {
    const started = performance.now()
    if (!useLocalBasic) {
      assertCloudRateLimit()
      recordCloudRequest()
    }

    const ai = getFirebaseAI({ requireAppCheck: !useLocalBasic })
    const cloudModel = getCloudModelName()
    const model = getGenerativeModel(ai, {
      mode: effectiveMode,
      ...(useLocalBasic
        ? {
            onDeviceParams: {
              promptOptions: {
                responseConstraint: LOCAL_PLAN_RESPONSE_SCHEMA,
              },
            },
          }
        : {
            inCloudParams: {
              model: cloudModel,
              generationConfig: buildCloudJsonGenerationConfig(cloudModel),
            },
          }),
    })

    const prompt = useLocalBasic
      ? buildBasicLocalPlanPrompt(input)
      : [
          "You are a culinary planner. Create a practical home-cooked meal plan for the user.",
          "Rules:",
          "- Use realistic household quantities and culinary units scaled to the requested servings (e.g. 1-2 tbsp olive oil, 1-2 tsp dried herbs/spices; NEVER cups of oil or whole packs of spice for 2 servings).",
          "- Keep requiredIngredients and shoppingChecklist consistent with the dishes in menu.",
          "Return ONLY valid JSON matching this exact schema without markdown fences:",
          "{",
          '  "menu": [{ "name": "string", "description": "short recipe summary", "ingredients": ["string"] }],',
          '  "requiredIngredients": [{ "canonicalName": "lowercase singular", "displayName": "string", "quantity": 1, "unit": "pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove" }],',
          '  "shoppingChecklist": ["string"]',
          "}",
          "Requirements:",
          JSON.stringify({
            servings: input.servings,
            budget: input.budget?.trim() || "Flexible",
            prepTimeMinutes: input.prepTimeMinutes ?? "Flexible",
            preferences: input.preferences?.trim() || "Balanced everyday meal",
          }),
        ].join("\n")

    console.info("[FlowSense AI · generateInitialPlan] Sending prompt", {
      mode: effectiveMode,
      model: useLocalBasic ? "gemini-nano" : cloudModel,
      prompt,
    })

    const reqSignal = createRequestSignal(
      options.signal,
      useLocalBasic ? DEFAULT_NANO_TIMEOUT_MS : DEFAULT_CLOUD_TIMEOUT_MS,
    )
    let result
    try {
      result = await model.generateContent(prompt, { signal: reqSignal.signal })
    } catch (err) {
      tripCloudCircuitBreakerIfRateLimited(err)
      if (reqSignal.didTimeout()) {
        throw new Error(
          useLocalBasic
            ? "Local Nano meal plan timed out after 120s. Please retry or enrich with Cloud."
            : "Cloud meal plan request timed out after 120s. Please try again.",
        )
      }
      throw err
    } finally {
      reqSignal.cleanup()
    }
    if (options.signal?.aborted) {
      throw new DOMException("Aborted meal plan generation", "AbortError")
    }

    const rawText = result.response.text()
    const latencyMs = Math.round(performance.now() - started)
    const actualSource: InferenceSourceLabel =
      useLocalBasic || result.response.inferenceSource === InferenceSource.ON_DEVICE
        ? "on_device"
        : "in_cloud"

    console.info("[FlowSense AI · generateInitialPlan] Response received", {
      inferenceSource: actualSource,
      latencyMs,
      usageMetadata: result.response.usageMetadata,
      rawText,
    })

    const plan = useLocalBasic
      ? parseBasicLocalPlanFallback(rawText, input)
      : parseInitialPlanJson(rawText, input)

    planCache.set(cacheKey, {
      plan,
      inferenceSource: actualSource,
      isBasicLocalDraft: actualSource === "on_device",
      decision: options.decision,
    })

    await recordRealTelemetry(actualSource, latencyMs, false)
    if (options.decision) {
      emitRoutingEvent({
        decision: options.decision,
        actualSource,
        didFallback: false,
      })
    }

    return {
      plan,
      inferenceSource: actualSource,
      isBasicLocalDraft: actualSource === "on_device",
      decision: options.decision,
      latencyMs,
    }
  })()

  inFlightPlans.set(cacheKey, runPromise)
  try {
    return await runPromise
  } finally {
    inFlightPlans.delete(cacheKey)
  }
}

function toCookingDishes(value: unknown, defaultServings: number): CookingPlanDish[] {
  if (!Array.isArray(value)) return []
  const dishes: CookingPlanDish[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    if (typeof obj.name !== "string" || !obj.name.trim()) continue
    dishes.push({
      name: obj.name.trim(),
      description:
        typeof obj.description === "string" && obj.description.trim()
          ? obj.description.trim()
          : "",
      servings: Math.round(toPositiveNumber(obj.servings, defaultServings)),
      instructions: toStringArray(obj.instructions),
    })
  }
  return dishes
}

function toAdditionalIngredients(value: unknown): AdditionalIngredient[] {
  if (!Array.isArray(value)) return []
  const items: AdditionalIngredient[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    if (typeof obj.name !== "string" || !obj.name.trim()) continue
    items.push({
      name: obj.name.trim(),
      quantity: toPositiveNumber(obj.quantity, 1),
      unit: typeof obj.unit === "string" && obj.unit.trim() ? obj.unit.trim() : "pcs",
      reason: typeof obj.reason === "string" ? obj.reason.trim() : "",
    })
  }
  return items
}

function toTaskDependencies(value: unknown): CookingTaskDependency[] {
  if (!Array.isArray(value)) return []
  const deps: CookingTaskDependency[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    if (typeof obj.task !== "string" || !obj.task.trim()) continue
    deps.push({
      task: obj.task.trim(),
      dependsOn: toStringArray(obj.dependsOn),
      durationMinutes: Math.round(toPositiveNumber(obj.durationMinutes, 5)),
    })
  }
  return deps
}

function toTimelineSteps(value: unknown): CookingTimelineStep[] {
  if (!Array.isArray(value)) return []
  const steps: CookingTimelineStep[] = []
  for (let i = 0; i < value.length; i += 1) {
    const entry = value[i]
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    if (typeof obj.action !== "string" || !obj.action.trim()) continue
    steps.push({
      step: Math.round(toPositiveNumber(obj.step, i + 1)),
      timeRange:
        typeof obj.timeRange === "string" && obj.timeRange.trim()
          ? obj.timeRange.trim()
          : `Step ${i + 1}`,
      action: obj.action.trim(),
      dish: typeof obj.dish === "string" && obj.dish.trim() ? obj.dish.trim() : undefined,
    })
  }
  return steps
}

function parseCookingPlanJson(rawText: string, defaultServings: number): CookingPlan {
  let parsed: unknown
  try {
    parsed = JSON.parse(extractJsonObject(rawText))
  } catch {
    throw new Error("Cloud model returned malformed cooking plan JSON. Please try again.")
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Unexpected cooking plan response format.")
  }

  const record = parsed as Record<string, unknown>
  const finalMenu = toCookingDishes(record.finalMenu, defaultServings)
  const timeline = toTimelineSteps(record.timeline)

  if (finalMenu.length === 0 || timeline.length === 0) {
    throw new Error("Cloud model did not return a complete cooking menu and timeline.")
  }

  return {
    id: `cook-${Date.now()}`,
    createdAt: Date.now(),
    servings: Math.round(toPositiveNumber(record.servings, defaultServings)),
    finalMenu,
    additionalIngredients: toAdditionalIngredients(record.additionalIngredients),
    taskDependencies: toTaskDependencies(record.taskDependencies),
    timeline,
    totalEstimatedMinutes: Math.round(toPositiveNumber(record.totalEstimatedMinutes, 30)),
    notes: typeof record.notes === "string" && record.notes.trim() ? record.notes.trim() : undefined,
  }
}

export async function generateFinalCookingPlan(
  plan: MealPlan,
  inventory: readonly IngredientMemory[],
  adaptation: MenuAdaptation | null,
  options: { signal?: AbortSignal; decision?: RoutingDecision } = {},
): Promise<GenerateCookingPlanResult> {
  const confirmed = getConfirmedInventory(inventory)
  const effectiveMode = options.decision?.mode ?? InferenceMode.ONLY_IN_CLOUD
  const useLocalBasic = effectiveMode === InferenceMode.ONLY_ON_DEVICE

  const cacheKey = JSON.stringify({
    planId: plan.id,
    items: [...confirmed]
      .map((item) => ({
        id: normalizeCanonicalName(item.canonicalName),
        qty: item.confirmedQuantity ?? item.estimatedCount ?? 1,
        unit: item.unit ?? "pcs",
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    acceptedAdaptation: adaptation?.accepted ? adaptation.explanation : null,
    effectiveMode,
  })

  const cached = cookingPlanCache.get(cacheKey)
  if (cached) {
    if (cached.inferenceSource !== "simulated") {
      await recordRealTelemetry(cached.inferenceSource, 0, true)
    }
    if (options.decision) {
      emitRoutingEvent({
        decision: options.decision,
        actualSource: cached.inferenceSource,
        didFallback: false,
      })
    }
    return {
      ...cached,
      decision: options.decision ?? cached.decision,
      latencyMs: 0,
    }
  }

  const existingInFlight = inFlightCookingPlans.get(cacheKey)
  if (existingInFlight) {
    return existingInFlight
  }

  const runPromise = (async (): Promise<GenerateCookingPlanResult> => {
    const started = performance.now()
    if (!useLocalBasic) {
      assertCloudRateLimit()
      recordCloudRequest()
    }

    const ai = getFirebaseAI({ requireAppCheck: !useLocalBasic })
    const cloudModel = getCloudModelName()
    const model = getGenerativeModel(ai, {
      mode: effectiveMode,
      ...(useLocalBasic
        ? {
            onDeviceParams: {
              promptOptions: {
                responseConstraint: LOCAL_COOK_RESPONSE_SCHEMA,
              },
            },
          }
        : {
            inCloudParams: {
              model: cloudModel,
              generationConfig: buildCloudJsonGenerationConfig(cloudModel),
            },
          }),
    })

    const context = {
      originalPlan: {
        servings: plan.servings,
        prepTimeMinutes: plan.prepTimeMinutes ?? null,
        preferences: plan.preferences ?? null,
        menu: plan.menu.map((d) => d.name),
        requiredIngredients: plan.requiredIngredients.map(
          (i) => `${i.displayName} (${i.quantity} ${i.unit})`,
        ),
      },
      confirmedInventory: confirmed.map(
        (i) => `${i.displayName} (${i.confirmedQuantity ?? i.estimatedCount ?? 1} ${i.unit ?? "pcs"})`,
      ),
      acceptedAdaptation: adaptation?.accepted
        ? {
            suggestedDishes: adaptation.suggestedDishes,
            alternativeMenus: adaptation.alternativeMenus,
            substitutions: adaptation.substitutions,
            missingIngredients: adaptation.missingIngredients,
            explanation: adaptation.explanation,
          }
        : null,
    }

    const prompt = useLocalBasic
      ? buildBasicLocalCookPrompt(plan, confirmed, adaptation)
      : [
          "You are a culinary coordinator creating a final cooking execution plan using the user's confirmed ingredients and accepted menu adaptation.",
          "Rules:",
          "- Treat confirmedInventory as the ONLY ingredients currently on hand (besides basic water, salt, and black pepper).",
          "- Every ingredient referenced in finalMenu instructions or timeline that is NOT in confirmedInventory MUST be listed in additionalIngredients with realistic quantity, unit (pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove), and reason (e.g. 'Missing from basket — buy before cooking' or 'Pantry staple'). Never return additionalIngredients: [] if instructions use unconfirmed ingredients.",
          "- Scale all quantities realistically to servings (e.g. 1-2 tbsp oil, not cups).",
          "- If acceptedAdaptation mentions ingredients missing from confirmedInventory, either list them clearly in additionalIngredients as items to buy or adjust the recipe strictly to confirmedInventory and explain briefly in notes.",
          "Return ONLY valid JSON matching this exact schema without markdown fences:",
          "{",
          '  "servings": 2,',
          '  "finalMenu": [{ "name": "string", "description": "string", "servings": 2, "instructions": ["step 1", "step 2"] }],',
          '  "additionalIngredients": [{ "name": "string", "quantity": 1, "unit": "pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove", "reason": "string" }],',
          '  "taskDependencies": [{ "task": "string", "dependsOn": ["prior task"], "durationMinutes": 5 }],',
          '  "timeline": [{ "step": 1, "timeRange": "00:00 - 05:00", "action": "string", "dish": "string" }],',
          '  "totalEstimatedMinutes": 30,',
          '  "notes": "short practical tip"',
          "}",
          "Context:",
          JSON.stringify(context),
        ].join("\n")

    console.info("[FlowSense AI · generateFinalCookingPlan] Sending prompt", {
      mode: effectiveMode,
      model: useLocalBasic ? "gemini-nano" : cloudModel,
      prompt,
    })

    const reqSignal = createRequestSignal(
      options.signal,
      useLocalBasic ? DEFAULT_NANO_TIMEOUT_MS : DEFAULT_CLOUD_TIMEOUT_MS,
    )
    let result
    try {
      result = await model.generateContent(prompt, { signal: reqSignal.signal })
    } catch (err) {
      tripCloudCircuitBreakerIfRateLimited(err)
      if (reqSignal.didTimeout()) {
        throw new Error(
          useLocalBasic
            ? "Local Nano cooking draft timed out after 120s. Please retry or enrich with Cloud."
            : "Cloud cooking plan request timed out after 120s. Please try again.",
        )
      }
      throw err
    } finally {
      reqSignal.cleanup()
    }
    if (options.signal?.aborted) {
      throw new DOMException("Aborted cooking plan generation", "AbortError")
    }

    const rawText = result.response.text()
    const latencyMs = Math.round(performance.now() - started)
    const actualSource: InferenceSourceLabel =
      useLocalBasic || result.response.inferenceSource === InferenceSource.ON_DEVICE
        ? "on_device"
        : "in_cloud"

    console.info("[FlowSense AI · generateFinalCookingPlan] Response received", {
      inferenceSource: actualSource,
      latencyMs,
      usageMetadata: result.response.usageMetadata,
      rawText,
    })

    const cookingPlan: CookingPlan = useLocalBasic
      ? parseBasicLocalCookFallback(rawText, plan)
      : { ...parseCookingPlanJson(rawText, plan.servings), planId: plan.id }

    cookingPlanCache.set(cacheKey, {
      cookingPlan,
      inferenceSource: actualSource,
      isBasicLocalDraft: actualSource === "on_device",
      decision: options.decision,
    })

    await recordRealTelemetry(actualSource, latencyMs, false)
    if (options.decision) {
      emitRoutingEvent({
        decision: options.decision,
        actualSource,
        didFallback: false,
      })
    }

    return {
      cookingPlan,
      inferenceSource: actualSource,
      isBasicLocalDraft: actualSource === "on_device",
      decision: options.decision,
      latencyMs,
    }
  })()

  inFlightCookingPlans.set(cacheKey, runPromise)
  try {
    return await runPromise
  } finally {
    inFlightCookingPlans.delete(cacheKey)
  }
}

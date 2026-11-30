import { normalizeCanonicalName, type IngredientMemory } from "@/lib/inventory/inventory-store"
import {
  generateReadablePlanId,
  type CookingPlan,
  type MealPlan,
  type MealPlanDish,
  type MealPlanIngredient,
  type MenuAdaptation,
  type PlanGenerationInput,
} from "@/lib/types/meal-workflow"

export const LOCAL_PLAN_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    menu: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          ingredients: { type: "array", items: { type: "string" } },
        },
        required: ["name", "description", "ingredients"],
      },
    },
    requiredIngredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          displayName: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string" },
        },
        required: ["displayName", "quantity", "unit"],
      },
    },
  },
  required: ["menu", "requiredIngredients"],
} as const

export const LOCAL_COOK_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    finalMenu: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          instructions: { type: "array", items: { type: "string" } },
        },
        required: ["name", "description", "instructions"],
      },
    },
    timeline: {
      type: "array",
      items: {
        type: "object",
        properties: {
          step: { type: "number" },
          timeRange: { type: "string" },
          action: { type: "string" },
        },
        required: ["step", "timeRange", "action"],
      },
    },
    totalEstimatedMinutes: { type: "number" },
    notes: { type: "string" },
  },
  required: ["finalMenu", "timeline", "totalEstimatedMinutes", "notes"],
} as const

export function buildBasicLocalPlanPrompt(input: PlanGenerationInput): string {
  const pref = input.preferences?.trim()
  return [
    "Create a practical home-cooked meal plan that strictly follows the user's Preferences (include every dish or ingredient they request).",
    "If Preferences are empty or unclear, create a balanced 2-dish everyday meal.",
    "Use realistic household quantities (e.g. 1-2 tbsp oil, 1-2 tsp spices, never cups of oil) and keep each description concise (under 12 words).",
    `Servings: ${input.servings}`,
    `PrepTime: ${input.prepTimeMinutes ?? 25} min`,
    `Preferences: ${pref || "Balanced 2-dish everyday meal"}`,
  ].join("\n")
}

export function buildBasicLocalCookPrompt(
  plan: MealPlan,
  confirmedInventory: readonly IngredientMemory[],
  adaptation: MenuAdaptation | null,
): string {
  const dishes = adaptation?.accepted && adaptation.suggestedDishes.length > 0
    ? adaptation.suggestedDishes
    : plan.menu.map((dish) => dish.name)

  const pantry = confirmedInventory.map(
    (item) => `${item.displayName} (${item.confirmedQuantity ?? item.estimatedCount ?? 1} ${item.unit ?? "pcs"})`,
  )

  return [
    "Create a concise 3-4 step cooking draft using ONLY the confirmed Inventory (plus water, salt, pepper, oil). If any ingredient for the dish is not in Inventory, mention it briefly in notes.",
    `Dishes: ${dishes.join(", ")}`,
    `Inventory: ${pantry.length > 0 ? pantry.join(", ") : "Standard pantry staples"}`,
    `Servings: ${plan.servings}`,
  ].join("\n")
}

function repairTruncatedJson(candidate: string): string {
  let repaired = candidate.replace(/,\s*([}\]])/g, "$1").trim()
  const stack: string[] = []
  let inString = false
  let escaped = false

  for (let i = 0; i < repaired.length; i += 1) {
    const ch = repaired[i]
    if (escaped) {
      escaped = false
      continue
    }
    if (ch === "\\" && inString) {
      escaped = true
      continue
    }
    if (ch === '"') {
      inString = !inString
      continue
    }
    if (inString) continue
    if (ch === "{") stack.push("}")
    else if (ch === "[") stack.push("]")
    else if ((ch === "}" || ch === "]") && stack[stack.length - 1] === ch) {
      stack.pop()
    }
  }

  if (inString) repaired += '"'
  repaired = repaired.replace(/,\s*$/, "")
  while (stack.length > 0) {
    repaired += stack.pop()
  }
  return repaired.replace(/,\s*([}\]])/g, "$1")
}

function tryExtractJson(rawText: string): Record<string, unknown> | null {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const source = (fenced?.[1] ?? rawText).trim()

  const firstObj = source.indexOf("{")
  const firstArr = source.indexOf("[")
  const isArrayFirst = firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)
  const start = isArrayFirst ? firstArr : firstObj
  if (start === -1) return null

  const end = isArrayFirst ? source.lastIndexOf("]") : source.lastIndexOf("}")
  const slice = end > start ? source.slice(start, end + 1) : source.slice(start)

  for (const attempt of [slice, slice.replace(/,\s*([}\]])/g, "$1"), repairTruncatedJson(slice)]) {
    try {
      const parsed: unknown = JSON.parse(attempt)
      if (Array.isArray(parsed)) {
        return { menu: parsed, finalMenu: parsed }
      }
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>
      }
    } catch {
      // Try next repair strategy.
    }
  }

  return null
}

function parsePositiveNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value)
    if (Number.isFinite(parsed) && parsed > 0) return parsed
  }
  return fallback
}

function parseDishesFromPlainText(rawText: string): MealPlanDish[] {
  const dishes: MealPlanDish[] = []
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  for (const line of lines) {
    const bulletMatch = line.match(/^(?:\d+[.)]|[-*•])\s+(.+)$/)
    if (!bulletMatch) continue
    const cleaned = bulletMatch[1]
      .replace(/\*\*/g, "")
      .replace(/^Dish\s*\d*\s*:\s*/i, "")
      .trim()
    if (cleaned.length < 3 || cleaned.length > 140) continue
    const [rawName, ...rest] = cleaned.split(/\s+[-–:]\s+/)
    const name = rawName.trim()
    if (!name || /^(ingredients?|shopping|servings?|prep\s*time|notes?)$/i.test(name)) continue
    dishes.push({
      name,
      description: rest.join(" — ").trim() || "Generated offline with Gemini Nano.",
      ingredients: [],
    })
    if (dishes.length >= 3) break
  }

  return dishes
}

function extractRawArray(
  record: Record<string, unknown> | null,
  keys: readonly string[],
): unknown[] {
  if (!record) return []
  for (const key of keys) {
    const value = record[key]
    if (Array.isArray(value) && value.length > 0) return value
  }
  return []
}

export function parseBasicLocalPlanFallback(
  rawText: string,
  input: PlanGenerationInput,
): MealPlan {
  const record = tryExtractJson(rawText)
  const rawMenu = extractRawArray(record, ["menu", "dishes", "meals", "recipes", "mealPlan"])
  const parsedMenu: MealPlanDish[] = rawMenu
    .map((entry): MealPlanDish | null => {
      if (typeof entry === "string" && entry.trim()) {
        return {
          name: entry.trim(),
          description: "Generated offline with Gemini Nano.",
          ingredients: [],
        }
      }
      if (!entry || typeof entry !== "object") return null
      const obj = entry as Record<string, unknown>
      const rawName =
        (typeof obj.name === "string" && obj.name.trim()) ||
        (typeof obj.title === "string" && obj.title.trim()) ||
        (typeof obj.dish === "string" && obj.dish.trim()) ||
        ""
      if (!rawName) return null
      const description =
        (typeof obj.description === "string" && obj.description.trim()) ||
        (typeof obj.summary === "string" && obj.summary.trim()) ||
        "Generated offline with Gemini Nano."
      const ingredients = Array.isArray(obj.ingredients)
        ? obj.ingredients.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : []
      return { name: rawName, description, ingredients }
    })
    .filter((dish): dish is MealPlanDish => dish !== null)
    .slice(0, 4)

  const menu = parsedMenu.length > 0 ? parsedMenu : parseDishesFromPlainText(rawText)

  if (menu.length === 0) {
    throw new Error(
      "On-device Nano could not build a structured draft from those preferences. Try clearer notes or retry.",
    )
  }

  const rawIngs = extractRawArray(record, [
    "requiredIngredients",
    "ingredients",
    "shoppingList",
    "shoppingChecklist",
  ])
  const seen = new Set<string>()
  const requiredIngredients: MealPlanIngredient[] = rawIngs
    .map((entry): MealPlanIngredient | null => {
      if (typeof entry === "string" && entry.trim()) {
        const displayName = entry.trim()
        const canonicalName = normalizeCanonicalName(displayName)
        return canonicalName ? { canonicalName, displayName, quantity: 1, unit: "pcs" } : null
      }
      if (!entry || typeof entry !== "object") return null
      const obj = entry as Record<string, unknown>
      const displayName =
        (typeof obj.displayName === "string" && obj.displayName.trim()) ||
        (typeof obj.name === "string" && obj.name.trim()) ||
        (typeof obj.canonicalName === "string" && obj.canonicalName.trim()) ||
        ""
      const canonicalName = normalizeCanonicalName(
        (typeof obj.canonicalName === "string" && obj.canonicalName.trim()) || displayName,
      )
      if (!canonicalName) return null
      const quantity = parsePositiveNumber(obj.quantity, 1)
      const unit = typeof obj.unit === "string" && obj.unit.trim() ? obj.unit.trim() : "pcs"
      return { canonicalName, displayName: displayName || canonicalName, quantity, unit }
    })
    .filter((item): item is MealPlanIngredient => {
      if (!item || !item.canonicalName || seen.has(item.canonicalName)) return false
      seen.add(item.canonicalName)
      return true
    })

  const derivedIngredients: MealPlanIngredient[] = Array.from(
    new Set(menu.flatMap((d) => d.ingredients)),
  )
    .map((name) => ({
      canonicalName: normalizeCanonicalName(name),
      displayName: name,
      quantity: 1,
      unit: "pcs",
    }))
    .filter((item) => Boolean(item.canonicalName))

  const finalIngredients: MealPlanIngredient[] =
    requiredIngredients.length > 0
      ? requiredIngredients
      : derivedIngredients.length > 0
        ? derivedIngredients
        : menu.map((dish) => ({
            canonicalName: normalizeCanonicalName(dish.name) || "main-ingredient",
            displayName: dish.name,
            quantity: input.servings,
            unit: "pcs",
          }))

  return {
    id: generateReadablePlanId(),
    createdAt: Date.now(),
    servings: input.servings,
    budget: input.budget?.trim() || undefined,
    prepTimeMinutes: input.prepTimeMinutes,
    preferences: input.preferences?.trim() || undefined,
    menu,
    requiredIngredients: finalIngredients,
    shoppingChecklist: finalIngredients.map(
      (item) => `${item.quantity} ${item.unit} ${item.displayName}`,
    ),
  }
}

export function parseBasicLocalCookFallback(
  rawText: string,
  plan: MealPlan,
): CookingPlan {
  const record = tryExtractJson(rawText)
  const rawMenu = extractRawArray(record, ["finalMenu", "menu", "dishes", "recipes"])
  const parsedMenu = rawMenu
    .map((entry) => {
      if (typeof entry === "string" && entry.trim()) {
        return {
          name: entry.trim(),
          description: "Basic offline cooking draft.",
          servings: plan.servings,
          instructions: ["Prep ingredients and cook until done."],
        }
      }
      if (!entry || typeof entry !== "object") return null
      const obj = entry as Record<string, unknown>
      const name =
        (typeof obj.name === "string" && obj.name.trim()) ||
        (typeof obj.title === "string" && obj.title.trim()) ||
        "Home Dish"
      const instructions = Array.isArray(obj.instructions)
        ? obj.instructions.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : []
      return {
        name,
        description:
          typeof obj.description === "string" && obj.description.trim()
            ? obj.description.trim()
            : "Basic offline cooking draft.",
        servings: Math.round(parsePositiveNumber(obj.servings, plan.servings)),
        instructions:
          instructions.length > 0 ? instructions : ["Prep ingredients and cook until done."],
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null)

  const finalMenu =
    parsedMenu.length > 0
      ? parsedMenu
      : parseDishesFromPlainText(rawText).map((dish) => ({
          name: dish.name,
          description: dish.description,
          servings: plan.servings,
          instructions: [dish.description],
        }))

  if (finalMenu.length === 0) {
    throw new Error(
      "On-device Nano returned an incomplete local cooking draft. Please retry or enrich online.",
    )
  }

  const rawTimeline = extractRawArray(record, ["timeline", "steps"])
  const timeline = rawTimeline
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry, idx) => ({
      step: Math.round(parsePositiveNumber(entry.step, idx + 1)),
      timeRange:
        typeof entry.timeRange === "string" && entry.timeRange.trim()
          ? entry.timeRange.trim()
          : `Step ${idx + 1}`,
      action:
        typeof entry.action === "string" && entry.action.trim()
          ? entry.action.trim()
          : "Continue cooking step",
      dish: typeof entry.dish === "string" && entry.dish.trim() ? entry.dish.trim() : undefined,
    }))

  const fallbackTimeline =
    timeline.length > 0
      ? timeline
      : finalMenu.flatMap((dish, dishIdx) =>
          dish.instructions.map((action, stepIdx) => ({
            step: dishIdx * 10 + stepIdx + 1,
            timeRange: `Step ${stepIdx + 1}`,
            action,
            dish: dish.name,
          })),
        )

  const totalEstimatedMinutes = Math.round(
    parsePositiveNumber(record?.totalEstimatedMinutes, plan.prepTimeMinutes ?? 25),
  )

  return {
    id: `cook-local-${Date.now()}`,
    planId: plan.id,
    createdAt: Date.now(),
    servings: plan.servings,
    finalMenu,
    additionalIngredients: [],
    taskDependencies: [],
    timeline: fallbackTimeline,
    totalEstimatedMinutes,
    notes:
      typeof record?.notes === "string" && record.notes.trim()
        ? record.notes.trim()
        : "Basic offline draft generated by Gemini Nano. Enrich with Cloud when online for full dependency timeline.",
  }
}

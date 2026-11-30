import { normalizeCanonicalName, type IngredientMemory } from "@/lib/inventory/inventory-store"
import {
  generateReadablePlanId,
  type CookingPlan,
  type MealPlan,
  type MenuAdaptation,
  type PlanGenerationInput,
} from "@/lib/types/meal-workflow"

export function buildBasicLocalPlanPrompt(input: PlanGenerationInput): string {
  return [
    "Create a simple home meal plan with 2 dishes using realistic household quantities (e.g. 1-2 tbsp oil, not cups).",
    "Return ONLY valid JSON without markdown:",
    '{"menu":[{"name":"string","description":"short summary","ingredients":["string"]}],"requiredIngredients":[{"canonicalName":"lowercase","displayName":"string","quantity":1,"unit":"pcs|g|kg|ml|cup|tbsp|tsp|bunch|pack|clove"}]}',
    `Servings: ${input.servings}`,
    `PrepTime: ${input.prepTimeMinutes ?? 25} min`,
    `Preferences: ${input.preferences?.trim() || "Simple everyday meal"}`,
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
    "Create a concise step-by-step cooking draft using ONLY the confirmed Inventory (plus basic water, salt, pepper, oil). If any ingredient for the dish is not in Inventory, mention it clearly in notes.",
    "Return ONLY valid JSON without markdown:",
    '{"finalMenu":[{"name":"string","description":"short","servings":2,"instructions":["step 1","step 2"]}],"timeline":[{"step":1,"timeRange":"0-10m","action":"string","dish":"string"}],"totalEstimatedMinutes":25,"notes":"short tip"}',
    `Dishes: ${dishes.join(", ")}`,
    `Inventory: ${pantry.length > 0 ? pantry.join(", ") : "Standard pantry staples"}`,
    `Servings: ${plan.servings}`,
  ].join("\n")
}

function tryExtractJson(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
  const start = trimmed.indexOf("{")
  const end = trimmed.lastIndexOf("}")
  if (start === -1 || end === -1 || end <= start) return null
  try {
    const parsed: unknown = JSON.parse(trimmed.slice(start, end + 1))
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function parseBasicLocalPlanFallback(
  rawText: string,
  input: PlanGenerationInput,
): MealPlan {
  const record = tryExtractJson(rawText)
  const rawMenu = Array.isArray(record?.menu) ? record.menu : []
  const menu = rawMenu
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      name: typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : "Simple Local Dish",
      description:
        typeof entry.description === "string" && entry.description.trim()
          ? entry.description.trim()
          : "Generated offline with Gemini Nano.",
      ingredients: Array.isArray(entry.ingredients)
        ? entry.ingredients.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : [],
    }))
    .slice(0, 4)

  const rawIngs = Array.isArray(record?.requiredIngredients) ? record.requiredIngredients : []
  const seen = new Set<string>()
  const requiredIngredients = rawIngs
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => {
      const displayName =
        typeof entry.displayName === "string" && entry.displayName.trim()
          ? entry.displayName.trim()
          : typeof entry.canonicalName === "string"
            ? entry.canonicalName.trim()
            : ""
      const canonicalName = normalizeCanonicalName(
        typeof entry.canonicalName === "string" && entry.canonicalName.trim()
          ? entry.canonicalName
          : displayName,
      )
      const quantity =
        typeof entry.quantity === "number" && Number.isFinite(entry.quantity) && entry.quantity > 0
          ? entry.quantity
          : 1
      const unit = typeof entry.unit === "string" && entry.unit.trim() ? entry.unit.trim() : "pcs"
      return { canonicalName, displayName: displayName || canonicalName, quantity, unit }
    })
    .filter((item) => {
      if (!item.canonicalName || seen.has(item.canonicalName)) return false
      seen.add(item.canonicalName)
      return true
    })

  if (menu.length === 0) {
    throw new Error("On-device Nano returned an incomplete local plan draft. Please retry or enrich online.")
  }

  const finalIngredients =
    requiredIngredients.length > 0
      ? requiredIngredients
      : Array.from(new Set(menu.flatMap((d) => d.ingredients))).map((name) => ({
          canonicalName: normalizeCanonicalName(name),
          displayName: name,
          quantity: 1,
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
  const rawMenu = Array.isArray(record?.finalMenu) ? record.finalMenu : []
  const finalMenu = rawMenu
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      name: typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : "Home Dish",
      description:
        typeof entry.description === "string" && entry.description.trim()
          ? entry.description.trim()
          : "Basic offline cooking draft.",
      servings:
        typeof entry.servings === "number" && entry.servings > 0
          ? Math.round(entry.servings)
          : plan.servings,
      instructions: Array.isArray(entry.instructions)
        ? entry.instructions.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        : ["Prep ingredients and cook until done."],
    }))

  if (finalMenu.length === 0) {
    throw new Error("On-device Nano returned an incomplete local cooking draft. Please retry or enrich online.")
  }

  const rawTimeline = Array.isArray(record?.timeline) ? record.timeline : []
  const timeline = rawTimeline
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry, idx) => ({
      step: typeof entry.step === "number" && entry.step > 0 ? Math.round(entry.step) : idx + 1,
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

  const totalEstimatedMinutes =
    typeof record?.totalEstimatedMinutes === "number" && record.totalEstimatedMinutes > 0
      ? Math.round(record.totalEstimatedMinutes)
      : plan.prepTimeMinutes ?? 25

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

export type UserProfile = {
  displayName: string
  defaultServings: number
  dietaryPreferences: string
  defaultBudget: string
  updatedAt: number
}

export function generateReadablePlanId(now = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `FS-${mm}${dd}-${suffix}`
}

export type MealPlanIngredient = {
  canonicalName: string
  displayName: string
  quantity: number
  unit: string
}

export type MealPlanDish = {
  name: string
  description: string
  ingredients: string[]
}

export type MealPlan = {
  id: string
  createdAt: number
  servings: number
  budget?: string
  prepTimeMinutes?: number
  preferences?: string
  menu: MealPlanDish[]
  requiredIngredients: MealPlanIngredient[]
  shoppingChecklist: string[]
}

export type AdaptationSubstitution = {
  missingIngredient: string
  replacement: string
  reason: string
}

export type MenuAdaptation = {
  planId?: string
  createdAt: number
  suggestedDishes: string[]
  alternativeMenus: string[]
  substitutions: AdaptationSubstitution[]
  missingIngredients: string[]
  explanation: string
  accepted: boolean
}

export type PlanGenerationInput = {
  servings: number
  budget?: string
  prepTimeMinutes?: number
  preferences?: string
}

export type CookingPlanDish = {
  name: string
  description: string
  servings: number
  instructions: string[]
}

export type AdditionalIngredient = {
  name: string
  quantity: number
  unit: string
  reason: string
}

export type CookingTaskDependency = {
  task: string
  dependsOn: string[]
  durationMinutes: number
}

export type CookingTimelineStep = {
  step: number
  timeRange: string
  action: string
  dish?: string
}

export type CookingPlan = {
  id: string
  planId?: string
  createdAt: number
  servings: number
  finalMenu: CookingPlanDish[]
  additionalIngredients: AdditionalIngredient[]
  taskDependencies: CookingTaskDependency[]
  timeline: CookingTimelineStep[]
  totalEstimatedMinutes: number
  notes?: string
}

export type InferenceSourceLabel = "on_device" | "in_cloud" | "simulated"

export type TelemetryStats = {
  onDeviceCount: number
  cloudCount: number
  cacheHits: number
  lastInferenceSource: InferenceSourceLabel | null
  lastLatencyMs: number | null
}

export const SAMPLE_MEAL_PLAN: MealPlan = {
  id: "sample-plan-v1",
  createdAt: 0,
  servings: 2,
  prepTimeMinutes: 25,
  preferences: "Quick, balanced home-cooked meal",
  menu: [
    {
      name: "Banana Oat Smoothie Bowl",
      description: "Sliced banana and apple topped over warm oats.",
      ingredients: ["banana", "apple", "oats"],
    },
    {
      name: "Roasted Carrot & Broccoli Bowl",
      description: "Pan-roasted broccoli florets and glazed carrots.",
      ingredients: ["broccoli", "carrot", "olive oil"],
    },
  ],
  requiredIngredients: [
    { canonicalName: "banana", displayName: "Banana", quantity: 2, unit: "pcs" },
    { canonicalName: "apple", displayName: "Apple", quantity: 1, unit: "pcs" },
    { canonicalName: "broccoli", displayName: "Broccoli", quantity: 1, unit: "cup" },
    { canonicalName: "carrot", displayName: "Carrot", quantity: 2, unit: "pcs" },
    { canonicalName: "oats", displayName: "Oats", quantity: 1, unit: "cup" },
  ],
  shoppingChecklist: [
    "2 pcs Banana",
    "1 pcs Apple",
    "1 cup Broccoli",
    "2 pcs Carrot",
    "1 cup Oats",
  ],
}

export type IngredientMemory = {
  id: string
  canonicalName: string
  displayName: string
  firstSeenAt: number
  lastSeenAt: number
  estimatedCount?: number
  confirmedQuantity?: number
  unit?: string
  status: "detected" | "confirmed"
  source: "vision" | "manual" | "ai"
}

export type InventoryMutation =
  | { type: "collect_vision"; items: IngredientMemory[]; newlyAddedIds: string[] }
  | { type: "upsert_manual"; item: IngredientMemory }
  | { type: "confirm"; id: string; quantity?: number; unit?: string }
  | { type: "remove"; id: string }
  | { type: "reset" }

const DEFAULT_UNIT = "pcs"

const CANONICAL_ALIASES: Record<string, string> = {
  apples: "apple",
  bananas: "banana",
  oranges: "orange",
  carrots: "carrot",
  tomatoes: "tomato",
  potatoes: "potato",
  onions: "onion",
  eggs: "egg",
  lemons: "lemon",
  limes: "lime",
  strawberries: "strawberry",
  mushrooms: "mushroom",
  "hot dogs": "hot dog",
  sandwiches: "sandwich",
  donuts: "donut",
  doughnut: "donut",
  doughnuts: "donut",
}

export function normalizeCanonicalName(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")

  if (!cleaned) return ""
  if (CANONICAL_ALIASES[cleaned]) return CANONICAL_ALIASES[cleaned]

  if (cleaned.endsWith("ies") && cleaned.length > 4) {
    return `${cleaned.slice(0, -3)}y`
  }
  if (cleaned.endsWith("s") && !cleaned.endsWith("ss") && cleaned.length > 3) {
    const singular = cleaned.slice(0, -1)
    if (CANONICAL_ALIASES[singular]) return CANONICAL_ALIASES[singular]
    return singular
  }
  return cleaned
}

const MATCH_STOP_WORDS = new Set([
  "fresh",
  "raw",
  "organic",
  "ripe",
  "large",
  "medium",
  "small",
  "red",
  "green",
  "yellow",
  "white",
  "black",
  "whole",
  "sliced",
  "diced",
  "chopped",
  "minced",
  "boneless",
  "skinless",
  "ground",
  "dried",
  "frozen",
  "canned",
  "juice",
  "fillet",
  "breast",
  "thigh",
])

function extractCoreTokens(rawName: string): string[] {
  const normalized = normalizeCanonicalName(rawName)
  return normalized
    .split(" ")
    .map((word) => {
      if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`
      if (word.endsWith("es") && word.length > 4) return word.slice(0, -2)
      if (word.endsWith("s") && word.length > 3) return word.slice(0, -1)
      return word
    })
    .filter((word) => word.length >= 3 && !MATCH_STOP_WORDS.has(word))
}

export function ingredientsMatch(a: string, b: string): boolean {
  const na = normalizeCanonicalName(a)
  const nb = normalizeCanonicalName(b)
  if (!na || !nb) return false
  if (na === nb) return true
  if ((na.length >= 3 && nb.includes(na)) || (nb.length >= 3 && na.includes(nb))) {
    return true
  }
  const tokensA = extractCoreTokens(na)
  const tokensB = new Set(extractCoreTokens(nb))
  return tokensA.some((token) => tokensB.has(token))
}

export function formatIngredientDisplayName(rawName: string): string {
  const trimmed = rawName.trim().replace(/\s+/g, " ")
  if (!trimmed) return ""
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

export function collectVisionIngredient(
  items: readonly IngredientMemory[],
  input: { label: string; displayName: string; timestamp: number },
): { items: IngredientMemory[]; added: boolean } {
  const canonicalName = normalizeCanonicalName(input.label)
  if (!canonicalName) return { items: [...items], added: false }

  const existingIndex = items.findIndex((item) => item.id === canonicalName)
  if (existingIndex >= 0) {
    // Never auto-increment quantities across camera sweeps; only refresh lastSeenAt.
    const existing = items[existingIndex]
    if (existing.lastSeenAt === input.timestamp) {
      return { items: [...items], added: false }
    }
    const next = [...items]
    next[existingIndex] = {
      ...existing,
      lastSeenAt: input.timestamp,
    }
    return { items: next, added: false }
  }

  const created: IngredientMemory = {
    id: canonicalName,
    canonicalName,
    displayName: input.displayName || formatIngredientDisplayName(canonicalName),
    firstSeenAt: input.timestamp,
    lastSeenAt: input.timestamp,
    estimatedCount: 1,
    unit: DEFAULT_UNIT,
    status: "detected",
    source: "vision",
  }

  return { items: [created, ...items], added: true }
}

export function upsertManualIngredient(
  items: readonly IngredientMemory[],
  input: {
    name: string
    quantity: number
    unit: string
    timestamp: number
    source?: "vision" | "manual" | "ai"
  },
): IngredientMemory[] {
  const canonicalName = normalizeCanonicalName(input.name)
  if (!canonicalName) return [...items]

  const safeQuantity = Number.isFinite(input.quantity) && input.quantity > 0 ? input.quantity : 1
  const safeUnit = input.unit.trim() || DEFAULT_UNIT
  const existingIndex = items.findIndex((item) => item.id === canonicalName)

  if (existingIndex >= 0) {
    const next = [...items]
    const existing = next[existingIndex]
    next[existingIndex] = {
      ...existing,
      lastSeenAt: input.timestamp,
      confirmedQuantity: safeQuantity,
      unit: safeUnit,
      status: "confirmed",
      source: input.source ?? existing.source,
    }
    return next
  }

  const created: IngredientMemory = {
    id: canonicalName,
    canonicalName,
    displayName: formatIngredientDisplayName(input.name),
    firstSeenAt: input.timestamp,
    lastSeenAt: input.timestamp,
    confirmedQuantity: safeQuantity,
    unit: safeUnit,
    status: "confirmed",
    source: input.source ?? "manual",
  }

  return [created, ...items]
}

export function confirmIngredient(
  items: readonly IngredientMemory[],
  id: string,
  updates?: { quantity?: number; unit?: string },
): IngredientMemory[] {
  return items.map((item) => {
    if (item.id !== id) return item
    const nextQty =
      updates?.quantity !== undefined && Number.isFinite(updates.quantity) && updates.quantity > 0
        ? updates.quantity
        : (item.confirmedQuantity ?? item.estimatedCount ?? 1)
    const nextUnit = updates?.unit?.trim() || item.unit || DEFAULT_UNIT
    return {
      ...item,
      confirmedQuantity: nextQty,
      unit: nextUnit,
      status: "confirmed",
    }
  })
}

export function removeIngredient(
  items: readonly IngredientMemory[],
  id: string,
): IngredientMemory[] {
  return items.filter((item) => item.id !== id)
}

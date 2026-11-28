import type { IngredientMemory } from "@/lib/inventory/inventory-store"
import type {
  CookingPlan,
  MealPlan,
  MenuAdaptation,
  TelemetryStats,
} from "@/lib/types/meal-workflow"

const DB_NAME = "nutrisight-ar"
const DB_VERSION = 1
const STORE_INVENTORY = "inventory"
const STORE_APP_STATE = "app_state"

let dbPromise: Promise<IDBDatabase> | null = null

function isIndexedDbSupported(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined"
}

function openDatabase(): Promise<IDBDatabase> {
  if (!isIndexedDbSupported()) {
    return Promise.reject(new Error("IndexedDB is unavailable in this environment."))
  }
  if (dbPromise) return dbPromise

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_INVENTORY)) {
        db.createObjectStore(STORE_INVENTORY, { keyPath: "id" })
      }
      if (!db.objectStoreNames.contains(STORE_APP_STATE)) {
        db.createObjectStore(STORE_APP_STATE)
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      dbPromise = null
      reject(request.error ?? new Error("Failed to open IndexedDB."))
    }
  })

  return dbPromise
}

export async function loadInventory(): Promise<IngredientMemory[]> {
  if (!isIndexedDbSupported()) return []
  const db = await openDatabase()

  return new Promise<IngredientMemory[]>((resolve, reject) => {
    const tx = db.transaction(STORE_INVENTORY, "readonly")
    const store = tx.objectStore(STORE_INVENTORY)
    const request = store.getAll()

    request.onsuccess = () => {
      const records = (request.result as IngredientMemory[]) ?? []
      records.sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      resolve(records)
    }
    request.onerror = () => reject(request.error ?? new Error("Failed to load inventory."))
  })
}

export async function saveInventory(items: readonly IngredientMemory[]): Promise<void> {
  if (!isIndexedDbSupported()) return
  const db = await openDatabase()

  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_INVENTORY, "readwrite")
    const store = tx.objectStore(STORE_INVENTORY)

    store.clear()
    for (const item of items) {
      store.put(item)
    }

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save inventory."))
  })
}

export async function clearInventory(): Promise<void> {
  if (!isIndexedDbSupported()) return
  const db = await openDatabase()

  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_INVENTORY, "readwrite")
    tx.objectStore(STORE_INVENTORY).clear()

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error("Failed to clear inventory."))
  })
}

async function getAppState<T>(key: string): Promise<T | null> {
  if (!isIndexedDbSupported()) return null
  const db = await openDatabase()

  return new Promise<T | null>((resolve, reject) => {
    const tx = db.transaction(STORE_APP_STATE, "readonly")
    const request = tx.objectStore(STORE_APP_STATE).get(key)

    request.onsuccess = () => resolve((request.result as T | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error(`Failed to load ${key}.`))
  })
}

async function setAppState<T>(key: string, value: T): Promise<void> {
  if (!isIndexedDbSupported()) return
  const db = await openDatabase()

  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_APP_STATE, "readwrite")
    tx.objectStore(STORE_APP_STATE).put(value, key)

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error(`Failed to save ${key}.`))
  })
}

export function loadMealPlan(): Promise<MealPlan | null> {
  return getAppState<MealPlan>("meal_plan")
}

export function saveMealPlan(plan: MealPlan): Promise<void> {
  return setAppState("meal_plan", plan)
}

export function loadAdaptation(): Promise<MenuAdaptation | null> {
  return getAppState<MenuAdaptation>("menu_adaptation")
}

export function saveAdaptation(adaptation: MenuAdaptation): Promise<void> {
  return setAppState("menu_adaptation", adaptation)
}

export function loadCookingPlan(): Promise<CookingPlan | null> {
  return getAppState<CookingPlan>("cooking_plan")
}

export function saveCookingPlan(plan: CookingPlan): Promise<void> {
  return setAppState("cooking_plan", plan)
}

export function loadTelemetry(): Promise<TelemetryStats | null> {
  return getAppState<TelemetryStats>("telemetry_stats")
}

export function saveTelemetry(stats: TelemetryStats): Promise<void> {
  return setAppState("telemetry_stats", stats)
}

"use client"

import { useState, type FormEvent } from "react"
import { Check, Plus, RotateCcw, Trash2, Undo2 } from "lucide-react"
import type { IngredientMemory } from "@/lib/inventory/inventory-store"

type InventoryTrayProps = {
  items: readonly IngredientMemory[]
  canUndo: boolean
  isLoaded: boolean
  onConfirm: (id: string, quantity: number, unit: string) => void
  onUpdateQuantity: (id: string, quantity: number, unit: string) => void
  onRemove: (id: string) => void
  onAddManual: (name: string, quantity: number, unit: string) => void
  onUndo: () => void
  onReset: () => void
}

const UNIT_OPTIONS = ["pcs", "g", "kg", "ml", "cup", "tbsp", "tsp", "bunch", "pack", "clove", "bottle"]

export function InventoryTray({
  items,
  canUndo,
  isLoaded,
  onConfirm,
  onUpdateQuantity,
  onRemove,
  onAddManual,
  onUndo,
  onReset,
}: InventoryTrayProps) {
  const [manualName, setManualName] = useState("")
  const [manualQty, setManualQty] = useState("1")
  const [manualUnit, setManualUnit] = useState("pcs")

  const pendingItems = items.filter((item) => item.status === "detected")
  const confirmedItems = items.filter((item) => item.status === "confirmed")

  function handleManualSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = manualName.trim()
    if (!trimmed) return

    const parsedQty = Number.parseFloat(manualQty)
    onAddManual(trimmed, Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1, manualUnit)
    setManualName("")
    setManualQty("1")
  }

  return (
    <section
      aria-label="Visual Inventory"
      className="mt-6 rounded-xl border border-white/10 bg-[#171e19] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">
            Visual Inventory ({items.length})
          </h2>
          <p className="text-xs text-zinc-400">
            Auto-collected items wait for confirmation to prevent false positives. Confirmed items persist across reloads.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111713] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Undo
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111713] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      <form onSubmit={handleManualSubmit} className="mt-4 flex flex-wrap gap-2">
        <input
          type="text"
          value={manualName}
          onChange={(event) => setManualName(event.target.value)}
          placeholder="Add missing ingredient (e.g. Tomato, Eggs, Chicken)"
          aria-label="Ingredient name"
          className="min-w-[200px] flex-1 rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-300 focus:outline-none"
        />
        <input
          type="number"
          min="0.1"
          step="any"
          value={manualQty}
          onChange={(event) => setManualQty(event.target.value)}
          aria-label="Quantity"
          className="w-20 rounded-lg border border-white/15 bg-[#111713] px-3 py-2 text-sm text-zinc-100 focus:border-emerald-300 focus:outline-none"
        />
        <select
          value={manualUnit}
          onChange={(event) => setManualUnit(event.target.value)}
          aria-label="Unit"
          className="rounded-lg border border-white/15 bg-[#111713] px-2.5 py-2 text-sm text-zinc-100 focus:border-emerald-300 focus:outline-none"
        >
          {UNIT_OPTIONS.map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-200"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add
        </button>
      </form>

      {!isLoaded ? (
        <p className="mt-4 text-xs text-zinc-400">Restoring saved inventory…</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-xs text-zinc-400">
          No ingredients collected yet. Sweep the camera over food items or add ingredients manually above.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {pendingItems.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Needs confirmation ({pendingItems.length})
              </h3>
              <ul className="mt-2 space-y-2" aria-label="Detected ingredients awaiting confirmation">
                {pendingItems.map((item) => (
                  <InventoryRow
                    key={item.id}
                    item={item}
                    onConfirm={onConfirm}
                    onUpdateQuantity={onUpdateQuantity}
                    onRemove={onRemove}
                  />
                ))}
              </ul>
            </div>
          )}

          {confirmedItems.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Confirmed ({confirmedItems.length})
              </h3>
              <ul className="mt-2 space-y-2" aria-label="Confirmed ingredients">
                {confirmedItems.map((item) => (
                  <InventoryRow
                    key={item.id}
                    item={item}
                    onConfirm={onConfirm}
                    onUpdateQuantity={onUpdateQuantity}
                    onRemove={onRemove}
                  />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

type InventoryRowProps = {
  item: IngredientMemory
  onConfirm: (id: string, quantity: number, unit: string) => void
  onUpdateQuantity: (id: string, quantity: number, unit: string) => void
  onRemove: (id: string) => void
}

function InventoryRow({
  item,
  onConfirm,
  onUpdateQuantity,
  onRemove,
}: InventoryRowProps) {
  const activeQty = item.confirmedQuantity ?? item.estimatedCount ?? 1
  const activeUnit = item.unit ?? "pcs"
  const isPending = item.status === "detected"

  return (
    <li
      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
        isPending
          ? "border-amber-400/30 bg-amber-950/20"
          : "border-emerald-400/20 bg-[#111713]"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-zinc-100">{item.displayName}</span>
        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-zinc-300">
          {item.source}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          min="0.1"
          step="any"
          value={activeQty}
          onChange={(event) => {
            const val = Number.parseFloat(event.target.value)
            if (Number.isFinite(val) && val > 0) {
              onUpdateQuantity(item.id, val, activeUnit)
            }
          }}
          aria-label={`Quantity for ${item.displayName}`}
          className="w-16 rounded border border-white/15 bg-[#0b100d] px-2 py-1 text-xs text-zinc-100"
        />
        <select
          value={activeUnit}
          onChange={(event) => onUpdateQuantity(item.id, activeQty, event.target.value)}
          aria-label={`Unit for ${item.displayName}`}
          className="rounded border border-white/15 bg-[#0b100d] px-1.5 py-1 text-xs text-zinc-100"
        >
          {UNIT_OPTIONS.map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </select>

        {isPending && (
          <button
            type="button"
            onClick={() => onConfirm(item.id, activeQty, activeUnit)}
            className="inline-flex items-center gap-1 rounded bg-emerald-300 px-2.5 py-1 text-xs font-semibold text-emerald-950 hover:bg-emerald-200"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Confirm
          </button>
        )}

        <button
          type="button"
          onClick={() => onRemove(item.id)}
          aria-label={`Remove ${item.displayName}`}
          className="rounded border border-white/10 p-1 text-zinc-400 hover:bg-white/10 hover:text-red-300"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  )
}

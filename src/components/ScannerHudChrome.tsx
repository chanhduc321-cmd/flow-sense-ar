"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Focus,
  ImagePlus,
  Layers3,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react"

export type HudListItem = {
  id: string
  canonicalName: string
  displayName: string
  quantity: number
  unit: string
  quantityLabel: string
  confirmed: boolean
  isExtra?: boolean
}

type ScannerHudChromeProps = {
  cameraStatus: "idle" | "starting" | "live"
  confirmed: number
  target: number
  totalInventoryCount: number
  pendingInventoryCount: number
  listItems: readonly HudListItem[]
  sourceLabel: string
  cloudFocus: boolean
  focusBusy: boolean
  onToggleListItem: (item: HudListItem) => void
  onShutter: () => void
  onUploadImage: () => void
  onInventory: () => void
  onSettings: () => void
}

export function ScannerHudChrome({
  cameraStatus,
  confirmed,
  target,
  totalInventoryCount,
  pendingInventoryCount,
  listItems,
  sourceLabel,
  cloudFocus,
  focusBusy,
  onToggleListItem,
  onShutter,
  onUploadImage,
  onInventory,
  onSettings,
}: ScannerHudChromeProps) {
  const [listExpanded, setListExpanded] = useState(true)
  const progressPct =
    target > 0 ? Math.min(100, Math.round((confirmed / target) * 100)) : totalInventoryCount > 0 ? 100 : 0

  return (
    <>
      {/* Subtle top/bottom vignette for HUD legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080f0b]/60 via-transparent to-[#080f0b]/85"
      />

      {/* Top Snapchat-style HUD bar: transparent Items pill + vertical left list (top-left) & Settings gear (top-right) */}
      <div className="absolute top-3 right-3 left-3 z-10 flex items-start justify-between gap-2">
        <div className="flex max-w-[68%] flex-col items-start gap-1.5 sm:max-w-[260px]">
          <button
            type="button"
            onClick={() => setListExpanded((prev) => !prev)}
            title={sourceLabel}
            aria-expanded={listExpanded}
            className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-white/15 bg-black/40 px-3 py-1.5 text-xs font-semibold text-white/95 backdrop-blur-md transition hover:bg-black/55"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                cameraStatus === "live"
                  ? "bg-[#78f5b8] shadow-[0_0_8px_#78f5b8]"
                  : "bg-white/40"
              }`}
            />
            <span className="tabular-nums whitespace-nowrap">
              {target > 0 ? `${confirmed}/${target} items` : `${totalInventoryCount} ${totalInventoryCount === 1 ? "item" : "items"}`}
            </span>
            {listItems.length > 0 &&
              (listExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />
              ))}
            {target > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 left-0 h-[2px] bg-white/10"
              >
                <span
                  className="block h-full bg-[#78f5b8] transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </span>
            )}
          </button>

          {/* Transparent vertical checklist on the left */}
          {listExpanded && listItems.length > 0 && (
            <ul
              aria-label="Scan items checklist"
              className="hud-scroll max-h-44 w-full space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-black/30 px-2.5 py-2 text-[11px] backdrop-blur-sm sm:max-h-60"
            >
              {listItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onToggleListItem(item)}
                    aria-pressed={item.confirmed}
                    title={
                      item.confirmed
                        ? `Tap to uncheck ${item.displayName}`
                        : `Tap to confirm ${item.displayName} (${item.quantityLabel})`
                    }
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left transition hover:bg-white/10 active:scale-[0.99] ${
                      item.confirmed ? "text-[#78f5b8]" : "text-white/90"
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {item.confirmed ? (
                        <Check className="h-3 w-3 shrink-0 text-[#78f5b8]" aria-hidden="true" />
                      ) : (
                        <span className="h-2 w-2 shrink-0 rounded-full border border-white/55" />
                      )}
                      <span
                        className={`truncate font-medium ${
                          item.confirmed ? "line-through opacity-80" : ""
                        }`}
                      >
                        {item.displayName}
                      </span>
                    </span>
                    <span className="tabular-nums shrink-0 text-[10px] text-white/70">
                      {item.quantityLabel}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onUploadImage}
            disabled={focusBusy}
            aria-label="Upload photo for AI Focus Scan"
            title="Upload photo"
            className="inline-grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/40 text-white/90 backdrop-blur-md transition hover:bg-black/55 disabled:opacity-45"
          >
            <ImagePlus className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onSettings}
            aria-label="Camera & detector settings"
            className="inline-grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/40 text-white/90 backdrop-blur-md transition hover:bg-black/55"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bottom Snapchat-style dock: Inventory pill · Big Circular Shutter · Done → */}
      <div className="absolute right-3 bottom-4 left-3 z-10 grid grid-cols-3 items-end gap-2 sm:left-1/2 sm:right-auto sm:w-[460px] sm:-translate-x-1/2">
        <button
          type="button"
          onClick={onInventory}
          className="glass-hud mb-2.5 inline-flex min-h-[42px] flex-col justify-center justify-self-start rounded-full px-2.5 py-1.5 text-xs font-semibold text-[#effaf5] transition hover:bg-[#243e32] sm:px-3.5"
        >
          <span className="flex items-center gap-1.5">
            <Layers3 className="h-4 w-4 text-[#78f5b8]" aria-hidden="true" />
            <span>Inventory</span>
            <span className="tabular-nums rounded-full bg-[#78f5b8]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#78f5b8]">
              {totalInventoryCount}
            </span>
          </span>
          <span className="self-center text-[10px] text-[#78f5b8]" aria-live="polite">
            {pendingInventoryCount > 0 ? `${pendingInventoryCount} to review` : ""}
          </span>
        </button>

        <button
          type="button"
          onClick={onShutter}
          disabled={focusBusy}
          aria-label={
            cameraStatus === "idle"
              ? "Start camera"
              : cameraStatus === "starting"
                ? "Cancel starting camera"
                : cloudFocus
                  ? "AI Focus Scan"
                  : "Local Focus Scan"
          }
          className="group flex flex-col items-center gap-1.5 justify-self-center text-xs font-bold text-[#f6fff9] drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="inline-grid h-16 w-16 place-items-center rounded-full border-[3px] border-[#e8fff2] bg-[#78f5b8] text-[#103823] shadow-[inset_0_0_0_5px_#133127,0_8px_22px_rgba(0,0,0,0.6)] transition group-hover:scale-105 group-hover:bg-[#a9ffcf] sm:h-[72px] sm:w-[72px]">
            {focusBusy ? (
              <RefreshCw className="h-6 w-6 animate-spin" aria-hidden="true" />
            ) : cameraStatus === "idle" ? (
              <Camera className="h-7 w-7" aria-hidden="true" />
            ) : cloudFocus ? (
              <Sparkles className="h-7 w-7" aria-hidden="true" />
            ) : (
              <Focus className="h-7 w-7" aria-hidden="true" />
            )}
          </span>
          <span className="whitespace-nowrap">
            {cameraStatus === "idle"
              ? "Start Camera"
              : cameraStatus === "starting"
                ? "Starting…"
                : focusBusy
                  ? "Scanning…"
                  : cloudFocus
                    ? "AI Focus"
                    : "Focus Scan"}
          </span>
        </button>

        <Link
          href="/adapt"
          className="glass-hud mb-2.5 inline-flex min-h-[42px] items-center gap-1 justify-self-end rounded-full px-3.5 py-2 text-xs font-semibold text-[#78f5b8] transition hover:bg-[#243e32]"
        >
          Done
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </>
  )
}

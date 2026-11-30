"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Cloud, ImagePlus, Play, RefreshCw, Sparkles, X } from "lucide-react"
import type { CloudFocusItem, FrozenSnapshot } from "@/lib/vision/cloud-focus-scan"

type FrozenFocusOverlayProps = {
  snapshot: FrozenSnapshot
  sourceType?: "camera" | "upload"
  cameraLive?: boolean
  isScanning: boolean
  items: readonly CloudFocusItem[]
  latencyMs: number | null
  notice: string
  onConfirmSelected: (selected: CloudFocusItem[]) => void
  onResumeLive: () => void
  onUploadAnother?: () => void
}

type DraftRow = {
  item: CloudFocusItem
  checked: boolean
  quantity: number
}

function FocusReviewDock({
  items,
  onConfirmSelected,
  onResumeLive,
}: {
  items: readonly CloudFocusItem[]
  onConfirmSelected: (selected: CloudFocusItem[]) => void
  onResumeLive: () => void
}) {
  const [rows, setRows] = useState<DraftRow[]>(() =>
    items.map((item) => ({ item, checked: true, quantity: item.quantity })),
  )

  const selectedRows = rows.filter((row) => row.checked && row.quantity > 0)

  function toggleRow(id: string) {
    setRows((prev) =>
      prev.map((row) => (row.item.id === id ? { ...row, checked: !row.checked } : row)),
    )
  }

  function updateQty(id: string, delta: number) {
    setRows((prev) =>
      prev.map((row) =>
        row.item.id === id
          ? { ...row, quantity: Math.max(1, Math.round((row.quantity + delta) * 10) / 10) }
          : row,
      ),
    )
  }

  function handleCommit() {
    onConfirmSelected(
      selectedRows.map((row) => ({
        ...row.item,
        quantity: row.quantity,
      })),
    )
  }

  return (
    <div className="glass-hud mt-2 w-full max-w-xl rounded-2xl p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-[#effaf5]">
          Review &amp; adjust quantities ({selectedRows.length}/{rows.length} selected)
        </p>
        <button
          type="button"
          onClick={onResumeLive}
          className="text-[11px] font-semibold text-[#a1b6ab] hover:text-[#effaf5]"
        >
          Cancel
        </button>
      </div>

      <ul className="mt-2 max-h-32 space-y-1.5 overflow-y-auto pr-1">
        {rows.map(({ item, checked, quantity }) => (
          <li
            key={item.id}
            className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 ${
              checked
                ? "border-[#315442] bg-[#142a20]/80 text-[#effaf5]"
                : "border-[#254036] bg-[#0c1712]/60 text-[#6e877a]"
            }`}
          >
            <button
              type="button"
              onClick={() => toggleRow(item.id)}
              aria-pressed={checked}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span
                className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded border ${
                  checked
                    ? "border-[#78f5b8] bg-[#78f5b8] text-[#092818]"
                    : "border-[#5a7969] bg-transparent"
                }`}
              >
                {checked && <Check className="h-3 w-3" aria-hidden="true" />}
              </span>
              <span className={`truncate font-semibold ${!checked ? "line-through" : ""}`}>
                {item.displayName}
              </span>
            </button>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center rounded-lg border border-[#315442] bg-[#0c1712]">
                <button
                  type="button"
                  aria-label={`Decrease ${item.displayName} quantity`}
                  disabled={!checked || quantity <= 1}
                  onClick={() => updateQty(item.id, -1)}
                  className="h-7 w-7 text-sm font-bold text-[#effaf5] hover:bg-[#1a3327] disabled:opacity-40"
                >
                  −
                </button>
                <span className="tabular-nums min-w-[2.2rem] text-center text-xs font-bold text-[#78f5b8]">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label={`Increase ${item.displayName} quantity`}
                  disabled={!checked}
                  onClick={() => updateQty(item.id, 1)}
                  className="h-7 w-7 text-sm font-bold text-[#effaf5] hover:bg-[#1a3327] disabled:opacity-40"
                >
                  +
                </button>
              </div>
              <span className="w-10 text-[11px] text-[#a1b6ab]">{item.unit}</span>
            </div>
          </li>
        ))}
      </ul>

      <button
        type="button"
        disabled={selectedRows.length === 0}
        onClick={handleCommit}
        className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#a8ffcb] bg-[#78f5b8] px-4 py-2 text-xs font-extrabold text-[#092818] hover:bg-[#a1ffca] disabled:opacity-45"
      >
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        Add {selectedRows.length} item(s) to Inventory &amp; Resume
      </button>
    </div>
  )
}

export function FrozenFocusOverlay({
  snapshot,
  sourceType = "camera",
  cameraLive = true,
  isScanning,
  items,
  latencyMs,
  notice,
  onConfirmSelected,
  onResumeLive,
  onUploadAnother,
}: FrozenFocusOverlayProps) {
  const [phase, setPhase] = useState<"captured" | "scanning" | "detected">(() =>
    isScanning ? "captured" : "detected",
  )
  const scanStartedAtRef = useRef<number | null>(null)

  useEffect(() => {
    if (isScanning) {
      if (phase === "captured") {
        const timer = setTimeout(() => {
          scanStartedAtRef.current = performance.now()
          setPhase("scanning")
        }, 320)
        return () => clearTimeout(timer)
      }
      return
    }

    if (phase === "detected") return

    if (phase === "captured") {
      const timer = setTimeout(() => {
        if (items.length > 0) {
          scanStartedAtRef.current = performance.now()
          setPhase("scanning")
        } else {
          setPhase("detected")
        }
      }, 300)
      return () => clearTimeout(timer)
    }

    const elapsed =
      scanStartedAtRef.current !== null ? performance.now() - scanStartedAtRef.current : 850
    const remaining = Math.max(0, 850 - elapsed)
    const timer = setTimeout(() => setPhase("detected"), remaining)
    return () => clearTimeout(timer)
  }, [isScanning, phase, items.length])

  const reviewKey = items.map((item) => `${item.id}:${item.quantity}`).join("|")
  const sourceLabel = sourceType === "upload" ? "Uploaded photo" : "Frame frozen"

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-between bg-[#090d0b]/95 p-3"
      role="region"
      aria-label="Frozen AI Focus Scan frame"
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <span className="glass-hud inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-sky-200">
          {phase === "scanning" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#78f5b8]" aria-hidden="true" />
          ) : phase === "captured" ? (
            <Sparkles className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
          ) : (
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {phase === "captured"
            ? `${sourceLabel} · Preparing scan…`
            : phase === "scanning"
              ? `${sourceLabel} · Scanning with Gemini AI…`
              : `AI Focus Scan · ${items.length} item(s)${latencyMs !== null ? ` · ${latencyMs} ms` : ""}`}
        </span>

        <div className="flex items-center gap-2">
          {sourceType === "upload" && onUploadAnother && (
            <button
              type="button"
              onClick={onUploadAnother}
              disabled={phase !== "detected"}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#315442] bg-[#142a20] px-3 py-1.5 text-xs font-semibold text-[#effaf5] hover:bg-[#1c382b] disabled:opacity-50"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
              Another Photo
            </button>
          )}
          <button
            type="button"
            onClick={onResumeLive}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#315442] bg-[#142a20] px-3.5 py-1.5 text-xs font-semibold text-[#effaf5] hover:bg-[#1c382b]"
          >
            {cameraLive ? (
              <Play className="h-3 w-3 text-[#78f5b8]" aria-hidden="true" />
            ) : (
              <X className="h-3.5 w-3.5 text-[#78f5b8]" aria-hidden="true" />
            )}
            {cameraLive ? "Resume Live" : "Close"}
          </button>
        </div>
      </div>

      {/* Image with scan animation and pixel-accurate normalized box2d overlays */}
      <div className="relative my-2 flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-xl">
        <div className="relative inline-block max-h-full max-w-full overflow-hidden rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={snapshot.dataUrl}
            alt={
              sourceType === "upload"
                ? "Uploaded photo for AI Focus Scan"
                : "Frozen camera snapshot for AI Focus Scan"
            }
            className="block h-auto w-auto max-h-[38dvh] max-w-full rounded-xl select-none sm:max-h-[44dvh]"
          />

          {phase === "captured" && (
            <div className="pointer-events-none absolute inset-0 rounded-xl border-2 border-[#78f5b8]/75 bg-white/5 transition-opacity" />
          )}

          {phase === "scanning" && (
            <div className="pointer-events-none absolute inset-0 rounded-xl border-2 border-[#78f5b8]/60 bg-[#081510]/20">
              <div className="animate-focus-scan absolute right-2 left-2 h-0.5 bg-gradient-to-r from-transparent via-[#78f5b8] to-transparent shadow-[0_0_16px_3px_rgba(120,245,184,0.8)]" />
            </div>
          )}

          {phase === "detected" &&
            items.flatMap((item) =>
              item.boxes.map((box, boxIdx) => {
                const [ymin, xmin, ymax, xmax] = box
                const labelInside = ymin < 80
                return (
                  <div
                    key={`${item.id}-box-${boxIdx}`}
                    style={{
                      top: `${ymin / 10}%`,
                      left: `${xmin / 10}%`,
                      width: `${(xmax - xmin) / 10}%`,
                      height: `${(ymax - ymin) / 10}%`,
                    }}
                    className="animate-box-in pointer-events-none absolute rounded-md border-2 border-[#78f5b8] bg-[#78f5b8]/10"
                  >
                    {boxIdx === 0 && (
                      <span
                        className={`absolute left-0 rounded bg-[#78f5b8] px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-[#092818] shadow ${
                          labelInside ? "top-1 left-1" : "-top-5"
                        }`}
                      >
                        {item.displayName} · {item.quantity} {item.unit}
                      </span>
                    )}
                  </div>
                )
              }),
            )}
        </div>
      </div>

      {phase === "detected" && items.length === 0 && notice && (
        <div
          className="glass-hud mt-2 w-full max-w-xl rounded-2xl p-3 text-center text-xs text-amber-200"
          role="status"
        >
          {notice}
        </div>
      )}

      {phase === "detected" && items.length > 0 && notice && (
        <p className="glass-hud mb-1 rounded-xl px-3 py-1.5 text-xs text-[#caddd1]" role="status">
          {notice}
        </p>
      )}

      {phase === "detected" && items.length > 0 && (
        <FocusReviewDock
          key={reviewKey}
          items={items}
          onConfirmSelected={onConfirmSelected}
          onResumeLive={onResumeLive}
        />
      )}
    </div>
  )
}

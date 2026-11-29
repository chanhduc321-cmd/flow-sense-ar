import type { BoundingBox } from "./food-detector"
import type { TrackedFoodObject } from "./object-tracker"

export type HudMatchState = "scanning" | "matched" | "extra"

export type HudTrackInput = {
  track: TrackedFoodObject
  matchState: HudMatchState
  collected: boolean
}

export type VideoViewport = {
  videoWidth: number
  videoHeight: number
  canvasWidth: number
  canvasHeight: number
  objectFit: "contain" | "cover"
  mirrored: boolean
}

export type CanvasBox = {
  x: number
  y: number
  width: number
  height: number
}

type AnimatedTrackState = {
  box: CanvasBox
  displayedCalories: number
  opacity: number
  labelOffsetY: number
}

const BASE_LERP_FACTOR = 0.25
const FRAME_MS_60HZ = 1000 / 60

function lerp(current: number, target: number, alpha: number): number {
  return current + (target - current) * alpha
}

function normalizedAlpha(dtMs: number): number {
  const clampedDt = Math.max(1, Math.min(dtMs, 100))
  return 1 - Math.pow(1 - BASE_LERP_FACTOR, clampedDt / FRAME_MS_60HZ)
}

export function mapVideoBoxToCanvas(
  box: BoundingBox,
  viewport: VideoViewport,
): CanvasBox | null {
  const { videoWidth, videoHeight, canvasWidth, canvasHeight, objectFit, mirrored } = viewport
  if (videoWidth <= 0 || videoHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return null
  }

  const scale =
    objectFit === "cover"
      ? Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight)
      : Math.min(canvasWidth / videoWidth, canvasHeight / videoHeight)

  const renderedWidth = videoWidth * scale
  const renderedHeight = videoHeight * scale
  const offsetX = (canvasWidth - renderedWidth) / 2
  const offsetY = (canvasHeight - renderedHeight) / 2

  const width = box.width * scale
  const height = box.height * scale
  const scaledX = box.originX * scale
  const x = mirrored
    ? offsetX + renderedWidth - (scaledX + width)
    : offsetX + scaledX
  const y = offsetY + box.originY * scale

  return { x, y, width, height }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function drawCornerBrackets(ctx: CanvasRenderingContext2D, box: CanvasBox) {
  const corner = Math.max(10, Math.min(22, Math.min(box.width, box.height) * 0.25))
  const { x, y, width, height } = box

  ctx.strokeStyle = "#ffffff"
  ctx.lineWidth = 2.5
  ctx.lineCap = "round"
  ctx.beginPath()

  // Top-left
  ctx.moveTo(x, y + corner)
  ctx.lineTo(x, y)
  ctx.lineTo(x + corner, y)

  // Top-right
  ctx.moveTo(x + width - corner, y)
  ctx.lineTo(x + width, y)
  ctx.lineTo(x + width, y + corner)

  // Bottom-right
  ctx.moveTo(x + width, y + height - corner)
  ctx.lineTo(x + width, y + height)
  ctx.lineTo(x + width - corner, y + height)

  // Bottom-left
  ctx.moveTo(x + corner, y + height)
  ctx.lineTo(x, y + height)
  ctx.lineTo(x, y + height - corner)

  ctx.stroke()
}

function drawCollectedBadge(ctx: CanvasRenderingContext2D, box: CanvasBox) {
  const radius = 10
  const cx = box.x + box.width - 14
  const cy = box.y + 14

  ctx.fillStyle = "#10b981"
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = "#ffffff"
  ctx.lineWidth = 2
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  ctx.beginPath()
  ctx.moveTo(cx - 4.5, cy)
  ctx.lineTo(cx - 1.2, cy + 3.2)
  ctx.lineTo(cx + 4.8, cy - 3.2)
  ctx.stroke()
}

function drawScanningLabel(
  ctx: CanvasRenderingContext2D,
  box: CanvasBox,
  canvasWidth: number,
  labelOffsetY: number,
  name: string,
) {
  ctx.font = "600 11px system-ui, sans-serif"
  const text = `SCANNING · ${name}`
  const padX = 8
  const height = 22
  const width = ctx.measureText(text).width + padX * 2
  const x = Math.max(8, Math.min(box.x, canvasWidth - width - 8))
  const y = box.y >= height + 10 ? box.y - height - 6 + labelOffsetY : box.y + 8 + labelOffsetY

  ctx.fillStyle = "rgba(11, 16, 13, 0.86)"
  drawRoundedRectPath(ctx, x, y, width, height, 6)
  ctx.fill()

  ctx.strokeStyle = "rgba(255, 255, 255, 0.25)"
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = "#f0f6f1"
  ctx.textBaseline = "middle"
  ctx.fillText(text, x + padX, y + height / 2)
}

function drawTwoPaneLabel(
  ctx: CanvasRenderingContext2D,
  box: CanvasBox,
  canvasWidth: number,
  name: string,
  caloriesText: string,
  matchState: "matched" | "extra",
  labelOffsetY: number,
) {
  ctx.font = "600 12px system-ui, sans-serif"
  const leftWidth = ctx.measureText(name).width + 16

  ctx.font = "500 11px system-ui, sans-serif"
  const rightWidth = caloriesText ? ctx.measureText(caloriesText).width + 16 : 0

  const totalWidth = leftWidth + rightWidth
  const height = 26
  const x = Math.max(8, Math.min(box.x, canvasWidth - totalWidth - 8))
  const y = box.y >= height + 10 ? box.y - height - 6 + labelOffsetY : box.y + 8 + labelOffsetY

  const leftBg = matchState === "matched" ? "#065f46" : "#92400e"
  const leftText = matchState === "matched" ? "#ecfdf5" : "#fef3c7"
  const borderColor = matchState === "matched" ? "#34d399" : "#fbbf24"

  ctx.save()
  drawRoundedRectPath(ctx, x, y, totalWidth, height, 7)
  ctx.clip()

  ctx.fillStyle = leftBg
  ctx.fillRect(x, y, leftWidth, height)

  ctx.fillStyle = "rgba(11, 16, 13, 0.9)"
  ctx.fillRect(x + leftWidth, y, rightWidth, height)
  ctx.restore()

  drawRoundedRectPath(ctx, x, y, totalWidth, height, 7)
  ctx.strokeStyle = borderColor
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.textBaseline = "middle"
  ctx.font = "600 12px system-ui, sans-serif"
  ctx.fillStyle = leftText
  ctx.fillText(name, x + 8, y + height / 2)

  ctx.font = "500 11px system-ui, sans-serif"
  ctx.fillStyle = "#f0f6f1"
  ctx.fillText(caloriesText, x + leftWidth + 8, y + height / 2)
}

export class HudOverlayRenderer {
  private readonly states = new Map<string, AnimatedTrackState>()
  private lastRenderAt = 0

  render(
    ctx: CanvasRenderingContext2D,
    items: readonly HudTrackInput[],
    viewport: VideoViewport,
    nowMs: number,
  ): void {
    ctx.clearRect(0, 0, viewport.canvasWidth, viewport.canvasHeight)

    const dtMs = this.lastRenderAt > 0 ? nowMs - this.lastRenderAt : FRAME_MS_60HZ
    this.lastRenderAt = nowMs
    const alpha = normalizedAlpha(dtMs)

    const activeIds = new Set<string>()

    for (const item of items) {
      const targetBox = mapVideoBoxToCanvas(item.track.boundingBox, viewport)
      if (!targetBox) continue

      activeIds.add(item.track.trackId)
      let state = this.states.get(item.track.trackId)

      if (!state) {
        state = {
          box: { ...targetBox },
          displayedCalories: 0,
          opacity: 1,
          labelOffsetY: 6,
        }
        this.states.set(item.track.trackId, state)
      } else {
        state.box.x = lerp(state.box.x, targetBox.x, alpha)
        state.box.y = lerp(state.box.y, targetBox.y, alpha)
        state.box.width = lerp(state.box.width, targetBox.width, alpha)
        state.box.height = lerp(state.box.height, targetBox.height, alpha)
      }

      state.displayedCalories = lerp(
        state.displayedCalories,
        item.track.estimatedCaloriesPerServing ?? 0,
        alpha,
      )
      state.opacity = lerp(state.opacity, 1, alpha)
      state.labelOffsetY = lerp(state.labelOffsetY, 0, alpha)

      ctx.save()
      ctx.globalAlpha = state.opacity * (item.track.isOccluded ? 0.72 : 1)

      if (item.matchState === "scanning") {
        drawCornerBrackets(ctx, state.box)
        drawScanningLabel(ctx, state.box, viewport.canvasWidth, state.labelOffsetY, item.track.displayName)
      } else {
        const isMatched = item.matchState === "matched"
        ctx.fillStyle = isMatched ? "rgba(52, 211, 153, 0.08)" : "rgba(251, 191, 36, 0.08)"
        ctx.strokeStyle = isMatched ? "#34d399" : "#fbbf24"
        ctx.lineWidth = 2
        drawRoundedRectPath(
          ctx,
          state.box.x,
          state.box.y,
          state.box.width,
          state.box.height,
          10,
        )
        ctx.fill()
        ctx.stroke()

        const roundedKcal = Math.round(state.displayedCalories)
        const caloriesText = item.track.estimatedCaloriesPerServing == null ? "" : `~${roundedKcal} kcal est. · ${item.track.standardServing}`
        drawTwoPaneLabel(
          ctx,
          state.box,
          viewport.canvasWidth,
          item.track.displayName,
          caloriesText,
          item.matchState,
          state.labelOffsetY,
        )
      }

      if (item.collected) {
        drawCollectedBadge(ctx, state.box)
      }

      ctx.restore()
    }

    for (const trackId of this.states.keys()) {
      if (!activeIds.has(trackId)) {
        this.states.delete(trackId)
      }
    }
  }

  reset(): void {
    this.states.clear()
    this.lastRenderAt = 0
  }
}

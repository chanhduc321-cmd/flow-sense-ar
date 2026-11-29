import type { BoundingBox, FoodDetection } from "./food-detector"

export type TrackedFoodObject = {
  trackId: string
  label: string
  displayName: string
  confidence: number
  boundingBox: BoundingBox
  estimatedCaloriesPerServing?: number
  standardServing?: string
  firstSeenAt: number
  lastSeenAt: number
  lockCandidateSince?: number
  stableMs: number
  isLocked: boolean
  isOccluded: boolean
}

export type ObjectTrackerOptions = {
  iouThreshold?: number
  persistenceMs?: number
  lockDurationMs?: number
}

const DEFAULT_IOU_THRESHOLD = 0.35
const DEFAULT_PERSISTENCE_MS = 300
const DEFAULT_LOCK_DURATION_MS = 750

export function computeIoU(a: BoundingBox, b: BoundingBox): number {
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) {
    return 0
  }

  const x1 = Math.max(a.originX, b.originX)
  const y1 = Math.max(a.originY, b.originY)
  const x2 = Math.min(a.originX + a.width, b.originX + b.width)
  const y2 = Math.min(a.originY + a.height, b.originY + b.height)

  const intersectionWidth = Math.max(0, x2 - x1)
  const intersectionHeight = Math.max(0, y2 - y1)
  const intersectionArea = intersectionWidth * intersectionHeight
  if (intersectionArea === 0) return 0

  const areaA = a.width * a.height
  const areaB = b.width * b.height
  const unionArea = areaA + areaB - intersectionArea
  return unionArea > 0 ? intersectionArea / unionArea : 0
}

export class ObjectTracker {
  private readonly iouThreshold: number
  private readonly persistenceMs: number
  private readonly lockDurationMs: number
  private tracks: TrackedFoodObject[] = []
  private lastUpdateTimestamp = -1
  private nextTrackNumber = 1

  constructor(options: ObjectTrackerOptions = {}) {
    this.iouThreshold = options.iouThreshold ?? DEFAULT_IOU_THRESHOLD
    this.persistenceMs = options.persistenceMs ?? DEFAULT_PERSISTENCE_MS
    this.lockDurationMs = options.lockDurationMs ?? DEFAULT_LOCK_DURATION_MS
  }

  update(detections: readonly FoodDetection[], timestamp: number, lockConfidence = 0): TrackedFoodObject[] {
    // Keep tracks seen on the immediately preceding detection even if inference took > persistenceMs.
    const activeTracks = this.tracks.filter(
      (track) =>
        track.lastSeenAt === this.lastUpdateTimestamp ||
        timestamp - track.lastSeenAt <= this.persistenceMs,
    )

    const candidates: Array<{ detectionIndex: number; trackIndex: number; iou: number }> = []
    for (let dIdx = 0; dIdx < detections.length; dIdx += 1) {
      const detection = detections[dIdx]
      for (let tIdx = 0; tIdx < activeTracks.length; tIdx += 1) {
        const track = activeTracks[tIdx]
        if (detection.label !== track.label) continue

        const iou = computeIoU(detection.boundingBox, track.boundingBox)
        if (iou >= this.iouThreshold) {
          candidates.push({ detectionIndex: dIdx, trackIndex: tIdx, iou })
        }
      }
    }

    candidates.sort((a, b) => b.iou - a.iou)

    const matchedDetections = new Set<number>()
    const matchedTracks = new Set<number>()
    const nextTracks: TrackedFoodObject[] = []

    for (const candidate of candidates) {
      if (matchedDetections.has(candidate.detectionIndex)) continue
      if (matchedTracks.has(candidate.trackIndex)) continue

      matchedDetections.add(candidate.detectionIndex)
      matchedTracks.add(candidate.trackIndex)

      const detection = detections[candidate.detectionIndex]
      const prev = activeTracks[candidate.trackIndex]
      const lockCandidateSince = detection.confidence >= lockConfidence
        ? prev.lockCandidateSince ?? timestamp
        : undefined
      const stableMs = lockCandidateSince === undefined ? 0 : timestamp - lockCandidateSince

      nextTracks.push({
        trackId: prev.trackId,
        label: detection.label,
        displayName: detection.displayName,
        confidence: detection.confidence,
        boundingBox: detection.boundingBox,
        estimatedCaloriesPerServing: detection.estimatedCaloriesPerServing,
        standardServing: detection.standardServing,
        firstSeenAt: prev.firstSeenAt,
        lastSeenAt: timestamp,
        lockCandidateSince,
        stableMs,
        isLocked: prev.isLocked || stableMs >= this.lockDurationMs,
        isOccluded: false,
      })
    }

    for (let tIdx = 0; tIdx < activeTracks.length; tIdx += 1) {
      if (matchedTracks.has(tIdx)) continue
      const prev = activeTracks[tIdx]
      nextTracks.push({
        ...prev,
        isOccluded: true,
      })
    }

    for (let dIdx = 0; dIdx < detections.length; dIdx += 1) {
      if (matchedDetections.has(dIdx)) continue
      const detection = detections[dIdx]
      const trackId = `track-${this.nextTrackNumber}`
      this.nextTrackNumber += 1

      nextTracks.push({
        trackId,
        label: detection.label,
        displayName: detection.displayName,
        confidence: detection.confidence,
        boundingBox: detection.boundingBox,
        estimatedCaloriesPerServing: detection.estimatedCaloriesPerServing,
        standardServing: detection.standardServing,
        firstSeenAt: timestamp,
        lastSeenAt: timestamp,
        lockCandidateSince: detection.confidence >= lockConfidence ? timestamp : undefined,
        stableMs: 0,
        isLocked: false,
        isOccluded: false,
      })
    }

    this.tracks = nextTracks
    this.lastUpdateTimestamp = timestamp
    return nextTracks.map((track) => ({ ...track }))
  }

  reset(): void {
    this.tracks = []
    this.lastUpdateTimestamp = -1
    this.nextTrackNumber = 1
  }
}

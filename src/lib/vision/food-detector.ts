export type BoundingBox = {
  originX: number
  originY: number
  width: number
  height: number
}

export type FoodDetection = {
  label: string
  displayName: string
  confidence: number
  boundingBox: BoundingBox
  estimatedCaloriesPerServing?: number
  standardServing?: string
}

export interface FoodDetector {
  readonly supportedLabels: readonly string[]
  initialize(): Promise<void>
  detect(frame: HTMLVideoElement, timestamp: number): Promise<FoodDetection[]>
  dispose(): void
}

import { FilesetResolver, ObjectDetector } from "@mediapipe/tasks-vision"
import type { FoodDetection, FoodDetector } from "./food-detector"

export type SupportedFoodMeta = {
  label: string
  displayName: string
  estimatedCaloriesPerServing: number
  standardServing: string
}

const SUPPORTED_FOOD_ENTRIES: readonly SupportedFoodMeta[] = [
  { label: "apple", displayName: "Apple", estimatedCaloriesPerServing: 95, standardServing: "1 medium" },
  { label: "banana", displayName: "Banana", estimatedCaloriesPerServing: 105, standardServing: "1 medium" },
  { label: "orange", displayName: "Orange", estimatedCaloriesPerServing: 62, standardServing: "1 medium" },
  { label: "broccoli", displayName: "Broccoli", estimatedCaloriesPerServing: 55, standardServing: "1 cup" },
  { label: "carrot", displayName: "Carrot", estimatedCaloriesPerServing: 25, standardServing: "1 medium" },
  { label: "sandwich", displayName: "Sandwich", estimatedCaloriesPerServing: 350, standardServing: "1 serving" },
  { label: "hot dog", displayName: "Hot dog", estimatedCaloriesPerServing: 290, standardServing: "1 serving" },
  { label: "pizza", displayName: "Pizza", estimatedCaloriesPerServing: 285, standardServing: "1 slice" },
  { label: "donut", displayName: "Donut", estimatedCaloriesPerServing: 250, standardServing: "1 piece" },
  { label: "cake", displayName: "Cake", estimatedCaloriesPerServing: 320, standardServing: "1 slice" },
]

const FOOD_META_BY_LABEL = new Map<string, SupportedFoodMeta>(
  SUPPORTED_FOOD_ENTRIES.map((entry) => [entry.label, entry]),
)

export const SUPPORTED_FOOD_ITEMS: readonly SupportedFoodMeta[] = SUPPORTED_FOOD_ENTRIES
export const SUPPORTED_FOOD_LABELS: readonly string[] = SUPPORTED_FOOD_ENTRIES.map((entry) => entry.label)

// TODO: Evaluate/replace EfficientDet-Lite0 with a broader food-specific pretrained model
// via the FoodDetector interface (COCO only covers 10 food labels; Lite2 is slower on mobile CPU).
const MEDIAPIPE_WASM_PATH = "/mediapipe/wasm"
const MODEL_PATHS = {
  lite0: "/mediapipe/efficientdet_lite0.tflite",
  lite2: "/mediapipe/efficientdet_lite2.tflite",
} as const
const DEFAULT_SCORE_THRESHOLD = 0.45
const DEFAULT_MAX_RESULTS = 8

export type MediaPipeModelVariant = keyof typeof MODEL_PATHS

export type MediaPipeFoodDetectorOptions = {
  modelVariant?: MediaPipeModelVariant
  scoreThreshold?: number
  maxResults?: number
}

const TFLITE_INFO_PATTERN = /Created TensorFlow Lite XNNPACK delegate/

function runWithoutTfliteInfoError<T>(fn: () => T): T {
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === "string" && TFLITE_INFO_PATTERN.test(args[0])) {
      console.info(...args)
      return
    }
    originalError.apply(console, args)
  }
  try {
    return fn()
  } finally {
    console.error = originalError
  }
}

async function runWithoutTfliteInfoErrorAsync<T>(fn: () => Promise<T>): Promise<T> {
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === "string" && TFLITE_INFO_PATTERN.test(args[0])) {
      console.info(...args)
      return
    }
    originalError.apply(console, args)
  }
  try {
    return await fn()
  } finally {
    console.error = originalError
  }
}

export class MediaPipeFoodDetector implements FoodDetector {
  readonly supportedLabels: readonly string[] = SUPPORTED_FOOD_LABELS

  private readonly modelPath: string
  private readonly scoreThreshold: number
  private readonly maxResults: number
  private detector: ObjectDetector | null = null
  private initPromise: Promise<void> | null = null
  private disposed = false
  private lastTimestamp = -1

  constructor(options: MediaPipeFoodDetectorOptions = {}) {
    this.modelPath = MODEL_PATHS[options.modelVariant ?? "lite0"]
    this.scoreThreshold = options.scoreThreshold ?? DEFAULT_SCORE_THRESHOLD
    this.maxResults = options.maxResults ?? DEFAULT_MAX_RESULTS
  }

  async initialize(): Promise<void> {
    this.disposed = false
    if (this.detector) return
    if (this.initPromise) return this.initPromise

    this.initPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_PATH)
      const detector = await runWithoutTfliteInfoErrorAsync(() =>
        ObjectDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: this.modelPath,
          },
          runningMode: "VIDEO",
          scoreThreshold: this.scoreThreshold,
          maxResults: this.maxResults,
          categoryAllowlist: [...this.supportedLabels],
        }),
      )
      if (this.disposed) {
        runWithoutTfliteInfoError(() => detector.close())
        return
      }
      this.detector = detector
    })().catch((error) => {
      this.initPromise = null
      throw error
    })

    return this.initPromise
  }

  async detect(frame: HTMLVideoElement, timestamp: number): Promise<FoodDetection[]> {
    if (!this.detector) return []
    if (frame.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return []
    if (frame.videoWidth <= 0 || frame.videoHeight <= 0) return []

    // MediaPipe VIDEO mode requires strictly increasing timestamps in ms.
    const safeTimestamp = timestamp > this.lastTimestamp ? timestamp : this.lastTimestamp + 1
    this.lastTimestamp = safeTimestamp

    const result = this.detector.detectForVideo(frame, safeTimestamp)
    const detections: FoodDetection[] = []

    for (const item of result.detections) {
      const box = item.boundingBox
      const category = item.categories[0]
      if (!box || !category) continue

      const normalizedLabel = category.categoryName.trim().toLowerCase()
      const meta = FOOD_META_BY_LABEL.get(normalizedLabel)
      if (!meta) continue

      detections.push({
        label: meta.label,
        displayName: meta.displayName,
        confidence: category.score,
        boundingBox: {
          originX: box.originX,
          originY: box.originY,
          width: box.width,
          height: box.height,
        },
        estimatedCaloriesPerServing: meta.estimatedCaloriesPerServing,
        standardServing: meta.standardServing,
      })
    }

    return detections
  }

  dispose(): void {
    this.disposed = true
    const detector = this.detector
    this.detector = null
    this.initPromise = null
    this.lastTimestamp = -1
    if (detector) {
      runWithoutTfliteInfoError(() => detector.close())
    }
  }
}

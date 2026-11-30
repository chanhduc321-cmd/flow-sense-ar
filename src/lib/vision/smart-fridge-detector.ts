import type { FoodDetection, FoodDetector } from "./food-detector"
import { SUPPORTED_FOOD_ITEMS } from "./mediapipe-food-detector"

export const SMART_FRIDGE_LOCK_CONFIDENCE = 0.65

type Box = { index: number; confidence: number; left: number; right: number; top: number; bottom: number }
type Reply = { labels?: string[]; boxes?: Box[]; error?: string; backend?: string }
const aliases: Record<string, string> = { "blue berry": "blueberry", stawberry: "strawberry", brinjal: "eggplant", capsicum: "bell pepper", "green chilly": "green chili" }

export class SmartFridgeDetector implements FoodDetector {
  supportedLabels: string[] = []
  backend = ""
  private worker = new Worker("/fridge-detector.mjs", { type: "module" })
  private pending?: { resolve: (reply: Reply) => void; reject: (error: Error) => void }
  private disposed = false

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const pending = this.pending
      this.pending = undefined
      if (data.error) pending?.reject(new Error(data.error))
      else pending?.resolve(data)
    }
    this.worker.onerror = (event) => {
      this.pending?.reject(new Error(event.message || "Detector worker failed"))
      this.pending = undefined
    }
  }

  private request(bitmap?: ImageBitmap): Promise<Reply> {
    if (this.disposed || this.pending) {
      bitmap?.close()
      return Promise.reject(new Error("Detector unavailable"))
    }
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject }
      this.worker.postMessage({ bitmap }, bitmap ? [bitmap] : [])
    })
  }

  async initialize() {
    if (this.supportedLabels.length) return
    const reply = await this.request()
    this.supportedLabels = (reply.labels ?? []).map(label => aliases[label] ?? label)
    this.backend = reply.backend ?? ""
  }

  async detect(frame: HTMLVideoElement): Promise<FoodDetection[]> {
    const reply = await this.request(await createImageBitmap(frame))
    return (reply.boxes ?? []).map(box => {
      const label = this.supportedLabels[box.index]
      const nutrition = SUPPORTED_FOOD_ITEMS.find(item => item.label === label)
      return {
        label, displayName: label[0].toUpperCase() + label.slice(1), confidence: box.confidence,
        boundingBox: { originX: box.left, originY: box.top, width: box.right - box.left, height: box.bottom - box.top },
        estimatedCaloriesPerServing: nutrition?.estimatedCaloriesPerServing,
        standardServing: nutrition?.standardServing,
      }
    })
  }

  dispose() {
    this.disposed = true
    this.worker.terminate()
    this.pending?.reject(new Error("Detector stopped"))
    this.pending = undefined
  }
}

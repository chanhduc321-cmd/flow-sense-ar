import { cp, mkdir, readFile, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

const publicAssets = new URL("../public/mediapipe/", import.meta.url)
const packageWasm = new URL("../node_modules/@mediapipe/tasks-vision/wasm/", import.meta.url)
const models = [
  {
    file: "efficientdet_lite0.tflite",
    url: "https://huggingface.co/litert-community/MediaPipe-ObjectDetector-EfficientDet-Lite0/resolve/main/efficientdet_lite0_int8.tflite",
  },
  {
    file: "efficientdet_lite2.tflite",
    url: "https://huggingface.co/litert-community/MediaPipe-ObjectDetector-EfficientDet-Lite2/resolve/main/efficientdet_lite2_int8.tflite",
  },
]

function isTflite(bytes) {
  return bytes.subarray(4, 8).toString("ascii") === "TFL3"
}

await mkdir(publicAssets, { recursive: true })
await cp(packageWasm, new URL("wasm/", publicAssets), { recursive: true })

for (const { file, url } of models) {
  const modelPath = new URL(file, publicAssets)
  const existingModel = await readFile(modelPath).catch((error) => {
    if (error.code === "ENOENT") return null
    throw error
  })

  if (!existingModel || !isTflite(existingModel)) {
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`${file} download failed (HTTP ${response.status})`)

    const bytes = Buffer.from(await response.arrayBuffer())
    if (!isTflite(bytes)) throw new Error(`Downloaded ${file} is not a TensorFlow Lite model`)
    await writeFile(modelPath, bytes)
  }
}

console.log(`MediaPipe assets ready at ${fileURLToPath(publicAssets)}`)

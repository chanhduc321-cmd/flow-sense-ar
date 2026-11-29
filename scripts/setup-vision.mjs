import { createHash } from "node:crypto"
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

const fridge = new URL("../public/fridge/", import.meta.url)
const revision = "efd07f21962e1a1d9d21b102ab870e1fa2f88980"
await mkdir(fridge, { recursive: true })
for (const [file, expected] of Object.entries({
  "model.onnx": "dae54cf97d92d944b6a8b7efc8fd240955a0cc31508319736892d0cc39aa0bc8",
  "classes.txt": "0018eb1fdedee5c62b32141ea1347066bdb73ed9e2e90ac77bcb061bd1ea99b9",
})) {
  const path = new URL(file, fridge)
  const hash = bytes => createHash("sha256").update(bytes).digest("hex")
  const existing = await readFile(path).catch(() => null)
  if (existing && hash(existing) === expected) continue
  const response = await fetch(`https://huggingface.co/BeimingJingli/smart-fridge-yolo11n/resolve/${revision}/${file}`)
  if (!response.ok) throw Error(`Download failed for ${file}: ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (hash(bytes) !== expected) throw Error(`Checksum mismatch for ${file}`)
  await writeFile(path, bytes)
}
for (const file of ["ort.webgpu.min.mjs", "ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"]) {
  await cp(new URL(`../node_modules/onnxruntime-web/dist/${file}`, import.meta.url), new URL(file, fridge))
}
console.log("Smart Fridge weights and ONNX runtime ready")

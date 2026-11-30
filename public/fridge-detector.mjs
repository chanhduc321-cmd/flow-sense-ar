import * as ort from "/fridge/ort.webgpu.min.mjs"

ort.env.wasm.wasmPaths = "/fridge/"
ort.env.wasm.numThreads = 1
const size = 640
const previewConfidence = 0.45
const canvas = new OffscreenCanvas(size, size)
const ctx = canvas.getContext("2d", { willReadFrequently: true })
const pixels = size * size
const rgb = new Float32Array(3 * pixels)
let session

function overlap(a, b) {
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  const intersection = width * height
  return intersection / (a.area + b.area - intersection)
}

async function detect(bitmap) {
  const w = bitmap.width, h = bitmap.height
  const scale = Math.min(size / w, size / h)
  const dw = Math.round(w * scale), dh = Math.round(h * scale)
  const dx = Math.floor((size - dw) / 2), dy = Math.floor((size - dh) / 2)
  ctx.fillStyle = "rgb(114,114,114)"
  ctx.fillRect(0, 0, size, size)
  try { ctx.drawImage(bitmap, dx, dy, dw, dh) } finally { bitmap.close() }
  const rgba = ctx.getImageData(0, 0, size, size).data
  for (let i = 0; i < pixels; i++) {
    rgb[i] = rgba[4 * i] / 255
    rgb[i + pixels] = rgba[4 * i + 1] / 255
    rgb[i + 2 * pixels] = rgba[4 * i + 2] / 255
  }
  const input = new ort.Tensor("float32", rgb, [1, 3, size, size])
  const results = await session.run({ [session.inputNames[0]]: input })
  const output = results[session.outputNames[0]]
  try {
    const [, channels, count] = output.dims
    if (channels !== 34 || count !== 8400) throw Error("Unexpected Smart Fridge output shape")
    const data = output.data
    const candidates = []
    for (let i = 0; i < count; i++) {
      let confidence = previewConfidence, index = -1
      for (let c = 0; c < 30; c++) {
        const score = data[(4 + c) * count + i]
        if (score >= confidence) { confidence = score; index = c }
      }
      if (index < 0) continue
      const x = data[i], y = data[count + i]
      const halfW = data[2 * count + i] / 2, halfH = data[3 * count + i] / 2
      const left = Math.max(0, (x - halfW - dx) * w / dw)
      const right = Math.min(w, (x + halfW - dx) * w / dw)
      const top = Math.max(0, (y - halfH - dy) * h / dh)
      const bottom = Math.min(h, (y + halfH - dy) * h / dh)
      if (right <= left || bottom <= top) continue
      candidates.push({ index, confidence, left, right, top, bottom, area: (right-left)*(bottom-top) })
    }
    const selected = []
    for (const box of candidates.sort((a,b) => b.confidence - a.confidence)) {
      if (selected.some(prev => prev.index === box.index && overlap(prev, box) > 0.45)) continue
      selected.push(box)
      if (selected.length === 8) break
    }
    return selected
  } finally { input.dispose(); output.dispose() }
}

self.onmessage = async ({data}) => {
  try {
    if (data.bitmap) return self.postMessage({ boxes: await detect(data.bitmap) })
    let backend = "webgpu"
    try {
      if (!navigator.gpu) throw Error("WebGPU unavailable")
      session = await ort.InferenceSession.create("/fridge/model.onnx", {executionProviders:["webgpu"]})
    } catch {
      backend = "wasm"
      session = await ort.InferenceSession.create("/fridge/model.onnx", {executionProviders:["wasm"]})
    }
    const response = await fetch("/fridge/classes.txt")
    if (!response.ok) throw Error("Ingredient labels unavailable")
    const labels = (await response.text()).trim().split(/\r?\n/)
    if (labels.length !== 30) throw Error("Unexpected ingredient label count")
    self.postMessage({labels, backend})
  } catch (error) { self.postMessage({error: String(error)}) }
}

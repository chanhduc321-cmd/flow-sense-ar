const CACHE_NAME = "flowsense-fridge-v1"

const PRECACHE_URLS = [
  "/",
  "/plan",
  "/scan",
  "/scan?detector=lite0",
  "/fridge-detector.mjs",
  "/fridge/model.onnx",
  "/fridge/classes.txt",
  "/fridge/ort.webgpu.min.mjs",
  "/fridge/ort-wasm-simd-threaded.jsep.mjs",
  "/fridge/ort-wasm-simd-threaded.jsep.wasm",
  "/adapt",
  "/cook",
  "/mediapipe/efficientdet_lite0.tflite",
  "/mediapipe/efficientdet_lite2.tflite",
  "/mediapipe/wasm/vision_wasm_internal.js",
  "/mediapipe/wasm/vision_wasm_internal.wasm",
  "/mediapipe/wasm/vision_wasm_module_internal.js",
  "/mediapipe/wasm/vision_wasm_module_internal.wasm",
]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(PRECACHE_URLS)
        const html = await (await cache.match("/scan")).text()
        const chunks = new Set(Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g), match => match[1]))
        await cache.addAll([...chunks])
      })
      .catch(() => {
        // Ignore individual precache failures in dev mode.
      })
      .finally(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Cache-first for local MediaPipe models, WASM, and hashed Next.js static assets.
  if (url.pathname.startsWith("/fridge/") || url.pathname.startsWith("/mediapipe/") || url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return response
        })
      }),
    )
    return
  }

  // Network-first with cache fallback for app routes and local assets.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
        }
        return response
      })
      .catch(async () => {
        const cached = await caches.match(request)
        if (cached) return cached
        if (request.mode === "navigate") {
          const fallback = await caches.match("/")
          if (fallback) return fallback
        }
        return new Response("Offline", { status: 503, statusText: "Offline" })
      }),
  )
})

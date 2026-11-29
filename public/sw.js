const CACHE_NAME = "flowsense-ar-v4"

const APP_ROUTES = ["/", "/plan", "/scan", "/adapt", "/cook"]

const PRECACHE_URLS = [
  ...APP_ROUTES,
  "/scan?detector=lite0",
  "/icon.svg",
  "/scenes/counter-wide.webp",
  "/fridge-detector.mjs",
  "/fridge/model.onnx",
  "/fridge/classes.txt",
  "/fridge/ort.webgpu.min.mjs",
  "/fridge/ort-wasm-simd-threaded.jsep.mjs",
  "/fridge/ort-wasm-simd-threaded.jsep.wasm",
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
        const chunks = new Set()
        for (const route of APP_ROUTES) {
          const cachedRoute = await cache.match(route)
          if (!cachedRoute) continue
          const html = await cachedRoute.text()
          for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g)) {
            chunks.add(match[1])
          }
        }
        if (chunks.size > 0) {
          await cache.addAll([...chunks])
        }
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

  // Cache-first for local Smart Fridge ONNX, MediaPipe models, and WASM binaries.
  if (url.pathname.startsWith("/fridge/") || url.pathname.startsWith("/mediapipe/")) {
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

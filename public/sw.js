const CACHE_NAME = "flowsense-ar-v5"

const APP_ROUTES = ["/", "/plan", "/scan", "/adapt", "/cook"]

const PRECACHE_URLS = [
  ...APP_ROUTES,
  "/manifest.webmanifest",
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

async function cacheUrlsResilient(cache, urls) {
  await Promise.allSettled(
    urls.map(async (url) => {
      const response = await fetch(url, { cache: "reload" })
      if (response.ok) {
        await cache.put(url, response)
      }
    }),
  )
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cacheUrlsResilient(cache, PRECACHE_URLS)
        const chunks = new Set()
        for (const route of APP_ROUTES) {
          const cachedRoute = await cache.match(route)
          if (!cachedRoute) continue
          const html = await cachedRoute.text()
          for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css|woff2))"/g)) {
            chunks.add(match[1])
          }
        }
        if (chunks.size > 0) {
          await cacheUrlsResilient(cache, [...chunks])
        }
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

function isImmutableAsset(pathname) {
  return (
    pathname.startsWith("/fridge/") ||
    pathname.startsWith("/mediapipe/") ||
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/scenes/") ||
    pathname === "/fridge-detector.mjs" ||
    pathname === "/icon.svg"
  )
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Cache-first for binary models, WASM, worker, images, and hashed Next.js static chunks.
  if (isImmutableAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then(async (cached) => {
        if (cached) return cached
        const byPath = await caches.match(url.pathname)
        if (byPath) return byPath
        const response = await fetch(request)
        if (response.ok) {
          const copy = response.clone()
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
        }
        return response
      }),
    )
    return
  }

  // Network-first with resilient pathname fallback for HTML routes and RSC payloads.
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
        const byPath = await caches.match(url.pathname)
        if (byPath) return byPath
        if (request.mode === "navigate") {
          const fallback = await caches.match("/")
          if (fallback) return fallback
        }
        return new Response("Offline", { status: 503, statusText: "Offline" })
      }),
  )
})

const APP_CACHE = "flowsense-ar-v12"
const VISION_CACHE = "flowsense-vision-v1"

const APP_ROUTES = ["/", "/plan", "/scan", "/adapt", "/cook"]

const PRECACHE_APP_STATIC_URLS = [
  "/manifest.webmanifest",
  "/icon.svg",
  "/scenes/counter-wide.webp",
  "/fridge-detector.mjs",
]

const PRECACHE_VISION_URLS = [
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

function isHtmlResponse(response) {
  return (response.headers.get("content-type") || "").toLowerCase().includes("text/html")
}

function isRscResponse(response) {
  return (response.headers.get("content-type") || "").toLowerCase().startsWith("text/x-component")
}

function isVisionAsset(pathname) {
  return pathname.startsWith("/fridge/") || pathname.startsWith("/mediapipe/")
}

async function cacheHtmlRoutesResilient(cache, routes) {
  await Promise.allSettled(
    routes.map(async (route) => {
      const response = await fetch(
        new Request(route, { headers: { Accept: "text/html" }, cache: "reload" }),
      )
      if (response.ok && isHtmlResponse(response)) {
        await cache.put(route, response)
      }
    }),
  )
}

async function cacheUrlsResilient(cache, urls, skipIfCached = false) {
  await Promise.allSettled(
    urls.map(async (rawUrl) => {
      if (skipIfCached) {
        const existing = await cache.match(rawUrl, { ignoreVary: true })
        if (existing) return
      }
      const response = await fetch(rawUrl, { cache: "reload" })
      if (!response.ok) return
      const resolved = new URL(rawUrl, self.location.origin)
      if (resolved.search) {
        await cache.put(resolved.pathname, response.clone())
      }
      await cache.put(rawUrl, response)
    }),
  )
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([caches.open(APP_CACHE), caches.open(VISION_CACHE)])
      .then(async ([appCache, visionCache]) => {
        await cacheHtmlRoutesResilient(appCache, APP_ROUTES)

        const chunks = new Set()
        for (const route of APP_ROUTES) {
          const cachedRoute = await appCache.match(route, { ignoreVary: true })
          if (!cachedRoute) continue
          const html = await cachedRoute.text()
          for (const match of html.matchAll(
            /(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css|woff2)(?:\?[^"]*)?)"/g,
          )) {
            chunks.add(match[1])
          }
        }

        if (chunks.size > 0) {
          await cacheUrlsResilient(appCache, [...chunks])
        }

        // Also precache fonts/assets referenced via relative url(...) inside CSS chunks.
        const cssAssets = new Set()
        for (const chunkUrl of chunks) {
          const resolvedChunk = new URL(chunkUrl, self.location.origin)
          if (!resolvedChunk.pathname.endsWith(".css")) continue
          const cachedCss = await appCache.match(chunkUrl, { ignoreVary: true })
          if (!cachedCss) continue
          const cssText = await cachedCss.text()
          for (const match of cssText.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)) {
            const rawRef = match[2].trim()
            if (!rawRef || rawRef.startsWith("data:")) continue
            try {
              const resolvedAsset = new URL(rawRef, resolvedChunk)
              if (
                resolvedAsset.origin === self.location.origin &&
                resolvedAsset.pathname.startsWith("/_next/static/")
              ) {
                cssAssets.add(resolvedAsset.pathname + resolvedAsset.search)
              }
            } catch {
              // Ignore malformed CSS URLs.
            }
          }
        }

        if (cssAssets.size > 0) {
          await cacheUrlsResilient(appCache, [...cssAssets])
        }

        await cacheUrlsResilient(appCache, PRECACHE_APP_STATIC_URLS)
        // Persist heavy binary vision models & WASM in VISION_CACHE (skip if already downloaded).
        await cacheUrlsResilient(visionCache, PRECACHE_VISION_URLS, true)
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
          keys
            .filter((key) => key !== APP_CACHE && key !== VISION_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function isImmutableAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    isVisionAsset(pathname) ||
    pathname.startsWith("/scenes/") ||
    pathname === "/fridge-detector.mjs" ||
    pathname === "/icon.svg" ||
    pathname === "/manifest.webmanifest"
  )
}

function isRscRequest(request, url) {
  return (
    request.headers.get("rsc") === "1" ||
    request.headers.has("next-router-prefetch") ||
    request.headers.has("next-router-segment-prefetch") ||
    url.searchParams.has("_rsc")
  )
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // 1. Cache-first for hashed Next.js static chunks, fonts, vision models, WASM, and icons.
  if (isImmutableAsset(url.pathname)) {
    const targetCache = isVisionAsset(url.pathname) ? VISION_CACHE : APP_CACHE
    event.respondWith(
      caches.match(request, { ignoreVary: true }).then(async (cached) => {
        if (cached) return cached
        const byPath = await caches.match(url.pathname, { ignoreVary: true })
        if (byPath) return byPath
        const response = await fetch(request)
        if (response.ok) {
          const copy = response.clone()
          const pathCopy = url.search ? response.clone() : null
          void caches.open(targetCache).then(async (cache) => {
            await cache.put(request, copy)
            if (pathCopy) await cache.put(url.pathname, pathCopy)
          })
        }
        return response
      }),
    )
    return
  }

  // 2. Next.js App Router RSC / prefetch requests: never overwrite HTML route entries.
  if (isRscRequest(request, url)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && isRscResponse(response) && url.searchParams.has("_rsc")) {
            const copy = response.clone()
            void caches.open(APP_CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(async () => {
          if (url.searchParams.has("_rsc")) {
            const cachedRsc = await caches.match(request)
            if (cachedRsc) return cachedRsc
          }
          // Returning the precached HTML document lets Next.js fall back cleanly to MPA navigation.
          const cachedHtml = await caches.match(url.pathname, { ignoreVary: true })
          if (cachedHtml && isHtmlResponse(cachedHtml)) return cachedHtml
          return Response.error()
        }),
    )
    return
  }

  // 3. HTML document navigations: network-first, updating only verified HTML entries.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && isHtmlResponse(response)) {
            const copy = response.clone()
            void caches.open(APP_CACHE).then((cache) => cache.put(url.pathname, copy))
          }
          return response
        })
        .catch(async () => {
          const cachedPage = await caches.match(url.pathname, { ignoreVary: true })
          if (cachedPage && isHtmlResponse(cachedPage)) return cachedPage
          const fallbackRoot = await caches.match("/", { ignoreVary: true })
          if (fallbackRoot) return fallbackRoot
          return new Response("Offline", { status: 503, statusText: "Offline" })
        }),
    )
    return
  }

  // 4. Other same-origin GET requests: network-first with resilient cache fallback.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          void caches.open(APP_CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreVary: true })
        if (cached) return cached
        const byPath = await caches.match(url.pathname, { ignoreVary: true })
        if (byPath) return byPath
        return Response.error()
      }),
  )
})

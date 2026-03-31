/**
 * Service Worker — Avatar Pipeline Offline Caching
 *
 * Caches:
 *   - ONNX models (~45MB total, immutable)
 *   - FLAME binary data (~11MB core, immutable)
 *   - MetaHuman template GLBs (~50-100MB per template, immutable)
 *   - R2 assets (garments, textures, HDR, LUT)
 *
 * Strategy:
 *   - ONNX + FLAME data: Cache-first (immutable, versioned by filename hash)
 *   - API routes: Network-first (always fresh data)
 *   - Static assets: Stale-while-revalidate
 *   - Images: Cache-first with 7-day expiry
 *
 * First visit: ~50-100MB download (models + templates)
 * Subsequent visits: 0 network (everything cached)
 * Full offline support for avatar rendering + editing
 */

const CACHE_VERSION = "avatar-v3-20260331";
const MODEL_CACHE = `${CACHE_VERSION}-models`;
const ASSET_CACHE = `${CACHE_VERSION}-assets`;
const API_CACHE = `${CACHE_VERSION}-api`;

// URLs to precache on install (critical for offline)
const PRECACHE_URLS = [
  "/",
  "/embed/avatar-editor",
];

// Patterns for cache routing
const MODEL_PATTERNS = [
  /\/models\/flame\//,     // FLAME binary data
  /\/models\/onnx\//,      // ONNX models
  /\.onnx$/,               // Any ONNX file
  /\.bin$/,                 // Any binary data
  /\.wasm$/,               // WASM modules (MediaPipe, ONNX Runtime)
];

const ASSET_PATTERNS = [
  /\/metahuman\//,         // MetaHuman template GLBs
  /\/templates\//,         // Template assets
  /\/assets\//,            // Garments, textures
  /\.glb$/,                // GLB files
  /\.hdr$/,                // HDR environment maps
  /\.ktx2$/,               // KTX2 compressed textures
  /\.webp$/,               // WebP textures
  /\.png$/,                // PNG textures
];

const API_PATTERNS = [
  /\/api\//,               // All API routes
];

// Install: precache critical URLs
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION && key !== MODEL_CACHE && key !== ASSET_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: route to appropriate cache strategy
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== "GET") return;

  // API routes: network-first
  if (API_PATTERNS.some((p) => p.test(url.pathname))) {
    event.respondWith(networkFirst(event.request, API_CACHE));
    return;
  }

  // ML models + FLAME data: cache-first (immutable)
  if (MODEL_PATTERNS.some((p) => p.test(url.pathname) || p.test(url.href))) {
    event.respondWith(cacheFirst(event.request, MODEL_CACHE));
    return;
  }

  // 3D assets: cache-first
  if (ASSET_PATTERNS.some((p) => p.test(url.pathname) || p.test(url.href))) {
    event.respondWith(cacheFirst(event.request, ASSET_CACHE));
    return;
  }

  // HTML pages: network-first so deployments are immediately visible
  const isNavigationRequest =
    event.request.mode === "navigate" ||
    url.pathname === "/" ||
    url.pathname === "/editor" ||
    url.pathname === "/studio" ||
    url.pathname === "/dashboard" ||
    url.pathname.startsWith("/embed/");
  if (isNavigationRequest) {
    event.respondWith(networkFirst(event.request, CACHE_VERSION));
    return;
  }

  // Everything else: stale-while-revalidate
  event.respondWith(staleWhileRevalidate(event.request, CACHE_VERSION));
});

// --- Cache Strategies ---

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(cacheName);
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    return new Response("Offline", { status: 503 });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cached = await caches.match(request);
  const fetchPromise = fetch(request).then((response) => {
    if (response.ok) {
      caches.open(cacheName).then((cache) => cache.put(request, response.clone()));
    }
    return response;
  }).catch(() => cached);

  return cached || fetchPromise;
}

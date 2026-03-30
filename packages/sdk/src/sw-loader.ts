/**
 * Service Worker Loader — Pre-cache ONNX models for instant avatar creation.
 *
 * The Service Worker intercepts fetch requests to the R2 CDN and serves
 * models from the Cache API. On install, it pre-caches Phase 1 models
 * (detection + alignment + FLAME data = ~13MB INT8).
 *
 * Usage:
 *   import { registerAvatarServiceWorker } from '@morphaze/avatar-sdk';
 *   registerAvatarServiceWorker();
 */

const DEFAULT_SW_URL = '/avatar-sw.js';

export interface SWRegistrationOptions {
  swUrl?: string;
  manifestUrl?: string;
  onInstalled?: () => void;
  onActivated?: () => void;
  onError?: (error: Error) => void;
}

/**
 * Register the Avatar SDK Service Worker for model pre-caching.
 * Call this as early as possible (e.g., in SDK constructor or page load).
 */
export async function registerAvatarServiceWorker(
  options?: SWRegistrationOptions,
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    options?.onError?.(new Error('Service Workers not supported'));
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register(
      options?.swUrl ?? DEFAULT_SW_URL,
      { scope: '/' },
    );

    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      newWorker?.addEventListener('statechange', () => {
        if (newWorker.state === 'installed') {
          options?.onInstalled?.();
        }
        if (newWorker.state === 'activated') {
          options?.onActivated?.();
        }
      });
    });

    return registration;
  } catch (err) {
    options?.onError?.(err as Error);
    return null;
  }
}

/**
 * Generate the Service Worker script content.
 * Can be served as a static file or generated at build time.
 */
export function generateServiceWorkerScript(config: {
  manifestUrl: string;
  precacheModels: string[];
  cacheName?: string;
  /** Override the expected manifest major version (default: SUPPORTED_MANIFEST_MAJOR from model-store) */
  supportedManifestMajor?: number;
}): string {
  const cacheName = config.cacheName ?? 'avatar-models-v1';
  const SUPPORTED_MANIFEST_MAJOR = config.supportedManifestMajor ?? 4;

  return `
// Avatar SDK Service Worker — Model Pre-Caching
// Auto-generated. Do not edit directly.

const CACHE_NAME = '${cacheName}';
const MANIFEST_URL = '${config.manifestUrl}';
const PRECACHE_MODELS = ${JSON.stringify(config.precacheModels)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch(MANIFEST_URL)
      .then((r) => r.json())
      .then((manifest) => {
        // Validate manifest version before using it
        const mv = manifest.manifest_version;
        if (!mv || typeof mv.major !== 'number') {
          throw new Error('[avatar-sw] Manifest missing version info — cannot precache safely');
        }
        if (mv.major !== ${SUPPORTED_MANIFEST_MAJOR}) {
          throw new Error(
            '[avatar-sw] Manifest version mismatch: SDK supports major=${SUPPORTED_MANIFEST_MAJOR}, ' +
            'manifest has major=' + mv.major + '. Update the SDK or re-export models.'
          );
        }

        const version = manifest.run_id || manifest.version || 'latest';
        const baseUrl = MANIFEST_URL.replace(/manifest\\.json$/, '');
        return caches.open(CACHE_NAME).then((cache) =>
          Promise.all(
            PRECACHE_MODELS.map((model) =>
              cache.add(baseUrl + 'browser/' + model).catch(() => {
                console.warn('[avatar-sw] Failed to precache:', model);
              })
            )
          )
        );
      })
      .catch((err) => console.warn('[avatar-sw] Install failed:', err))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name.startsWith('avatar-models-') && name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (url.includes('/releases/') && (url.endsWith('.onnx') || url.endsWith('.bin'))) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
  }
});
`.trim();
}

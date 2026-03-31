/**
 * Model Manifest Loader — Fetches and validates the release manifest from CDN.
 *
 * The manifest provides SHA256 hashes, version info, and precache strategies
 * for all model artifacts. This is the browser-side trust root for model
 * integrity verification.
 *
 * Resolves: Model delivery lacks integrity verification and version pinning.
 *
 * Design:
 * - Fetches manifest.json from R2 CDN (same origin as models)
 * - Validates manifest version compatibility via SDK's validateManifest()
 * - Provides artifact lookups by name for SHA256, size, tier, and filename
 * - Falls back gracefully if manifest is unavailable (degraded: no verification)
 * - Cache the manifest in memory and Cache API for offline use
 */

export interface ManifestArtifact {
  name: string;
  filename: string;
  sha256: string;
  size_bytes: number;
  tier: 'browser' | 'server' | 'data';
  license: string;
  precache_phase: number;
}

export interface ManifestVersion {
  major: number;
  minor: number;
  format: string;
}

export interface LoadedManifest {
  run_id: string;
  manifest_version: ManifestVersion;
  artifact_count: number;
  total_size_mb: number;
  artifacts: ManifestArtifact[];
}

const MANIFEST_PATH = 'manifest.json';
const CACHE_NAME = 'avatar-manifest-v1';

/**
 * The manifest major version this loader supports.
 * Must match the export pipeline's manifest_version.major.
 */
const SUPPORTED_MAJOR = 4;

let _cachedManifest: LoadedManifest | null = null;
let _loadPromise: Promise<LoadedManifest | null> | null = null;

/**
 * Load and validate the model manifest from CDN.
 * Returns null if the manifest cannot be fetched or is incompatible.
 * Safe to call repeatedly — caches after first successful load.
 */
export async function loadManifest(baseUrl: string): Promise<LoadedManifest | null> {
  if (_cachedManifest) return _cachedManifest;
  if (_loadPromise) return _loadPromise;

  _loadPromise = doLoadManifest(baseUrl);
  const result = await _loadPromise;
  _loadPromise = null;
  return result;
}

async function doLoadManifest(baseUrl: string): Promise<LoadedManifest | null> {
  const url = `${baseUrl}/${MANIFEST_PATH}`;

  try {
    // Try cache first
    if (typeof caches !== 'undefined') {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(url);
      if (cached) {
        const json = await cached.json();
        const validated = validateAndParse(json);
        if (validated) {
          _cachedManifest = validated;
          return validated;
        }
      }
    }

    // Fetch from network
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`[MANIFEST] Failed to fetch manifest: ${response.status}`);
      return null;
    }

    const json = await response.json();
    const validated = validateAndParse(json);

    if (validated) {
      _cachedManifest = validated;

      // Cache for offline use
      if (typeof caches !== 'undefined') {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(url, new Response(JSON.stringify(json)));
      }

      console.log(
        `[MANIFEST] Loaded: run_id=${validated.run_id}, ` +
        `${validated.artifact_count} artifacts, ${validated.total_size_mb}MB total`
      );
    }

    return validated;
  } catch (err) {
    console.warn(
      `[MANIFEST] Could not load manifest from ${url}: ${err}. ` +
      'Models will load without integrity verification.'
    );
    return null;
  }
}

function validateAndParse(json: unknown): LoadedManifest | null {
  if (!json || typeof json !== 'object') return null;

  const obj = json as Record<string, unknown>;
  const mv = obj.manifest_version as Record<string, unknown> | undefined;

  if (!mv || typeof mv.major !== 'number') {
    console.warn('[MANIFEST] Missing manifest_version.major — ignoring manifest.');
    return null;
  }

  if (mv.major !== SUPPORTED_MAJOR) {
    console.warn(
      `[MANIFEST] Incompatible version: SDK supports major=${SUPPORTED_MAJOR}, ` +
      `manifest has major=${mv.major}. Ignoring manifest.`
    );
    return null;
  }

  if (!Array.isArray(obj.artifacts)) {
    console.warn('[MANIFEST] Missing artifacts array — ignoring manifest.');
    return null;
  }

  return obj as unknown as LoadedManifest;
}

/**
 * Look up an artifact's SHA256 hash by model filename.
 * Returns undefined if the manifest is not loaded or the artifact is not found.
 */
export function getArtifactSHA256(filename: string): string | undefined {
  if (!_cachedManifest) return undefined;
  // Match by filename (e.g., "deca_coarse_fp16.onnx")
  const artifact = _cachedManifest.artifacts.find(
    (a) => a.filename === filename
  );
  return artifact?.sha256;
}

/**
 * Look up an artifact by name (e.g., "deca_coarse_fp16").
 */
export function getArtifact(name: string): ManifestArtifact | undefined {
  if (!_cachedManifest) return undefined;
  return _cachedManifest.artifacts.find((a) => a.name === name);
}

/**
 * Get the current manifest's run_id (version identifier).
 * Returns undefined if no manifest is loaded.
 */
export function getManifestRunId(): string | undefined {
  return _cachedManifest?.run_id;
}

/**
 * Get all browser-tier artifacts for precaching.
 */
export function getBrowserArtifacts(): ManifestArtifact[] {
  if (!_cachedManifest) return [];
  return _cachedManifest.artifacts.filter((a) => a.tier === 'browser');
}

/**
 * Reset cached manifest (for testing).
 */
export function resetManifest(): void {
  _cachedManifest = null;
  _loadPromise = null;
}

/**
 * IndexedDB Model Store — Persistent model cache surviving browser cache evictions.
 *
 * Priority: IndexedDB (0ms) → Cache API (1-5ms) → R2 CDN (10-100ms)
 *
 * Usage:
 *   const store = new ModelStore();
 *   await store.init();
 *   const data = await store.getModel('det_10g_int8', 'run_2024-01-15');
 *   if (!data) {
 *     const fetched = await fetch(url).then(r => r.arrayBuffer());
 *     await store.storeModel('det_10g_int8', fetched, 'run_2024-01-15');
 *   }
 */

const DB_NAME = 'avatar-models';
const DB_VERSION = 2;
const STORE_MODELS = 'models';
const STORE_META = 'meta';

export interface StoredModel {
  name: string;
  data: ArrayBuffer;
  releaseId: string;
  storedAt: number;
  sizeBytes: number;
  sha256?: string;
}

/**
 * Check if SubtleCrypto is available (requires secure context: HTTPS or localhost).
 * Returns false in HTTP origins, some WebViews, and non-browser environments.
 */
function isSubtleCryptoAvailable(): boolean {
  return typeof crypto !== 'undefined'
    && typeof crypto.subtle !== 'undefined'
    && typeof crypto.subtle.digest === 'function';
}

/**
 * Compute SHA-256 hex digest of an ArrayBuffer using SubtleCrypto.
 * Returns lowercase hex string (64 chars for SHA-256).
 * Returns null if SubtleCrypto is unavailable (insecure context / WebView).
 */
export async function computeSHA256(buffer: ArrayBuffer): Promise<string | null> {
  if (!isSubtleCryptoAvailable()) {
    console.warn('[model-store] crypto.subtle unavailable (insecure context?) — skipping SHA-256');
    return null;
  }
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = new Uint8Array(hashBuffer);
  return Array.from(hashArray)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class ModelIntegrityError extends Error {
  constructor(
    public readonly modelName: string,
    public readonly expected: string,
    public readonly actual: string,
  ) {
    super(
      `Model integrity check failed for '${modelName}': ` +
      `expected SHA-256 ${expected.slice(0, 16)}…, got ${actual.slice(0, 16)}…`,
    );
    this.name = 'ModelIntegrityError';
  }
}

/**
 * Verify that a fetched model buffer matches the expected SHA-256 digest.
 * Throws ModelIntegrityError on mismatch. No-op if expectedSHA256 is not provided.
 */
export async function verifyModelIntegrity(
  modelName: string,
  buffer: ArrayBuffer,
  expectedSHA256?: string,
): Promise<string | undefined> {
  if (!expectedSHA256) return undefined;
  const actual = await computeSHA256(buffer);
  if (actual === null) {
    // SubtleCrypto unavailable — skip verification (insecure context)
    console.warn(`[model-store] Cannot verify integrity for '${modelName}' — crypto.subtle unavailable`);
    return undefined;
  }
  if (actual !== expectedSHA256) {
    throw new ModelIntegrityError(modelName, expectedSHA256, actual);
  }
  return actual;
}

// ---------------------------------------------------------------------------
// Manifest Version Contract
// ---------------------------------------------------------------------------

/** Version reported by the export pipeline in manifest.json */
export interface ManifestVersion {
  major: number;
  minor: number;
  format: string;
  min_sdk_version: string;
  breaking_changes: string[];
}

/** Single artifact entry from the manifest */
export interface ManifestArtifact {
  name: string;
  filename: string;
  sha256: string;
  size_bytes: number;
  exporter: string;
  tier: 'browser' | 'server' | 'data';
  license: string;
  precache_phase: number;
  streaming_compatible: boolean;
  max_batch: number;
}

/** Parsed release manifest (subset relevant to browser consumption) */
export interface ReleaseManifest {
  manifest_version: ManifestVersion;
  run_id: string;
  profile: string;
  artifact_count: number;
  total_size_mb: number;
  artifacts: ManifestArtifact[];
  precache_strategy: Record<number, string[]>;
}

/**
 * The manifest major version this SDK is built to consume.
 * Major version changes indicate breaking schema changes (renamed/removed fields).
 * Minor version changes are additive (new fields) and always compatible.
 */
export const SUPPORTED_MANIFEST_MAJOR = 4;

export class ManifestVersionError extends Error {
  constructor(
    public readonly expected: number,
    public readonly actual: number,
    public readonly details: string,
  ) {
    super(
      `Manifest version incompatible: SDK supports major=${expected}, ` +
      `manifest has major=${actual}. ${details}`,
    );
    this.name = 'ManifestVersionError';
  }
}

/**
 * Validate that a fetched manifest is compatible with this SDK version.
 *
 * Rules:
 * - Major version must match SUPPORTED_MANIFEST_MAJOR exactly (breaking changes)
 * - Minor version differences are tolerated (additive fields only)
 * - Missing manifest_version field → reject as pre-versioning manifest
 *
 * Returns the validated manifest or throws ManifestVersionError.
 */
export function validateManifest(json: unknown): ReleaseManifest {
  if (!json || typeof json !== 'object') {
    throw new ManifestVersionError(SUPPORTED_MANIFEST_MAJOR, 0, 'Manifest is not a valid object');
  }

  const obj = json as Record<string, unknown>;
  const mv = obj.manifest_version as Record<string, unknown> | undefined;

  if (!mv || typeof mv !== 'object' || typeof mv.major !== 'number') {
    throw new ManifestVersionError(
      SUPPORTED_MANIFEST_MAJOR, 0,
      'Manifest missing manifest_version.major field. Pre-versioning manifests are not supported.',
    );
  }

  if (mv.major !== SUPPORTED_MANIFEST_MAJOR) {
    throw new ManifestVersionError(
      SUPPORTED_MANIFEST_MAJOR,
      mv.major as number,
      mv.major > SUPPORTED_MANIFEST_MAJOR
        ? 'Manifest is newer than this SDK. Update the SDK to load these models.'
        : 'Manifest is from an older, incompatible release.',
    );
  }

  if (!Array.isArray(obj.artifacts)) {
    throw new ManifestVersionError(
      SUPPORTED_MANIFEST_MAJOR,
      mv.major as number,
      'Manifest missing artifacts array.',
    );
  }

  return obj as unknown as ReleaseManifest;
}

export class ModelStore {
  private db: IDBDatabase | null = null;

  async init(): Promise<void> {
    if (typeof indexedDB === 'undefined') return;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_MODELS)) {
          db.createObjectStore(STORE_MODELS, { keyPath: 'name' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onerror = () => reject(request.error);
    });
  }

  async getModel(name: string, releaseId: string): Promise<ArrayBuffer | null> {
    if (!this.db) return null;

    return new Promise((resolve) => {
      const tx = this.db!.transaction(STORE_MODELS, 'readonly');
      const store = tx.objectStore(STORE_MODELS);
      const req = store.get(name);

      req.onsuccess = () => {
        const entry = req.result as StoredModel | undefined;
        if (entry && entry.releaseId === releaseId) {
          resolve(entry.data);
        } else {
          resolve(null);
        }
      };

      req.onerror = () => resolve(null);
    });
  }

  async storeModel(name: string, data: ArrayBuffer, releaseId: string, sha256?: string): Promise<void> {
    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_MODELS, 'readwrite');
      const store = tx.objectStore(STORE_MODELS);
      store.put({
        name,
        data,
        releaseId,
        storedAt: Date.now(),
        sizeBytes: data.byteLength,
        sha256,
      } satisfies StoredModel);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Background-fetch models during idle time.
   * Call with the manifest's precache_strategy to pre-populate the store.
   */
  async preload(
    models: Array<{ name: string; url: string; sha256?: string }>,
    releaseId: string,
  ): Promise<void> {
    for (const model of models) {
      const cached = await this.getModel(model.name, releaseId);
      if (cached) continue;

      try {
        const data = await fetch(model.url).then((r) => r.arrayBuffer());
        const hash = await verifyModelIntegrity(model.name, data, model.sha256);
        await this.storeModel(model.name, data, releaseId, hash);
      } catch {
        // Non-fatal: model will be fetched on demand
      }
    }
  }

  /** Get storage usage stats. */
  async getStorageUsage(): Promise<{ totalBytes: number; models: string[] }> {
    if (!this.db) return { totalBytes: 0, models: [] };

    return new Promise((resolve) => {
      const tx = this.db!.transaction(STORE_MODELS, 'readonly');
      const store = tx.objectStore(STORE_MODELS);
      const req = store.getAll();

      req.onsuccess = () => {
        const entries = req.result as StoredModel[];
        resolve({
          totalBytes: entries.reduce((sum, e) => sum + e.sizeBytes, 0),
          models: entries.map((e) => e.name),
        });
      };

      req.onerror = () => resolve({ totalBytes: 0, models: [] });
    });
  }

  /** Clear all cached models. */
  async clear(): Promise<void> {
    if (!this.db) return;

    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(STORE_MODELS, 'readwrite');
      tx.objectStore(STORE_MODELS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

// ---------------------------------------------------------------------------
// Variant Selection — pick FP16/INT8/FP32 based on device capabilities
// ---------------------------------------------------------------------------

export type ModelPrecision = 'fp16' | 'int8' | 'fp32';

export interface BrowserCapabilities {
  webgpu: boolean;
  wasmSimd: boolean;
}

/**
 * Detect browser capabilities for model variant selection.
 */
export function detectCapabilities(): BrowserCapabilities {
  const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const wasmSimd =
    typeof WebAssembly !== 'undefined' &&
    typeof WebAssembly.validate === 'function' &&
    // SIMD feature detection: validate a minimal SIMD module
    WebAssembly.validate(
      new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]),
    );

  return { webgpu, wasmSimd };
}

/**
 * Select the best model variant for this browser.
 *
 * WebGPU → FP16 (50% smaller, native half-precision)
 * WASM SIMD → INT8 (75% smaller, quantized for CPU)
 * Fallback → FP32 (original, works everywhere)
 */
export function selectVariant(
  modelName: string,
  capabilities?: BrowserCapabilities,
): { filename: string; precision: ModelPrecision } {
  const caps = capabilities ?? detectCapabilities();

  if (caps.webgpu) {
    return { filename: `${modelName}_fp16.onnx`, precision: 'fp16' };
  }
  if (caps.wasmSimd) {
    return { filename: `${modelName}_int8.onnx`, precision: 'int8' };
  }
  return { filename: `${modelName}.onnx`, precision: 'fp32' };
}

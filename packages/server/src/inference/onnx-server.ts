/**
 * ONNX Runtime Node — Server-Side Model Inference
 *
 * Loads and manages ONNX models for server-side identity reconstruction.
 * Uses onnxruntime-node for GPU-accelerated inference.
 *
 * Models managed:
 * - InsightFace ArcFace (w600k_r50.onnx) — 512-dim identity embedding
 * - MICA (sharded checkpoint → ONNX) — 300-dim FLAME shape
 * - DECA ResNet50 (exported ONNX) — 236-dim FLAME params
 * - DECA Detail Decoder (exported ONNX) — 256x256 displacement
 * - Optional: GFPGAN, ESRGAN, BiSeNet
 *
 * Session pool: models are loaded once and reused across requests.
 * Cold start: ~5-30s for first load. Warm: <10ms session reuse.
 */

import * as ort from 'onnxruntime-node';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';

// ============================================================
// Types
// ============================================================

export interface ModelConfig {
  id: string;
  name: string;
  /** Path to .onnx file (local or downloaded) */
  onnxPath: string;
  /** Input tensor specs */
  inputs: TensorSpec[];
  /** Output tensor specs */
  outputs: TensorSpec[];
  /** Whether to use GPU (CUDA) if available */
  preferGpu: boolean;
}

export interface TensorSpec {
  name: string;
  shape: number[]; // -1 for dynamic dims
  dtype: 'float32' | 'int64' | 'int32' | 'uint8';
}

export interface InferenceResult {
  outputs: Record<string, ort.Tensor>;
  durationMs: number;
}

// ============================================================
// Model Registry (server-side models)
// ============================================================

function getWeightsDir(): string {
  const candidates = [
    resolve(process.cwd(), 'vendor/weights'),
    resolve(process.cwd(), '../../vendor/weights'),
    resolve(process.cwd(), '../../../vendor/weights'),
    '/Volumes/Desktop2/Avatar/Avatar/vendor/weights',
  ];
  return candidates.find(existsSync) ?? candidates[0];
}

export function getModelConfigs(): Record<string, ModelConfig> {
  const W = getWeightsDir();
  return {
    arcface: {
      id: 'arcface',
      name: 'InsightFace ArcFace w600k_r50',
      onnxPath: resolve(W, 'insightface/w600k_r50.onnx'),
      inputs: [{ name: 'input', shape: [1, 3, 112, 112], dtype: 'float32' }],
      outputs: [{ name: 'output', shape: [1, 512], dtype: 'float32' }],
      preferGpu: true,
    },
    deca_coarse_r50: {
      id: 'deca_coarse_r50',
      name: 'DECA ResNet50 Coarse Encoder',
      onnxPath: resolve(W, '../models/onnx_export/deca_coarse_r50.onnx'),
      inputs: [{ name: 'image', shape: [1, 3, 224, 224], dtype: 'float32' }],
      outputs: [{ name: 'params', shape: [1, 236], dtype: 'float32' }],
      preferGpu: true,
    },
    deca_detail: {
      id: 'deca_detail',
      name: 'DECA Detail Decoder',
      onnxPath: resolve(W, '../models/onnx_export/deca_detail.onnx'),
      inputs: [{ name: 'detail_code', shape: [1, 128], dtype: 'float32' }],
      outputs: [{ name: 'displacement', shape: [1, 1, 256, 256], dtype: 'float32' }],
      preferGpu: true,
    },
    mica: {
      id: 'mica',
      name: 'MICA MappingNetwork (ArcFace → FLAME Shape)',
      onnxPath: resolve(W, '../models/onnx_export/mica_mapping.onnx'),
      inputs: [{ name: 'arcface_embedding', shape: [1, 512], dtype: 'float32' }],
      outputs: [{ name: 'shape_params', shape: [1, 300], dtype: 'float32' }],
      preferGpu: false, // Small model, CPU is fine
    },
    bisenet: {
      id: 'bisenet',
      name: 'BiSeNet Face Segmentation',
      onnxPath: resolve(W, '../models/onnx_export/bisenet_face_seg.onnx'),
      inputs: [{ name: 'input', shape: [1, 3, 512, 512], dtype: 'float32' }],
      outputs: [{ name: 'output', shape: [1, 19, 512, 512], dtype: 'float32' }],
      preferGpu: true,
    },
    gfpgan: {
      id: 'gfpgan',
      name: 'GFPGAN Face Restoration',
      onnxPath: resolve(W, '../models/onnx_export/gfpgan_1.4.onnx'),
      inputs: [{ name: 'input', shape: [1, 3, 512, 512], dtype: 'float32' }],
      outputs: [{ name: 'output', shape: [1, 3, 512, 512], dtype: 'float32' }],
      preferGpu: true,
    },
  };
}

// ============================================================
// Session Pool (warm model management)
// ============================================================

const sessionPool = new Map<string, ort.InferenceSession>();
const loadingPromises = new Map<string, Promise<ort.InferenceSession>>();

/**
 * Get or create an ONNX inference session for a model.
 * First call loads the model (~5-30s). Subsequent calls return cached session (<1ms).
 */
export async function getSession(modelId: string): Promise<ort.InferenceSession> {
  // Return cached session
  const cached = sessionPool.get(modelId);
  if (cached) return cached;

  // Deduplicate concurrent load requests
  const existing = loadingPromises.get(modelId);
  if (existing) return existing;

  const loadPromise = loadModel(modelId);
  loadingPromises.set(modelId, loadPromise);

  try {
    const session = await loadPromise;
    sessionPool.set(modelId, session);
    return session;
  } finally {
    loadingPromises.delete(modelId);
  }
}

async function loadModel(modelId: string): Promise<ort.InferenceSession> {
  const configs = getModelConfigs();
  const config = configs[modelId];
  if (!config) {
    throw new Error(`Unknown model: ${modelId}. Available: ${Object.keys(configs).join(', ')}`);
  }

  if (!existsSync(config.onnxPath)) {
    throw new Error(
      `Model file not found: ${config.onnxPath}. Run the ONNX export notebook first.`,
    );
  }

  console.log(`[ONNX] Loading ${config.name} from ${config.onnxPath}...`);
  const start = Date.now();

  const options: ort.InferenceSession.SessionOptions = {
    executionProviders: config.preferGpu
      ? ['CUDAExecutionProvider', 'CPUExecutionProvider']
      : ['CPUExecutionProvider'],
    graphOptimizationLevel: 'all',
  };

  const session = await ort.InferenceSession.create(config.onnxPath, options);
  const elapsed = Date.now() - start;
  console.log(`[ONNX] Loaded ${config.name} in ${elapsed}ms (${session.inputNames.join(', ')} → ${session.outputNames.join(', ')})`);

  return session;
}

// ============================================================
// Inference Helpers
// ============================================================

/**
 * Run inference on a loaded model.
 */
export async function runInference(
  modelId: string,
  inputs: Record<string, ort.Tensor>,
): Promise<InferenceResult> {
  const session = await getSession(modelId);
  const start = Date.now();
  const results = await session.run(inputs);
  const durationMs = Date.now() - start;

  // Track for LRU eviction
  lastUsed.set(modelId, Date.now());

  // Fix 6: Log model version for traceability
  const version = loadedManifestVersion ?? 'unknown';
  console.log(`[ONNX] ${modelId}: ${durationMs}ms (version: ${version})`);

  return { outputs: results, durationMs };
}

// Track loaded manifest version for request tracing
let loadedManifestVersion: string | null = null;

/**
 * Set the active model manifest version (called at startup after validateModelManifest).
 */
export function setManifestVersion(version: string): void {
  loadedManifestVersion = version;
}

/**
 * Get the current manifest version for inclusion in job metadata.
 */
export function getManifestVersion(): string {
  return loadedManifestVersion ?? 'unknown';
}

/**
 * Create a Float32 tensor from a flat array.
 */
export function float32Tensor(data: Float32Array | number[], shape: number[]): ort.Tensor {
  return new ort.Tensor('float32', data instanceof Float32Array ? data : new Float32Array(data), shape);
}

/**
 * Extract Float32Array from inference output.
 */
export function extractFloat32(result: InferenceResult, outputName: string): Float32Array {
  const tensor = result.outputs[outputName];
  if (!tensor) {
    throw new Error(`Output '${outputName}' not found. Available: ${Object.keys(result.outputs).join(', ')}`);
  }
  return tensor.data as Float32Array;
}

// ============================================================
// Batch Inference
// ============================================================

/**
 * Run batched inference — process N inputs in one session.run() call.
 * 7x faster than N sequential calls for batch=24.
 */
export async function runBatchInference(
  modelId: string,
  batchInputs: Float32Array[],
  inputShape: number[], // per-image shape, e.g. [3, 112, 112]
): Promise<{ outputs: Float32Array[]; durationMs: number }> {
  const session = await getSession(modelId);
  const batchSize = batchInputs.length;
  const inputName = session.inputNames[0];

  // Concatenate into single batch tensor
  const elementsPerInput = batchInputs[0].length;
  const batchData = new Float32Array(batchSize * elementsPerInput);
  for (let i = 0; i < batchSize; i++) {
    batchData.set(batchInputs[i], i * elementsPerInput);
  }

  const batchTensor = new ort.Tensor('float32', batchData, [batchSize, ...inputShape]);

  const start = Date.now();
  const results = await session.run({ [inputName]: batchTensor });
  const durationMs = Date.now() - start;

  const outputName = session.outputNames[0];
  const outputData = results[outputName].data as Float32Array;
  const outputDims = results[outputName].dims as readonly number[];
  const elementsPerOutput = outputDims.slice(1).reduce((a, b) => a * Number(b), 1);

  // Split batch output back into individual results
  const outputs: Float32Array[] = [];
  for (let i = 0; i < batchSize; i++) {
    outputs.push(outputData.slice(i * elementsPerOutput, (i + 1) * elementsPerOutput));
  }

  // Track for LRU eviction
  lastUsed.set(modelId, Date.now());

  const version = loadedManifestVersion ?? 'unknown';
  console.log(`[ONNX] ${modelId} batch=${batchSize}: ${durationMs}ms (version: ${version})`);

  return { outputs, durationMs };
}

// ============================================================
// Model Warming (per capture mode)
// ============================================================

const MODE_MODELS: Record<string, string[]> = {
  quick: ['arcface', 'mica', 'deca_coarse_r50'],
  standard: ['arcface', 'mica', 'deca_coarse_r50', 'bisenet'],
  ultra: ['arcface', 'mica', 'deca_coarse_r50', 'deca_detail', 'bisenet', 'gfpgan'],
};

/**
 * Pre-load all ONNX sessions for a given capture mode.
 * Call on server startup or when SDK sends prewarm hint.
 */
export async function warmModels(mode: string): Promise<{ warmed: string[]; durationMs: number }> {
  const models = MODE_MODELS[mode] ?? MODE_MODELS.standard;
  const configs = getModelConfigs();
  const warmed: string[] = [];
  const start = Date.now();

  for (const modelId of models) {
    const config = configs[modelId];
    if (!config || !existsSync(config.onnxPath)) continue;

    try {
      await getSession(modelId);
      lastUsed.set(modelId, Date.now());
      warmed.push(modelId);
    } catch (err) {
      console.warn(`[ONNX] Failed to warm ${modelId}:`, err);
    }
  }

  return { warmed, durationMs: Date.now() - start };
}

// ============================================================
// LRU Session Eviction
// ============================================================

const lastUsed = new Map<string, number>();
const LRU_TTL_MS = 60_000; // Evict after 60s idle

/** Evict sessions not used within TTL. Call periodically. */
export async function evictIdleSessions(): Promise<string[]> {
  const now = Date.now();
  const evicted: string[] = [];

  for (const [id, ts] of lastUsed) {
    if (now - ts > LRU_TTL_MS && sessionPool.has(id)) {
      try {
        const session = sessionPool.get(id)!;
        await session.release();
        sessionPool.delete(id);
        lastUsed.delete(id);
        evicted.push(id);
        console.log(`[ONNX] Evicted idle session: ${id}`);
      } catch {
        // Ignore release errors
      }
    }
  }

  return evicted;
}

// Run eviction check every 30s
if (typeof setInterval !== 'undefined') {
  setInterval(() => evictIdleSessions().catch(() => {}), 30_000);
}

// ============================================================
// Preloading
// ============================================================

/**
 * Preload core models at server startup for warm inference.
 * Call this once during initialization.
 */
export async function preloadCoreModels(): Promise<void> {
  // Validate manifest first to report model availability
  const manifestReport = validateModelManifest();

  const coreModels = ['arcface', 'mica', 'deca_coarse_r50'];
  const configs = getModelConfigs();

  console.log(`[ONNX] Preloading ${coreModels.length} core models...`);

  for (const modelId of coreModels) {
    const config = configs[modelId];
    if (!config) continue;
    if (!existsSync(config.onnxPath)) {
      console.warn(`[ONNX] Skipping ${modelId}: file not found at ${config.onnxPath}`);
      continue;
    }
    try {
      await getSession(modelId);
    } catch (err) {
      console.error(`[ONNX] Failed to preload ${modelId}:`, err);
    }
  }

  console.log(`[ONNX] Preload complete. ${sessionPool.size} models ready.`);
}

/**
 * Release all loaded sessions (for graceful shutdown).
 */
export async function releaseAll(): Promise<void> {
  for (const [id, session] of sessionPool) {
    try {
      await session.release();
      console.log(`[ONNX] Released ${id}`);
    } catch {
      // Ignore release errors
    }
  }
  sessionPool.clear();
}

// ============================================================
// Manifest Validation
// ============================================================

export interface ManifestModel {
  filename: string;
  opset: number;
  inputShape: number[];
  outputShape: number[];
  inputNames?: string[];
  outputNames?: string[];
  sourceCheckpoint?: string;
  exportScript?: string;
  preExported?: boolean;
  quantized?: boolean;
  status?: string;
}

export interface ManifestData {
  version: string;
  generatedAt: string;
  models: Record<string, ManifestModel>;
}

export interface ManifestValidationReport {
  manifestVersion: string;
  totalModels: number;
  available: string[];
  missing: string[];
  pendingExport: string[];
}

/**
 * Load and validate the ONNX model manifest.
 *
 * Reads models/onnx_export/manifest.json, checks whether each declared model
 * file exists on disk, and returns a report of available vs missing models.
 * Called by preloadCoreModels() to surface model availability at startup.
 */
export function validateModelManifest(): ManifestValidationReport {
  const candidates = [
    resolve(process.cwd(), 'models/onnx_export/manifest.json'),
    resolve(process.cwd(), '../../models/onnx_export/manifest.json'),
    resolve(process.cwd(), '../../../models/onnx_export/manifest.json'),
    '/Volumes/Desktop2/Avatar/Avatar/models/onnx_export/manifest.json',
  ];

  const manifestPath = candidates.find(existsSync);
  if (!manifestPath) {
    console.warn('[ONNX] Manifest not found at any candidate path');
    return {
      manifestVersion: 'unknown',
      totalModels: 0,
      available: [],
      missing: [],
      pendingExport: [],
    };
  }

  const raw = readFileSync(manifestPath, 'utf-8');
  const manifest: ManifestData = JSON.parse(raw);
  const manifestDir = dirname(manifestPath);

  const available: string[] = [];
  const missing: string[] = [];
  const pendingExport: string[] = [];

  for (const [modelId, entry] of Object.entries(manifest.models)) {
    if (entry.status === 'pending_export') {
      pendingExport.push(modelId);
      continue;
    }

    const modelFile = resolve(manifestDir, entry.filename);
    if (existsSync(modelFile)) {
      available.push(modelId);
    } else {
      missing.push(modelId);
    }
  }

  const report: ManifestValidationReport = {
    manifestVersion: manifest.version,
    totalModels: Object.keys(manifest.models).length,
    available,
    missing,
    pendingExport,
  };

  console.log(`[ONNX] Manifest v${report.manifestVersion}: ${report.totalModels} models declared`);
  if (available.length > 0) {
    console.log(`[ONNX]   Available (${available.length}): ${available.join(', ')}`);
  }
  if (missing.length > 0) {
    console.warn(`[ONNX]   Missing (${missing.length}): ${missing.join(', ')}`);
  }
  if (pendingExport.length > 0) {
    console.log(`[ONNX]   Pending export (${pendingExport.length}): ${pendingExport.join(', ')}`);
  }

  return report;
}

// ============================================================
// Convenience: Common Inference Patterns
// ============================================================

/**
 * Run ArcFace identity embedding on a 112x112 face crop.
 * Input: normalized Float32Array [1, 3, 112, 112]
 * Output: Float32Array [512]
 */
export async function computeArcFaceEmbedding(
  faceCrop112: Float32Array,
): Promise<{ embedding: Float32Array; durationMs: number }> {
  const input = float32Tensor(faceCrop112, [1, 3, 112, 112]);
  const result = await runInference('arcface', { input });
  const embedding = extractFloat32(result, Object.keys(result.outputs)[0] ?? 'output');

  // L2 normalize
  let norm = 0;
  for (let i = 0; i < embedding.length; i++) norm += embedding[i] * embedding[i];
  norm = Math.sqrt(norm);
  if (norm > 0) for (let i = 0; i < embedding.length; i++) embedding[i] /= norm;

  return { embedding, durationMs: result.durationMs };
}

/**
 * Run MICA shape estimation from ArcFace embedding.
 * Input: Float32Array [512] (ArcFace)
 * Output: Float32Array [300] (FLAME shape)
 */
export async function computeMicaShape(
  arcfaceEmbedding: Float32Array,
): Promise<{ shape: Float32Array; durationMs: number }> {
  const input = float32Tensor(arcfaceEmbedding, [1, 512]);
  const result = await runInference('mica', { arcface_embedding: input });
  const shape = extractFloat32(result, Object.keys(result.outputs)[0]);
  return { shape, durationMs: result.durationMs };
}

/**
 * Run DECA ResNet50 coarse reconstruction.
 * Input: normalized Float32Array [1, 3, 224, 224]
 * Output: Float32Array [236] (FLAME params)
 */
export async function computeDecaCoarse(
  faceCrop224: Float32Array,
): Promise<{ params: Float32Array; durationMs: number }> {
  const input = float32Tensor(faceCrop224, [1, 3, 224, 224]);
  const result = await runInference('deca_coarse_r50', { image: input });
  const params = extractFloat32(result, Object.keys(result.outputs)[0]);
  return { params, durationMs: result.durationMs };
}

/**
 * Run DECA Detail Decoder.
 * Input: Float32Array [128] (detail code from E_detail)
 * Output: Float32Array [256*256] (displacement map)
 */
export async function computeDecaDetail(
  detailCode: Float32Array,
): Promise<{ displacement: Float32Array; durationMs: number }> {
  const input = float32Tensor(detailCode, [1, 128]);
  const result = await runInference('deca_detail', { detail_code: input });
  const displacement = extractFloat32(result, Object.keys(result.outputs)[0]);
  return { displacement, durationMs: result.durationMs };
}

/**
 * Server-Only ML Models
 *
 * Heavy models that run server-side via ONNX Runtime Node.
 * These must NEVER be imported from browser packages.
 *
 * Models:
 * - MICA (482MB sharded) — metric identity shape
 * - DECA ResNet50 (99MB) — high-quality coarse reconstruction
 * - DECA Detail Decoder (414MB) — wrinkle/pore displacement
 * - GFPGAN (336MB) — face restoration
 * - Real-ESRGAN (64MB) — super-resolution
 * - ReStyle (913MB) — GAN inversion preprocessing
 * - SMIRK (145MB) — expression refinement
 * - EMOCA (395MB) — emotion-aware encoding
 * - SPECTRE (151MB) — speech-aware expression
 * - VOCA (30MB TF) — speech animation
 * - Audio2Face (692MB ONNX) — lip sync
 * - FaceFormer (801MB) — transformer speech
 *
 * See: docs/architecture/MODEL_RUNTIME_CLASSIFICATION.md
 */

// Re-export inference wrapper
export {
  getSession,
  runInference,
  float32Tensor,
  extractFloat32,
  preloadCoreModels,
  releaseAll,
  computeArcFaceEmbedding,
  computeMicaShape,
  computeDecaCoarse,
  computeDecaDetail,
  getModelConfigs,
} from '../../server/src/inference/onnx-server.js';

// Re-export pipeline components
export { fuseIdentity } from '../../server/src/pipeline/identity-fusion.js';
export { generateDetail } from '../../server/src/pipeline/detail-refine.js';
export { assemblePackage } from '../../server/src/pipeline/package-assembly.js';

// Re-export types
export type {
  ModelConfig,
  InferenceResult,
  TensorSpec,
} from '../../server/src/inference/onnx-server.js';

export type {
  FusionInput,
  FusionResult,
  FusionImage,
  ReconstructionMetrics,
} from '../../server/src/pipeline/identity-fusion.js';

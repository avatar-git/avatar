/**
 * Server-Side Model Registry
 *
 * Defines which models the server loads and their weight paths.
 * These models are TOO HEAVY for browser — they run server-side only.
 *
 * Architecture truth:
 * - Browser: InsightFace, 3DDFA, DECA MobileNetV2, BiSeNet (<250MB total)
 * - Server: Everything else (MICA, DECA R50, Detail, GFPGAN, etc.)
 */

export interface ServerModel {
  id: string;
  name: string;
  category: 'core' | 'preprocessing' | 'refinement' | 'speech' | 'experimental';
  weightsPath: string;
  format: 'pytorch' | 'onnx' | 'tensorflow' | 'sharded';
  sizeMB: number;
  required: boolean;
  /** What this model contributes to the MetaHuman identity package */
  contribution: string;
}

export const ServerModelRegistry: ServerModel[] = [
  // === CORE IDENTITY (always loaded) ===
  {
    id: 'mica',
    name: 'MICA (ArcFace + MappingNetwork)',
    category: 'core',
    weightsPath: 'vendor/weights/mica/archive/',
    format: 'sharded',
    sizeMB: 482,
    required: true,
    contribution: 'Metric identity shape — 300 FLAME shape dims preserving craniofacial proportions',
  },
  {
    id: 'deca_res50',
    name: 'DECA ResNet50 Coarse',
    category: 'core',
    weightsPath: 'vendor/weights/deca/FLAME/flame_res50_coarse.pth',
    format: 'pytorch',
    sizeMB: 99,
    required: true,
    contribution: 'High-quality coarse FLAME params (236 dims: shape + expression + pose + camera + light)',
  },
  {
    id: 'deca_detail',
    name: 'DECA Detail Decoder',
    category: 'core',
    weightsPath: 'vendor/weights/deca/deca_model.tar',
    format: 'pytorch',
    sizeMB: 414,
    required: true,
    contribution: 'Wrinkle/pore displacement map (256x256) for fine facial detail',
  },
  {
    id: 'restyle',
    name: 'ReStyle pSp Encoder',
    category: 'core',
    weightsPath: 'vendor/weights/restyle/restyle_psp_ffhq_encode.pt',
    format: 'pytorch',
    sizeMB: 913,
    required: true,
    contribution: 'GAN inversion for photo cleanup — produces cleaner input for DECA/MICA',
  },

  // === PREPROCESSING (optional, improves input quality) ===
  {
    id: 'gfpgan',
    name: 'GFPGAN v1.4',
    category: 'preprocessing',
    weightsPath: 'vendor/weights/gfpgan/GFPGANv1.4.pth',
    format: 'pytorch',
    sizeMB: 336,
    required: false,
    contribution: 'Face restoration for low-quality/blurry photos before reconstruction',
  },
  {
    id: 'esrgan',
    name: 'Real-ESRGAN x4plus',
    category: 'preprocessing',
    weightsPath: 'vendor/weights/esrgan/RealESRGAN_x4plus.pth',
    format: 'pytorch',
    sizeMB: 64,
    required: false,
    contribution: '4x super-resolution for small/low-res face crops',
  },

  // === REFINEMENT (optional, may improve expression/emotion) ===
  {
    id: 'emoca',
    name: 'EMOCA v2',
    category: 'refinement',
    weightsPath: 'vendor/weights/emoca/EMOCA_v2_lr_mse_20/',
    format: 'pytorch',
    sizeMB: 395,
    required: false,
    contribution: 'Emotion-aware encoding — may improve expression fidelity in neutral pose estimation',
  },
  {
    id: 'smirk',
    name: 'SMIRK (3 encoders)',
    category: 'refinement',
    weightsPath: 'vendor/weights/smirk/SMIRK_em1.pt',
    format: 'pytorch',
    sizeMB: 145,
    required: false,
    contribution: 'Expression refinement — separate pose/shape/expression for better disentanglement',
  },
  {
    id: 'spectre',
    name: 'SPECTRE',
    category: 'refinement',
    weightsPath: 'vendor/weights/spectre/archive/',
    format: 'sharded',
    sizeMB: 151,
    required: false,
    contribution: 'Speech-aware expression — useful if input includes video with speech',
  },

  // === SPEECH/ANIMATION (server-side, post-identity) ===
  {
    id: 'audio2face',
    name: 'Audio2Face-3D v3.0',
    category: 'speech',
    weightsPath: 'vendor/weights/a2f/network.onnx',
    format: 'onnx',
    sizeMB: 692,
    required: false,
    contribution: 'NVIDIA lip-sync: audio → ARKit 52 blendshapes (post-identity animation)',
  },
  {
    id: 'voca',
    name: 'VOCA',
    category: 'speech',
    weightsPath: 'vendor/weights/voca/',
    format: 'tensorflow',
    sizeMB: 30,
    required: false,
    contribution: 'Speech → FLAME vertex offsets (alternative to Audio2Face)',
  },
  {
    id: 'faceformer',
    name: 'FaceFormer',
    category: 'speech',
    weightsPath: 'vendor/weights/faceformer/',
    format: 'pytorch',
    sizeMB: 801,
    required: false,
    contribution: 'Transformer speech animation (alternative to VOCA/Audio2Face)',
  },

  // === EXPERIMENTAL ===
  {
    id: 'inferno',
    name: 'INFERNO/EMICA',
    category: 'experimental',
    weightsPath: 'vendor/weights/inferno/FaceReconstruction/',
    format: 'pytorch',
    sizeMB: 2400,
    required: false,
    contribution: 'Combined DECA+EMOCA+SPECTRE+MICA pipeline (reference implementation)',
  },
];

/**
 * Get models by category for pipeline configuration.
 */
export function getModelsByCategory(category: ServerModel['category']): ServerModel[] {
  return ServerModelRegistry.filter((m) => m.category === category);
}

/**
 * Get only required models (minimum for identity reconstruction).
 */
export function getRequiredModels(): ServerModel[] {
  return ServerModelRegistry.filter((m) => m.required);
}

/**
 * Calculate total size of a model set.
 */
export function totalSizeMB(models: ServerModel[]): number {
  return models.reduce((sum, m) => sum + m.sizeMB, 0);
}

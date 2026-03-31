/**
 * Base types for the AI model abstraction layer.
 *
 * Every model in the pipeline implements these interfaces,
 * regardless of whether it runs via ONNX, PyTorch, or TensorFlow.
 */

export type ModelStatus =
  | 'APPROVED_FOR_PRODUCTION'
  | 'APPROVED_FOR_RESEARCH_ONLY'
  | 'BLOCKED_PENDING_LICENSE'
  | 'BLOCKED_PENDING_WEIGHT_ACCESS'
  | 'BLOCKED_TECHNICAL_INCOMPATIBILITY';

export type RuntimeBackend = 'onnx-webgpu' | 'onnx-wasm' | 'onnx-cpu' | 'pytorch' | 'tensorflow' | 'wasm-native';

export interface ModelManifestEntry {
  /** Unique identifier */
  id: string;
  /** Human-readable name */
  name: string;
  /** Source repository URL */
  repoUrl: string;
  /** Purpose in our pipeline */
  purpose: string;
  /** SPDX license identifier or description */
  license: string;
  /** Production suitability classification */
  status: ModelStatus;
  /** Why this status was assigned */
  statusReason: string;
  /** Required checkpoint/weight files */
  weights: WeightEntry[];
  /** Feature flag to enable/disable */
  featureFlag: string;
  /** Runtime backend used in browser */
  runtimeBackend: RuntimeBackend;
  /** ONNX opset version (if applicable) */
  onnxOpset?: number;
  /** Input tensor shape */
  inputShape: string;
  /** Output tensor shape */
  outputShape: string;
  /** Estimated ONNX model size in MB */
  estimatedSizeMB: number;
  /** Browser consumer file (TypeScript adapter) */
  browserConsumer: string;
  /** Hardware requirements */
  hardwareRequirements: string[];
  /** Transitive dependencies (FLAME version, etc.) */
  dependencies: string[];
  /** Integration point in pipeline */
  integrationPoint: string;
}

export interface WeightEntry {
  /** File name */
  filename: string;
  /** Official download URL (if auto-downloadable) */
  downloadUrl?: string;
  /** Whether download requires authentication */
  requiresAuth: boolean;
  /** Whether manual acceptance of terms is required */
  requiresManualAcceptance: boolean;
  /** SHA256 checksum (if known) */
  sha256?: string;
  /** File size in bytes (if known) */
  sizeBytes?: number;
  /** Manual acquisition instructions (if not auto-downloadable) */
  manualInstructions?: string;
  /** Whether the weight is present locally */
  presentLocally?: boolean;
  /** Local path (relative to project root) */
  localPath?: string;
}

export interface ModelAdapter<TInput, TOutput> {
  /** Model identifier */
  readonly id: string;
  /** Whether the model is loaded and ready */
  readonly isLoaded: boolean;
  /** Production status */
  readonly status: ModelStatus;
  /** Load model weights */
  load(): Promise<void>;
  /** Run inference */
  predict(input: TInput): Promise<TOutput>;
  /** Release resources */
  dispose(): void;
}

export interface PipelineStage {
  /** Stage name */
  name: string;
  /** Models used in this stage (by id) */
  models: string[];
  /** Whether this stage is required or optional */
  required: boolean;
  /** Feature flag controlling this stage */
  featureFlag?: string;
}

export interface FeatureFlags {
  ENABLE_MICA: boolean;
  ENABLE_SMIRK: boolean;
  ENABLE_INSIGHTFACE: boolean;
  ENABLE_SPARK: boolean;
  ENABLE_INFERNO: boolean;
  ENABLE_GAUSSIAN_AVATARS: boolean;
  ENABLE_EMOCA: boolean;
  ENABLE_DECA_DETAIL: boolean;
  ENABLE_GFPGAN: boolean;
  ENABLE_RESTYLE: boolean;
  ENABLE_AUDIO2FACE: boolean;
  ENABLE_VOCA: boolean;
  ENABLE_DREAMID: boolean;
  ENABLE_TEMPEH: boolean;
}

/** Default feature flags — ALL ENABLED for full pipeline */
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  // Production-approved (MIT/Apache licensed)
  ENABLE_SMIRK: true,
  ENABLE_INSIGHTFACE: true,
  ENABLE_GFPGAN: true,
  ENABLE_AUDIO2FACE: true,
  ENABLE_DECA_DETAIL: true,

  // Research components (MPI/CC-BY-NC — enabled for research use)
  ENABLE_MICA: true,
  ENABLE_EMOCA: true,
  ENABLE_INFERNO: true,
  ENABLE_SPARK: true,
  ENABLE_GAUSSIAN_AVATARS: true,

  // Server-side components
  ENABLE_RESTYLE: true,
  ENABLE_DREAMID: true,
  ENABLE_VOCA: true,
  ENABLE_TEMPEH: true,
};

/**
 * Get feature flags from environment variables.
 * Falls back to defaults for any missing flag.
 */
export function getFeatureFlags(): FeatureFlags {
  const env = typeof process !== 'undefined' ? process.env : {};
  const flags = { ...DEFAULT_FEATURE_FLAGS };

  for (const key of Object.keys(flags) as (keyof FeatureFlags)[]) {
    const envKey = `NEXT_PUBLIC_${key}`;
    if (env[envKey] !== undefined) {
      flags[key] = env[envKey] === 'true';
    }
  }

  return flags;
}

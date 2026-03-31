/**
 * Shared ML Types
 *
 * Type definitions shared between ml-browser and ml-server.
 * No model code, no runtime dependencies. Types only.
 */

// === FLAME Parameter Types ===

export interface FlameParams {
  /** Shape PCA coefficients (100 dims — identity) */
  shape: Float32Array;
  /** Expression PCA coefficients (50 dims — emotion) */
  expression: Float32Array;
  /** Pose parameters (6 dims — global_rot(3) + jaw(3)) */
  pose: Float32Array;
  /** Camera parameters (3 dims — scale, tx, ty) */
  camera: Float32Array;
  /** Lighting SH coefficients (27 dims — 9×3 RGB) */
  light: Float32Array;
}

/** Full 236-dim DECA output decomposed */
export interface DecaOutput {
  fullParams: Float32Array; // (236,)
  shape: Float32Array;      // (100,)
  texture: Float32Array;    // (50,)
  expression: Float32Array; // (50,)
  pose: Float32Array;       // (6,)
  camera: Float32Array;     // (3,)
  light: Float32Array;      // (27,)
}

// === Identity Types ===

export interface IdentityEmbedding {
  /** ArcFace 512-dim identity vector (L2-normalized) */
  embedding: Float32Array;
  /** Which model produced it */
  model: 'arcface_w600k_r50' | 'arcface_r100';
}

export interface MicaShape {
  /** 300-dim FLAME shape (identity-preserving, metric) */
  shape: Float32Array;
}

// === Reconstruction Metrics ===

export interface ReconstructionMetrics {
  shapeConsistency: number;
  arcfaceSimilarity: number;
  landmarkStability: number;
  expressionNeutrality: number;
  textureCoverage: number;
  viewCount: number;
  usableViewCount: number;
  perRegionConfidence: Record<string, number>;
}

// === Output Package Types ===

export interface IdentityPackage {
  shapeParams300: number[];
  flameParams236: number[];
  identityEmbedding512: number[];
  confidence: {
    overall: number;
    shape: number;
    expression: number;
    texture: number;
    detail: number;
  };
  viewCoverage: {
    frontal: boolean;
    left45: boolean;
    right45: boolean;
    left90: boolean;
    right90: boolean;
    totalViews: number;
  };
}

// === Browser Tier Classification ===

export type BrowserTier = 'A' | 'B' | 'C';

export interface BrowserCapabilities {
  tier: BrowserTier;
  hasWebGPU: boolean;
  deviceMemoryGB: number;
  availableModels: string[];
  totalModelSizeMB: number;
}

/**
 * Core types for the server-side identity reconstruction pipeline.
 */

/** All supported avatar capture methods for the method-aware pipeline. */
export type CaptureMethod =
  | 'quick_selfie'
  | 'standard_3view'
  | 'ultra_360'
  | 'video'
  | 'live_stream'
  | 'text_to_avatar';

export interface CaptureSession {
  id: string;
  userId: string;
  tier: 'QUICK' | 'STANDARD' | 'ULTRA' | 'SERVER';
  inputMode: 'SINGLE_PHOTO' | 'THREE_PHOTOS' | 'MULTI_FRAME' | 'VIDEO' | 'LIVE_STREAM' | 'TEXT_DESCRIPTION';
  /** Method-aware capture classification for the Mistral semantic QA layer. */
  captureMethod?: CaptureMethod;
  imageCount: number;
  status: 'UPLOADING' | 'ANALYZING' | 'READY' | 'EXPIRED';
  /** Browser-computed alignment metadata per image */
  alignmentData?: AlignmentMetadata[];
  /** Browser-computed landmarks per image */
  landmarkData?: LandmarkMetadata[];
  createdAt: string;
  expiresAt: string;
}

export interface AlignmentMetadata {
  frameIndex: number;
  bbox: [number, number, number, number]; // [x, y, w, h]
  headPose: { yaw: number; pitch: number; roll: number };
  quality: number; // 0-1
  sharpness: number; // 0-1
}

export interface LandmarkMetadata {
  frameIndex: number;
  landmarks468: number[][]; // MediaPipe 468 x [x, y, z]
  bfmParams62?: number[]; // 3DDFA_V2 output
  decaCoarse236?: number[]; // DECA MobileNetV2 browser preview
}

export interface ReconstructionJob {
  id: string;
  sessionId: string;
  userId: string;
  status: 'QUEUED' | 'PREPROCESSING' | 'RECONSTRUCTING' | 'REFINING' | 'PACKAGING' | 'COMPLETE' | 'FAILED';
  progress: number; // 0-100
  /** Pipeline steps completed */
  steps: ReconstructionStep[];
  /** Final identity result */
  result?: IdentityResult;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export interface ReconstructionStep {
  name: string;
  model: string;
  status: 'pending' | 'running' | 'complete' | 'failed' | 'skipped';
  durationMs?: number;
  outputSummary?: string;
}

export interface IdentityResult {
  /** MICA metric shape params (300 dims) */
  shapeParams300: number[];
  /** DECA full params (236 dims) - averaged across views */
  flameParams236: number[];
  /** Per-view DECA params for confidence analysis */
  perViewParams?: number[][];
  /** Detail decoder output: displacement map URL */
  displacementMapUrl?: string;
  /** Projected albedo texture URL */
  albedoTextureUrl?: string;
  /** Normal map URL */
  normalMapUrl?: string;
  /** Identity embedding (ArcFace 512-dim) */
  identityEmbedding512: number[];
  /** Per-region confidence scores */
  confidence: {
    overall: number;
    shape: number;
    expression: number;
    texture: number;
    detail: number;
  };
  /** View coverage analysis */
  viewCoverage: {
    frontal: boolean;
    left45: boolean;
    right45: boolean;
    left90: boolean;
    right90: boolean;
    totalViews: number;
  };
}

export interface MetaHumanPackage {
  id: string;
  jobId: string;
  userId: string;
  status: 'ASSEMBLING' | 'READY' | 'UPLOADED' | 'FAILED';
  /** R2 URL for the assembled package */
  packageUrl?: string;
  /** Package contents manifest */
  contents: {
    meshObj: string;
    albedoPng: string;
    normalPng: string;
    displacementExr?: string;
    identityJson: string;
    metadataJson: string;
  };
  createdAt: string;
}

/**
 * Server reconstruction pipeline configuration.
 * Defines which models run and in what order.
 */
export interface PipelineConfig {
  /** Required models (always run) */
  coreModels: ('mica' | 'deca_res50' | 'deca_detail')[];
  /** Optional preprocessing */
  preprocessing: {
    gfpgan: boolean;
    esrgan: boolean;
    restyle: boolean;
  };
  /** Optional refinement */
  refinement: {
    emoca: boolean;
    smirk: boolean;
    spectre: boolean;
  };
  /** Output configuration */
  output: {
    textureResolution: 512 | 1024 | 2048;
    includeDisplacement: boolean;
    includeNormalMap: boolean;
  };
}

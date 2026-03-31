/**
 * Video-to-Mesh Pipeline
 *
 * Takes video frames + tracking data and produces a single high-quality mesh.
 *
 * Steps:
 * 1. Run per-frame DECA/SMIRK encoding
 * 2. Temporal fusion (average shape, select best expression)
 * 3. Multi-view texture projection (best frames -> UV map)
 * 4. Quality assessment via Mistral
 * 5. Package assembly
 *
 * Pipeline: ingestVideo() -> selectKeyFrames() -> reconstructFromVideo() -> avatar
 */

import type { ExtractedFrame } from '../video/ingest.js';
import { selectKeyFrames, type FrameSelectionResult } from '../video/frame-selector.js';
import {
  computeArcFaceEmbedding,
  computeMicaShape,
  computeDecaCoarse,
} from '../inference/onnx-server.js';
import { fuseIdentity, type FusionImage, type FusionResult } from './identity-fusion.js';
import { generateDefaultTexture, type TextureProjectionResult } from './texture-projection.js';
import {
  executeAssessVideoQuality,
  executeCheckTemporalConsistency,
  type VideoQualityAssessment,
  type TemporalConsistencyResult,
} from '../mistral/tools/video-quality.js';

// ============================================================
// Types
// ============================================================

export interface VideoFrame {
  /** Frame index (0-based) */
  index: number;
  /** Timestamp in seconds */
  timestampSeconds: number;
  /** JPEG buffer of the extracted frame */
  jpegBuffer: Buffer;
  /** Frame width */
  width: number;
  /** Frame height */
  height: number;
}

export interface VideoReconstructionConfig {
  /** Target number of key frames to select (default: 12) */
  targetFrames?: number;
  /** Minimum key frames required (default: 4) */
  minFrames?: number;
  /** Maximum key frames to use (default: 24) */
  maxFrames?: number;
  /** Minimum sharpness threshold for frame selection (default: 10) */
  minSharpness?: number;
  /** Whether to run Mistral QA assessment (default: true) */
  enableMistralQA?: boolean;
  /** Texture resolution (default: 1024) */
  textureResolution?: 512 | 1024 | 2048;
  /** Progress callback */
  onProgress?: (stage: string, progress: number) => void;
}

export interface VideoReconstructionResult {
  /** Fused FLAME mesh vertices (5023 * 3 floats) */
  meshVertices: Float32Array;
  /** FLAME mesh face indices (9976 * 3 uint16s) */
  meshFaces: Uint16Array;
  /** FLAME mesh UV coordinates (5023 * 2 floats) */
  meshUVs: Float32Array;
  /** Fused MICA shape parameters (300 dims) */
  fusedShape300: Float32Array;
  /** Fused DECA parameters (236 dims) */
  fusedParams236: Float32Array;
  /** Fused ArcFace identity embedding (512 dims) */
  identityEmbedding: Float32Array;
  /** Detail displacement map (256x256), if available */
  displacementMap?: Float32Array;
  /** Projected albedo texture (1024x1024 RGBA) */
  albedoTexture: Uint8Array;
  /** Texture coverage (0-1) */
  textureCoverage: number;
  /** Overall confidence score (0-1) */
  confidence: number;
  /** Frame selection results */
  frameSelection: FrameSelectionResult;
  /** Video quality assessment from Mistral QA */
  videoQuality?: VideoQualityAssessment;
  /** Temporal consistency assessment from Mistral QA */
  temporalConsistency?: TemporalConsistencyResult;
  /** Per-frame tracking data for diagnostics */
  perFrameTracking: PerFrameTrackingData[];
  /** Timing breakdown */
  timing: VideoReconstructionTiming;
}

export interface PerFrameTrackingData {
  frameIndex: number;
  timestampSeconds: number;
  decaParams: Float32Array;
  arcfaceEmbedding: Float32Array;
  micaShape: Float32Array;
  estimatedYaw: number;
  sharpness: number;
  score: number;
}

export interface VideoReconstructionTiming {
  frameSelectionMs: number;
  perFrameInferenceMs: number;
  temporalFusionMs: number;
  textureProjectionMs: number;
  qualityAssessmentMs: number;
  totalMs: number;
}

// ============================================================
// Main Pipeline
// ============================================================

/**
 * Reconstruct a 3D face mesh from video frames.
 *
 * Takes extracted video frames (from ingestVideo()) and produces a single
 * high-quality FLAME mesh with texture, identity embedding, and confidence scores.
 *
 * @param frames - Extracted frames from video/ingest.ts
 * @param config - Pipeline configuration
 * @returns Complete reconstruction result with mesh, texture, and diagnostics
 */
export async function reconstructFromVideo(
  frames: VideoFrame[],
  config: VideoReconstructionConfig = {},
): Promise<VideoReconstructionResult> {
  const totalStart = Date.now();
  const progress = config.onProgress ?? (() => {});
  const timing: VideoReconstructionTiming = {
    frameSelectionMs: 0,
    perFrameInferenceMs: 0,
    temporalFusionMs: 0,
    textureProjectionMs: 0,
    qualityAssessmentMs: 0,
    totalMs: 0,
  };

  // ─── Step 1: Key Frame Selection ──────────────────────────────
  progress('frame_selection', 5);
  const selectionStart = Date.now();

  // Convert VideoFrame[] to ExtractedFrame[] for the frame selector
  const extractedFrames: ExtractedFrame[] = frames.map((f) => ({
    index: f.index,
    timestampSeconds: f.timestampSeconds,
    jpegBuffer: f.jpegBuffer,
    width: f.width,
    height: f.height,
  }));

  const frameSelection = await selectKeyFrames(extractedFrames, {
    targetCount: config.targetFrames ?? 12,
    minCount: config.minFrames ?? 4,
    maxCount: config.maxFrames ?? 24,
    minSharpness: config.minSharpness ?? 10,
    minYawBins: 3,
  });

  timing.frameSelectionMs = Date.now() - selectionStart;
  progress('frame_selection', 15);

  console.log(
    `[VIDEO-RECON] Selected ${frameSelection.frames.length} key frames ` +
    `(${frameSelection.yawBinsCovered} yaw bins, ${frameSelection.rejected} rejected)`,
  );

  // ─── Step 2: Per-Frame DECA/MICA Encoding ─────────────────────
  progress('per_frame_inference', 20);
  const inferenceStart = Date.now();
  const perFrameTracking: PerFrameTrackingData[] = [];

  for (let i = 0; i < frameSelection.frames.length; i++) {
    const scoredFrame = frameSelection.frames[i];

    // ArcFace embedding
    const arcResult = await computeArcFaceEmbedding(scoredFrame.crop112);

    // MICA shape from ArcFace
    const micaResult = await computeMicaShape(arcResult.embedding);

    // DECA coarse params
    const decaResult = await computeDecaCoarse(scoredFrame.crop224);

    perFrameTracking.push({
      frameIndex: scoredFrame.index,
      timestampSeconds: scoredFrame.timestampSeconds,
      decaParams: decaResult.params,
      arcfaceEmbedding: arcResult.embedding,
      micaShape: micaResult.shape,
      estimatedYaw: scoredFrame.estimatedYaw,
      sharpness: scoredFrame.sharpness,
      score: scoredFrame.score,
    });

    progress('per_frame_inference', 20 + Math.round((i / frameSelection.frames.length) * 30));
  }

  timing.perFrameInferenceMs = Date.now() - inferenceStart;
  progress('temporal_fusion', 55);

  // ─── Step 3: Temporal Fusion ──────────────────────────────────
  const fusionStart = Date.now();

  // Build FusionImage array from scored frames for fuseIdentity()
  const fusionImages: FusionImage[] = frameSelection.frames.map((sf) => ({
    frameIndex: sf.index,
    crop112: sf.crop112,
    crop224: sf.crop224,
    headPose: { yaw: sf.estimatedYaw, pitch: 0, roll: 0 },
    quality: sf.score,
    sharpness: Math.min(sf.sharpness / 100, 1),
  }));

  // Use the existing fuseIdentity pipeline for multi-view fusion
  const fusionResult: FusionResult = await fuseIdentity({ images: fusionImages });

  timing.temporalFusionMs = Date.now() - fusionStart;
  progress('texture_projection', 70);

  // ─── Step 4: Texture Projection from Best Frontal Frame ───────
  const textureStart = Date.now();
  let textureResult: TextureProjectionResult;

  // Find the best frontal scored frame
  const bestFrontalFrame = frameSelection.frames.reduce((best, f) =>
    Math.abs(f.estimatedYaw) < Math.abs(best.estimatedYaw) ? f : best,
  );

  // Attempt to project texture from the best frontal frame's source JPEG
  // For production: decode JPEG to RGBA, project onto mesh UV
  // For now: use default texture (JPEG-to-RGBA decoding requires sharp/canvas)
  try {
    // Default camera params (DECA orthographic convention)
    const bestFrameTracking = perFrameTracking.find(
      (t) => t.frameIndex === bestFrontalFrame.index,
    );
    const decaParams = bestFrameTracking?.decaParams;
    const scale = decaParams ? decaParams[206] : 1.0;
    const txParam = decaParams ? decaParams[207] : 0.0;
    const tyParam = decaParams ? decaParams[208] : 0.0;

    // For now, generate default texture.
    // Full texture projection requires JPEG -> RGBA decoding (sharp/canvas).
    // When available, swap to:
    //   projectTexture({ faceImageRGBA, faceImageWidth, faceImageHeight,
    //     vertices: fusionResult.meshVertices, faces: fusionResult.meshFaces,
    //     uvs: fusionResult.meshUVs, cameraParams: { scale, tx, ty },
    //     headPose: { yaw: bestFrontalFrame.estimatedYaw, pitch: 0, roll: 0 } })
    textureResult = generateDefaultTexture();
    console.log(
      `[VIDEO-RECON] Texture: default skin fallback (full projection requires JPEG decoder)`,
    );
  } catch {
    textureResult = generateDefaultTexture();
  }

  timing.textureProjectionMs = Date.now() - textureStart;
  progress('quality_assessment', 80);

  // ─── Step 5: Mistral QA Assessment ────────────────────────────
  const qaStart = Date.now();
  let videoQuality: VideoQualityAssessment | undefined;
  let temporalConsistency: TemporalConsistencyResult | undefined;

  if (config.enableMistralQA !== false) {
    // Compute pose variety counts
    const poseVariety = { frontal: 0, left: 0, right: 0, up: 0, down: 0 };
    for (const ft of perFrameTracking) {
      const yaw = ft.estimatedYaw;
      if (Math.abs(yaw) < 15) poseVariety.frontal++;
      else if (yaw < -15) poseVariety.left++;
      else if (yaw > 15) poseVariety.right++;
    }

    // Compute mean pairwise ArcFace similarity
    let identitySim = 1.0;
    const embeddings = perFrameTracking.map((t) => t.arcfaceEmbedding);
    if (embeddings.length >= 2) {
      let total = 0;
      let count = 0;
      for (let i = 0; i < embeddings.length; i++) {
        for (let j = i + 1; j < embeddings.length; j++) {
          total += cosineSimilarity(embeddings[i], embeddings[j]);
          count++;
        }
      }
      identitySim = total / Math.max(count, 1);
    }

    // Compute average sharpness (normalized)
    const avgSharpness = perFrameTracking.reduce((s, f) => s + f.sharpness, 0) /
      Math.max(perFrameTracking.length, 1);

    videoQuality = executeAssessVideoQuality({
      frameCount: frameSelection.frames.length,
      faceDetectionRate: ((frameSelection.totalAnalyzed - frameSelection.rejected) / Math.max(frameSelection.totalAnalyzed, 1)) * 100,
      poseVariety,
      averageSharpness: Math.min(avgSharpness / 100, 1),
      lightingConsistency: computeFrameBrightnessStdDev(frameSelection.frames.map((f) => f.crop224)),
      identityConsistency: identitySim,
    });

    // Compute temporal consistency metrics from per-frame DECA params
    const shapeParams = perFrameTracking.map((t) => t.decaParams.slice(0, 100));
    const shapeStdDev = computeParamStdDev(shapeParams);

    const exprParams = perFrameTracking.map((t) => t.decaParams.slice(150, 200));
    const exprRange = computeParamRange(exprParams);

    // Count tracking dropouts (frames rejected during selection)
    const trackingDropouts = frameSelection.rejected;

    // Jitter: mean frame-to-frame L2 distance of shape params
    let jitterScore = 0;
    if (shapeParams.length >= 2) {
      for (let i = 1; i < shapeParams.length; i++) {
        let dist = 0;
        for (let d = 0; d < shapeParams[i].length; d++) {
          dist += (shapeParams[i][d] - shapeParams[i - 1][d]) ** 2;
        }
        jitterScore += Math.sqrt(dist);
      }
      jitterScore /= shapeParams.length - 1;
    }

    temporalConsistency = executeCheckTemporalConsistency({
      shapeStdDev,
      expressionRange: exprRange,
      trackingDropouts,
      jitterScore,
    });

    console.log(
      `[VIDEO-RECON] QA: quality=${videoQuality.quality}, ` +
      `temporal_stable=${temporalConsistency.stable} ` +
      `(${videoQuality.issues.length} issues, ${temporalConsistency.issues.length} temporal issues)`,
    );
  }

  timing.qualityAssessmentMs = Date.now() - qaStart;
  timing.totalMs = Date.now() - totalStart;
  progress('complete', 100);

  // ─── Compute confidence score ─────────────────────────────────
  let confidence = fusionResult.consistencyScore;
  if (videoQuality) {
    const qualityScores: Record<string, number> = {
      excellent: 1.0,
      good: 0.8,
      fair: 0.5,
      poor: 0.2,
    };
    confidence = confidence * 0.6 + (qualityScores[videoQuality.quality] ?? 0.5) * 0.2;
    if (temporalConsistency) {
      confidence += temporalConsistency.overallScore * 0.2;
    }
  }

  console.log(
    `[VIDEO-RECON] Complete in ${timing.totalMs}ms ` +
    `(${frameSelection.frames.length} frames, confidence=${confidence.toFixed(3)})`,
  );

  return {
    meshVertices: fusionResult.meshVertices,
    meshFaces: fusionResult.meshFaces,
    meshUVs: fusionResult.meshUVs,
    fusedShape300: fusionResult.fusedShape300,
    fusedParams236: fusionResult.fusedParams236,
    identityEmbedding: fusionResult.identityEmbedding,
    displacementMap: fusionResult.displacementMap,
    albedoTexture: textureResult.albedoRGBA,
    textureCoverage: textureResult.coverage,
    confidence,
    frameSelection,
    videoQuality,
    temporalConsistency,
    perFrameTracking,
    timing,
  };
}

// ============================================================
// Helpers
// ============================================================

/** Cosine similarity between two Float32 vectors. */
function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB) + 1e-8);
}

/** Compute mean per-dimension standard deviation across parameter arrays. */
function computeParamStdDev(params: Float32Array[]): number {
  if (params.length < 2) return 0;
  const dim = params[0].length;
  let totalVariance = 0;

  for (let d = 0; d < dim; d++) {
    const values = params.map((p) => p[d]);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
    totalVariance += variance;
  }

  return Math.sqrt(totalVariance / dim);
}

/**
 * Compute per-frame mean brightness standard deviation from CHW crop tensors.
 *
 * Each crop is a Float32Array in CHW layout (3 x H x W), values in [0, 1].
 * Brightness per frame = mean of (0.299*R + 0.587*G + 0.114*B) across pixels.
 * Returns the population standard deviation of per-frame brightness values,
 * scaled to 0-100 range to match the VideoQualityAssessment thresholds.
 */
function computeFrameBrightnessStdDev(crops: Float32Array[]): number {
  if (crops.length < 2) return 0;

  const perFrameBrightness: number[] = [];
  for (const crop of crops) {
    // CHW: channel 0 = R, channel 1 = G, channel 2 = B
    // Each channel has H*W pixels
    const channelSize = crop.length / 3;
    let totalLuma = 0;
    for (let px = 0; px < channelSize; px++) {
      const r = crop[px];                     // R channel
      const g = crop[channelSize + px];       // G channel
      const b = crop[2 * channelSize + px];   // B channel
      totalLuma += 0.299 * r + 0.587 * g + 0.114 * b;
    }
    perFrameBrightness.push(totalLuma / channelSize);
  }

  // Population standard deviation
  const mean = perFrameBrightness.reduce((a, b) => a + b, 0) / perFrameBrightness.length;
  const variance =
    perFrameBrightness.reduce((sum, v) => sum + (v - mean) ** 2, 0) / perFrameBrightness.length;

  // Scale to 0-100: crop values are in [0,1], so stddev is at most ~0.5.
  // Multiply by 200 so that stddev=0.25 (very inconsistent) maps to ~50.
  return Math.sqrt(variance) * 200;
}

/** Compute mean per-dimension range across parameter arrays. */
function computeParamRange(params: Float32Array[]): number {
  if (params.length < 2) return 0;
  const dim = params[0].length;
  let totalRange = 0;

  for (let d = 0; d < dim; d++) {
    const values = params.map((p) => p[d]);
    totalRange += Math.max(...values) - Math.min(...values);
  }

  return totalRange / dim;
}

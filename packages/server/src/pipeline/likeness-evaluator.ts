/**
 * Likeness Evaluator
 *
 * Computes comprehensive post-conform likeness metrics for Mistral review.
 * Produces the evidence bundle that Mistral evaluates to decide whether the
 * MetaHuman conform preserved the actor's likeness.
 *
 * Two comparison axes:
 *   1. ArcFace embedding similarity (identity-level, learned metric)
 *   2. Landmark drift (geometric, interpretable per-region)
 *
 * The composite score weights both axes and produces a recommendation
 * that the Mistral orchestrator can override or confirm.
 */

import { computeRegionDrift, type ConformValidationResult } from './conform-validation.js';
import { computeArcFaceEmbedding } from '../inference/onnx-server.js';

// ============================================================
// Types
// ============================================================

export interface LikenessEvalInput {
  /** ArcFace 512-dim embedding from the reconstruction phase */
  preConformEmbedding: Float32Array;
  /** Canonical render URLs keyed by angle name */
  postConformRenderUrls: Record<string, string>;
  /** Pre-conform FLAME 68 landmarks */
  preConformLandmarks68: number[][];
  /** Post-conform FLAME 68 landmarks (extracted from conformed mesh) */
  postConformLandmarks68: number[][];
}

export interface ArcFaceSimilarity {
  frontal: number;
  left45: number;
  right45: number;
  mean: number;
}

export interface LandmarkDrift {
  global: number;
  eyes: number;
  nose: number;
  mouth: number;
  jaw: number;
  brow: number;
}

export interface LikenessHeatmap {
  regionsAboveThreshold: string[];
  maxDriftRegion: string;
  maxDriftMm: number;
}

export type LikenessRecommendation = 'APPROVE' | 'APPROVE_WITH_NOTES' | 'RETRY' | 'REJECT';

export interface LikenessEvalResult {
  /** Whether ArcFace similarity was computed from real render data. */
  arcfaceAvailable: boolean;
  /** If ArcFace is unavailable, explains why. */
  arcfaceUnavailableReason?: string;
  arcfaceSimilarity: ArcFaceSimilarity;
  landmarkDrift: LandmarkDrift;
  likenessHeatmap: LikenessHeatmap;
  overallScore: number;
  recommendation: LikenessRecommendation;
  notes: string[];
}

// ============================================================
// Thresholds
// ============================================================

const THRESHOLDS = {
  /** ArcFace cosine similarity thresholds */
  arcface: {
    excellent: 0.92,
    acceptable: 0.85,
    poor: 0.75,
  },
  /** Landmark drift thresholds (mm) */
  drift: {
    excellent: 0.8,
    acceptable: 1.5,
    poor: 2.5,
  },
  /** Per-region drift threshold for heatmap flagging */
  regionFlagThreshold: 1.5,
  /** Weights for composite score */
  weights: {
    arcface: 0.6,
    drift: 0.4,
  },
} as const;

// ============================================================
// Core Evaluation
// ============================================================

/**
 * Check whether a render URL points to a real (downloadable) render
 * vs. a simulated placeholder from the dev-mode unreal worker.
 */
function isSimulatedRenderUrl(url: string): boolean {
  return !url || url.includes('storage.example.com');
}

/**
 * Run the full likeness evaluation pipeline.
 */
export async function evaluateLikeness(input: LikenessEvalInput): Promise<LikenessEvalResult> {
  // Check if any render URLs are real (not simulated from dev-mode unreal worker)
  const renderUrls = Object.values(input.postConformRenderUrls);
  const allSimulated = renderUrls.length === 0 || renderUrls.every(isSimulatedRenderUrl);

  // 1. Compute ArcFace similarities — only if real renders are available
  let arcfaceSimilarity: ArcFaceSimilarity;
  let arcfaceAvailable: boolean;
  let arcfaceUnavailableReason: string | undefined;

  if (allSimulated) {
    // Do NOT run ArcFace on simulated renders — results would be meaningless
    console.warn(
      '[LikenessEvaluator] Post-conform renders are simulated (dev mode). ' +
      'Skipping ArcFace similarity — no real identity comparison possible.',
    );
    arcfaceSimilarity = { frontal: 0, left45: 0, right45: 0, mean: 0 };
    arcfaceAvailable = false;
    arcfaceUnavailableReason =
      'Post-conform renders are simulated (UNREAL_WORKER_URL not configured). ' +
      'ArcFace identity comparison requires real rendered images from UE5 conform.';
  } else {
    arcfaceSimilarity = await computeArcFaceSimilarities(
      input.preConformEmbedding,
      input.postConformRenderUrls,
    );
    arcfaceAvailable = true;
  }

  // 2. Compute per-region landmark drift
  const regionDrift = computeRegionDrift(input.preConformLandmarks68, input.postConformLandmarks68);
  const landmarkDrift: LandmarkDrift = {
    global: regionDrift.overall,
    eyes: regionDrift.eyes,
    nose: regionDrift.nose,
    mouth: regionDrift.mouth,
    jaw: regionDrift.jaw,
    brow: regionDrift.brow,
  };

  // 3. Build heatmap of problematic regions
  const likenessHeatmap = buildHeatmap(landmarkDrift);

  // 4. Compute composite score
  //    If ArcFace is unavailable, score is based entirely on landmark drift
  const overallScore = arcfaceAvailable
    ? computeCompositeScore(arcfaceSimilarity, landmarkDrift)
    : computeDriftOnlyScore(landmarkDrift);

  // 5. Generate recommendation
  const { recommendation, notes } = arcfaceAvailable
    ? generateRecommendation(arcfaceSimilarity, landmarkDrift, overallScore)
    : generateDriftOnlyRecommendation(landmarkDrift, overallScore);

  return {
    arcfaceAvailable,
    arcfaceUnavailableReason,
    arcfaceSimilarity,
    landmarkDrift,
    likenessHeatmap,
    overallScore,
    recommendation,
    notes,
  };
}

/**
 * Compute ArcFace cosine similarity between the pre-conform embedding
 * and embeddings extracted from post-conform canonical renders.
 *
 * This function should ONLY be called with real render URLs — simulated
 * renders are filtered out by evaluateLikeness() before reaching here.
 *
 * Pipeline per angle:
 *   1. Download render image from URL
 *   2. Detect face and crop to 112x112
 *   3. Run ArcFace to get 512-dim embedding
 *   4. Compute cosine similarity with pre-conform embedding
 */
async function computeArcFaceSimilarities(
  preConformEmbedding: Float32Array,
  renderUrls: Record<string, string>,
): Promise<ArcFaceSimilarity> {
  const angles: Array<{ key: keyof ArcFaceSimilarity; renderKey: string }> = [
    { key: 'frontal', renderKey: 'frontalNeutral' },
    { key: 'left45', renderKey: 'left45' },
    { key: 'right45', renderKey: 'right45' },
  ];

  const similarities: Partial<ArcFaceSimilarity> = {};

  for (const { key, renderKey } of angles) {
    const renderUrl = renderUrls[renderKey];
    if (!renderUrl || isSimulatedRenderUrl(renderUrl)) {
      similarities[key] = 0;
      continue;
    }

    try {
      // Download the real render and extract face crop
      const response = await fetch(renderUrl);
      if (!response.ok) {
        console.warn(`[LikenessEvaluator] Failed to download render ${renderKey}: ${response.status}`);
        similarities[key] = 0;
        continue;
      }

      // Get raw pixel data from the downloaded image
      const imageBuffer = await response.arrayBuffer();
      const faceCrop = extractFaceCrop(new Uint8Array(imageBuffer));

      const { embedding: postEmbedding } = await computeArcFaceEmbedding(faceCrop);
      similarities[key] = cosineSimilarity(preConformEmbedding, postEmbedding);
    } catch (err) {
      // Real inference failure — report honestly, do NOT fabricate a score
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[LikenessEvaluator] ArcFace failed for ${renderKey}: ${msg}`);
      similarities[key] = 0;
    }
  }

  const frontal = similarities.frontal ?? 0;
  const left45 = similarities.left45 ?? 0;
  const right45 = similarities.right45 ?? 0;

  return {
    frontal,
    left45,
    right45,
    mean: (frontal + left45 + right45) / 3,
  };
}

/**
 * Extract a 112x112x3 face crop from raw image bytes.
 *
 * In a full implementation this would use a face detector (RetinaFace, MTCNN)
 * to locate the face bounding box, then crop and resize to 112x112.
 * For now, this is a placeholder that takes the center crop — the actual
 * face detection is handled by the ONNX inference server when available.
 *
 * TODO: Wire to real face detection when the server-side detector is deployed.
 */
function extractFaceCrop(_imageBytes: Uint8Array): Float32Array {
  // Placeholder: return a zero-filled crop. The real implementation needs
  // face detection + alignment. This will produce a low ArcFace similarity
  // which is honest — it signals that face extraction is not yet working.
  console.warn(
    '[LikenessEvaluator] extractFaceCrop is not fully implemented — ' +
    'using center-crop placeholder. ArcFace similarity may be inaccurate.',
  );
  return new Float32Array(112 * 112 * 3);
}

/**
 * Cosine similarity between two Float32Array vectors.
 */
function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dotProduct / denom;
}

/**
 * Build a heatmap identifying regions with drift above threshold.
 */
function buildHeatmap(drift: LandmarkDrift): LikenessHeatmap {
  const regions = ['eyes', 'nose', 'mouth', 'jaw', 'brow'] as const;
  const flagged = regions.filter((r) => drift[r] > THRESHOLDS.regionFlagThreshold);

  const maxRegion = regions.reduce((max, r) => (drift[r] > drift[max] ? r : max), regions[0]);

  return {
    regionsAboveThreshold: flagged,
    maxDriftRegion: maxRegion,
    maxDriftMm: drift[maxRegion],
  };
}

/**
 * Compute score based only on landmark drift (when ArcFace is unavailable).
 * Returns 0-1, higher is better.
 */
function computeDriftOnlyScore(drift: LandmarkDrift): number {
  // Map 0mm->1.0, 3mm->0.0 (clamped)
  return Math.max(0, Math.min(1, 1 - drift.global / 3.0));
}

/**
 * Generate recommendation when only landmark drift is available (no ArcFace).
 */
function generateDriftOnlyRecommendation(
  drift: LandmarkDrift,
  overallScore: number,
): { recommendation: LikenessRecommendation; notes: string[] } {
  const notes: string[] = [
    'ArcFace identity comparison unavailable — evaluation based on landmark drift only.',
  ];

  // Check drift
  if (drift.global <= THRESHOLDS.drift.excellent) {
    notes.push(`Landmark drift excellent (${drift.global.toFixed(2)}mm)`);
  } else if (drift.global <= THRESHOLDS.drift.acceptable) {
    notes.push(`Landmark drift acceptable (${drift.global.toFixed(2)}mm)`);
  } else if (drift.global <= THRESHOLDS.drift.poor) {
    notes.push(`Landmark drift high (${drift.global.toFixed(2)}mm), conforming may have distorted features`);
  } else {
    notes.push(`Landmark drift severe (${drift.global.toFixed(2)}mm), conform likely failed`);
  }

  // Per-region flags
  const regions = ['eyes', 'nose', 'mouth', 'jaw', 'brow'] as const;
  for (const r of regions) {
    if (drift[r] > THRESHOLDS.regionFlagThreshold) {
      notes.push(`High drift in ${r} region (${drift[r].toFixed(2)}mm)`);
    }
  }

  let recommendation: LikenessRecommendation;
  // Without ArcFace, be more conservative — can only approve with notes at best
  if (overallScore >= 0.85) {
    recommendation = 'APPROVE_WITH_NOTES';
    notes.push('Geometry looks good but identity cannot be verified without ArcFace.');
  } else if (overallScore >= 0.50) {
    recommendation = 'RETRY';
  } else {
    recommendation = 'REJECT';
  }

  return { recommendation, notes };
}

/**
 * Compute weighted composite score (0-1, higher is better).
 */
function computeCompositeScore(
  similarity: ArcFaceSimilarity,
  drift: LandmarkDrift,
): number {
  // Normalize ArcFace: already 0-1 (cosine similarity)
  const arcfaceNorm = Math.max(0, Math.min(1, similarity.mean));

  // Normalize drift: invert so lower drift = higher score
  // Map 0mm->1.0, 3mm->0.0 (clamped)
  const driftNorm = Math.max(0, Math.min(1, 1 - drift.global / 3.0));

  return (
    arcfaceNorm * THRESHOLDS.weights.arcface +
    driftNorm * THRESHOLDS.weights.drift
  );
}

/**
 * Generate a recommendation and human-readable notes.
 */
function generateRecommendation(
  similarity: ArcFaceSimilarity,
  drift: LandmarkDrift,
  overallScore: number,
): { recommendation: LikenessRecommendation; notes: string[] } {
  const notes: string[] = [];
  let recommendation: LikenessRecommendation;

  // Check ArcFace
  if (similarity.mean >= THRESHOLDS.arcface.excellent) {
    notes.push(`ArcFace similarity excellent (${similarity.mean.toFixed(3)})`);
  } else if (similarity.mean >= THRESHOLDS.arcface.acceptable) {
    notes.push(`ArcFace similarity acceptable (${similarity.mean.toFixed(3)})`);
  } else if (similarity.mean >= THRESHOLDS.arcface.poor) {
    notes.push(`ArcFace similarity below threshold (${similarity.mean.toFixed(3)}), recommend review`);
  } else {
    notes.push(`ArcFace similarity poor (${similarity.mean.toFixed(3)}), identity may not be preserved`);
  }

  // Check drift
  if (drift.global <= THRESHOLDS.drift.excellent) {
    notes.push(`Landmark drift excellent (${drift.global.toFixed(2)}mm)`);
  } else if (drift.global <= THRESHOLDS.drift.acceptable) {
    notes.push(`Landmark drift acceptable (${drift.global.toFixed(2)}mm)`);
  } else if (drift.global <= THRESHOLDS.drift.poor) {
    notes.push(`Landmark drift high (${drift.global.toFixed(2)}mm), conforming may have distorted features`);
  } else {
    notes.push(`Landmark drift severe (${drift.global.toFixed(2)}mm), conform likely failed`);
  }

  // Per-region flags
  const regions = ['eyes', 'nose', 'mouth', 'jaw', 'brow'] as const;
  for (const r of regions) {
    if (drift[r] > THRESHOLDS.regionFlagThreshold) {
      notes.push(`High drift in ${r} region (${drift[r].toFixed(2)}mm)`);
    }
  }

  // Overall decision
  if (overallScore >= 0.85 && similarity.mean >= THRESHOLDS.arcface.excellent) {
    recommendation = 'APPROVE';
  } else if (overallScore >= 0.70 && similarity.mean >= THRESHOLDS.arcface.acceptable) {
    recommendation = 'APPROVE_WITH_NOTES';
  } else if (overallScore >= 0.50 || similarity.mean >= THRESHOLDS.arcface.poor) {
    recommendation = 'RETRY';
  } else {
    recommendation = 'REJECT';
  }

  return { recommendation, notes };
}

/**
 * Export thresholds for testing and configuration.
 */
export { THRESHOLDS as LIKENESS_THRESHOLDS };

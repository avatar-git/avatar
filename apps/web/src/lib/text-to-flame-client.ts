/**
 * Text-to-FLAME Client — Browser-side bridge from semantic priors to FLAME mesh.
 *
 * Flow:
 *   1. User types description → POST /api/text-to-avatar → semantic priors JSON
 *   2. This module receives the priors
 *   3. Maps to FLAME PCA biases using a client-side copy of `mapPriorsToFLAMEBias()`
 *   4. Creates FLAMEParams (shape = mean + bias, expression = neutral, pose = neutral)
 *   5. Returns params ready for the FLAME forward pass in the mesh worker
 *
 * Conservative by design: tau_m=0.15 means text-to-avatar gets the tightest
 * clamps through method-aware stabilization.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface TextToAvatarPriors {
  capture_method: "text_to_avatar";
  semantic_face_class: string;
  identity_specificity: number;
  symmetry_bias: number;
  stabilization_strength: number;
  region_emphasis: Record<string, number>;
  semantic_shape_hints?: Record<string, { direction: string; magnitude: number }>;
  style_hints?: Record<string, string>;
  recommended_policy: Record<string, boolean>;
  notes?: string;
}

export interface TextToFLAMEResult {
  /** FLAME shape parameters (100 dims) with conservative biases applied. */
  shape: Float32Array;
  /** Neutral expression (50 dims, all zeros). */
  expression: Float32Array;
  /** Neutral pose (6 dims, all zeros). */
  pose: Float32Array;
  /** Recommended skin tone RGB [0-255]. */
  skinToneRGB: [number, number, number];
  /** Metadata about the generation. */
  meta: {
    faceClass: string;
    identitySpecificity: number;
    confidencePerDim: Float32Array;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// PCA Dimension Mapping (same as server-side, kept in sync)
// ─────────────────────────────────────────────────────────────────────────────

const REGION_TO_PCA: Record<string, number[]> = {
  jaw:      [20, 21, 22, 23],
  cheeks:   [30, 31],
  forehead: [40, 41, 42],
  nose:     [10, 11, 12, 13],
  eyes:     [50, 51, 52],
  lips:     [60, 61, 62],
  brow:     [32, 33],
  chin:     [21, 22],
};

const FACE_CLASS_BIAS: Record<string, Record<number, number>> = {
  oval:        { 0: 0.0, 1: 0.2, 4: -0.1 },
  round:       { 0: 0.3, 1: -0.2, 31: 0.4 },
  square:      { 0: 0.3, 20: 0.5, 23: 0.3 },
  heart:       { 3: 0.3, 4: -0.3, 30: 0.2 },
  oblong:      { 1: 0.5, 0: -0.2 },
  diamond:     { 30: 0.4, 0: -0.1, 4: -0.3 },
  triangular:  { 20: 0.4, 3: -0.2 },
};

const DIRECTION_SIGN: Record<string, number> = {
  wider: 1, narrower: -1, taller: 1, shorter: -1,
  rounder: 0.5, angular: -0.5, neutral: 0,
};

// ─────────────────────────────────────────────────────────────────────────────
// API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch semantic priors from the Mistral API route.
 */
export async function fetchTextToAvatarPriors(
  description: string,
  style?: string,
  refinementOf?: TextToAvatarPriors,
): Promise<TextToAvatarPriors> {
  const res = await fetch("/api/text-to-avatar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description, style, refinementOf }),
  });

  if (!res.ok) {
    throw new Error(`text-to-avatar API returned ${res.status}`);
  }

  return res.json();
}

/**
 * Convert semantic priors to FLAME parameters for the forward pass.
 * All biases are conservative — clamped to [-1.5, 1.5] before stabilization.
 */
export function priorsToFLAMEParams(priors: TextToAvatarPriors): TextToFLAMEResult {
  const shape = new Float32Array(100);
  const confidencePerDim = new Float32Array(100);

  // 1. Face class coarse bias
  const classBias = FACE_CLASS_BIAS[priors.semantic_face_class] ?? {};
  for (const [dimStr, value] of Object.entries(classBias)) {
    const dim = Number(dimStr);
    if (dim >= 0 && dim < 100) {
      shape[dim] += value * 0.6;
      confidencePerDim[dim] = Math.max(confidencePerDim[dim], 0.3);
    }
  }

  // 2. Semantic shape hints per region
  if (priors.semantic_shape_hints) {
    for (const [region, hint] of Object.entries(priors.semantic_shape_hints)) {
      if (!hint) continue;
      const pcaDims = REGION_TO_PCA[region];
      if (!pcaDims) continue;

      const dirSign = DIRECTION_SIGN[hint.direction] ?? 0;
      const mag = Math.min(hint.magnitude, 1.0);

      for (const dim of pcaDims) {
        if (dim >= 0 && dim < 100) {
          shape[dim] += dirSign * mag * 0.7;
          const emphasis = priors.region_emphasis?.[region] ?? 0.3;
          confidencePerDim[dim] = Math.max(confidencePerDim[dim], emphasis * 0.5);
        }
      }
    }
  }

  // 3. Clamp to [-1.5, 1.5]
  for (let i = 0; i < 100; i++) {
    shape[i] = Math.max(-1.5, Math.min(1.5, shape[i]));
    confidencePerDim[i] = Math.min(confidencePerDim[i], 1.0);
  }

  return {
    shape,
    expression: new Float32Array(50), // neutral
    pose: new Float32Array(6),        // neutral
    skinToneRGB: [200, 170, 150],     // default warm tone
    meta: {
      faceClass: priors.semantic_face_class,
      identitySpecificity: priors.identity_specificity,
      confidencePerDim,
    },
  };
}

/**
 * Full pipeline: description → semantic priors → FLAME params.
 */
export async function textToFLAME(
  description: string,
  style?: string,
): Promise<TextToFLAMEResult> {
  const priors = await fetchTextToAvatarPriors(description, style);
  return priorsToFLAMEParams(priors);
}

/**
 * Text-to-Avatar Semantic Priors → FLAME Bias Mapping
 *
 * Converts Mistral-generated semantic face descriptors into gentle FLAME PCA
 * biases.  This is the architectural separation point: Mistral produces
 * human-readable semantic descriptors, this module maps them to conservative
 * geometry biases that feed into the FLAME forward pass.
 *
 * CRITICAL: This module produces BIASES, not final parameters.  The biases
 * are added to a neutral-mean FLAME shape vector and then run through
 * method-aware stabilization (tau_m=0.15 for text_to_avatar).
 */

import type { MistralTextToAvatarPriors } from './method-schemas';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface SemanticFacePriors {
  faceClass: string;
  regionEmphasis: Record<string, number>;
  styleHints: { aesthetic?: string; proportions?: string; ageRange?: string; genderPresentation?: string };
  semanticShapeHints: Record<string, { direction: string; magnitude: number }>;
}

export interface FLAMEBiasResult {
  /** Shape bias vector (100 dims).  Add to neutral mean shape. */
  shapeBias: Float32Array;
  /** Per-dimension confidence [0,1] — how reliable each bias dimension is. */
  confidencePerDim: Float32Array;
  /** Recommended skin tone RGB [0-255]. */
  skinToneRGB: [number, number, number];
}

// ─────────────────────────────────────────────────────────────────────────────
// FLAME PCA Dimension Mapping (semantic → PCA index ranges)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps semantic region names to FLAME PCA dimension ranges.
 * These are approximate — FLAME PCA components are not perfectly disentangled.
 */
const REGION_TO_PCA: Record<string, number[]> = {
  jaw:      [20, 21, 22, 23],  // jaw width, chin length, chin projection, jaw angle
  cheeks:   [30, 31],          // cheekbone prominence, cheek fullness
  forehead: [40, 41, 42],      // forehead height, slope, temple width
  nose:     [10, 11, 12, 13],  // bridge width, nose length, tip size, nostril flare
  eyes:     [50, 51, 52],      // eye size, eye spacing, eye depth
  lips:     [60, 61, 62],      // lip fullness, lip width, cupid's bow
  brow:     [32, 33],          // brow ridge, brow arch
  chin:     [21, 22],          // chin length, chin projection
};

/**
 * Maps face class to coarse shape bias vectors.
 * Values are conservative (max ±0.8) to stay within tau_m=0.15 safe range.
 */
const FACE_CLASS_BIAS: Record<string, Record<number, number>> = {
  oval:        { 0: 0.0, 1: 0.2, 4: -0.1 },   // slightly tall, slightly narrow jaw
  round:       { 0: 0.3, 1: -0.2, 31: 0.4 },   // wider, shorter, fuller cheeks
  square:      { 0: 0.3, 20: 0.5, 23: 0.3 },   // wide, wide jaw, sharp jaw angle
  heart:       { 3: 0.3, 4: -0.3, 30: 0.2 },   // wide upper face, narrow lower, prominent cheekbones
  oblong:      { 1: 0.5, 0: -0.2 },             // tall, narrow
  diamond:     { 30: 0.4, 0: -0.1, 4: -0.3 },  // prominent cheekbones, narrow jaw
  triangular:  { 20: 0.4, 3: -0.2 },            // wide jaw, narrow upper face
};

/**
 * Maps semantic direction keywords to numeric bias.
 */
const DIRECTION_SIGN: Record<string, number> = {
  wider: 1,
  narrower: -1,
  taller: 1,
  shorter: -1,
  rounder: 0.5,
  angular: -0.5,
  neutral: 0,
};

// ─────────────────────────────────────────────────────────────────────────────
// Core Mapping
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Map semantic face priors from Mistral into conservative FLAME PCA biases.
 *
 * The output `shapeBias` is a 100-dim vector to be added to the neutral mean
 * shape before running the FLAME forward pass.  Values are intentionally small
 * (max ±1.0) because text-to-avatar runs with tau_m=0.15, which further
 * constrains the effective shape through stabilization.
 */
export function mapPriorsToFLAMEBias(priors: MistralTextToAvatarPriors): FLAMEBiasResult {
  const shapeBias = new Float32Array(100);
  const confidencePerDim = new Float32Array(100);

  // Step 1: Apply face class coarse bias
  const classKey = priors.semantic_face_class;
  const classBias = FACE_CLASS_BIAS[classKey] ?? {};
  for (const [dimStr, value] of Object.entries(classBias)) {
    const dim = Number(dimStr);
    if (dim >= 0 && dim < 100) {
      shapeBias[dim] += value * 0.6; // scale down for conservatism
      confidencePerDim[dim] = Math.max(confidencePerDim[dim], 0.3);
    }
  }

  // Step 2: Apply semantic shape hints per region
  if (priors.semantic_shape_hints) {
    for (const [region, hint] of Object.entries(priors.semantic_shape_hints)) {
      if (!hint) continue;
      const pcaDims = REGION_TO_PCA[region];
      if (!pcaDims) continue;

      const directionSign = DIRECTION_SIGN[hint.direction] ?? 0;
      const magnitude = Math.min(hint.magnitude, 1.0); // cap at 1.0

      for (const dim of pcaDims) {
        if (dim >= 0 && dim < 100) {
          // Apply bias: direction × magnitude × conservative scale
          shapeBias[dim] += directionSign * magnitude * 0.7;
          // Confidence from region emphasis
          const emphasis = priors.region_emphasis?.[region as keyof typeof priors.region_emphasis] ?? 0.3;
          confidencePerDim[dim] = Math.max(confidencePerDim[dim], emphasis * 0.5);
        }
      }
    }
  }

  // Step 3: Clamp all biases to [-1.5, 1.5] (hard safety limit)
  for (let i = 0; i < 100; i++) {
    shapeBias[i] = Math.max(-1.5, Math.min(1.5, shapeBias[i]));
    confidencePerDim[i] = Math.min(confidencePerDim[i], 1.0);
  }

  // Step 4: Derive skin tone (default neutral warm tone)
  const skinToneRGB: [number, number, number] = [200, 170, 150];

  return { shapeBias, confidencePerDim, skinToneRGB };
}

/**
 * Convert Mistral text-to-avatar priors to SemanticFacePriors format.
 */
export function mistralPriorsToSemantic(priors: MistralTextToAvatarPriors): SemanticFacePriors {
  return {
    faceClass: priors.semantic_face_class,
    regionEmphasis: priors.region_emphasis,
    styleHints: {
      aesthetic: priors.style_hints?.aesthetic,
      proportions: priors.style_hints?.proportions,
      ageRange: priors.style_hints?.age_range,
      genderPresentation: priors.style_hints?.gender_presentation,
    },
    semanticShapeHints: Object.fromEntries(
      Object.entries(priors.semantic_shape_hints ?? {})
        .filter(([, v]) => v != null)
        .map(([k, v]) => [k, v!]),
    ),
  };
}

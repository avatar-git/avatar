/**
 * Method-Aware Mistral Output Schemas
 *
 * Strict Zod schemas for Mistral semantic QA output, validated on every
 * Mistral response.  Invalid output falls back to conservative defaults.
 *
 * Two schema families:
 *   1. MistralSemanticQAOutput — image-based capture modes
 *   2. MistralTextToAvatarPriors — text-to-avatar mode
 *
 * All numeric fields are bounded [0, 1] unless otherwise noted.
 * Mistral must NOT output geometry, vertices, or FLAME coefficients.
 */

import { z } from 'zod';
import type { CaptureMethod } from '../types';

// ─────────────────────────────────────────────────────────────────────────────
// Bounded numeric helpers
// ─────────────────────────────────────────────────────────────────────────────

const confidence01 = z.number().min(0).max(1);

// ─────────────────────────────────────────────────────────────────────────────
// Schema 1: Semantic QA Output (image-based modes)
// ─────────────────────────────────────────────────────────────────────────────

const regionReliabilitySchema = z.object({
  jaw: confidence01,
  cheeks: confidence01,
  forehead: confidence01,
  nose: confidence01,
  eyes: confidence01,
  lips: confidence01,
  hairline: confidence01,
});

const recommendedPolicySchema = z.object({
  use_neutral_display_pose: z.boolean(),
  allow_jaw_for_display: z.boolean().optional().default(true),
  tighten_shape_clamp: z.boolean(),
  tighten_expression_clamp: z.boolean(),
  request_more_views: z.boolean(),
});

export const mistralSemanticQAOutputSchema = z.object({
  capture_method: z.enum([
    'quick_selfie',
    'standard_3view',
    'ultra_360',
    'video',
    'live_stream',
  ]),
  evidence_confidence: confidence01,
  shape_confidence: confidence01,
  expression_confidence: confidence01,
  pose_confidence: confidence01,
  symmetry_bias: confidence01,
  stabilization_strength: confidence01,
  region_reliability: regionReliabilitySchema,
  recommended_policy: recommendedPolicySchema,
  notes: z.string().max(500).optional().default(''),
});

export type MistralSemanticQAOutput = z.infer<typeof mistralSemanticQAOutputSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Schema 2: Text-to-Avatar Semantic Priors
// ─────────────────────────────────────────────────────────────────────────────

const regionEmphasisSchema = z.object({
  jaw: confidence01,
  cheeks: confidence01,
  forehead: confidence01,
  nose: confidence01,
  eyes: confidence01,
  lips: confidence01,
});

const semanticShapeHintSchema = z.object({
  direction: z.enum(['wider', 'narrower', 'taller', 'shorter', 'rounder', 'angular', 'neutral']),
  magnitude: z.number().min(0).max(1),
});

export const mistralTextToAvatarPriorsSchema = z.object({
  capture_method: z.literal('text_to_avatar'),
  semantic_face_class: z.enum([
    'oval', 'round', 'square', 'heart', 'oblong', 'diamond', 'triangular',
  ]),
  identity_specificity: confidence01,
  symmetry_bias: confidence01,
  stabilization_strength: confidence01,
  region_emphasis: regionEmphasisSchema,
  semantic_shape_hints: z.object({
    jaw: semanticShapeHintSchema.optional(),
    cheeks: semanticShapeHintSchema.optional(),
    forehead: semanticShapeHintSchema.optional(),
    nose: semanticShapeHintSchema.optional(),
    eyes: semanticShapeHintSchema.optional(),
    lips: semanticShapeHintSchema.optional(),
    brow: semanticShapeHintSchema.optional(),
    chin: semanticShapeHintSchema.optional(),
  }),
  style_hints: z.object({
    aesthetic: z.string().max(100).optional(),
    proportions: z.string().max(100).optional(),
    age_range: z.string().max(50).optional(),
    gender_presentation: z.string().max(50).optional(),
  }).optional(),
  recommended_policy: z.object({
    use_neutral_display_pose: z.literal(true),
    allow_jaw_for_display: z.boolean().optional().default(false),
    tighten_shape_clamp: z.literal(true),
    tighten_expression_clamp: z.literal(true),
    request_more_views: z.literal(false),
  }),
  notes: z.string().max(500).optional().default(''),
});

export type MistralTextToAvatarPriors = z.infer<typeof mistralTextToAvatarPriorsSchema>;

// ─────────────────────────────────────────────────────────────────────────────
// Safe Parsers (never throw — return null on invalid input)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Parse Mistral semantic QA output with strict validation.
 * Returns null if the output is invalid — caller must fall back to defaults.
 */
export function parseMistralSemanticQA(raw: unknown): MistralSemanticQAOutput | null {
  const result = mistralSemanticQAOutputSchema.safeParse(raw);
  return result.success ? result.data : null;
}

/**
 * Parse Mistral text-to-avatar priors with strict validation.
 * Returns null if the output is invalid — caller must fall back to defaults.
 */
export function parseMistralTextPriors(raw: unknown): MistralTextToAvatarPriors | null {
  const result = mistralTextToAvatarPriorsSchema.safeParse(raw);
  return result.success ? result.data : null;
}

/**
 * Parse raw JSON string from Mistral response, attempting to extract
 * the JSON object from potential markdown code fences.
 */
export function extractJsonFromMistral(raw: string): unknown | null {
  // Try direct parse first
  try {
    return JSON.parse(raw);
  } catch {
    // Mistral sometimes wraps in markdown code fences
    const fenceMatch = raw.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (fenceMatch) {
      try {
        return JSON.parse(fenceMatch[1]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Default Fallbacks (used when Mistral output fails validation)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Conservative default QA output when Mistral is unavailable or returns
 * invalid JSON.  Uses mid-range confidence values that produce
 * moderate stabilization regardless of method.
 */
export function getDefaultSemanticQA(method: CaptureMethod): MistralSemanticQAOutput {
  return {
    capture_method: method === 'text_to_avatar' ? 'quick_selfie' : method as MistralSemanticQAOutput['capture_method'],
    evidence_confidence: 0.5,
    shape_confidence: 0.5,
    expression_confidence: 0.5,
    pose_confidence: 0.5,
    symmetry_bias: 0.5,
    stabilization_strength: 0.5,
    region_reliability: {
      jaw: 0.5, cheeks: 0.5, forehead: 0.5,
      nose: 0.5, eyes: 0.5, lips: 0.5, hairline: 0.5,
    },
    recommended_policy: {
      use_neutral_display_pose: true,
      allow_jaw_for_display: true,
      tighten_shape_clamp: false,
      tighten_expression_clamp: false,
      request_more_views: false,
    },
    notes: 'Default fallback — Mistral QA unavailable.',
  };
}

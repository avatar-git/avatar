/**
 * Method-Aware Capture Policy — Trust Scalars and Effective Config
 *
 * Defines the mathematical relationship between capture method, evidence
 * quality, and stabilization constraints.  Each capture method has a base
 * trust scalar τ_m ∈ [0, 1] reflecting how much geometric freedom the
 * reconstruction pipeline should allow.
 *
 * Formulas (method-dependent effective config):
 * ─────────────────────────────────────────────
 *   a_eff    = a_base × (1 − α_shape × (1 − τ_m)) × (1 − β_stab × S)
 *   R_β_eff  = R_β_base × (0.6 + 0.4 × τ_m) × (0.7 + 0.3 × C_shape)
 *   b_eff    = b_base × (1 − α_expr × (1 − C_expr))
 *   λ_sym_eff = λ_sym_base × (1 + γ_sym × B_sym × (1 − τ_m))
 *
 * Where:
 *   τ_m   = method trust scalar
 *   S     = stabilization_strength from Mistral QA [0, 1]
 *   C_shape = shape_confidence from Mistral QA [0, 1]
 *   C_expr  = expression_confidence from Mistral QA [0, 1]
 *   B_sym   = symmetry_bias from Mistral QA [0, 1]
 *
 * No dependencies — pure math, fully testable.
 */

import type { StabilizationConfig } from "./stabilization";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/** All supported avatar capture methods. */
export type CaptureMethod =
  | "quick_selfie"
  | "standard_3view"
  | "ultra_360"
  | "video"
  | "live_stream"
  | "text_to_avatar";

/**
 * Per-method trust configuration.  `tau_m` is the base trust scalar;
 * the α/β/γ/λ coefficients control how strongly each formula responds
 * to confidence inputs from the Mistral semantic QA layer.
 */
export interface MethodTrustConfig {
  /** Base trust scalar τ_m ∈ [0, 1].  Higher = more geometric freedom. */
  tau_m: number;
  /** Shape soft-clamp sensitivity to method trust. */
  alpha_shape: number;
  /** Expression soft-clamp sensitivity to expression confidence. */
  alpha_expr: number;
  /** Stabilization strength sensitivity (how much Mistral S dampens clamps). */
  beta_stab: number;
  /** Symmetry regularization sensitivity to bias and trust. */
  gamma_sym: number;
  /** Base symmetry regularization weight before method scaling. */
  lambda_sym_base: number;
}

/**
 * Input from the Mistral semantic QA layer (or default heuristics)
 * that modulates the stabilization config per-method.
 */
export interface MethodAwareStabilizationInput {
  /** Which capture method is active. */
  method: CaptureMethod;
  /** Shape confidence from Mistral or heuristic [0, 1]. */
  shapeConfidence: number;
  /** Expression confidence from Mistral or heuristic [0, 1]. */
  expressionConfidence: number;
  /** Symmetry bias — how much bilateral symmetry to enforce [0, 1]. */
  symmetryBias: number;
  /** Stabilization strength from Mistral or heuristic [0, 1]. */
  stabilizationStrength: number;
}

/**
 * Extended stabilization config that includes symmetry weight.
 */
export interface MethodAwareConfig extends StabilizationConfig {
  /** Effective symmetry regularization weight. */
  symmetryWeight: number;
  /** The trust scalar that was used. */
  trustScalar: number;
  /** The capture method that was used. */
  method: CaptureMethod;
}

// ─────────────────────────────────────────────────────────────────────────────
// Trust Table
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Empirically tuned per-method trust configurations.
 *
 * τ_m values:
 *   0.25 — quick selfie:  weakest evidence, strongest regularization
 *   0.55 — standard 3-view: moderate geometric constraint
 *   0.90 — ultra 360°:   best evidence, minimal regularization
 *   0.65 — video:         temporal evidence, blur/motion risks
 *   0.60 — live stream:   similar to video but latency-sensitive
 *   0.15 — text-to-avatar: no image evidence at all
 */
export const METHOD_TRUST_TABLE: Readonly<Record<CaptureMethod, MethodTrustConfig>> = {
  quick_selfie: {
    tau_m: 0.25,
    alpha_shape: 0.50,
    alpha_expr: 0.40,
    beta_stab: 0.30,
    gamma_sym: 1.50,
    lambda_sym_base: 0.50,
  },
  standard_3view: {
    tau_m: 0.55,
    alpha_shape: 0.45,
    alpha_expr: 0.35,
    beta_stab: 0.25,
    gamma_sym: 1.20,
    lambda_sym_base: 0.50,
  },
  ultra_360: {
    tau_m: 0.90,
    alpha_shape: 0.30,
    alpha_expr: 0.25,
    beta_stab: 0.15,
    gamma_sym: 0.60,
    lambda_sym_base: 0.50,
  },
  video: {
    tau_m: 0.65,
    alpha_shape: 0.40,
    alpha_expr: 0.35,
    beta_stab: 0.25,
    gamma_sym: 1.00,
    lambda_sym_base: 0.50,
  },
  live_stream: {
    tau_m: 0.60,
    alpha_shape: 0.40,
    alpha_expr: 0.35,
    beta_stab: 0.25,
    gamma_sym: 1.10,
    lambda_sym_base: 0.50,
  },
  text_to_avatar: {
    tau_m: 0.15,
    alpha_shape: 0.55,
    alpha_expr: 0.50,
    beta_stab: 0.35,
    gamma_sym: 2.00,
    lambda_sym_base: 0.50,
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Default confidence values (used when Mistral QA is unavailable)
// ─────────────────────────────────────────────────────────────────────────────

export const DEFAULT_METHOD_INPUT: Omit<MethodAwareStabilizationInput, "method"> = {
  shapeConfidence: 0.50,
  expressionConfidence: 0.50,
  symmetryBias: 0.50,
  stabilizationStrength: 0.50,
};

// ─────────────────────────────────────────────────────────────────────────────
// Core computation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Compute the effective stabilization config for a given capture method
 * and Mistral QA confidence inputs.
 *
 * Pure function — no side effects, fully deterministic.
 */
export function computeEffectiveConfig(
  base: StabilizationConfig,
  input: MethodAwareStabilizationInput,
): MethodAwareConfig {
  const trust = METHOD_TRUST_TABLE[input.method];
  const tau = trust.tau_m;

  // Clamp all confidence inputs to [0, 1]
  const S = clamp01(input.stabilizationStrength);
  const Cs = clamp01(input.shapeConfidence);
  const Ce = clamp01(input.expressionConfidence);
  const Bsym = clamp01(input.symmetryBias);

  // Shape soft-clamp effective limit
  //   a_eff = a_base × (1 − α_shape × (1 − τ_m)) × (1 − β_stab × S)
  const shapeSoftLimit =
    base.shapeSoftLimit *
    (1 - trust.alpha_shape * (1 - tau)) *
    (1 - trust.beta_stab * S);

  // Shape L2 norm cap
  //   R_β_eff = R_β_base × (0.6 + 0.4 × τ_m) × (0.7 + 0.3 × C_shape)
  const shapeNormCap =
    base.shapeNormCap *
    (0.6 + 0.4 * tau) *
    (0.7 + 0.3 * Cs);

  // Expression soft-clamp effective limit
  //   b_eff = b_base × (1 − α_expr × (1 − C_expr))
  const exprSoftLimit =
    base.exprSoftLimit *
    (1 - trust.alpha_expr * (1 - Ce));

  // Expression norm cap scales similarly to shape
  //   R_ψ_eff = R_ψ_base × (0.6 + 0.4 × τ_m) × (0.7 + 0.3 × C_expr)
  const exprNormCap =
    base.exprNormCap *
    (0.6 + 0.4 * tau) *
    (0.7 + 0.3 * Ce);

  // Jaw soft limit scales with tau (more trust = wider jaw range)
  const jawSoftLimit = base.jawSoftLimit * (0.5 + 0.5 * tau);

  // Symmetry regularization weight
  //   λ_sym_eff = λ_sym_base × (1 + γ_sym × B_sym × (1 − τ_m))
  const symmetryWeight =
    trust.lambda_sym_base *
    (1 + trust.gamma_sym * Bsym * (1 - tau));

  return {
    shapeSoftLimit: Math.max(shapeSoftLimit, 0.1), // floor at 0.1 to prevent degenerate zero
    shapeNormCap: Math.max(shapeNormCap, 0.5),
    exprSoftLimit: Math.max(exprSoftLimit, 0.1),
    exprNormCap: Math.max(exprNormCap, 0.5),
    jawSoftLimit: Math.max(jawSoftLimit, 0.05),
    symmetryWeight,
    trustScalar: tau,
    method: input.method,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// UI mode → CaptureMethod bridge
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps UI capture mode IDs to the pipeline's CaptureMethod enum.
 * Accepts the union of all known UI mode IDs including the new 'text' mode.
 */
export function mapCaptureModeToMethod(
  mode: "quick" | "standard" | "ultra" | "video" | "live" | "text",
): CaptureMethod {
  switch (mode) {
    case "quick":
      return "quick_selfie";
    case "standard":
      return "standard_3view";
    case "ultra":
      return "ultra_360";
    case "video":
      return "video";
    case "live":
      return "live_stream";
    case "text":
      return "text_to_avatar";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * ISP-PRM Phase 1 — Latent Parameter Stabilization
 *
 * Identity-Stable Pose-Neutral Photoreal Reconstruction Mesh (ISP-PRM)
 * framework, Phase 1: clamp DECA/MICA output latent codes into a
 * statistically plausible region before feeding them to the FLAME forward
 * pass.  This prevents reconstruction blow-ups (spiked geometry, exploded
 * jaw, drifting identity) that arise when raw regression outputs contain
 * outlier coefficients.
 *
 * Mathematical formulation
 * ────────────────────────
 *
 * Shape stabilization (identity PCA coefficients β):
 *   β̃ᵢ = aᵢ · tanh(βᵢ / aᵢ)           (soft clamp — scaled tanh)
 *   if ‖β̃‖₂ > R_β:
 *       β̃ ← β̃ · (R_β / ‖β̃‖₂)           (L2 norm cap)
 *
 * Expression stabilization (expression PCA coefficients ψ):
 *   ψ̃ᵢ = bᵢ · tanh(ψᵢ / bᵢ)
 *   if ‖ψ̃‖₂ > R_ψ:
 *       ψ̃ ← ψ̃ · (R_ψ / ‖ψ̃‖₂)
 *
 * Pose stabilization for display:
 *   pose layout: [global_rot(3), jaw_rot(3)]
 *   global_rot → [0, 0, 0]  (neutral head for display)
 *   jaw_i → c · tanh(jaw_i / c)
 *
 * Default limits:
 *   aᵢ = 3.0,   R_β  = 12.0   (shape)
 *   bᵢ = 3.5,   R_ψ  = 14.0   (expression)
 *   c  = 0.45                    (jaw)
 *
 * No dependencies — pure Float32Array math.
 * All input arrays are treated as immutable; new arrays are returned.
 *
 * Consumed by useAvatarPipeline.ts to pre-condition raw DECA params
 * before FLAMEModel.forward().
 */

import { computeEffectiveConfig, type MethodAwareStabilizationInput } from "./method-policy";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tunable knobs for the stabilization pass.
 *
 * Each "soft limit" controls the per-coefficient tanh scale factor.
 * Each "norm cap" is the maximum allowed L2 norm after soft clamping.
 */
export interface StabilizationConfig {
  /** Per-coefficient soft limit for shape (aᵢ). Default 3.0. */
  shapeSoftLimit: number;
  /** L2 norm cap for the stabilized shape vector (R_β). Default 12.0. */
  shapeNormCap: number;
  /** Per-coefficient soft limit for expression (bᵢ). Default 3.5. */
  exprSoftLimit: number;
  /** L2 norm cap for the stabilized expression vector (R_ψ). Default 14.0. */
  exprNormCap: number;
  /** Per-coefficient soft limit for jaw rotation (c). Default 0.45. */
  jawSoftLimit: number;
}

/**
 * Per-channel diagnostic statistics produced alongside each stabilization.
 */
export interface StabilizationDiagnostics {
  /** L2 norm of the raw (input) vector. */
  rawNorm: number;
  /** L2 norm of the stabilized (output) vector. */
  stabilizedNorm: number;
  /** Element-wise minimum of the raw vector. */
  rawMin: number;
  /** Element-wise maximum of the raw vector. */
  rawMax: number;
  /** Arithmetic mean of the raw vector. */
  rawMean: number;
  /** Population standard deviation of the raw vector. */
  rawStd: number;
  /** Element-wise minimum of the stabilized vector. */
  stabilizedMin: number;
  /** Element-wise maximum of the stabilized vector. */
  stabilizedMax: number;
  /** Number of coefficients where |softClamp(x)| < |x| by more than 1 %. */
  clampedCount: number;
  /** True if the L2 norm cap was applied after soft clamping. */
  normCapTriggered: boolean;
}

/**
 * Full result of `stabilizeParams`, including stabilized arrays and
 * per-channel diagnostics.
 */
export interface StabilizedParams {
  /** Stabilized shape coefficients (same length as input). */
  shape: Float32Array;
  /** Stabilized expression coefficients (same length as input). */
  expression: Float32Array;
  /** Display-ready pose: neutral global rotation + soft-clamped jaw. */
  displayPose: Float32Array;
  /** Original raw DECA pose, preserved verbatim for downstream use. */
  rawPose: Float32Array;
  /** Capture method used for method-aware stabilization (undefined for legacy path). */
  methodUsed?: import("./method-policy").CaptureMethod;
  /** Effective stabilization config after method-aware derivation. */
  effectiveConfig?: StabilizationConfig;
  /** Per-channel diagnostics. */
  diagnostics: {
    shape: StabilizationDiagnostics;
    expression: StabilizationDiagnostics;
    pose: {
      /** True — global rotation is always zeroed for display. */
      globalRotZeroed: boolean;
      /** True if any jaw coefficient was soft-clamped. */
      jawClamped: boolean;
      /** L2 norm of the raw jaw axis-angle vector. */
      rawJawNorm: number;
    };
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Production-tuned defaults.  Values were selected empirically against the
 * Morphaze golden-case validation corpus (`datasets/validation/golden_cases.json`).
 */
export const DEFAULT_STABILIZATION_CONFIG: StabilizationConfig = {
  shapeSoftLimit: 3.0,
  shapeNormCap: 12.0,
  exprSoftLimit: 3.5,
  exprNormCap: 14.0,
  jawSoftLimit: 0.45,
};

/**
 * Relative tolerance used to decide whether a coefficient was "significantly"
 * clamped.  If |softClamp(x)| < |x| * (1 - CLAMP_TOLERANCE), the coefficient
 * is counted toward `clampedCount`.
 */
const CLAMP_TOLERANCE = 0.01;

// ─────────────────────────────────────────────────────────────────────────────
// Low-Level Utilities
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Scaled-tanh soft clamp.
 *
 *   softClamp(x, a) = a · tanh(x / a)
 *
 * Properties:
 *   - Smooth, monotonically increasing, odd function
 *   - Linear near zero (derivative → 1 as x → 0)
 *   - Saturates to ±a for large |x|
 *   - Preserves sign
 *
 * @param value  Input coefficient (unrestricted)
 * @param limit  Soft saturation bound (a > 0)
 * @returns      Clamped value in the open interval (-a, +a)
 */
export function softClamp(value: number, limit: number): number {
  if (limit <= 0) return 0;
  return limit * Math.tanh(value / limit);
}

/**
 * L2 norm cap: rescale a vector so its Euclidean norm does not exceed
 * `maxNorm`.  If the norm is already within bounds, the vector is returned
 * as-is (still a fresh copy).
 *
 *   if ‖v‖₂ > R:  v ← v · (R / ‖v‖₂)
 *
 * @param arr      Input vector
 * @param maxNorm  Maximum allowed L2 norm (R > 0)
 * @returns        `{ result, triggered }` — `triggered` is true if rescaling
 *                 was applied.
 */
export function normCap(
  arr: Float32Array,
  maxNorm: number,
): { result: Float32Array; triggered: boolean } {
  let sumSq = 0;
  for (let i = 0; i < arr.length; i++) {
    sumSq += arr[i] * arr[i];
  }
  const norm = Math.sqrt(sumSq);

  if (norm > maxNorm && maxNorm > 0) {
    const scale = maxNorm / norm;
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      out[i] = arr[i] * scale;
    }
    return { result: out, triggered: true };
  }

  // No rescaling needed — return a copy (immutability guarantee)
  return { result: new Float32Array(arr), triggered: false };
}

/**
 * Compute descriptive statistics for a Float32Array.
 *
 * Returns min, max, arithmetic mean, population standard deviation,
 * and L2 (Euclidean) norm.
 *
 * @param arr  Input vector (length ≥ 0)
 */
export function computeStats(
  arr: Float32Array,
): { min: number; max: number; mean: number; std: number; norm: number } {
  const n = arr.length;
  if (n === 0) {
    return { min: 0, max: 0, mean: 0, std: 0, norm: 0 };
  }

  let lo = arr[0];
  let hi = arr[0];
  let sum = 0;
  let sumSq = 0;

  for (let i = 0; i < n; i++) {
    const v = arr[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    sum += v;
    sumSq += v * v;
  }

  const mean = sum / n;
  // Population std: σ = sqrt( E[X²] - (E[X])² )
  const variance = sumSq / n - mean * mean;
  // Guard against tiny negative values from floating-point cancellation
  const std = Math.sqrt(Math.max(0, variance));
  const norm = Math.sqrt(sumSq);

  return { min: lo, max: hi, mean, std, norm };
}

// ─────────────────────────────────────────────────────────────────────────────
// Core Stabilization
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Apply soft-clamp + L2 norm cap to a vector and return diagnostics.
 *
 * Steps:
 *   1. Per-element scaled tanh:  x̃ᵢ = a · tanh(xᵢ / a)
 *   2. L2 norm cap:  if ‖x̃‖₂ > R  →  x̃ ← x̃ · (R / ‖x̃‖₂)
 *
 * @param raw        Raw coefficient vector from DECA / MICA
 * @param softLimit  Per-coefficient saturation bound (a)
 * @param maxNorm    L2 norm cap (R)
 * @returns          Stabilized vector + diagnostics
 */
function stabilizeVector(
  raw: Float32Array,
  softLimit: number,
  maxNorm: number,
): { stabilized: Float32Array; diagnostics: StabilizationDiagnostics } {
  const rawStats = computeStats(raw);

  // Phase 1: per-coefficient soft clamp
  const clamped = new Float32Array(raw.length);
  let clampedCount = 0;

  for (let i = 0; i < raw.length; i++) {
    clamped[i] = softClamp(raw[i], softLimit);

    // Count significant clamping (where output magnitude is reduced by > 1 %)
    const absRaw = Math.abs(raw[i]);
    if (absRaw > 1e-12) {
      const absClamped = Math.abs(clamped[i]);
      if (absClamped < absRaw * (1 - CLAMP_TOLERANCE)) {
        clampedCount++;
      }
    }
  }

  // Phase 2: L2 norm cap
  const { result: stabilized, triggered: normCapTriggered } = normCap(clamped, maxNorm);

  const stabilizedStats = computeStats(stabilized);

  return {
    stabilized,
    diagnostics: {
      rawNorm: rawStats.norm,
      stabilizedNorm: stabilizedStats.norm,
      rawMin: rawStats.min,
      rawMax: rawStats.max,
      rawMean: rawStats.mean,
      rawStd: rawStats.std,
      stabilizedMin: stabilizedStats.min,
      stabilizedMax: stabilizedStats.max,
      clampedCount,
      normCapTriggered,
    },
  };
}

/**
 * Stabilize raw DECA / MICA latent parameters for the FLAME forward pass.
 *
 * This is the main entry point for Phase 1 of the ISP-PRM framework.
 *
 * Shape & expression undergo:
 *   1. Per-coefficient scaled-tanh soft clamp
 *   2. L2 norm cap
 *
 * Pose is split into global rotation and jaw:
 *   - Global rotation is zeroed for display (pose-neutral rendering)
 *   - Jaw is soft-clamped per axis-angle component
 *   - The raw pose is preserved verbatim in `rawPose` for any downstream
 *     use that requires the original DECA head orientation.
 *
 * Method-aware mode (optional):
 *   When `methodInput` is provided, the effective stabilization config is
 *   derived from the capture method's trust scalar τ_m and Mistral QA
 *   confidence values via `computeEffectiveConfig()`.  This causes:
 *     - Low-trust methods (selfie, text) → tighter clamps, stronger symmetry
 *     - High-trust methods (ultra 360°) → wider freedom, less regularization
 *   When `methodInput` is omitted, behavior is identical to the original
 *   fixed-config path (backward compatible).
 *
 * @param rawShape       Shape coefficients from DECA/MICA (typically 100–300 dims)
 * @param rawExpression  Expression coefficients from DECA (typically 50–100 dims)
 * @param rawPose        Pose as [global_rot(3), jaw_rot(3)] — 6 dims
 * @param config         Optional partial override of stabilization knobs
 * @param methodInput    Optional method-aware input for dynamic config derivation
 * @returns              Stabilized parameters with full diagnostics
 */
export function stabilizeParams(
  rawShape: Float32Array,
  rawExpression: Float32Array,
  rawPose: Float32Array,
  config?: Partial<StabilizationConfig>,
  methodInput?: MethodAwareStabilizationInput,
): StabilizedParams {
  let cfg: StabilizationConfig;

  if (methodInput) {
    // Method-aware path: derive effective config from trust scalar + confidence
    const base: StabilizationConfig = {
      ...DEFAULT_STABILIZATION_CONFIG,
      ...config,
    };
    cfg = computeEffectiveConfig(base, methodInput);
  } else {
    // Legacy path: fixed config (backward compatible)
    cfg = {
      ...DEFAULT_STABILIZATION_CONFIG,
      ...config,
    };
  }

  // ── Shape ──────────────────────────────────────────────────────────────
  const { stabilized: shape, diagnostics: shapeDiag } = stabilizeVector(
    rawShape,
    cfg.shapeSoftLimit,
    cfg.shapeNormCap,
  );

  // ── Expression ─────────────────────────────────────────────────────────
  const { stabilized: expression, diagnostics: exprDiag } = stabilizeVector(
    rawExpression,
    cfg.exprSoftLimit,
    cfg.exprNormCap,
  );

  // ── Pose ───────────────────────────────────────────────────────────────
  // Layout: [global_rot(3), jaw_rot(3)]
  // Ensure we have at least 6 elements (pad short vectors with zeros)
  const poseLen = Math.max(rawPose.length, 6);
  const displayPose = new Float32Array(poseLen);

  // Global rotation → zeroed for display
  // (indices 0, 1, 2 remain 0)

  // Jaw rotation → soft-clamped (indices 3, 4, 5)
  let jawClamped = false;
  let rawJawSumSq = 0;

  for (let i = 3; i < 6; i++) {
    const rawVal = i < rawPose.length ? rawPose[i] : 0;
    rawJawSumSq += rawVal * rawVal;
    const clampedVal = softClamp(rawVal, cfg.jawSoftLimit);
    displayPose[i] = clampedVal;

    const absRaw = Math.abs(rawVal);
    if (absRaw > 1e-12) {
      const absClamped = Math.abs(clampedVal);
      if (absClamped < absRaw * (1 - CLAMP_TOLERANCE)) {
        jawClamped = true;
      }
    }
  }

  // Copy any extra pose dimensions beyond index 5 (e.g., eye rotations)
  for (let i = 6; i < rawPose.length; i++) {
    displayPose[i] = rawPose[i];
  }

  const rawJawNorm = Math.sqrt(rawJawSumSq);

  // Preserve original pose verbatim
  const preservedRawPose = new Float32Array(rawPose);

  return {
    shape,
    expression,
    displayPose,
    rawPose: preservedRawPose,
    methodUsed: methodInput?.method,
    effectiveConfig: cfg,
    diagnostics: {
      shape: shapeDiag,
      expression: exprDiag,
      pose: {
        globalRotZeroed: true,
        jawClamped,
        rawJawNorm,
      },
    },
  };
}

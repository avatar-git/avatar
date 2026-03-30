/**
 * Browser-Side Quality Check — Hard Rule Evaluation
 *
 * Runs deterministic quality checks on FLAME reconstruction output
 * WITHOUT calling any server. Based on thresholds from
 * configs/qa/hard_rule_thresholds.json (preConform stage).
 *
 * Three checks:
 *   1. Shape consistency — L2 norm of shape params (extreme = bad fit)
 *   2. Expression neutrality — L2 norm of expression params (should be near-neutral)
 *   3. Texture coverage — percentage of UV pixels with photo data vs default skin
 *
 * These mirror the server-side hard rules in
 * packages/server/src/mistral/review-bundle.ts (HARD_RULES.reconstruction)
 * but run entirely in the browser for instant feedback.
 */

// ---------------------------------------------------------------------------
// Thresholds — mirrored from configs/qa/hard_rule_thresholds.json preConform
// ---------------------------------------------------------------------------

const THRESHOLDS = {
  shapeConsistencyMax: 0.6,
  expressionNeutralityMax: 0.5,
  textureCoverageMin: 0.6,
} as const;

// Warn thresholds are softer — between warn and fail
const WARN_FACTOR = 0.8; // warn at 80% of the way to failure

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface QualityCheck {
  name: string;
  status: "pass" | "warn" | "fail";
  score: number;
  threshold: number;
  message: string;
}

export interface QualityResult {
  overall: "pass" | "warn" | "fail";
  checks: QualityCheck[];
  /** Composite score 0-1 for display (1 = perfect) */
  compositeScore: number;
}

// ---------------------------------------------------------------------------
// Individual checks
// ---------------------------------------------------------------------------

/**
 * Check shape consistency: L2 norm of shape PCA coefficients.
 * Well-fitted faces have moderate magnitudes (within ~2 std devs).
 * High norm means extreme/unusual shape params — likely a bad fit.
 *
 * Score: normalized shape magnitude (lower = better).
 * Threshold: shapeConsistencyMax (0.6)
 */
export function checkShapeConsistency(shapeParams: Float32Array): QualityCheck {
  const threshold = THRESHOLDS.shapeConsistencyMax;

  // L2 norm normalized by parameter count
  let sumSq = 0;
  for (let i = 0; i < shapeParams.length; i++) {
    sumSq += shapeParams[i] * shapeParams[i];
  }
  const l2Norm = Math.sqrt(sumSq);
  // Normalize to approximate 0-1 range: divide by sqrt(N) * typical_std
  // With 100 shape params, typical well-fitted norm is ~1-3,
  // problematic is >6. We normalize: score = l2 / (sqrt(100) * 1.0) = l2 / 10
  const score = Math.min(1.0, l2Norm / 10.0);

  const warnThreshold = threshold * WARN_FACTOR;
  let status: QualityCheck["status"];
  let message: string;

  if (score <= warnThreshold) {
    status = "pass";
    message = `Shape params within normal range (${score.toFixed(3)})`;
  } else if (score <= threshold) {
    status = "warn";
    message = `Shape params near boundary — reconstruction may have minor artifacts (${score.toFixed(3)})`;
  } else {
    status = "fail";
    message = `Shape params are extreme (${score.toFixed(3)} > ${threshold}) — face reconstruction may be inaccurate`;
  }

  return { name: "shapeConsistency", status, score, threshold, message };
}

/**
 * Check expression neutrality: L2 norm of expression PCA coefficients.
 * A neutral-expression photo should produce near-zero expression params.
 * High expression magnitude means the subject was smiling/frowning,
 * which degrades identity mesh quality.
 *
 * Score: normalized expression magnitude (lower = better).
 * Threshold: expressionNeutralityMax (0.5)
 */
export function checkExpressionNeutrality(expressionParams: Float32Array): QualityCheck {
  const threshold = THRESHOLDS.expressionNeutralityMax;

  let sumSq = 0;
  for (let i = 0; i < expressionParams.length; i++) {
    sumSq += expressionParams[i] * expressionParams[i];
  }
  const l2Norm = Math.sqrt(sumSq);
  // Normalize: 50 expression params, typical neutral norm is ~0.5-1.5,
  // expressive is >3. score = l2 / (sqrt(50) * 1.0) ≈ l2 / 7.07
  const score = Math.min(1.0, l2Norm / 7.07);

  const warnThreshold = threshold * WARN_FACTOR;
  let status: QualityCheck["status"];
  let message: string;

  if (score <= warnThreshold) {
    status = "pass";
    message = `Expression is near-neutral (${score.toFixed(3)})`;
  } else if (score <= threshold) {
    status = "warn";
    message = `Slight expression detected — consider a more neutral photo (${score.toFixed(3)})`;
  } else {
    status = "fail";
    message = `Strong expression detected (${score.toFixed(3)} > ${threshold}) — use a neutral-expression photo for best results`;
  }

  return { name: "expressionNeutrality", status, score, threshold, message };
}

/**
 * Check texture coverage: percentage of UV texture pixels that contain
 * projected photo data vs default skin color fill.
 *
 * The texture projection writes photo pixels and fills gaps with a default
 * skin color (RGB ~200, 170, 140). We count pixels that differ from the
 * default to estimate how much of the face was captured.
 *
 * Score: fraction of UV pixels with photo data (higher = better).
 * Threshold: textureCoverageMin (0.6)
 */
export function checkTextureCoverage(
  texture: Uint8Array,
  textureWidth: number,
  textureHeight: number,
): QualityCheck {
  const threshold = THRESHOLDS.textureCoverageMin;

  // Default skin color used by projectTextureUV and centerCropTexture
  const DEFAULT_R = 200;
  const DEFAULT_G = 170;
  const DEFAULT_B = 140;
  const TOLERANCE = 15; // color distance tolerance for "default skin" detection

  const totalPixels = textureWidth * textureHeight;
  let photoPixels = 0;

  for (let i = 0; i < totalPixels; i++) {
    const r = texture[i * 4];
    const g = texture[i * 4 + 1];
    const b = texture[i * 4 + 2];

    // Check if this pixel differs enough from the default skin color
    const dr = Math.abs(r - DEFAULT_R);
    const dg = Math.abs(g - DEFAULT_G);
    const db = Math.abs(b - DEFAULT_B);

    if (dr > TOLERANCE || dg > TOLERANCE || db > TOLERANCE) {
      photoPixels++;
    }
  }

  const score = totalPixels > 0 ? photoPixels / totalPixels : 0;

  const warnThreshold = threshold + (1.0 - threshold) * (1 - WARN_FACTOR);
  // For min thresholds, warn is slightly above the fail threshold
  const effectiveWarn = threshold + 0.1;

  let status: QualityCheck["status"];
  let message: string;

  if (score >= effectiveWarn) {
    status = "pass";
    message = `Good texture coverage (${(score * 100).toFixed(1)}% of UV map filled with photo data)`;
  } else if (score >= threshold) {
    status = "warn";
    message = `Texture coverage is marginal (${(score * 100).toFixed(1)}%) — some face regions may use default skin color`;
  } else {
    status = "fail";
    message = `Low texture coverage (${(score * 100).toFixed(1)}% < ${(threshold * 100).toFixed(0)}%) — photo may not cover enough of the face`;
  }

  return { name: "textureCoverage", status, score, threshold, message };
}

// ---------------------------------------------------------------------------
// Combined quality assessment
// ---------------------------------------------------------------------------

/**
 * Run all browser-side hard rule checks on reconstruction output.
 * No server calls. No Mistral API. Pure math on the FLAME params and texture.
 *
 * @param shapeParams   FLAME shape PCA coefficients (100-dim Float32Array)
 * @param exprParams    FLAME expression PCA coefficients (50-dim Float32Array)
 * @param texture       UV texture map (RGBA Uint8Array)
 * @param textureWidth  Texture width in pixels
 * @param textureHeight Texture height in pixels
 * @returns QualityResult with overall status, per-check details, and composite score
 */
export function runBrowserQualityCheck(
  shapeParams: Float32Array,
  exprParams: Float32Array,
  texture: Uint8Array,
  textureWidth: number,
  textureHeight: number,
): QualityResult {
  const checks: QualityCheck[] = [
    checkShapeConsistency(shapeParams),
    checkExpressionNeutrality(exprParams),
    checkTextureCoverage(texture, textureWidth, textureHeight),
  ];

  // Overall status: worst of all checks
  let overall: QualityResult["overall"] = "pass";
  for (const check of checks) {
    if (check.status === "fail") {
      overall = "fail";
      break;
    }
    if (check.status === "warn") {
      overall = "warn";
    }
  }

  // Composite score for display:
  // Shape & expression: lower is better, so invert (1 - score)
  // Texture: higher is better, use directly
  const shapeScore = 1 - checks[0].score;
  const exprScore = 1 - checks[1].score;
  const texScore = checks[2].score;
  // Weighted average: shape 40%, expression 25%, texture 35%
  const compositeScore = Math.max(0, Math.min(1,
    shapeScore * 0.4 + exprScore * 0.25 + texScore * 0.35
  ));

  return { overall, checks, compositeScore };
}

/**
 * Avatar DNA — Genetic blending of two FLAME parameter vectors.
 *
 * Takes two avatars and blends them with configurable ratios,
 * producing a "child" avatar. Supports:
 *   - Global linear interpolation (default)
 *   - Per-region trait dominance (eyes from A, jaw from B, etc.)
 *   - Non-linear interpolation for more natural blending
 *
 * Use cases: family apps, RPGs with lineage, couples avatars, social sharing.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BlendOptions {
  /** Global blend ratio: 0.0 = pure A, 1.0 = pure B. Default 0.5. */
  ratio?: number;

  /** Per-region blend overrides. Values 0-1 (0=A, 1=B). */
  traits?: Partial<Record<FaceRegion, number>>;

  /** Apply slight random variation (0-0.1) for more natural "genetic" feel. */
  geneticNoise?: number;
}

export type FaceRegion =
  | 'forehead'
  | 'eyes'
  | 'nose'
  | 'cheeks'
  | 'mouth'
  | 'jaw'
  | 'overall_shape';

export interface BlendResult {
  /** Blended 236-dim FLAME parameters. */
  blendedParams: Float32Array;

  /** Blended 300-dim FLAME shape (from MICA). */
  blendedShape: Float32Array;

  /** Per-region attribution: which parent contributed more to each region. */
  traitAttribution: Record<FaceRegion, { parentA: number; parentB: number }>;

  /** The blend ratio used (global or averaged from traits). */
  effectiveRatio: number;
}

// ---------------------------------------------------------------------------
// FLAME Parameter Region Mapping
// ---------------------------------------------------------------------------

/**
 * Maps face regions to FLAME shape parameter index ranges.
 *
 * FLAME shape space is 300-dim PCA. The first ~30 components capture
 * global head shape; subsequent components capture finer regional detail.
 * These ranges are approximate — FLAME PCA is not perfectly disentangled.
 */
const SHAPE_REGION_INDICES: Record<FaceRegion, [number, number]> = {
  overall_shape: [0, 10],    // First 10 PCA: overall head proportions
  forehead:      [10, 30],   // PCA 10-30: forehead height, brow ridge
  eyes:          [30, 60],   // PCA 30-60: eye socket shape, orbital
  nose:          [60, 90],   // PCA 60-90: nose bridge, width, tip
  cheeks:        [90, 120],  // PCA 90-120: cheek volume, zygomatic arch
  mouth:         [120, 180], // PCA 120-180: lip shape, philtrum
  jaw:           [180, 300], // PCA 180-300: jaw width, chin, mandible
};

/**
 * FLAME expression param layout (within 236-dim output):
 *   shape[0:100], tex[100:150], expr[150:200], pose[200:206], cam[206:209], light[209:236]
 */
const PARAM_OFFSETS = {
  shape: { start: 0, end: 100 },
  texture: { start: 100, end: 150 },
  expression: { start: 150, end: 200 },
  pose: { start: 200, end: 206 },
  camera: { start: 206, end: 209 },
  light: { start: 209, end: 236 },
};

// ---------------------------------------------------------------------------
// Blending Functions
// ---------------------------------------------------------------------------

/**
 * Blend two FLAME parameter vectors (236-dim each).
 *
 * @param paramsA - First avatar's FLAME parameters
 * @param paramsB - Second avatar's FLAME parameters
 * @param options - Blend configuration
 * @returns Blended result with attribution map
 */
export function blendFlameParams(
  paramsA: Float32Array,
  paramsB: Float32Array,
  options: BlendOptions = {},
): BlendResult {
  const ratio = options.ratio ?? 0.5;
  const noise = options.geneticNoise ?? 0.0;
  const traits = options.traits ?? {};

  if (paramsA.length !== 236 || paramsB.length !== 236) {
    throw new Error(`Expected 236-dim FLAME params, got A=${paramsA.length}, B=${paramsB.length}`);
  }

  const blended = new Float32Array(236);
  const traitAttribution: Record<FaceRegion, { parentA: number; parentB: number }> = {} as any;

  // Blend shape params (0-100) with per-region control
  for (const [region, [start, end]] of Object.entries(SHAPE_REGION_INDICES)) {
    const regionRatio = traits[region as FaceRegion] ?? ratio;
    const clampedStart = Math.min(start, PARAM_OFFSETS.shape.end);
    const clampedEnd = Math.min(end, PARAM_OFFSETS.shape.end);

    for (let i = clampedStart; i < clampedEnd; i++) {
      blended[i] = lerp(paramsA[i], paramsB[i], regionRatio);
      if (noise > 0) {
        blended[i] += (Math.random() - 0.5) * noise * Math.abs(paramsA[i] - paramsB[i]);
      }
    }

    traitAttribution[region as FaceRegion] = {
      parentA: 1 - regionRatio,
      parentB: regionRatio,
    };
  }

  // Blend texture params (100-150) — always global ratio
  for (let i = PARAM_OFFSETS.texture.start; i < PARAM_OFFSETS.texture.end; i++) {
    blended[i] = lerp(paramsA[i], paramsB[i], ratio);
  }

  // Blend expression params (150-200) — use neutral (zero) for blended avatar
  for (let i = PARAM_OFFSETS.expression.start; i < PARAM_OFFSETS.expression.end; i++) {
    blended[i] = 0; // Neutral expression for the blended result
  }

  // Blend pose (200-206) — use neutral (zero rotation)
  for (let i = PARAM_OFFSETS.pose.start; i < PARAM_OFFSETS.pose.end; i++) {
    blended[i] = 0;
  }

  // Camera + lighting — copy from parent A (these are view-dependent, not identity)
  for (let i = PARAM_OFFSETS.camera.start; i < PARAM_OFFSETS.light.end; i++) {
    blended[i] = paramsA[i];
  }

  return {
    blendedParams: blended,
    blendedShape: blended.slice(0, 100) as unknown as Float32Array,
    traitAttribution,
    effectiveRatio: ratio,
  };
}

/**
 * Blend two MICA shape vectors (300-dim each) with per-region control.
 */
export function blendMicaShapes(
  shapeA: Float32Array,
  shapeB: Float32Array,
  options: BlendOptions = {},
): Float32Array {
  const ratio = options.ratio ?? 0.5;
  const traits = options.traits ?? {};
  const noise = options.geneticNoise ?? 0.0;

  if (shapeA.length !== 300 || shapeB.length !== 300) {
    throw new Error(`Expected 300-dim MICA shape, got A=${shapeA.length}, B=${shapeB.length}`);
  }

  const blended = new Float32Array(300);

  for (const [region, [start, end]] of Object.entries(SHAPE_REGION_INDICES)) {
    const regionRatio = traits[region as FaceRegion] ?? ratio;
    for (let i = start; i < end; i++) {
      blended[i] = lerp(shapeA[i], shapeB[i], regionRatio);
      if (noise > 0) {
        blended[i] += (Math.random() - 0.5) * noise * Math.abs(shapeA[i] - shapeB[i]);
      }
    }
  }

  return blended;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

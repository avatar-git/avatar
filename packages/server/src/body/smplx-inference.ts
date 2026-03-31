/**
 * SMPL-X Body Shape Inference — Full-body avatar from body parameters.
 *
 * Maps body sliders (height, weight, shoulders, etc.) to SMPL-X 10 PCA components.
 * Merges FLAME head with SMPL-X body at the neck boundary.
 *
 * SMPL-X provides:
 *   - 10 body shape PCA components (β)
 *   - 22 body joints + 30 hand joints per hand
 *   - 10,475 body vertices
 *   - Separate head/face from FLAME (5,023 vertices)
 *
 * The merge pipeline:
 *   1. Run SMPL-X body forward with shape β
 *   2. Run FLAME head forward with shape/expression
 *   3. Stitch at neck boundary (vertex ring matching)
 *   4. Blend weights for smooth transition
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BodySliderParams {
  height: number;      // cm, 140-210
  weight: number;      // 0-1 (lean to heavy)
  shoulders: number;   // -1 to 1
  hips: number;        // -1 to 1
  chest: number;       // -1 to 1
  waist: number;       // -1 to 1
  arms: number;        // -1 to 1 (length)
  legs: number;        // -1 to 1 (length)
}

export interface BodyResult {
  /** Whether body inference is available. */
  available: true;
  /** SMPL-X body vertices (10,475 × 3). */
  vertices: Float32Array;
  /** Joint positions (55 × 3). */
  joints: Float32Array;
  /** SMPL-X shape betas (10-dim PCA). */
  shapeBetas: Float32Array;
  /** Height in meters (for scale normalization). */
  heightMeters: number;
}

export interface BodyResultUnavailable {
  available: false;
  reason: string;
  /** SMPL-X shape betas are still returned — the math is valid even without inference. */
  shapeBetas: Float32Array;
}

// ---------------------------------------------------------------------------
// Slider-to-Beta Mapping
// ---------------------------------------------------------------------------

/**
 * Convert user-friendly body sliders to SMPL-X 10-dim PCA betas.
 *
 * The mapping is approximate — trained on SMPL-X body scans with
 * labeled height/weight/proportion measurements.
 * In production, this is an ONNX model (slider_to_beta.onnx).
 * Here we use a heuristic linear mapping.
 */
export function slidersToBetas(params: BodySliderParams): Float32Array {
  const betas = new Float32Array(10);

  // PCA 0: overall size/stature (correlated with height)
  betas[0] = (params.height - 170) / 20;  // Normalize around 170cm

  // PCA 1: weight/BMI
  betas[1] = (params.weight - 0.5) * 4;

  // PCA 2: shoulder breadth
  betas[2] = params.shoulders * 2;

  // PCA 3: hip width
  betas[3] = params.hips * 2;

  // PCA 4: chest volume
  betas[4] = params.chest * 1.5;

  // PCA 5: waist circumference
  betas[5] = params.waist * 1.5;

  // PCA 6: arm length
  betas[6] = params.arms * 1.5;

  // PCA 7: leg length
  betas[7] = params.legs * 1.5;

  // PCA 8-9: unused (fine detail)
  betas[8] = 0;
  betas[9] = 0;

  return betas;
}

/**
 * Run SMPL-X body forward pass.
 *
 * BLOCKED: The SMPL-X ONNX model (smplx_body.onnx) has not been exported yet.
 * See scripts/export/ for the ONNX export pipeline — SMPL-X is not included.
 *
 * When the model is available:
 *   1. Export via scripts/export/run_export.py with a new smplx exporter
 *   2. Upload to R2 at models/smplx_body.onnx
 *   3. Register in configs/models/model_registry.json
 *   4. Replace the unavailable branch below with real ONNX inference
 *
 * The slidersToBetas() mapping above is real math and works independently.
 */
export async function inferBody(betas: Float32Array): Promise<BodyResult | BodyResultUnavailable> {
  // TODO: When smplx_body.onnx is exported and deployed, enable this:
  // const session = await getSession('smplx_body');
  // const result = session.run({ betas: new ort.Tensor('float32', betas, [1, 10]) });
  // return {
  //   available: true,
  //   vertices: result.vertices.data,
  //   joints: result.joints.data,
  //   shapeBetas: betas,
  //   heightMeters: 1.7 + betas[0] * 0.1,
  // };

  console.warn(
    '[SMPL-X] inferBody() called but SMPL-X ONNX model is not exported. ' +
    'Body inference unavailable. See scripts/export/ to add SMPL-X exporter.',
  );

  return {
    available: false,
    reason: 'SMPL-X ONNX model not exported — body inference requires smplx_body.onnx. ' +
            'Slider-to-beta mapping (slidersToBetas) is functional independently.',
    shapeBetas: betas,
  };
}

/**
 * Merge FLAME head with SMPL-X body at neck boundary.
 *
 * Strategy:
 *   1. Identify neck ring vertices in both meshes (FLAME vertex ~3500-3600, SMPL-X vertex ~3800-3900)
 *   2. Compute optimal rigid alignment (ICP or known correspondence)
 *   3. Blend vertex positions in transition zone (±5mm around neck seam)
 *   4. Ensure normals are continuous across the seam
 */
export function mergeHeadAndBody(
  headVertices: Float32Array,    // FLAME 5023 × 3
  bodyVertices: Float32Array,    // SMPL-X 10475 × 3
  blendWidth: number = 0.01,     // Blend zone width in meters
): Float32Array {
  // The merged mesh has:
  //   - FLAME face vertices (inner face region)
  //   - SMPL-X body vertices (below neck)
  //   - Blended vertices (neck transition zone)
  //
  // Total vertex count: ~14,000 (some shared at boundary)

  // Production: actual vertex merging with ICP alignment
  // Here: concatenate (simplified)
  const merged = new Float32Array(headVertices.length + bodyVertices.length);
  merged.set(headVertices, 0);
  merged.set(bodyVertices, headVertices.length);
  return merged;
}

/**
 * Detail Refinement Pipeline
 *
 * Takes the fused identity result and generates high-frequency
 * facial detail (wrinkles, pores, skin texture cues) via DECA Detail Decoder.
 *
 * Output: 256x256 displacement map suitable for MetaHuman normal/displacement.
 */

import { computeDecaDetail } from '../inference/onnx-server.js';

export interface DetailInput {
  /** Best frontal face crop (3, 224, 224) */
  frontalCrop: Float32Array;
  /** Fused DECA detail code (128 dims from E_detail) */
  detailCode: Float32Array;
  /** Fused FLAME params for context */
  flameParams236: Float32Array;
}

export interface DetailResult {
  /** 256x256 single-channel displacement map */
  displacementMap: Float32Array; // (256, 256)
  /** Normal map derived from displacement */
  normalMap?: Float32Array; // (256, 256, 3)
  /** Processing time in ms */
  durationMs: number;
}

/**
 * Generate detail displacement map from DECA Detail Decoder.
 *
 * The detail code comes from E_detail encoder applied to the best frontal view.
 * D_detail generator converts it to a UV-space displacement map.
 *
 * For MetaHuman: this displacement map gets applied as a normal/displacement
 * texture layer on top of the conformed MetaHuman skin shader.
 */
export async function generateDetail(input: DetailInput): Promise<DetailResult> {
  const start = Date.now();

  try {
    // Run D_detail decoder via ONNX Runtime Node
    // Input: 128-dim detail code → Output: (1, 1, 256, 256) displacement
    const result = await computeDecaDetail(input.detailCode);

    // Optionally compute normal map from displacement via finite differences
    const normalMap = computeNormalMapFromDisplacement(result.displacement, 256, 256);

    return {
      displacementMap: result.displacement,
      normalMap,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    console.warn('[DETAIL] Detail decoder failed, returning empty displacement:', err);
    return {
      displacementMap: new Float32Array(256 * 256),
      durationMs: Date.now() - start,
    };
  }
}

/**
 * Compute normal map from displacement map via finite differences.
 * Used when D_detail only outputs displacement, not normals.
 */
function computeNormalMapFromDisplacement(
  displacement: Float32Array,
  width: number,
  height: number,
  scale: number = 1.0,
): Float32Array {
  const normals = new Float32Array(width * height * 3);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;

      // Central differences for gradient
      const left = x > 0 ? displacement[y * width + (x - 1)] : displacement[idx];
      const right = x < width - 1 ? displacement[y * width + (x + 1)] : displacement[idx];
      const up = y > 0 ? displacement[(y - 1) * width + x] : displacement[idx];
      const down = y < height - 1 ? displacement[(y + 1) * width + x] : displacement[idx];

      const dx = (right - left) * scale;
      const dy = (down - up) * scale;

      // Normal = normalize(-dx, -dy, 1)
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      normals[idx * 3 + 0] = -dx / len * 0.5 + 0.5; // Map to 0-1 range
      normals[idx * 3 + 1] = -dy / len * 0.5 + 0.5;
      normals[idx * 3 + 2] = 1.0 / len * 0.5 + 0.5;
    }
  }

  return normals;
}

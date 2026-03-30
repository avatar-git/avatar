/**
 * FLAME Parameter Decomposer
 *
 * Splits the flat output vector from the DECA encoder into named parameter groups.
 * The encoder outputs a single flat vector. This function unpacks it.
 *
 * FLAME model (standard DECA):
 *   shape(100) + tex(50) + exp(50) + pose(6) + cam(3) + light(27) = 236 dims
 */

export interface FLAMEParamsRaw {
  /** Identity shape PCA coefficients */
  shape: Float32Array;
  /** Texture PCA coefficients */
  texture: Float32Array;
  /** Expression PCA coefficients */
  expression: Float32Array;
  /** Pose: [global_rot(3), jaw_rot(3)] */
  pose: Float32Array;
  /** Camera: [scale, tx, ty] */
  camera: Float32Array;
  /** SH lighting: 9 bands × 3 RGB = 27 */
  light: Float32Array;
}

/** Standard FLAME parameter layout (DECA convention) */
const FLAME_PARAM_LAYOUT = {
  shape: { offset: 0, length: 100 },
  texture: { offset: 100, length: 50 },
  expression: { offset: 150, length: 50 },
  pose: { offset: 200, length: 6 },
  camera: { offset: 206, length: 3 },
  light: { offset: 209, length: 27 },
  // Total: 236
} as const;

/**
 * Decompose a flat FLAME parameter vector into named groups.
 *
 * @param flatParams Flat Float32Array from encoder output (236 dims for FLAME)
 * @returns Named parameter groups
 */
export function decomposeParams(flatParams: Float32Array): FLAMEParamsRaw {
  const layout = FLAME_PARAM_LAYOUT;
  return {
    shape: flatParams.slice(layout.shape.offset, layout.shape.offset + layout.shape.length),
    texture: flatParams.slice(layout.texture.offset, layout.texture.offset + layout.texture.length),
    expression: flatParams.slice(layout.expression.offset, layout.expression.offset + layout.expression.length),
    pose: flatParams.slice(layout.pose.offset, layout.pose.offset + layout.pose.length),
    camera: flatParams.slice(layout.camera.offset, layout.camera.offset + layout.camera.length),
    light: flatParams.slice(layout.light.offset, layout.light.offset + layout.light.length),
  };
}

/**
 * Compose named parameter groups back into a flat vector.
 * Inverse of decomposeParams.
 */
export function composeParams(params: FLAMEParamsRaw): Float32Array {
  const layout = FLAME_PARAM_LAYOUT;
  const totalLength = layout.light.offset + layout.light.length;
  const result = new Float32Array(totalLength);
  result.set(params.shape, layout.shape.offset);
  result.set(params.texture, layout.texture.offset);
  result.set(params.expression, layout.expression.offset);
  result.set(params.pose, layout.pose.offset);
  result.set(params.camera, layout.camera.offset);
  result.set(params.light, layout.light.offset);
  return result;
}

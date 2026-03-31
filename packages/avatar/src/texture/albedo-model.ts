/**
 * AlbedoMM — Morphable Albedo Texture Model
 *
 * Port from vendor/AlbedoMM/ (Scala → TypeScript for browser):
 *   vendor/AlbedoMM/scala/src/main/scala/faces/lib/AlbedoMoMo.scala
 *   vendor/AlbedoMM/scala/src/main/scala/faces/lib/ParametricAlbedoModel.scala
 *
 * The model is a PCA-based statistical texture model with:
 *   - mean: (3*V,) mean diffuse albedo per vertex (linear sRGB)
 *   - tex_dir: (n_components, 3*V) PCA basis vectors
 *   - tex_ev: (n_components,) PCA eigenvalues (variances)
 *
 * For FLAME topology (5023 vertices):
 *   mean shape: (15069,) = 5023 * 3 (RGB per vertex)
 *   basis shape: (n_tex, 15069)
 *
 * Albedo generation:
 *   albedo = mean + Σᵢ coeffᵢ × sqrt(eigenvalueᵢ) × basisᵢ
 *
 * From photometric_optimization/models/FLAME.py FLAMETex class:
 *   self.register_buffer('texture_mean', texture_model['mean'])
 *   self.register_buffer('texture_basis', texture_model['tex_dir'])
 *   self.register_buffer('texture_std', texture_model['tex_var'].sqrt())
 *
 * For browser: Load from tex_mean.bin + tex_tex_dir.bin (exported by export_flame_data.py)
 * The texture PCA operates in UV space (512×512×3) not per-vertex.
 *
 * NOTE: tex_tex_dir.bin is 600MB (200 PCA components at 512×512×3).
 * For browser delivery, we use only first 50 components downsampled to 256×256 = ~37MB.
 * Or use per-vertex albedo from AlbedoMM FLAME release (~500KB).
 */

export interface AlbedoModelData {
  /** Mean texture: (H, W, 3) or (V*3,) flattened float32 */
  mean: Float32Array;
  /** PCA directions: (n_tex, H*W*3) or (n_tex, V*3) float32 */
  basis: Float32Array;
  /** PCA standard deviations (eigenvalues^0.5): (n_tex,) float32 */
  std?: Float32Array;
  /** Number of PCA components available */
  numComponents: number;
  /** Whether this operates in UV space or per-vertex */
  mode: 'uv' | 'vertex';
  /** Resolution if UV mode */
  resolution?: number;
}

export class AlbedoModel {
  private data: AlbedoModelData;

  constructor(data: AlbedoModelData) {
    this.data = data;
  }

  /**
   * Generate albedo from PCA coefficients.
   *
   * From FLAMETex.forward():
   *   texture = self.texture_mean + (self.texture_basis * coeff).sum(dim=1)
   *
   * @param coefficients PCA weights (n_tex,) — typically sampled or predicted
   * @returns Albedo texture as float32 array (RGB, linear sRGB)
   */
  generate(coefficients: Float32Array): Float32Array {
    const { mean, basis, std, numComponents } = this.data;
    const numPixels = mean.length; // H*W*3 or V*3

    const result = new Float32Array(numPixels);
    result.set(mean);

    const nComp = Math.min(coefficients.length, numComponents);
    for (let c = 0; c < nComp; c++) {
      const weight = std ? coefficients[c] * std[c] : coefficients[c];
      if (Math.abs(weight) < 1e-8) continue;

      const basisOffset = c * numPixels;
      for (let p = 0; p < numPixels; p++) {
        result[p] += weight * basis[basisOffset + p];
      }
    }

    // Clamp to [0, 1] (valid albedo range)
    for (let p = 0; p < numPixels; p++) {
      result[p] = Math.max(0, Math.min(1, result[p]));
    }

    return result;
  }

  /**
   * Convert linear sRGB albedo to sRGB (gamma correction).
   * For display in browser canvas / Three.js texture.
   */
  static linearToSRGB(linear: Float32Array): Uint8Array {
    const srgb = new Uint8Array(linear.length);
    for (let i = 0; i < linear.length; i++) {
      const v = linear[i];
      // sRGB gamma: linear → sRGB
      const s = v <= 0.0031308
        ? 12.92 * v
        : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
      srgb[i] = Math.round(Math.max(0, Math.min(255, s * 255)));
    }
    return srgb;
  }
}

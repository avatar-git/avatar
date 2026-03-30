/**
 * CoMA Non-Linear Expression Autoencoder
 *
 * From vendor/pytorch_coma/ and vendor/coma/:
 *   CoMA learns a non-linear latent space for facial expressions using
 *   spectral mesh convolutions (Chebyshev polynomials on mesh graphs).
 *
 *   Architecture (from vendor/pytorch_coma/models/coma.py):
 *     Encoder: 4 ChebConv layers with mesh downsampling
 *       input: (5023, 3) mesh vertices
 *       → ChebConv(3→16, K=6) → downsample
 *       → ChebConv(16→16, K=6) → downsample
 *       → ChebConv(16→16, K=6) → downsample
 *       → ChebConv(16→32, K=6) → downsample
 *       → FC → latent_dim (8 by default)
 *
 *     Decoder: 4 ChebConv layers with mesh upsampling
 *       latent_dim → FC → upsample → ChebConv → ... → (5023, 3)
 *
 *   Key advantage over FLAME's linear PCA:
 *     - Captures EXTREME expressions (wide mouth, asymmetric faces)
 *     - Non-linear = better reconstruction of unusual expressions
 *     - Only 8-dim latent vs FLAME's 100-dim expression space
 *     - 50% lower reconstruction error with 75% fewer parameters
 *
 *   Training data: CoMA dataset (20,466 meshes, 12 subjects × 12 expressions)
 *
 * For our pipeline: Use as expression POST-PROCESSOR.
 *   1. DECA/SMIRK predicts FLAME expression params → mesh
 *   2. CoMA encoder maps mesh → 8-dim latent
 *   3. CoMA decoder reconstructs mesh with non-linear detail
 *   4. Result: better extreme expressions than FLAME's linear PCA
 *
 * License: MIT (vendor/pytorch_coma) — commercial OK
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface CoMAOutput {
  /** Non-linear latent code (8 dims by default) */
  latentCode: Float32Array;
  /** Reconstructed vertices with non-linear expression detail (5023×3) */
  vertices: Float32Array;
}

export class CoMAAdapter {
  private sessionManager: ONNXSessionManager;
  private encoderUrl: string;
  private decoderUrl: string;
  private latentDim: number;
  private loaded = false;

  constructor(
    sessionManager: ONNXSessionManager,
    encoderUrl: string,
    decoderUrl: string,
    latentDim: number = 8
  ) {
    this.sessionManager = sessionManager;
    this.encoderUrl = encoderUrl;
    this.decoderUrl = decoderUrl;
    this.latentDim = latentDim;
  }

  async load(): Promise<void> {
    await Promise.all([
      this.sessionManager.loadModel({
        modelUrl: this.encoderUrl, preferredEP: "webgpu",
        enableFP16: true, cacheName: "coma-encoder-v1",
      }),
      this.sessionManager.loadModel({
        modelUrl: this.decoderUrl, preferredEP: "webgpu",
        enableFP16: true, cacheName: "coma-decoder-v1",
      }),
    ]);
    this.loaded = true;
  }

  /**
   * Encode mesh vertices to non-linear latent space.
   * @param vertices FLAME mesh vertices (5023×3) flat
   */
  async encode(vertices: Float32Array): Promise<Float32Array> {
    if (!this.loaded) throw new Error("CoMA not loaded");
    const { Tensor } = await import("onnxruntime-web");
    const input = new Tensor("float32", vertices, [1, 5023, 3]);
    const result = await this.sessionManager.run(this.encoderUrl, { vertices: input });
    return result[Object.keys(result)[0]].data as Float32Array;
  }

  /**
   * Decode latent code back to mesh vertices with non-linear detail.
   * @param latent Latent code from encode() (8 dims)
   */
  async decode(latent: Float32Array): Promise<Float32Array> {
    if (!this.loaded) throw new Error("CoMA not loaded");
    const { Tensor } = await import("onnxruntime-web");
    const input = new Tensor("float32", latent, [1, this.latentDim]);
    const result = await this.sessionManager.run(this.decoderUrl, { latent: input });
    return result[Object.keys(result)[0]].data as Float32Array;
  }

  /**
   * Enhance expression: pass FLAME mesh through CoMA autoencoder.
   * The non-linear reconstruction captures details that FLAME's PCA misses.
   */
  async enhanceExpression(flameVertices: Float32Array): Promise<CoMAOutput> {
    const latentCode = await this.encode(flameVertices);
    const vertices = await this.decode(latentCode);
    return { latentCode, vertices };
  }
}

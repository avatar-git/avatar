/**
 * DECA Detail Decoder — ONNX Inference Wrapper
 *
 * Generates UV displacement maps for fine-grained surface detail (wrinkles, pores).
 * Input: detail_code(128) + expression(50) + jaw_pose(3) = 181 dims
 * Output: (1, 1, 256, 256) UV displacement map
 *
 * Optional — only used for Tier 2+ quality. Skip on low-end devices.
 */

import * as ort from "onnxruntime-web";
import { ONNXSessionManager } from "../runtime/onnx-loader";

export class DECADetailDecoder {
  private sessionManager: ONNXSessionManager;
  private modelUrl: string;
  private loaded = false;

  constructor(sessionManager: ONNXSessionManager, modelUrl: string) {
    this.sessionManager = sessionManager;
    this.modelUrl = modelUrl;
  }

  async load(): Promise<void> {
    await this.sessionManager.loadModel({
      modelUrl: this.modelUrl,
      preferredEP: "webgpu",
      enableFP16: true,
      cacheName: "deca-models-v1",
    });
    this.loaded = true;
  }

  /**
   * Generate UV displacement map from detail code + expression + jaw pose.
   *
   * @param detailCode Detail latent code from detail encoder (128 dims)
   * @param expression FLAME expression params (50 dims)
   * @param jawPose Jaw rotation axis-angle (3 dims)
   * @returns UV displacement map as Float32Array (256 × 256)
   */
  async decode(
    detailCode: Float32Array,
    expression: Float32Array,
    jawPose: Float32Array
  ): Promise<Float32Array> {
    if (!this.loaded) {
      throw new Error("Detail decoder not loaded. Call load() first.");
    }

    // Concatenate inputs: detail(128) + exp(50) + jaw(3) = 181
    const input = new Float32Array(128 + 50 + 3);
    input.set(detailCode, 0);
    input.set(expression.slice(0, 50), 128);
    input.set(jawPose.slice(0, 3), 178);

    const inputTensor = new ort.Tensor("float32", input, [1, 181]);
    const results = await this.sessionManager.run(this.modelUrl, {
      input: inputTensor,
    });

    const outputKey = Object.keys(results)[0];
    return results[outputKey].data as Float32Array;
  }
}

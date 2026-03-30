/**
 * Identity Encoder — InsightFace ArcFace ONNX Adapter
 *
 * Based on REAL source code from:
 *   vendor/insightface/python-package/insightface/model_zoo/arcface_onnx.py
 *   vendor/insightface/python-package/insightface/model_zoo/model_zoo.py
 *
 * From arcface_onnx.py lines 19-59 (ArcFaceONNX.__init__):
 *   - Detects normalization from model graph: if Sub+Mul nodes exist → mean=0, std=1
 *     else → mean=127.5, std=127.5
 *   - self.input_size = tuple(input_shape[2:4][::-1])  # e.g. (112, 112)
 *   - self.output_shape = outputs[0].shape  # (B, 512)
 *
 * From arcface_onnx.py lines 77-85 (ArcFaceONNX.get_feat):
 *   blob = cv2.dnn.blobFromImages(imgs, 1.0/self.input_std, input_size,
 *     (self.input_mean, self.input_mean, self.input_mean), swapRB=True)
 *   net_out = self.session.run(self.output_names, {self.input_name: blob})[0]
 *
 * From arcface_onnx.py lines 70-76 (ArcFaceONNX.compute_sim):
 *   sim = np.dot(feat1, feat2) / (norm(feat1) * norm(feat2))
 *
 * From model_zoo.py lines 55-56 (ModelRouter.get_model):
 *   ArcFace detected when: input_shape[2]>=112 and input_shape[2]%16==0
 *
 * Used for:
 *   - Identity consistency between selfie and generated avatar
 *   - Likeness verification across multi-photo sessions
 *   - Face identity embedding for template selection
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface IdentityEmbedding {
  /** 512-dim L2-normalized identity vector */
  embedding: Float32Array;
  /** Cosine similarity score with reference (0-1) */
  confidence: number;
}

export class IdentityEncoder {
  private sessionManager: ONNXSessionManager;
  private modelUrl: string;
  private loaded = false;

  /**
   * Input: (B, 3, 112, 112) — from arcface_onnx.py input_shape
   * Normalization: (img - 127.5) / 127.5 — standard ArcFace preprocessing
   * (from arcface_onnx.py lines 36-41: input_mean=127.5, input_std=127.5)
   */
  readonly inputSize = 112;
  readonly inputMean = 127.5;
  readonly inputStd = 127.5;

  constructor(sessionManager: ONNXSessionManager, modelUrl: string) {
    this.sessionManager = sessionManager;
    this.modelUrl = modelUrl;
  }

  async load(): Promise<void> {
    await this.sessionManager.loadModel({
      modelUrl: this.modelUrl,
      preferredEP: "webgpu",
      cacheName: "arcface-v1",
    });
    this.loaded = true;
  }

  /**
   * Compute identity embedding from an aligned face crop.
   *
   * Follows arcface_onnx.py get_feat() pattern:
   *   blob = blobFromImages(imgs, 1/127.5, (112,112), (127.5,127.5,127.5), swapRB=True)
   *   net_out = session.run(output_names, {input_name: blob})[0]
   *
   * @param faceCrop Aligned face image (ideally from InsightFace norm_crop)
   * @returns 512-dim L2-normalized embedding
   */
  async encode(faceCrop: ImageData): Promise<Float32Array> {
    if (!this.loaded) throw new Error("Identity encoder not loaded");

    const { Tensor } = await import("onnxruntime-web");
    const S = this.inputSize;

    // Preprocess: resize + normalize
    // From arcface_onnx.py: (img - 127.5) / 127.5, swapRB=True (BGR→RGB)
    // Since browser ImageData is already RGBA, no BGR swap needed
    const input = new Float32Array(3 * S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const srcX = Math.floor((x / S) * faceCrop.width);
        const srcY = Math.floor((y / S) * faceCrop.height);
        const srcIdx = (srcY * faceCrop.width + srcX) * 4;
        const dstIdx = y * S + x;

        input[0 * S * S + dstIdx] = (faceCrop.data[srcIdx] - this.inputMean) / this.inputStd;
        input[1 * S * S + dstIdx] = (faceCrop.data[srcIdx + 1] - this.inputMean) / this.inputStd;
        input[2 * S * S + dstIdx] = (faceCrop.data[srcIdx + 2] - this.inputMean) / this.inputStd;
      }
    }

    const inputTensor = new Tensor("float32", input, [1, 3, S, S]);
    const results = await this.sessionManager.run(this.modelUrl, {
      input: inputTensor,
    });

    const outputKey = Object.keys(results)[0];
    const embedding = new Float32Array(results[outputKey].data as Float32Array);

    // L2-normalize (from arcface_onnx.py get() → face.embedding is already L2-normed)
    const norm = Math.sqrt(embedding.reduce((sum, v) => sum + v * v, 0));
    if (norm > 0) {
      for (let i = 0; i < embedding.length; i++) embedding[i] /= norm;
    }

    return embedding;
  }

  /**
   * Compute cosine similarity between two identity embeddings.
   *
   * From arcface_onnx.py lines 70-76:
   *   sim = np.dot(feat1, feat2) / (norm(feat1) * norm(feat2))
   */
  static computeSimilarity(feat1: Float32Array, feat2: Float32Array): number {
    let dot = 0, norm1 = 0, norm2 = 0;
    for (let i = 0; i < feat1.length; i++) {
      dot += feat1[i] * feat2[i];
      norm1 += feat1[i] * feat1[i];
      norm2 += feat2[i] * feat2[i];
    }
    const denom = Math.sqrt(norm1) * Math.sqrt(norm2);
    return denom > 0 ? dot / denom : 0;
  }

  /**
   * Check if two face embeddings represent the same person.
   * Threshold: 0.4-0.5 for same person (standard ArcFace threshold).
   */
  static isSamePerson(feat1: Float32Array, feat2: Float32Array, threshold = 0.45): boolean {
    return IdentityEncoder.computeSimilarity(feat1, feat2) >= threshold;
  }
}

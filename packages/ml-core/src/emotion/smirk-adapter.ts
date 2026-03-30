/**
 * SMIRK Emotional Face Reconstruction Adapter
 *
 * Port of the inference pipeline from:
 *   vendor/smirk/src/smirk_encoder.py (SmirkEncoder, PoseEncoder, ShapeEncoder, ExpressionEncoder)
 *   vendor/smirk/src/smirk_generator.py (SmirkGenerator — photometric refinement U-Net)
 *
 * SMIRK Architecture (from real source):
 *   Three separate lightweight MobileNetV3 encoders running in parallel:
 *
 *   1. PoseEncoder: tf_mobilenetv3_small_minimal_100 (timm)
 *      → adaptive_avg_pool2d(1,1) → FC(feature_dim, 6)
 *      → Output split: pose_params(3) + cam(3)
 *      → cam[0] bias initialized to 7 (focal length prior)
 *
 *   2. ShapeEncoder: tf_mobilenetv3_large_minimal_100
 *      → adaptive_avg_pool2d(1,1) → FC(feature_dim, n_shape=300)
 *      → Weights/bias initialized to zero
 *
 *   3. ExpressionEncoder: tf_mobilenetv3_large_minimal_100
 *      → adaptive_avg_pool2d(1,1) → FC(feature_dim, n_exp+2+3=55)
 *      → Output split:
 *        expression_params(50): standard FLAME expression
 *        eyelid_params(2): clamped [0,1]
 *        jaw_params(3): jaw_x = ReLU (non-negative), jaw_y/z clamped [-0.2, 0.2]
 *
 *   Input: (B, 3, 224, 224) face crop
 *   Total output: (B, 361) = pose(3) + cam(3) + shape(300) + expr(50) + eyelid(2) + jaw(3)
 *
 * Why SMIRK for emotions:
 *   - Separate expression encoder allows emotional detail that generic DECA misses
 *   - Eyelid params capture subtle eye movements (not in ARKit 52)
 *   - Jaw constraints prevent unrealistic mouth openings
 *   - MobileNetV3 backbone = ~20MB total = browser-friendly
 *
 * For browser: Export as single ONNX (SmirkWrapper in export_deca_to_onnx.py)
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface SmirkOutput {
  /** Global head rotation (3 axis-angle) */
  pose: Float32Array;
  /** Camera params: [scale, tx, ty] */
  cam: Float32Array;
  /** FLAME shape identity (300 dims) */
  shape: Float32Array;
  /** FLAME expression (50 dims) */
  expression: Float32Array;
  /** Eyelid openness: [left, right] in [0, 1] */
  eyelid: Float32Array;
  /** Jaw rotation (3 axis-angle), jaw_x ≥ 0 */
  jaw: Float32Array;
}

export class SmirkAdapter {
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
      cacheName: "smirk-models-v1",
    });
    this.loaded = true;
  }

  /**
   * Run SMIRK emotional face encoding.
   *
   * @param imageTensor Preprocessed face crop (1, 3, 224, 224) float32
   * @returns FLAME parameters with emotional expression detail
   */
  async encode(imageTensor: Float32Array): Promise<SmirkOutput> {
    if (!this.loaded) throw new Error("SMIRK model not loaded");

    const { Tensor } = await import("onnxruntime-web");
    const input = new Tensor("float32", imageTensor, [1, 3, 224, 224]);
    const results = await this.sessionManager.run(this.modelUrl, { image: input });

    // SmirkWrapper output: (B, 361) = pose(3)+cam(3)+shape(300)+expr(50)+eyelid(2)+jaw(3)
    const outputKey = Object.keys(results)[0];
    const params = results[outputKey].data as Float32Array;

    // Decompose flat vector (matching SmirkEncoder output structure)
    let offset = 0;
    const pose = params.slice(offset, offset + 3); offset += 3;
    const cam = params.slice(offset, offset + 3); offset += 3;
    const shape = params.slice(offset, offset + 300); offset += 300;
    const expression = params.slice(offset, offset + 50); offset += 50;
    const eyelid = params.slice(offset, offset + 2); offset += 2;
    const jaw = params.slice(offset, offset + 3);

    // Apply SMIRK's output constraints (from ExpressionEncoder):
    // eyelid: clamp [0, 1]
    eyelid[0] = Math.max(0, Math.min(1, eyelid[0]));
    eyelid[1] = Math.max(0, Math.min(1, eyelid[1]));
    // jaw_x: ReLU (non-negative opening)
    jaw[0] = Math.max(0, jaw[0]);
    // jaw_y, jaw_z: clamp [-0.2, 0.2]
    jaw[1] = Math.max(-0.2, Math.min(0.2, jaw[1]));
    jaw[2] = Math.max(-0.2, Math.min(0.2, jaw[2]));

    return { pose, cam, shape, expression, eyelid, jaw };
  }

  /**
   * Convert SMIRK output to FLAME forward-pass parameters.
   */
  static toFlameParams(output: SmirkOutput): {
    shape: Float32Array;
    expression: Float32Array;
    pose: Float32Array; // 6 dims: global_rot(3) + jaw(3)
    camera: Float32Array;
  } {
    // Concatenate pose + jaw into FLAME's 6-dim pose
    const flamePose = new Float32Array(6);
    flamePose[0] = output.pose[0];
    flamePose[1] = output.pose[1];
    flamePose[2] = output.pose[2];
    flamePose[3] = output.jaw[0];
    flamePose[4] = output.jaw[1];
    flamePose[5] = output.jaw[2];

    return {
      shape: output.shape,
      expression: output.expression,
      pose: flamePose,
      camera: output.cam,
    };
  }
}

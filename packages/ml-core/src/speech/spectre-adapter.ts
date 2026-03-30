/**
 * SPECTRE Speech-Aware Face Reconstruction Adapter
 *
 * From vendor/spectre/src/spectre.py (SPECTRE class):
 *   Two-encoder architecture:
 *
 *   1. E_flame (frozen DECA ResNet50): image → 236-dim FLAME params
 *      - This runs with torch.no_grad() — frozen from pretrained DECA
 *      - Provides base shape, texture, lighting, camera
 *
 *   2. E_expression (PerceptualEncoder): image + temporal context → 53 dims
 *      From vendor/spectre/src/models/encoders.py PerceptualEncoder:
 *      - ResNet50 or MobileNetV2 backbone (feature_size = 2048 or 1280)
 *      - Conv1d(feature_size, 256, kernel_size=5, padding=2) — TEMPORAL
 *      - BatchNorm1d(256) → ReLU
 *      - FC(256, 53) → expression(50) + jaw(3)
 *
 *   The Conv1d operates across TIME dimension of a video batch (B, T, features).
 *   This is what makes SPECTRE "speech-aware" — it sees neighboring frames
 *   to understand mouth dynamics during speech.
 *
 *   Final output: codedict['exp'] = deca_exp + e_expression_residual
 *   The expression is a SUM of DECA's base estimate + SPECTRE's speech refinement.
 *
 * Speech-awareness training loss (from vendor/spectre/src/trainer_spectre.py):
 *   Uses a pretrained lipreading network:
 *   lip_features_gt = lip_reader.encoder(crop_mouth(gt_image))
 *   lip_features_pred = lip_reader.encoder(crop_mouth(rendered_image))
 *   lipread_loss = 1 - cosine_similarity(lip_features_gt, lip_features_pred)
 *
 * For our pipeline: SPECTRE is used in VIDEO MODE when processing the 24 frames.
 * The temporal Conv1d sees across frames, producing speech-consistent expressions.
 * For single-image mode, falls back to DECA/SMIRK (no temporal context).
 *
 * License: Max-Planck non-commercial (REFERENCE ONLY)
 * Production: Train own temporal expression encoder on FLAME 2023 Open
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface SpectreOutput {
  /** Base FLAME params from frozen DECA (236-dim) */
  decaParams: Float32Array;
  /** Speech-refined expression residual (50-dim) */
  expressionRefinement: Float32Array;
  /** Speech-refined jaw residual (3-dim) */
  jawRefinement: Float32Array;
  /** Final expression = deca_exp + refinement */
  finalExpression: Float32Array;
  /** Final jaw = deca_jaw + jaw_refinement */
  finalJaw: Float32Array;
}

export class SpectreAdapter {
  private sessionManager: ONNXSessionManager;
  private decaModelUrl: string;
  private exprModelUrl: string;
  private loaded = false;

  /**
   * @param decaModelUrl URL to frozen DECA coarse encoder ONNX
   * @param exprModelUrl URL to E_expression temporal encoder ONNX
   */
  constructor(
    sessionManager: ONNXSessionManager,
    decaModelUrl: string,
    exprModelUrl: string
  ) {
    this.sessionManager = sessionManager;
    this.decaModelUrl = decaModelUrl;
    this.exprModelUrl = exprModelUrl;
  }

  async load(): Promise<void> {
    await Promise.all([
      this.sessionManager.loadModel({
        modelUrl: this.decaModelUrl,
        preferredEP: "webgpu",
        enableFP16: true,
        cacheName: "spectre-deca-v1",
      }),
      this.sessionManager.loadModel({
        modelUrl: this.exprModelUrl,
        preferredEP: "webgpu",
        enableFP16: true,
        cacheName: "spectre-expr-v1",
      }),
    ]);
    this.loaded = true;
  }

  /**
   * Process a temporal batch of frames for speech-aware reconstruction.
   *
   * From vendor/spectre/src/spectre.py encode():
   *   parameters = self.E_flame(images)  # frozen DECA, (B, 236)
   *   exp_jaw = self.E_expression(images)  # temporal, (B, 53)
   *   # exp_jaw passed through Conv1d across batch dimension (temporal axis)
   *
   * @param frameTensors Array of preprocessed face crops, one per frame
   *   Each: Float32Array of (3, 224, 224) = 150528 floats
   * @returns Per-frame SPECTRE outputs with speech-refined expressions
   */
  async encodeSequence(frameTensors: Float32Array[]): Promise<SpectreOutput[]> {
    if (!this.loaded) throw new Error("SPECTRE models not loaded");

    const T = frameTensors.length;
    const { Tensor } = await import("onnxruntime-web");

    // Step 1: Run frozen DECA on each frame independently
    const decaOutputs: Float32Array[] = [];
    for (let t = 0; t < T; t++) {
      const input = new Tensor("float32", frameTensors[t], [1, 3, 224, 224]);
      const result = await this.sessionManager.run(this.decaModelUrl, { input });
      const key = Object.keys(result)[0];
      decaOutputs.push(result[key].data as Float32Array);
    }

    // Step 2: Run E_expression on the temporal batch
    // The Conv1d(kernel=5) sees 5 neighboring frames for temporal context
    // Input: (T, 3, 224, 224) stacked as batch
    const batchSize = T * 3 * 224 * 224;
    const batchData = new Float32Array(batchSize);
    for (let t = 0; t < T; t++) {
      batchData.set(frameTensors[t], t * 3 * 224 * 224);
    }
    const batchInput = new Tensor("float32", batchData, [T, 3, 224, 224]);
    const exprResult = await this.sessionManager.run(this.exprModelUrl, { input: batchInput });
    const exprKey = Object.keys(exprResult)[0];
    const exprBatch = exprResult[exprKey].data as Float32Array; // (T, 53)

    // Step 3: Combine DECA base + SPECTRE expression refinement per frame
    const outputs: SpectreOutput[] = [];
    for (let t = 0; t < T; t++) {
      const decaParams = decaOutputs[t];

      // DECA decomposition: shape(100) + tex(50) + exp(50) + pose(6) + cam(3) + light(27)
      const decaExp = decaParams.slice(150, 200);  // expression at offset 100+50=150
      const decaJaw = decaParams.slice(203, 206);   // jaw at offset 200+3=203

      // SPECTRE refinement: exp(50) + jaw(3) = 53 dims
      const exprOffset = t * 53;
      const exprRefinement = exprBatch.slice(exprOffset, exprOffset + 50);
      const jawRefinement = exprBatch.slice(exprOffset + 50, exprOffset + 53);

      // Final = base + residual (from vendor/spectre trainer: exp = deca_exp + e_expr)
      const finalExpression = new Float32Array(50);
      const finalJaw = new Float32Array(3);
      for (let i = 0; i < 50; i++) finalExpression[i] = decaExp[i] + exprRefinement[i];
      for (let i = 0; i < 3; i++) finalJaw[i] = decaJaw[i] + jawRefinement[i];

      outputs.push({
        decaParams,
        expressionRefinement: exprRefinement,
        jawRefinement,
        finalExpression,
        finalJaw,
      });
    }

    return outputs;
  }

  /**
   * Single-image fallback (no temporal context).
   * Just runs DECA — same as not using SPECTRE.
   */
  async encodeSingle(imageTensor: Float32Array): Promise<SpectreOutput> {
    const results = await this.encodeSequence([imageTensor]);
    return results[0];
  }
}

/**
 * EMOCA Emotional Face Reconstruction Adapter
 *
 * From vendor/emoca/gdl/models/DECA.py (lines 1-50):
 *   EMOCA builds on DECA but adds emotion-specific losses:
 *   - EmoNetLoss (emotion classification network as perceptual loss)
 *   - EmotionMLP (maps FLAME expression → emotion labels)
 *   - Expression7 / AffectNetExpressions (emotion categories)
 *
 * Architecture (from vendor/emoca/gdl/models/):
 *   ResnetEncoder or SwinEncoder → 236-dim FLAME params (same as DECA)
 *   + SecondHeadResnet → detail_code(128)
 *   + GeneratorAdaIn → displacement map with style injection
 *   + EmotionMLP → emotion classification from expression params
 *
 * Key difference from DECA: trained with emotion perceptual loss (EmoNetLoss)
 * so expression params better capture emotional state. Same architecture,
 * different training = better emotions.
 *
 * License: Max-Planck non-commercial (REFERENCE ONLY for architecture)
 * Production: Use SMIRK (MIT-friendly) which achieves similar emotional quality
 * OR train own encoder with emotion loss on FLAME 2023 Open (CC-BY-4.0)
 *
 * For our pipeline: EMOCA serves as an ALTERNATIVE to SMIRK for expression
 * encoding. User can choose which emotion encoder to use.
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

/** EMOCA output matches DECA's 236-dim decomposition */
export interface EmocaOutput {
  shape: Float32Array;      // (100,) FLAME shape PCA
  texture: Float32Array;    // (50,) FLAME texture PCA
  expression: Float32Array; // (50,) FLAME expression PCA — emotion-optimized
  pose: Float32Array;       // (6,) global_rot(3) + jaw(3)
  camera: Float32Array;     // (3,) scale, tx, ty
  light: Float32Array;      // (27,) SH lighting 9×3
  detail?: Float32Array;    // (128,) detail code for displacement
  emotionLabel?: string;    // predicted emotion category
  emotionValence?: number;  // valence [-1, 1]
  emotionArousal?: number;  // arousal [-1, 1]
}

/** The 7+1 emotion categories from AffectNet (used by EMOCA) */
export const EMOTION_LABELS = [
  'Neutral', 'Happy', 'Sad', 'Surprise',
  'Fear', 'Disgust', 'Anger', 'Contempt'
] as const;

export class EmocaAdapter {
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
      cacheName: "emoca-models-v1",
    });
    this.loaded = true;
  }

  /**
   * Run EMOCA emotional face encoding.
   *
   * Same input/output shape as DECA (236-dim flat vector) but with
   * emotion-optimized expression parameters.
   *
   * From vendor/emoca/gdl/models/DECA.py encode():
   *   parameters = self.E_flame(images)  // ResNet50 → (B, 236)
   *   codedict = self.decompose_code(parameters)
   */
  async encode(imageTensor: Float32Array): Promise<EmocaOutput> {
    if (!this.loaded) throw new Error("EMOCA model not loaded");

    const { Tensor } = await import("onnxruntime-web");
    const input = new Tensor("float32", imageTensor, [1, 3, 224, 224]);
    const results = await this.sessionManager.run(this.modelUrl, { input });

    const outputKey = Object.keys(results)[0];
    const params = results[outputKey].data as Float32Array;

    // Decompose 236-dim vector (same layout as DECA):
    // shape(100) + tex(50) + exp(50) + pose(6) + cam(3) + light(27) = 236
    let offset = 0;
    const shape = params.slice(offset, offset + 100); offset += 100;
    const texture = params.slice(offset, offset + 50); offset += 50;
    const expression = params.slice(offset, offset + 50); offset += 50;
    const pose = params.slice(offset, offset + 6); offset += 6;
    const camera = params.slice(offset, offset + 3); offset += 3;
    const light = params.slice(offset, offset + 27);

    // Simple emotion classification from expression params
    // (In production, use EmotionMLP from EMOCA for better accuracy)
    const emotionIdx = argmax(expression.slice(0, 8));

    return {
      shape, texture, expression, pose, camera, light,
      emotionLabel: EMOTION_LABELS[emotionIdx] ?? 'Neutral',
      emotionValence: expression[0] - expression[6], // happy - anger approx
      emotionArousal: Math.abs(expression[3]) + Math.abs(expression[4]), // surprise + fear
    };
  }
}

function argmax(arr: Float32Array): number {
  let maxIdx = 0, maxVal = arr[0];
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > maxVal) { maxVal = arr[i]; maxIdx = i; }
  }
  return maxIdx;
}

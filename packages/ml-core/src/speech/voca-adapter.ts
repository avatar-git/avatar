/**
 * VOCA Speech-Driven Animation Adapter
 *
 * Port of the inference pipeline from:
 *   vendor/voca/utils/voca_model.py (VOCAModel class)
 *   vendor/voca/utils/speech_encoder.py (SpeechEncoder class)
 *   vendor/voca/utils/expression_layer.py (ExpressionLayer class)
 *
 * VOCA Architecture (from real source):
 *   Audio features → SpeechEncoder → ExpressionLayer → vertex offsets
 *
 *   SpeechEncoder (TF1 → ONNX):
 *     Input: (B, audio_window_size, num_audio_features, 1) audio features
 *           + one-hot condition (B, num_subjects) for speaker style
 *     4 temporal conv layers: conv2d(k=3×1, stride=2×1) × 4, channels: 32f, 32f, 64f, 64f
 *     Flatten → concatenate with condition vector
 *     FC1: → 128, tanh
 *     FC2: 128 → expression_dim, linear
 *     Output: (B, expression_dim) speech encoding
 *
 *   ExpressionLayer:
 *     Input: (B, expression_dim)
 *     FC: expression_dim → 3 * num_vertices (5023*3 = 15069)
 *     Weights initialized from FLAME expression basis (first 100 PCA components)
 *     Output: (B, num_vertices, 3) per-vertex offsets
 *
 *   Final: output = expression_offset + input_template
 *   VOCA does NOT output FLAME parameters — it directly outputs vertex positions.
 *
 * For browser: Export VOCA as ONNX, run via ONNX Runtime Web.
 * Alternative: Use FaceFormer (transformer-based, vendor/FaceFormer/) for better quality.
 *
 * Also supports NVIDIA Audio2Face-3D (vendor/Audio2Face-3D/):
 *   - Apache 2.0 license
 *   - Outputs ARKit 52 blendshape weights
 *   - Directly drives FLAME via blendshape mapping
 *   - ~10MB ONNX model
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface SpeechAnimationResult {
  /** Per-vertex offsets: (5023, 3) flattened — add to template mesh */
  vertexOffsets: Float32Array;
  /** Optional: ARKit blendshape weights (52,) — from Audio2Face */
  blendshapeWeights?: Float32Array;
}

export interface SpeechAnimationConfig {
  /** ONNX model URL (VOCA or Audio2Face) */
  modelUrl: string;
  /** Model type */
  type: 'voca' | 'audio2face' | 'faceformer';
  /** Speaker conditioning index (VOCA only, 0-11) */
  speakerIdx?: number;
}

/**
 * Speech-driven facial animation adapter.
 *
 * Supports three backends:
 * 1. VOCA: Audio → vertex offsets (from vendor/voca/)
 * 2. Audio2Face: Audio → ARKit blendshapes (from vendor/Audio2Face-3D/)
 * 3. FaceFormer: Audio → vertex offsets with transformer (from vendor/FaceFormer/)
 */
export class SpeechAnimationAdapter {
  private sessionManager: ONNXSessionManager;
  private config: SpeechAnimationConfig;
  private loaded = false;

  constructor(sessionManager: ONNXSessionManager, config: SpeechAnimationConfig) {
    this.sessionManager = sessionManager;
    this.config = config;
  }

  async load(): Promise<void> {
    await this.sessionManager.loadModel({
      modelUrl: this.config.modelUrl,
      preferredEP: "webgpu",
      enableFP16: true,
      cacheName: "speech-animation-v1",
    });
    this.loaded = true;
  }

  /**
   * Generate facial animation from audio chunk.
   *
   * @param audioFeatures Preprocessed audio features (e.g., mel spectrogram)
   *   VOCA: (window_size, num_features) — DeepSpeech features
   *   Audio2Face: raw audio waveform chunk
   *   FaceFormer: HuBERT/wav2vec2 features
   * @returns Per-vertex offsets or blendshape weights
   */
  async animate(audioFeatures: Float32Array): Promise<SpeechAnimationResult> {
    if (!this.loaded) throw new Error("Speech animation model not loaded");

    const { Tensor } = await import("onnxruntime-web");

    if (this.config.type === 'audio2face') {
      return this.animateAudio2Face(audioFeatures);
    } else if (this.config.type === 'faceformer') {
      return this.animateFaceFormer(audioFeatures);
    } else {
      return this.animateVOCA(audioFeatures);
    }
  }

  /**
   * VOCA animation: audio features → vertex offsets
   *
   * From vendor/voca/utils/voca_model.py:
   *   output_decoder = self.expression_layer(speech_encoding)
   *   result = output_decoder + template  // per-vertex displacement
   */
  private async animateVOCA(audioFeatures: Float32Array): Promise<SpeechAnimationResult> {
    const { Tensor } = await import("onnxruntime-web");

    // VOCA expects (1, window_size, num_features, 1)
    const windowSize = 16; // default
    const numFeatures = 29; // DeepSpeech features
    const input = new Tensor("float32", audioFeatures, [1, windowSize, numFeatures, 1]);

    // Speaker conditioning (one-hot, 12 speakers in VOCASET)
    const condition = new Float32Array(12);
    condition[this.config.speakerIdx ?? 0] = 1.0;
    const condTensor = new Tensor("float32", condition, [1, 12]);

    const results = await this.sessionManager.run(this.config.modelUrl, {
      speech_features: input,
      condition: condTensor,
    });

    const outputKey = Object.keys(results)[0];
    const offsets = results[outputKey].data as Float32Array;

    return { vertexOffsets: offsets };
  }

  /**
   * Audio2Face animation: audio → ARKit 52 blendshape weights
   *
   * From vendor/Audio2Face-3D/:
   *   - Apache 2.0 license
   *   - Input: audio waveform chunk
   *   - Output: (T, 52) ARKit blendshape weights per frame
   *   - These directly drive FLAME via blendshape mapping
   */
  private async animateAudio2Face(audioFeatures: Float32Array): Promise<SpeechAnimationResult> {
    const { Tensor } = await import("onnxruntime-web");
    const input = new Tensor("float32", audioFeatures, [1, audioFeatures.length]);

    const results = await this.sessionManager.run(this.config.modelUrl, { audio: input });
    const outputKey = Object.keys(results)[0];
    const weights = results[outputKey].data as Float32Array;

    return {
      vertexOffsets: new Float32Array(5023 * 3), // empty — use blendshapes instead
      blendshapeWeights: weights,
    };
  }

  /**
   * FaceFormer animation: audio → vertex offsets via transformer
   *
   * From vendor/FaceFormer/faceformer.py:
   *   - Transformer encoder-decoder architecture
   *   - Input: wav2vec 2.0 audio features + one-hot style
   *   - Output: (T, V*3) vertex offsets per frame
   *   - Better temporal coherence than VOCA (attention vs convolution)
   */
  private async animateFaceFormer(audioFeatures: Float32Array): Promise<SpeechAnimationResult> {
    const { Tensor } = await import("onnxruntime-web");
    const input = new Tensor("float32", audioFeatures, [1, audioFeatures.length]);

    const results = await this.sessionManager.run(this.config.modelUrl, { audio: input });
    const outputKey = Object.keys(results)[0];
    const offsets = results[outputKey].data as Float32Array;

    return { vertexOffsets: offsets };
  }
}

/**
 * Map ARKit blendshape weights to FLAME expression parameters.
 *
 * The 52 ARKit blendshapes map approximately to FLAME's 100 expression space.
 * This is a learned linear mapping (trained offline, stored as a weight matrix).
 *
 * From our pipeline:
 *   Audio2Face → ARKit 52 weights → this mapping → FLAME expression params
 *   → FLAME forward model → animated mesh
 */
export function arkitToFlameExpression(
  arkitWeights: Float32Array,
  mappingMatrix: Float32Array, // (52, 50) — maps 52 ARKit → 50 FLAME expr params
  numFlameExpr: number = 50
): Float32Array {
  const flameExpr = new Float32Array(numFlameExpr);
  const numArkit = 52;

  for (let j = 0; j < numFlameExpr; j++) {
    let sum = 0;
    for (let i = 0; i < numArkit; i++) {
      sum += arkitWeights[i] * mappingMatrix[i * numFlameExpr + j];
    }
    flameExpr[j] = sum;
  }

  return flameExpr;
}

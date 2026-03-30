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
 *   - Apache 2.0 / NVIDIA Open Model license
 *   - ONNX model with 5 inputs: window, identity, emotion, input_latents, noise
 *   - Outputs prediction [batch, 60, 88831] + output_latents [2, 2, batch, 256]
 *   - Autoregressive: output_latents carries forward to next call's input_latents
 *   - prediction is decoded via model_data_Claire.npz PCA basis → ARKit 52 blendshapes
 *   - ~692 MB ONNX model
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

// ---------------------------------------------------------------------------
// Audio2Face Constants
// ---------------------------------------------------------------------------

/** Number of audio samples per inference window (1 second at 16 kHz) */
const A2F_WINDOW_SAMPLES = 16000;
/** Speaker identity conditioning dimension */
const A2F_IDENTITY_DIM = 3;
/** Emotion context shape: [batch, 30, 10] */
const A2F_EMOTION_FRAMES = 30;
const A2F_EMOTION_DIM = 10;
/** Autoregressive latent shape: [2, 2, batch, 256] */
const A2F_LATENT_LAYERS = 2;
const A2F_LATENT_HEADS = 2;
const A2F_LATENT_DIM = 256;
/** Noise shape: [batch, 3, 60, 88831] */
const A2F_NOISE_CH = 3;
/** Output prediction: [batch, num_frames, prediction_dim] */
const A2F_OUTPUT_FRAMES = 60;
const A2F_PREDICTION_DIM = 88831;
/** Number of ARKit blendshapes */
const A2F_NUM_ARKIT = 52;

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

export interface SpeechAnimationResult {
  /** Per-vertex offsets: (5023, 3) flattened — add to template mesh */
  vertexOffsets: Float32Array;
  /** Optional: ARKit blendshape weights (52,) — from Audio2Face */
  blendshapeWeights?: Float32Array;
}

export interface Audio2FaceResult {
  /** ARKit 52 blendshape weights per frame, flattened [num_frames * 52] */
  blendshapes: Float32Array;
  /** Autoregressive latent state to carry to next call, shape [2 * 2 * 1 * 256] */
  latents: Float32Array;
}

export interface Audio2FaceConfig {
  /** Speaker identity conditioning vector [3]. Default: [0, 0, 0] (neutral). */
  identity?: Float32Array;
  /** Emotion context tensor [30, 10]. Default: zeros (neutral). */
  emotion?: Float32Array;
  /**
   * Optional PCA basis matrix from model_data_Claire.npz for mapping
   * the raw prediction tensor to ARKit 52 blendshape weights.
   * Shape: [88831, 52], row-major.
   * If not provided, blendshapes are extracted from the first 52 values
   * of each frame in the prediction tensor.
   */
  pcaBasis?: Float32Array;
}

export interface SpeechAnimationConfig {
  /** ONNX model URL (VOCA or Audio2Face) */
  modelUrl: string;
  /** Model type */
  type: 'voca' | 'audio2face' | 'faceformer';
  /** Speaker conditioning index (VOCA only, 0-11) */
  speakerIdx?: number;
  /** Audio2Face-specific configuration */
  audio2face?: Audio2FaceConfig;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Generate standard-normal random samples using Box-Muller transform.
 * Returns Float32Array of the requested length.
 */
function randomNormal(length: number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 2) {
    const u1 = Math.random() || 1e-10; // avoid log(0)
    const u2 = Math.random();
    const r = Math.sqrt(-2 * Math.log(u1));
    const theta = 2 * Math.PI * u2;
    out[i] = r * Math.cos(theta);
    if (i + 1 < length) {
      out[i + 1] = r * Math.sin(theta);
    }
  }
  return out;
}

/**
 * Map raw prediction tensor [num_frames, prediction_dim] to ARKit 52 weights per frame.
 *
 * If a PCA basis is provided (from model_data_Claire.npz), the mapping is:
 *   arkit_weights[f] = clamp(prediction[f] @ pcaBasis, 0, 1)   shape: [52]
 *
 * Without a PCA basis, we take the first 52 values of each frame as a fallback.
 * This is a degraded mode — the PCA basis should be loaded for production use.
 */
function mapPredictionToBlendshapes(
  prediction: Float32Array,
  numFrames: number,
  predictionDim: number,
  pcaBasis: Float32Array | undefined
): Float32Array {
  const result = new Float32Array(numFrames * A2F_NUM_ARKIT);

  if (pcaBasis && pcaBasis.length === predictionDim * A2F_NUM_ARKIT) {
    // Full PCA decode: prediction[f,:] @ pcaBasis → [52]
    for (let f = 0; f < numFrames; f++) {
      const frameOffset = f * predictionDim;
      for (let j = 0; j < A2F_NUM_ARKIT; j++) {
        let sum = 0;
        for (let k = 0; k < predictionDim; k++) {
          sum += prediction[frameOffset + k] * pcaBasis[k * A2F_NUM_ARKIT + j];
        }
        result[f * A2F_NUM_ARKIT + j] = Math.max(0, Math.min(1, sum));
      }
    }
  } else {
    // Fallback: extract first 52 values per frame and clamp to [0, 1].
    // This works if the model's prediction already has blendshape ordering
    // in the leading dimensions (common in some A2F model variants).
    for (let f = 0; f < numFrames; f++) {
      const frameOffset = f * predictionDim;
      for (let j = 0; j < A2F_NUM_ARKIT; j++) {
        const raw = prediction[frameOffset + j];
        result[f * A2F_NUM_ARKIT + j] = Math.max(0, Math.min(1, raw));
      }
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// SpeechAnimationAdapter
// ---------------------------------------------------------------------------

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

  /**
   * Autoregressive latent state for Audio2Face.
   * Carried forward between calls. Initialized to zeros on first call.
   * Shape when serialized: [2 * 2 * 1 * 256] = [1024] Float32.
   */
  private a2fLatentState: Float32Array | null = null;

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
   * Reset Audio2Face autoregressive state.
   * Call this when starting a new audio stream or changing speakers.
   */
  resetAudio2FaceState(): void {
    this.a2fLatentState = null;
  }

  /**
   * Generate facial animation from audio chunk.
   *
   * @param audioFeatures Preprocessed audio features (e.g., mel spectrogram)
   *   VOCA: (window_size, num_features) — DeepSpeech features
   *   Audio2Face: raw 16 kHz mono Float32 audio waveform (1-second chunk = 16000 samples)
   *   FaceFormer: HuBERT/wav2vec2 features
   * @returns Per-vertex offsets or blendshape weights
   */
  async animate(audioFeatures: Float32Array): Promise<SpeechAnimationResult> {
    if (!this.loaded) throw new Error("Speech animation model not loaded");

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
   * NVIDIA Audio2Face-3D ONNX model (vendor/weights/a2f/network.onnx):
   *
   * Inputs (5):
   *   - window:        [batch, 16000]         — 1 second of 16 kHz mono audio
   *   - identity:      [batch, 3]             — speaker identity conditioning
   *   - emotion:       [batch, 30, 10]        — emotion context
   *   - input_latents: [2, 2, batch, 256]     — autoregressive state (zeros on first call)
   *   - noise:         [batch, 3, 60, 88831]  — random normal for variational inference
   *
   * Outputs (2):
   *   - prediction:      [batch, 60, 88831]   — decoded via PCA to blendshape weights
   *   - output_latents:  [2, 2, batch, 256]   — carry forward to next call
   *
   * The autoregressive loop: output_latents from call N becomes input_latents for call N+1.
   */
  private async animateAudio2Face(audioChunk: Float32Array): Promise<SpeechAnimationResult> {
    const a2fResult = await inferAudio2Face(
      this.sessionManager,
      this.config.modelUrl,
      audioChunk,
      this.a2fLatentState ?? undefined,
      this.config.audio2face
    );

    // Store latent state for next call (autoregressive carry-forward)
    this.a2fLatentState = a2fResult.latents;

    // Extract blendshape weights — use last frame for single-frame result,
    // or average across frames for smoothed output
    const numFrames = a2fResult.blendshapes.length / A2F_NUM_ARKIT;
    const weights = new Float32Array(A2F_NUM_ARKIT);

    if (numFrames === 1) {
      weights.set(a2fResult.blendshapes.subarray(0, A2F_NUM_ARKIT));
    } else {
      // Use last frame (most temporally relevant for streaming)
      const lastFrameOffset = (numFrames - 1) * A2F_NUM_ARKIT;
      weights.set(a2fResult.blendshapes.subarray(lastFrameOffset, lastFrameOffset + A2F_NUM_ARKIT));
    }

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

// ---------------------------------------------------------------------------
// Standalone Audio2Face inference function
// ---------------------------------------------------------------------------

/**
 * Run Audio2Face-3D ONNX inference with all 5 required inputs.
 *
 * This is the core inference function that constructs the correct tensor feeds
 * for the NVIDIA Audio2Face-3D model (vendor/weights/a2f/network.onnx).
 *
 * @param sessionManager  ONNX session manager with the model already loaded
 * @param modelUrl        URL/key the model was loaded under
 * @param audioChunk      16 kHz mono Float32 audio, ideally 16000 samples (1 second).
 *                        Shorter chunks are zero-padded; longer chunks are truncated.
 * @param prevLatents     Autoregressive state from previous call [2*2*1*256 = 1024 floats].
 *                        Pass undefined/null for the first call (will use zeros).
 * @param config          Optional identity/emotion/PCA configuration
 * @returns               Blendshape weights and latent state for next call
 */
export async function inferAudio2Face(
  sessionManager: ONNXSessionManager,
  modelUrl: string,
  audioChunk: Float32Array,
  prevLatents?: Float32Array,
  config?: Audio2FaceConfig
): Promise<Audio2FaceResult> {
  const { Tensor } = await import("onnxruntime-web");
  const batch = 1;

  // ── Input 1: window [batch, 16000] — 1 second of 16 kHz audio ──
  const windowData = new Float32Array(batch * A2F_WINDOW_SAMPLES);
  const samplesToCopy = Math.min(audioChunk.length, A2F_WINDOW_SAMPLES);
  windowData.set(audioChunk.subarray(0, samplesToCopy));
  // Remaining samples stay zero (zero-padding for short chunks)
  const windowTensor = new Tensor("float32", windowData, [batch, A2F_WINDOW_SAMPLES]);

  // ── Input 2: identity [batch, 3] — speaker conditioning ──
  const identityData = config?.identity
    ? new Float32Array(config.identity)
    : new Float32Array(batch * A2F_IDENTITY_DIM); // zeros = neutral speaker
  const identityTensor = new Tensor("float32", identityData, [batch, A2F_IDENTITY_DIM]);

  // ── Input 3: emotion [batch, 30, 10] — emotion context ──
  const emotionData = config?.emotion
    ? new Float32Array(config.emotion)
    : new Float32Array(batch * A2F_EMOTION_FRAMES * A2F_EMOTION_DIM); // zeros = neutral
  const emotionTensor = new Tensor(
    "float32", emotionData, [batch, A2F_EMOTION_FRAMES, A2F_EMOTION_DIM]
  );

  // ── Input 4: input_latents [2, 2, batch, 256] — autoregressive state ──
  const latentSize = A2F_LATENT_LAYERS * A2F_LATENT_HEADS * batch * A2F_LATENT_DIM;
  const latentData = prevLatents
    ? new Float32Array(prevLatents)
    : new Float32Array(latentSize); // zeros on first call
  const inputLatentsTensor = new Tensor(
    "float32", latentData,
    [A2F_LATENT_LAYERS, A2F_LATENT_HEADS, batch, A2F_LATENT_DIM]
  );

  // ── Input 5: noise [batch, 3, 60, 88831] — random normal for variational inference ──
  const noiseSize = batch * A2F_NOISE_CH * A2F_OUTPUT_FRAMES * A2F_PREDICTION_DIM;
  const noiseData = randomNormal(noiseSize);
  const noiseTensor = new Tensor(
    "float32", noiseData,
    [batch, A2F_NOISE_CH, A2F_OUTPUT_FRAMES, A2F_PREDICTION_DIM]
  );

  // ── Run inference with all 5 inputs ──
  const results = await sessionManager.run(modelUrl, {
    window: windowTensor,
    identity: identityTensor,
    emotion: emotionTensor,
    input_latents: inputLatentsTensor,
    noise: noiseTensor,
  });

  // ── Extract outputs ──
  const prediction = results["prediction"].data as Float32Array;
  const outputLatents = results["output_latents"].data as Float32Array;

  // ── Map prediction [batch, 60, 88831] → ARKit 52 blendshapes per frame ──
  const blendshapes = mapPredictionToBlendshapes(
    prediction,
    A2F_OUTPUT_FRAMES,
    A2F_PREDICTION_DIM,
    config?.pcaBasis
  );

  return {
    blendshapes,
    latents: new Float32Array(outputLatents),
  };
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

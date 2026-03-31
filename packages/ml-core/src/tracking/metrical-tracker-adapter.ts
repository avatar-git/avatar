/**
 * Metrical Face Tracker — Video-Based FLAME Tracking
 *
 * From vendor/metrical-tracker/:
 *   Frame-by-frame FLAME parameter estimation from monocular video.
 *   Uses optimization-based fitting with temporal regularization.
 *
 *   Pipeline (from vendor/metrical-tracker/tracker.py):
 *     1. Face detection + landmark extraction per frame
 *     2. FLAME parameter initialization (from DECA or MICA)
 *     3. Per-frame optimization: minimize landmark reprojection error
 *        + photometric error + temporal smoothness regularizer
 *     4. Output: per-frame FLAME params (shape, expression, pose, camera)
 *
 *   Key feature: temporal consistency — neighboring frames have smooth
 *   parameter transitions, unlike single-image DECA which is jittery.
 *
 * For our pipeline: Use for OFFLINE video processing.
 *   - User uploads a video → metrical-tracker processes each frame
 *   - Outputs smooth FLAME animation sequence
 *   - Complements SPARK (real-time) for higher quality offline processing
 *
 * License: Non-commercial research (from original repo)
 * Production: Use architecture as reference, implement own tracker
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface TrackerFrame {
  /** Frame index */
  frameIdx: number;
  /** FLAME shape params (shared across all frames) */
  shape: Float32Array;
  /** FLAME expression params (per-frame) */
  expression: Float32Array;
  /** Pose: global_rot(3) + jaw(3) (per-frame) */
  pose: Float32Array;
  /** Camera: [scale, tx, ty] (per-frame) */
  camera: Float32Array;
  /** Tracking confidence [0, 1], or null when no confidence signal is available */
  confidence: number | null;
}

export interface TrackingConfig {
  /** Temporal smoothness weight (higher = smoother, less responsive) */
  temporalWeight?: number;
  /** Maximum frames to process (0 = unlimited) */
  maxFrames?: number;
  /** Skip frames for faster processing (1 = every frame, 2 = every other) */
  frameSkip?: number;
}

export class MetricalTrackerAdapter {
  private sessionManager: ONNXSessionManager;
  private encoderUrl: string; // DECA or SMIRK for initialization
  private config: Required<TrackingConfig>;
  private loaded = false;

  constructor(
    sessionManager: ONNXSessionManager,
    encoderUrl: string,
    config?: TrackingConfig
  ) {
    this.sessionManager = sessionManager;
    this.encoderUrl = encoderUrl;
    this.config = {
      temporalWeight: 0.5,
      maxFrames: 0,
      frameSkip: 1,
      ...config,
    };
  }

  async load(): Promise<void> {
    await this.sessionManager.loadModel({
      modelUrl: this.encoderUrl, preferredEP: "webgpu",
      enableFP16: true, cacheName: "tracker-models-v1",
    });
    this.loaded = true;
  }

  /**
   * Track FLAME parameters across a video sequence.
   *
   * @param frames Array of preprocessed face crops (3, 224, 224) per frame
   * @returns Per-frame FLAME parameters with temporal smoothing
   */
  async trackSequence(frames: Float32Array[]): Promise<TrackerFrame[]> {
    if (!this.loaded) throw new Error("Tracker not loaded");

    const { Tensor } = await import("onnxruntime-web");
    const results: TrackerFrame[] = [];
    let prevParams: Float32Array | null = null;

    const maxFrames = this.config.maxFrames > 0
      ? Math.min(this.config.maxFrames, frames.length)
      : frames.length;

    // Shared shape — estimated from first frame, fixed for sequence
    let sharedShape: Float32Array | null = null;

    for (let i = 0; i < maxFrames; i += this.config.frameSkip) {
      const input = new Tensor("float32", frames[i], [1, 3, 224, 224]);
      const result = await this.sessionManager.run(this.encoderUrl, { input });
      const outputKeys = Object.keys(result);
      const params = result[outputKeys[0]].data as Float32Array;

      // Decompose (DECA layout: shape(100) + tex(50) + exp(50) + pose(6) + cam(3) + ...)
      const shape = params.slice(0, 100);
      const expression = params.slice(150, 200);
      const pose = params.slice(200, 206);
      const camera = params.slice(206, 209);

      // Use first frame's shape for entire sequence
      if (!sharedShape) sharedShape = new Float32Array(shape);

      // Apply temporal smoothing
      let smoothedExpr = expression;
      let smoothedPose = pose;
      if (prevParams) {
        const w = this.config.temporalWeight;
        const prevExpr = prevParams.slice(150, 200);
        const prevPose = prevParams.slice(200, 206);

        smoothedExpr = new Float32Array(50);
        smoothedPose = new Float32Array(6);
        for (let j = 0; j < 50; j++) {
          smoothedExpr[j] = (1 - w) * expression[j] + w * prevExpr[j];
        }
        for (let j = 0; j < 6; j++) {
          smoothedPose[j] = (1 - w) * pose[j] + w * prevPose[j];
        }
      }

      prevParams = params;

      // Confidence: use detection_confidence output if model provides it,
      // otherwise null. The DECA/SMIRK encoder outputs only a params tensor —
      // no landmark predictions or detection scores are available, so we cannot
      // compute reprojection error. A real confidence score requires either:
      //   (a) a model that outputs predicted_landmarks alongside params, or
      //   (b) a separate face detection step that provides a detection score.
      let confidence: number | null = null;
      if (outputKeys.length > 1) {
        // Some models output a confidence/score tensor as a second output
        const secondOutput = result[outputKeys[1]].data as Float32Array;
        if (secondOutput.length === 1) {
          confidence = Math.max(0, Math.min(1, secondOutput[0]));
        }
      }

      results.push({
        frameIdx: i,
        shape: sharedShape,
        expression: smoothedExpr,
        pose: smoothedPose,
        camera,
        confidence,
      });
    }

    return results;
  }
}

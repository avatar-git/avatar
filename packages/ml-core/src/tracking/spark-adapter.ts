/**
 * SPARK Adapter — Self-Supervised Real-Time Monocular Face Tracking
 *
 * Based on REAL source code from:
 *   vendor/SPARK/TrackerAdaptation/adapt/wrapper.py (FaceTrackerWrapper, lines 17-123)
 *   vendor/SPARK/TrackerAdaptation/adapt/face_encoder.py (DECAEncoder, SMIRKEncoder, lines 9-157)
 *   vendor/SPARK/TrackerAdaptation/adapt/face_decoder.py (DECADecoder, MultiFLAREDecoder, lines 20-313)
 *   vendor/SPARK/TrackerAdaptation/adapt/common_types.py (EncodedValues, DecodedValues, lines 6-47)
 *   vendor/SPARK/TrackerAdaptation/adapt/constants.py (resolutions, lines 1-8)
 *
 * SPARK Architecture (from wrapper.py):
 *
 *   class FaceTrackerWrapper(nn.Module):
 *     - encoder: FaceEncoder (DECA/EMOCA or SMIRK backbone)
 *     - decoder: FaceDecoder (DECA, SMIRK, or MultiFLARE renderer)
 *
 *   Forward pass (wrapper.py lines 86-96):
 *     encoded = self.encode(views, training)
 *     decoded = self.decode(encoded, views, training)
 *     losses = self.decoder.loss(decoded, views["crop"], training)
 *
 *   Encode (wrapper.py lines 71-79):
 *     encoded = self.encoder(views["crop"], training)
 *     → Returns EncodedValues containing all FLAME parameters
 *
 * EncodedValues (from common_types.py lines 13-26):
 *   - expcode: Tensor       — expression parameters (50-dim)
 *   - posecode: Tensor      — pose: global_rot(3) + jaw(3) = 6-dim (DECA)
 *                              or global_rot(3) + neck(3) + jaw(3) = 9-dim (SMIRK)
 *   - cam: Tensor           — weak perspective camera [scale, tx, ty] (3-dim)
 *   - shapecode: Tensor     — identity shape (100-dim for DECA, 300-dim for SMIRK)
 *   - texcode: Tensor       — texture parameters (50-dim, DECA only)
 *   - lightcode: Tensor     — SH lighting (9×3=27-dim, DECA only)
 *   - eyelids: Tensor|None  — eyelid params (2-dim, SMIRK only)
 *   - images: Tensor        — input images
 *   - lmk: Tensor           — 2D landmarks (68-point)
 *   - lmk_mp: Tensor        — MediaPipe landmarks
 *   - masks: Tensor         — face parsing masks
 *
 * DecodedValues extends EncodedValues (common_types.py lines 40-47):
 *   - verts: (B, V, 3)                    — deformed FLAME vertices
 *   - trans_verts: (B, V, 3)              — NDC-projected vertices
 *   - predicted_landmarks: (B, 68, 2)     — predicted 2D landmarks
 *   - predicted_landmarks_mediapipe: (B, 105, 2)
 *   - predicted_images: (B, 3, H, W)      — rendered face images
 *   - ops: RenderTensors                   — alpha masks, etc.
 *
 * SMIRK Encoder (face_encoder.py lines 85-157):
 *   - SmirkEncoder → pose_params, jaw_params, expression_params, shape_params, cam, eyelid_params
 *   - shape_params[:,:100] used (line 142: "SMIRK uses 300 shape codes")
 *   - Converts to common representation:
 *     posecode = cat(pose_params, jaw_params)
 *     cam = outputs["cam"]
 *
 * MultiFLARE Decoder (face_decoder.py lines 96-220):
 *   - Converts DECA-style params to MultiFLARE:
 *     pose = cat(global_rot, zeros(neck), jaw, zeros(eyes), translation)
 *     deformed_verts = Avatar.compute_deformed_verts(canonical_mesh, flame, pose, expression, ...)
 *   - Eyelid deformation: verts += l_eyelid * eyelid_param_left + r_eyelid * eyelid_param_right
 *
 * Resolution constants (constants.py):
 *   DATASET_RESOLUTION = 512
 *   CROP_RESOLUTION = 224
 *
 * This adapter runs ONNX models for real-time webcam tracking at 30fps.
 * ONNX exports of SMIRK encoder provide per-frame FLAME parameters.
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

/**
 * FLAME tracking parameters output per frame.
 * Matches EncodedValues from vendor/SPARK/TrackerAdaptation/adapt/common_types.py
 */
export interface SPARKTrackingFrame {
  /** Expression parameters (50-dim) — from SMIRK expression_encoder */
  expression: Float32Array;
  /**
   * Pose as axis-angle: [global_rotation(3), jaw_rotation(3)] = 6-dim
   * From face_encoder.py line 140:
   *   posecode = cat(pose_params, jaw_params)
   */
  pose: Float32Array;
  /**
   * Weak perspective camera [scale, tx, ty] (3-dim)
   * From face_encoder.py line 141: values.cam = outputs["cam"]
   */
  camera: Float32Array;
  /**
   * Identity shape parameters (100-dim)
   * From face_encoder.py line 142:
   *   shapecode = outputs["shape_params"][:,:100]
   */
  shape: Float32Array;
  /**
   * Eyelid parameters [left, right] (2-dim)
   * From face_encoder.py line 146: values.eyelids = outputs["eyelid_params"]
   */
  eyelids: Float32Array;
  /** Frame timestamp in milliseconds */
  timestampMs: number;
  /** Whether tracking was confident this frame */
  isValid: boolean;
}

export interface SPARKConfig {
  /** URL to the SMIRK encoder ONNX model */
  encoderModelUrl: string;
  /** URL to the face detection/crop model (MediaPipe or similar) */
  detectorModelUrl?: string;
  /** Target FPS for tracking (default 30) */
  targetFps?: number;
  /**
   * Crop resolution for encoder input.
   * From constants.py: CROP_RESOLUTION = 224
   */
  cropResolution?: number;
  /** Whether to average shape across frames for stability */
  stabilizeShape?: boolean;
  /** Temporal smoothing factor for expression/pose (0=none, 0.9=heavy) */
  temporalSmoothing?: number;
}

/**
 * Callback invoked each frame with tracking results.
 */
export type TrackingCallback = (frame: SPARKTrackingFrame) => void;

/**
 * Browser-loadable SMIRK ONNX model paths.
 * These correspond to the split SMIRK encoder exports from
 * export_runs/2026-03-29T21-39-50_full_release/
 *
 * Three separate models (pose, shape, expression) allow selective loading:
 *   - Pose-only mode: load smirk_pose.onnx (~1.7MB) for head tracking
 *   - Full tracking: load all three for complete FLAME parameter estimation
 *
 * SHA256 hashes are pinned in packages/avatar/src/model-hashes.ts.
 */
export const SMIRK_MODEL_PATHS = {
  /** Pose encoder: global_rot(3) + jaw(3) → 6-dim pose */
  pose: "smirk_pose.onnx",
  /** Shape encoder: identity shape → 300-dim (truncated to 100) */
  shape: "smirk_shape.onnx",
  /** Expression encoder: blendshapes → 50-dim expression + 2-dim eyelids */
  expression: "smirk_expression.onnx",
} as const;

export class SPARKAdapter {
  private sessionManager: ONNXSessionManager;
  private config: Required<SPARKConfig>;
  private loaded = false;
  private tracking = false;
  private animFrameId: number | null = null;

  /** Running average of shape params for stability */
  private shapeAccumulator: Float32Array | null = null;
  private shapeFrameCount = 0;

  /** Previous frame values for temporal smoothing */
  private prevExpression: Float32Array | null = null;
  private prevPose: Float32Array | null = null;
  private prevCamera: Float32Array | null = null;
  private prevEyelids: Float32Array | null = null;

  /**
   * From constants.py: CROP_RESOLUTION = 224
   * This is the input size for the SMIRK encoder.
   */
  static readonly CROP_RESOLUTION = 224;

  /**
   * From constants.py: DATASET_RESOLUTION = 512
   * Full-frame resolution for rendering.
   */
  static readonly DATASET_RESOLUTION = 512;

  /**
   * Output dimensions from SMIRK (face_encoder.py):
   *   expression_params: 50-dim
   *   pose_params: 3-dim (global rotation)
   *   jaw_params: 3-dim
   *   shape_params: 300-dim (truncated to 100)
   *   cam: 3-dim [scale, tx, ty]
   *   eyelid_params: 2-dim [left, right]
   */
  static readonly EXPRESSION_DIM = 50;
  static readonly POSE_DIM = 6; // global_rot(3) + jaw(3)
  static readonly SHAPE_DIM = 100;
  static readonly CAMERA_DIM = 3;
  static readonly EYELID_DIM = 2;

  constructor(sessionManager: ONNXSessionManager, config: SPARKConfig) {
    this.sessionManager = sessionManager;
    this.config = {
      encoderModelUrl: config.encoderModelUrl,
      detectorModelUrl: config.detectorModelUrl ?? "",
      targetFps: config.targetFps ?? 30,
      cropResolution: config.cropResolution ?? SPARKAdapter.CROP_RESOLUTION,
      stabilizeShape: config.stabilizeShape ?? true,
      temporalSmoothing: config.temporalSmoothing ?? 0.3,
    };
  }

  async load(): Promise<void> {
    const loadPromises = [
      this.sessionManager.loadModel({
        modelUrl: this.config.encoderModelUrl,
        preferredEP: "webgpu",
        cacheName: "spark-encoder-v1",
      }),
    ];

    if (this.config.detectorModelUrl) {
      loadPromises.push(
        this.sessionManager.loadModel({
          modelUrl: this.config.detectorModelUrl,
          preferredEP: "webgpu",
          cacheName: "spark-detector-v1",
        })
      );
    }

    await Promise.all(loadPromises);
    this.loaded = true;
  }

  /**
   * Start real-time face tracking from a video element (webcam).
   *
   * Runs at target FPS using requestAnimationFrame + frame timing.
   * Each frame:
   *   1. Capture frame from video element
   *   2. Detect + crop face region (224×224, matching CROP_RESOLUTION)
   *   3. Run SMIRK encoder ONNX model
   *   4. Parse output into FLAME parameters
   *   5. Apply temporal smoothing
   *   6. Invoke callback with tracking results
   *
   * Matches wrapper.py forward() pattern:
   *   encoded = self.encode(views, training=False)
   *   → returns EncodedValues with all FLAME params
   *
   * @param videoElement HTML video element connected to webcam
   * @param callback Function called each tracked frame
   */
  startTracking(videoElement: HTMLVideoElement, callback: TrackingCallback): void {
    if (!this.loaded) throw new Error("SPARK model not loaded. Call load() first.");
    if (this.tracking) throw new Error("Tracking already active. Call stopTracking() first.");

    this.tracking = true;
    this.shapeAccumulator = null;
    this.shapeFrameCount = 0;
    this.prevExpression = null;
    this.prevPose = null;
    this.prevCamera = null;
    this.prevEyelids = null;

    const frameIntervalMs = 1000 / this.config.targetFps;
    let lastFrameTime = 0;

    // Capture canvas for extracting video frames
    const S = this.config.cropResolution;
    const captureCanvas = new OffscreenCanvas(S, S);
    const captureCtx = captureCanvas.getContext("2d")!;

    const processFrame = async (timestamp: number) => {
      if (!this.tracking) return;

      // Throttle to target FPS
      if (timestamp - lastFrameTime < frameIntervalMs) {
        this.animFrameId = requestAnimationFrame(processFrame);
        return;
      }
      lastFrameTime = timestamp;

      try {
        // Step 1+2: Capture and crop face from video
        // Draw video frame to canvas, centered crop
        const vw = videoElement.videoWidth;
        const vh = videoElement.videoHeight;
        if (vw === 0 || vh === 0) {
          this.animFrameId = requestAnimationFrame(processFrame);
          return;
        }

        // Simple center crop (in production, use face detection for bounding box)
        const cropSize = Math.min(vw, vh);
        const sx = (vw - cropSize) / 2;
        const sy = (vh - cropSize) / 2;
        captureCtx.drawImage(videoElement, sx, sy, cropSize, cropSize, 0, 0, S, S);
        const imageData = captureCtx.getImageData(0, 0, S, S);

        // Step 3: Run SMIRK encoder
        const trackingResult = await this.encodeFrame(imageData);

        // Step 4+5: Apply smoothing and invoke callback
        callback(trackingResult);
      } catch (err) {
        // Skip frame on error (transient GPU issues, etc.)
        console.warn("SPARK tracking frame error:", err);
      }

      this.animFrameId = requestAnimationFrame(processFrame);
    };

    this.animFrameId = requestAnimationFrame(processFrame);
  }

  /**
   * Stop real-time tracking.
   */
  stopTracking(): void {
    this.tracking = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  /**
   * Encode a single frame and return FLAME tracking parameters.
   *
   * ONNX model input (matching SMIRK encoder architecture):
   *   "input": (1, 3, 224, 224) float32 — normalized to [0, 1]
   *
   * ONNX model outputs (matching face_encoder.py SMIRKEncoder.forward):
   *   "expression_params": (1, 50)   — FLAME expression PCA coefficients
   *   "pose_params":       (1, 3)    — global rotation axis-angle
   *   "jaw_params":        (1, 3)    — jaw rotation axis-angle
   *   "shape_params":      (1, 300)  — FLAME shape PCA (we use first 100)
   *   "cam":               (1, 3)    — weak perspective [scale, tx, ty]
   *   "eyelid_params":     (1, 2)    — [left_eyelid, right_eyelid]
   *
   * @param faceCrop Cropped face image at CROP_RESOLUTION (224×224)
   * @returns FLAME tracking parameters for this frame
   */
  async encodeFrame(faceCrop: ImageData): Promise<SPARKTrackingFrame> {
    const { Tensor } = await import("onnxruntime-web");
    const S = this.config.cropResolution;

    // Preprocess: RGBA ImageData → (1, 3, 224, 224) float32, [0, 1]
    const inputData = new Float32Array(3 * S * S);
    const { data: pixels } = faceCrop;

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const srcIdx = (y * S + x) * 4;
        const dstIdx = y * S + x;
        inputData[0 * S * S + dstIdx] = pixels[srcIdx] / 255.0;
        inputData[1 * S * S + dstIdx] = pixels[srcIdx + 1] / 255.0;
        inputData[2 * S * S + dstIdx] = pixels[srcIdx + 2] / 255.0;
      }
    }

    const inputTensor = new Tensor("float32", inputData, [1, 3, S, S]);
    const results = await this.sessionManager.run(this.config.encoderModelUrl, {
      input: inputTensor,
    });

    // Parse outputs (matching face_encoder.py SMIRKEncoder.forward lines 133-150)
    const expressionRaw = new Float32Array(
      results["expression_params"]?.data as Float32Array ??
      results[Object.keys(results)[0]].data as Float32Array
    );
    const expression = expressionRaw.slice(0, SPARKAdapter.EXPRESSION_DIM);

    // Pose: concatenate global rotation + jaw (face_encoder.py line 140)
    const poseParams = new Float32Array(
      results["pose_params"]?.data as Float32Array ?? new Float32Array(3)
    );
    const jawParams = new Float32Array(
      results["jaw_params"]?.data as Float32Array ?? new Float32Array(3)
    );
    const pose = new Float32Array(SPARKAdapter.POSE_DIM);
    pose.set(poseParams.slice(0, 3), 0);
    pose.set(jawParams.slice(0, 3), 3);

    // Camera: [scale, tx, ty]
    const camera = new Float32Array(
      results["cam"]?.data as Float32Array ?? new Float32Array(3)
    ).slice(0, SPARKAdapter.CAMERA_DIM);

    // Shape: first 100 of 300 params (face_encoder.py line 142)
    const shapeRaw = new Float32Array(
      results["shape_params"]?.data as Float32Array ?? new Float32Array(300)
    );
    let shape = shapeRaw.slice(0, SPARKAdapter.SHAPE_DIM);

    // Eyelids: [left, right]
    const eyelids = new Float32Array(
      results["eyelid_params"]?.data as Float32Array ?? new Float32Array(2)
    ).slice(0, SPARKAdapter.EYELID_DIM);

    // ================================================================
    // Temporal smoothing
    // SPARK/TrackerAdaptation performs per-subject adaptation:
    //   "Since we're predicting the shape of the same person,
    //    we average the shape code over the batch"
    //   (face_encoder.py line 64-65)
    //
    // We apply exponential moving average for expression/pose/camera
    // and running average for shape (identity should be stable).
    // ================================================================
    const alpha = this.config.temporalSmoothing;

    if (this.config.stabilizeShape) {
      if (this.shapeAccumulator === null) {
        this.shapeAccumulator = new Float32Array(shape);
        this.shapeFrameCount = 1;
      } else {
        this.shapeFrameCount++;
        for (let i = 0; i < shape.length; i++) {
          this.shapeAccumulator[i] += (shape[i] - this.shapeAccumulator[i]) / this.shapeFrameCount;
        }
      }
      shape = new Float32Array(this.shapeAccumulator);
    }

    // EMA smoothing for expression, pose, camera, eyelids
    const smoothedExpression = this.smoothArray(expression, this.prevExpression, alpha);
    const smoothedPose = this.smoothArray(pose, this.prevPose, alpha);
    const smoothedCamera = this.smoothArray(camera, this.prevCamera, alpha);
    const smoothedEyelids = this.smoothArray(eyelids, this.prevEyelids, alpha);

    this.prevExpression = new Float32Array(smoothedExpression);
    this.prevPose = new Float32Array(smoothedPose);
    this.prevCamera = new Float32Array(smoothedCamera);
    this.prevEyelids = new Float32Array(smoothedEyelids);

    // Validity check: camera scale should be reasonable
    const isValid = camera[0] > 0.1 && camera[0] < 50.0;

    return {
      expression: smoothedExpression,
      pose: smoothedPose,
      camera: smoothedCamera,
      shape,
      eyelids: smoothedEyelids,
      timestampMs: performance.now(),
      isValid,
    };
  }

  /**
   * Apply exponential moving average smoothing.
   * result = alpha * prev + (1 - alpha) * current
   */
  private smoothArray(
    current: Float32Array,
    prev: Float32Array | null,
    alpha: number
  ): Float32Array {
    if (prev === null || alpha <= 0) return new Float32Array(current);
    const result = new Float32Array(current.length);
    for (let i = 0; i < current.length; i++) {
      result[i] = alpha * prev[i] + (1 - alpha) * current[i];
    }
    return result;
  }

  /**
   * Reset the shape accumulator (e.g., when switching subjects).
   */
  resetIdentity(): void {
    this.shapeAccumulator = null;
    this.shapeFrameCount = 0;
  }

  get isReady(): boolean {
    return this.loaded;
  }

  get isTracking(): boolean {
    return this.tracking;
  }

  /**
   * Encode a batch of video frames and return per-frame FLAME tracking results
   * with temporal smoothing applied between consecutive frames.
   *
   * Unlike real-time tracking (startTracking), this processes an array of
   * pre-extracted frames sequentially — suitable for offline video pipelines
   * (P5 video upload, VideoCapture 6-frame, ultra 24-frame, or 100+ frame
   * video ingest).
   *
   * ONNX runtime cannot batch dynamic images in a single inference call,
   * so frames are processed sequentially. Temporal smoothing (EMA with
   * alpha=0.3) is applied between consecutive frames for expression, pose,
   * camera, and eyelid parameters. Shape is averaged across all frames
   * using a running mean (matching SPARK's per-subject adaptation from
   * face_encoder.py lines 64-65).
   *
   * @param frames Array of face-cropped ImageData at CROP_RESOLUTION (224x224)
   * @returns Array of tracking results with per-frame FLAME params
   */
  async encodeVideoFrames(frames: ImageData[]): Promise<SPARKTrackingFrame[]> {
    if (!this.loaded) throw new Error("SPARK model not loaded. Call load() first.");
    if (frames.length === 0) return [];

    // Save and isolate temporal state so batch encoding doesn't pollute
    // any ongoing real-time tracking session's smoothing state
    const savedShapeAccumulator = this.shapeAccumulator;
    const savedShapeFrameCount = this.shapeFrameCount;
    const savedPrevExpression = this.prevExpression;
    const savedPrevPose = this.prevPose;
    const savedPrevCamera = this.prevCamera;
    const savedPrevEyelids = this.prevEyelids;

    // Reset temporal state for this batch
    this.shapeAccumulator = null;
    this.shapeFrameCount = 0;
    this.prevExpression = null;
    this.prevPose = null;
    this.prevCamera = null;
    this.prevEyelids = null;

    // Override smoothing to batch EMA alpha=0.3
    const savedSmoothing = this.config.temporalSmoothing;
    this.config.temporalSmoothing = 0.3;

    const results: SPARKTrackingFrame[] = [];

    try {
      // Process frames sequentially — ONNX can't batch dynamic images
      for (let i = 0; i < frames.length; i++) {
        const result = await this.encodeFrame(frames[i]);
        // Override timestamp with frame index-based timing for video consistency
        result.timestampMs = i * (1000 / 30); // Assume 30fps spacing
        results.push(result);
      }
    } finally {
      // Restore previous temporal state
      this.shapeAccumulator = savedShapeAccumulator;
      this.shapeFrameCount = savedShapeFrameCount;
      this.prevExpression = savedPrevExpression;
      this.prevPose = savedPrevPose;
      this.prevCamera = savedPrevCamera;
      this.prevEyelids = savedPrevEyelids;
      this.config.temporalSmoothing = savedSmoothing;
    }

    return results;
  }
}

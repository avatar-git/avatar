/**
 * Expression Recording — Capture ARKit 52 blendshape time series
 *
 * Records MediaPipe face tracking data (52 ARKit blendshapes + head rotation)
 * alongside photo/video capture.  The recording is used to:
 *   1. Derive expression confidence for method-aware stabilization
 *   2. Find the most neutral frame for identity extraction
 *   3. Generate animation clips from the captured expression sequence
 *
 * No dependencies beyond CaptureMethod type.
 */

import type { CaptureMethod } from "./method-policy";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/** A single frame of expression data from MediaPipe FaceLandmarker. */
export interface ExpressionFrame {
  /** Timestamp in milliseconds since recording start. */
  timestamp: number;
  /** ARKit 52 blendshape weights keyed by name (e.g. "eyeBlinkLeft" → 0.7). */
  blendshapes: Record<string, number>;
  /** Head rotation in radians. */
  headRotation: { pitch: number; yaw: number; roll: number };
  /** MediaPipe detection confidence [0, 1]. */
  confidence: number;
}

/** A complete expression recording session. */
export interface ExpressionRecording {
  /** All captured frames in chronological order. */
  frames: ExpressionFrame[];
  /** Total recording duration in milliseconds. */
  durationMs: number;
  /** Effective frames per second. */
  fps: number;
  /** Which capture method produced this recording. */
  captureMethod: CaptureMethod;
  /** Index into `frames` of the most neutral (lowest expression magnitude) frame. */
  bestNeutralIndex: number;
}

/** Summary statistics for inclusion in review bundles (lightweight). */
export interface ExpressionRecordingSummary {
  frameCount: number;
  durationMs: number;
  fps: number;
  meanConfidence: number;
  neutralFrameConfidence: number;
  expressionVariance: number;
  dominantExpression: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ring Buffer
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fixed-capacity ring buffer for expression frames.
 * Automatically discards oldest frames when full.
 */
export class ExpressionRecordingBuffer {
  private buffer: ExpressionFrame[];
  private head = 0;
  private count = 0;
  private startTimestamp = 0;
  private readonly captureMethod: CaptureMethod;

  constructor(
    private readonly maxFrames: number,
    captureMethod: CaptureMethod,
  ) {
    this.buffer = new Array(maxFrames);
    this.captureMethod = captureMethod;
  }

  /** Add a frame to the buffer. First frame sets the start timestamp. */
  addFrame(frame: ExpressionFrame): void {
    if (this.count === 0) {
      this.startTimestamp = frame.timestamp;
    }
    this.buffer[this.head] = frame;
    this.head = (this.head + 1) % this.maxFrames;
    if (this.count < this.maxFrames) {
      this.count++;
    }
  }

  /** Number of frames currently stored. */
  get length(): number {
    return this.count;
  }

  /** Get all frames in chronological order. */
  getFrames(): ExpressionFrame[] {
    if (this.count < this.maxFrames) {
      return this.buffer.slice(0, this.count);
    }
    // Ring buffer wrapped — reconstruct in order
    return [
      ...this.buffer.slice(this.head, this.maxFrames),
      ...this.buffer.slice(0, this.head),
    ];
  }

  /** Build a complete ExpressionRecording from the buffered frames. */
  getRecording(): ExpressionRecording {
    const frames = this.getFrames();
    const durationMs =
      frames.length > 1
        ? frames[frames.length - 1].timestamp - frames[0].timestamp
        : 0;
    const fps = durationMs > 0 ? (frames.length / durationMs) * 1000 : 0;
    const bestNeutralIndex = findBestNeutralFrame(frames);

    return {
      frames,
      durationMs,
      fps,
      captureMethod: this.captureMethod,
      bestNeutralIndex,
    };
  }

  /** Reset the buffer for a new recording session. */
  reset(): void {
    this.head = 0;
    this.count = 0;
    this.startTimestamp = 0;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Analysis Functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Find the frame with the lowest total expression magnitude.
 * This is the best candidate for identity extraction (neutral face).
 */
export function findBestNeutralFrame(frames: ExpressionFrame[]): number {
  if (frames.length === 0) return 0;

  let bestIndex = 0;
  let bestMagnitude = Infinity;

  for (let i = 0; i < frames.length; i++) {
    const mag = expressionMagnitude(frames[i].blendshapes);
    if (mag < bestMagnitude && frames[i].confidence > 0.3) {
      bestMagnitude = mag;
      bestIndex = i;
    }
  }

  return bestIndex;
}

/**
 * Compute a scalar confidence for an expression recording.
 * Higher values mean more stable, higher-quality tracking data.
 *
 * Factors:
 *   - Mean detection confidence across frames
 *   - Frame rate stability (closer to 30fps = better)
 *   - Temporal consistency (low frame-to-frame jitter = better)
 */
export function computeExpressionConfidence(
  recording: ExpressionRecording,
): number {
  if (recording.frames.length === 0) return 0;

  // Mean confidence
  const meanConf =
    recording.frames.reduce((sum, f) => sum + f.confidence, 0) /
    recording.frames.length;

  // FPS factor: 30fps = 1.0, linearly degrades below
  const fpsFactor = Math.min(recording.fps / 30, 1.0);

  // Temporal consistency: average frame-to-frame blendshape delta
  let jitter = 0;
  if (recording.frames.length > 1) {
    for (let i = 1; i < recording.frames.length; i++) {
      jitter += frameDelta(
        recording.frames[i - 1].blendshapes,
        recording.frames[i].blendshapes,
      );
    }
    jitter /= recording.frames.length - 1;
  }
  // Low jitter = high consistency.  Jitter > 0.5 → factor approaches 0.
  const consistencyFactor = Math.exp(-2 * jitter);

  // Weighted combination
  return clamp01(meanConf * 0.4 + fpsFactor * 0.3 + consistencyFactor * 0.3);
}

/**
 * Build a lightweight summary for inclusion in Mistral review bundles.
 */
export function summarizeRecording(
  recording: ExpressionRecording,
): ExpressionRecordingSummary {
  const frames = recording.frames;
  if (frames.length === 0) {
    return {
      frameCount: 0,
      durationMs: 0,
      fps: 0,
      meanConfidence: 0,
      neutralFrameConfidence: 0,
      expressionVariance: 0,
      dominantExpression: "none",
    };
  }

  const meanConfidence =
    frames.reduce((sum, f) => sum + f.confidence, 0) / frames.length;

  const neutralFrame = frames[recording.bestNeutralIndex];
  const neutralFrameConfidence = neutralFrame?.confidence ?? 0;

  // Expression variance: std dev of per-frame magnitude
  const magnitudes = frames.map((f) => expressionMagnitude(f.blendshapes));
  const meanMag = magnitudes.reduce((a, b) => a + b, 0) / magnitudes.length;
  const expressionVariance = Math.sqrt(
    magnitudes.reduce((sum, m) => sum + (m - meanMag) ** 2, 0) /
      magnitudes.length,
  );

  // Dominant expression: blendshape with highest average weight
  const avgWeights: Record<string, number> = {};
  for (const frame of frames) {
    for (const [name, weight] of Object.entries(frame.blendshapes)) {
      avgWeights[name] = (avgWeights[name] ?? 0) + weight / frames.length;
    }
  }
  let dominantExpression = "neutral";
  let maxAvgWeight = 0;
  for (const [name, avgW] of Object.entries(avgWeights)) {
    if (avgW > maxAvgWeight) {
      maxAvgWeight = avgW;
      dominantExpression = name;
    }
  }

  return {
    frameCount: frames.length,
    durationMs: recording.durationMs,
    fps: recording.fps,
    meanConfidence,
    neutralFrameConfidence,
    expressionVariance,
    dominantExpression,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Sum of squared blendshape weights — proxy for "how far from neutral." */
function expressionMagnitude(blendshapes: Record<string, number>): number {
  let sum = 0;
  for (const w of Object.values(blendshapes)) {
    sum += w * w;
  }
  return Math.sqrt(sum);
}

/** L1 distance between two blendshape dictionaries. */
function frameDelta(
  a: Record<string, number>,
  b: Record<string, number>,
): number {
  let delta = 0;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    delta += Math.abs((a[key] ?? 0) - (b[key] ?? 0));
  }
  return delta / keys.size;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

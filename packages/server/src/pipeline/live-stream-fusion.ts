/**
 * Live Stream Fusion — Accumulate SPARK tracking frames for live camera → avatar.
 *
 * Based on SPARK architecture (vendor/SPARK/TrackerAdaptation/adapt/):
 *   Client: SMIRKEncoder → 280 bytes/frame (expr50 + pose6 + cam3 + eyelids2)
 *   Server: This module accumulates frames, detects convergence, triggers identity fusion
 *
 * Wire protocol: Binary WebSocket at 30Hz
 *   Byte 0:       message type (0x01 = tracking frame)
 *   Bytes 1-4:    frame index (uint32 LE)
 *   Bytes 5-204:  expression (50 × float32 = 200 bytes)
 *   Bytes 205-228: pose (6 × float32 = 24 bytes)
 *   Bytes 229-240: camera (3 × float32 = 12 bytes)
 *   Bytes 241-248: eyelids (2 × float32 = 8 bytes)
 *   First frame:  Bytes 249-648: shape (100 × float32 = 400 bytes)
 */

export interface LiveTrackingFrame {
  frameIndex: number;
  expression: Float32Array; // 50-dim
  pose: Float32Array;       // 6-dim (global_rot(3) + jaw(3))
  camera: Float32Array;     // 3-dim (scale, tx, ty)
  eyelids: Float32Array;    // 2-dim (left, right)
  shape?: Float32Array;     // 100-dim (first frame only)
  receivedAt: number;
}

export interface LiveSessionState {
  sessionId: string;
  /** Accumulated shape (running average for identity stability) */
  shapeAccumulator: Float32Array;
  shapeFrameCount: number;
  /** All received frames */
  frames: LiveTrackingFrame[];
  /** Angle coverage: yaw bins (24 bins × 15°) */
  yawCoverage: Set<number>;
  /** Whether convergence has been detected */
  converged: boolean;
  /** Convergence variance threshold */
  varianceThreshold: number;
  /** Running EMA of expression for convergence detection */
  expressionEma: Float32Array;
  createdAt: number;
}

const MESSAGE_TYPE_TRACKING = 0x01;
const EXPRESSION_DIM = 50;
const POSE_DIM = 6;
const CAMERA_DIM = 3;
const EYELID_DIM = 2;
const SHAPE_DIM = 100;
const HEADER_SIZE = 5; // 1 byte type + 4 bytes frame index
const FRAME_SIZE = HEADER_SIZE + (EXPRESSION_DIM + POSE_DIM + CAMERA_DIM + EYELID_DIM) * 4;
const FIRST_FRAME_SIZE = FRAME_SIZE + SHAPE_DIM * 4;

/**
 * Create a new live stream session state.
 */
export function createLiveSession(sessionId: string): LiveSessionState {
  return {
    sessionId,
    shapeAccumulator: new Float32Array(SHAPE_DIM),
    shapeFrameCount: 0,
    frames: [],
    yawCoverage: new Set(),
    converged: false,
    varianceThreshold: 0.001,
    expressionEma: new Float32Array(EXPRESSION_DIM),
    createdAt: Date.now(),
  };
}

/**
 * Parse a binary WebSocket message into a LiveTrackingFrame.
 *
 * @param data Binary buffer from WebSocket
 * @returns Parsed tracking frame, or null if invalid
 */
export function parseTrackingFrame(data: Buffer): LiveTrackingFrame | null {
  if (data.length < FRAME_SIZE) return null;
  if (data[0] !== MESSAGE_TYPE_TRACKING) return null;

  const frameIndex = data.readUInt32LE(1);
  let offset = HEADER_SIZE;

  const expression = new Float32Array(EXPRESSION_DIM);
  for (let i = 0; i < EXPRESSION_DIM; i++) {
    expression[i] = data.readFloatLE(offset);
    offset += 4;
  }

  const pose = new Float32Array(POSE_DIM);
  for (let i = 0; i < POSE_DIM; i++) {
    pose[i] = data.readFloatLE(offset);
    offset += 4;
  }

  const camera = new Float32Array(CAMERA_DIM);
  for (let i = 0; i < CAMERA_DIM; i++) {
    camera[i] = data.readFloatLE(offset);
    offset += 4;
  }

  const eyelids = new Float32Array(EYELID_DIM);
  for (let i = 0; i < EYELID_DIM; i++) {
    eyelids[i] = data.readFloatLE(offset);
    offset += 4;
  }

  // Shape is only in the first frame (or when explicitly sent)
  let shape: Float32Array | undefined;
  if (data.length >= FIRST_FRAME_SIZE) {
    shape = new Float32Array(SHAPE_DIM);
    for (let i = 0; i < SHAPE_DIM; i++) {
      shape[i] = data.readFloatLE(offset);
      offset += 4;
    }
  }

  return {
    frameIndex,
    expression,
    pose,
    camera,
    eyelids,
    shape,
    receivedAt: Date.now(),
  };
}

/**
 * Add a tracking frame to the session and check for convergence.
 *
 * @param session Live session state
 * @param frame Parsed tracking frame
 * @returns true if convergence was just detected (first time)
 */
export function addFrameToSession(
  session: LiveSessionState,
  frame: LiveTrackingFrame
): boolean {
  session.frames.push(frame);

  // Update shape accumulator (running average — identity should be constant)
  if (frame.shape) {
    session.shapeFrameCount++;
    const n = session.shapeFrameCount;
    for (let i = 0; i < SHAPE_DIM; i++) {
      session.shapeAccumulator[i] += (frame.shape[i] - session.shapeAccumulator[i]) / n;
    }
  }

  // Track yaw coverage (estimate yaw from pose global rotation Y component)
  // pose[1] is the Y-axis rotation (yaw) in axis-angle representation
  const yawRad = frame.pose[1];
  const yawDeg = (yawRad * 180) / Math.PI;
  const yawBin = Math.floor((yawDeg + 90) / 15); // 12 bins from -90 to 90
  session.yawCoverage.add(Math.max(0, Math.min(11, yawBin)));

  // Update expression EMA for convergence detection (α = 0.15)
  const alpha = 0.15;
  for (let i = 0; i < EXPRESSION_DIM; i++) {
    session.expressionEma[i] =
      alpha * frame.expression[i] + (1 - alpha) * session.expressionEma[i];
  }

  // Check convergence: expression variance across last 30 frames < threshold
  if (!session.converged && session.frames.length >= 75) {
    const recent = session.frames.slice(-30);
    let totalVariance = 0;

    for (let dim = 0; dim < EXPRESSION_DIM; dim++) {
      const mean =
        recent.reduce((s, f) => s + f.expression[dim], 0) / recent.length;
      const variance =
        recent.reduce((s, f) => s + (f.expression[dim] - mean) ** 2, 0) /
        recent.length;
      totalVariance += variance;
    }

    const avgVariance = totalVariance / EXPRESSION_DIM;
    if (avgVariance < session.varianceThreshold) {
      session.converged = true;
      console.log(
        `  [LIVE] ${session.sessionId}: Converged after ${session.frames.length} frames ` +
        `(variance=${avgVariance.toFixed(6)}, ${session.yawCoverage.size} yaw bins)`
      );
      return true; // First convergence
    }
  }

  return false;
}

/**
 * Select the best frames from a converged live session for identity fusion.
 *
 * Picks 8-16 frames with diverse yaw coverage and stable expression.
 * These frames will be processed through the DECA/MICA pipeline for final mesh generation.
 */
export function selectBestLiveFrames(
  session: LiveSessionState,
  targetCount: number = 12
): LiveTrackingFrame[] {
  if (session.frames.length === 0) return [];

  // Bucket by yaw bin
  const byYaw = new Map<number, LiveTrackingFrame[]>();
  for (const frame of session.frames) {
    const yawDeg = (frame.pose[1] * 180) / Math.PI;
    const bin = Math.floor((yawDeg + 90) / 15);
    const key = Math.max(0, Math.min(11, bin));
    if (!byYaw.has(key)) byYaw.set(key, []);
    byYaw.get(key)!.push(frame);
  }

  const selected: LiveTrackingFrame[] = [];

  // Round-robin: pick from each yaw bin
  const sortedBins = [...byYaw.entries()].sort((a, b) => a[0] - b[0]);
  let round = 0;
  while (selected.length < targetCount) {
    let added = false;
    for (const [, frames] of sortedBins) {
      if (round < frames.length && selected.length < targetCount) {
        selected.push(frames[round]);
        added = true;
      }
    }
    if (!added) break;
    round++;
  }

  // Sort by frame index (temporal order)
  selected.sort((a, b) => a.frameIndex - b.frameIndex);

  return selected;
}

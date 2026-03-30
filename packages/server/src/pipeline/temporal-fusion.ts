/**
 * Temporal Fusion — Running FLAME average from video stream frames.
 *
 * Processes webcam frames at 15fps, runs DECA MBV2 per frame,
 * and maintains an exponential moving average (EMA) of FLAME parameters.
 * The mesh converges to a stable identity after ~75 frames (5 seconds).
 *
 * Architecture:
 *   Browser: getUserMedia() → WebSocket JPEG frames @ 15fps
 *   Server: per-frame DECA(12ms) → EMA → SSE mesh updates to browser
 *   After convergence: final identity fusion → full pipeline → avatar
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TemporalFrame {
  frameIndex: number;
  flameParams: Float32Array;   // 236-dim DECA output
  confidence: number;          // Face detection confidence
  headPose: { yaw: number; pitch: number; roll: number };
  timestamp: number;
}

export interface ConvergenceState {
  /** Running EMA of FLAME params (236-dim). */
  emaParams: Float32Array;
  /** Per-dimension variance for convergence detection. */
  variance: Float32Array;
  /** Number of frames processed. */
  frameCount: number;
  /** Whether the shape has converged (variance below threshold). */
  converged: boolean;
  /** Time when convergence was first detected. */
  convergedAt: number | null;
  /** Best frontal frame index (lowest absolute yaw). */
  bestFrontalIdx: number;
  /** Lowest yaw seen so far. */
  bestFrontalYaw: number;
  /** Angle coverage: set of yaw bins visited. */
  angleBins: Set<number>;
}

export interface TemporalFusionResult {
  fusedParams: Float32Array;     // Final converged 236-dim FLAME params
  frameCount: number;
  convergenceTimeMs: number;
  angleCoverage: number;         // 0-1, fraction of angle bins covered
  bestFrontalIdx: number;
  confidence: number;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const FLAME_DIM = 236;
const EMA_ALPHA = 0.15;                 // Smoothing factor (higher = more responsive)
const CONVERGENCE_THRESHOLD = 0.001;    // Per-dim variance threshold for convergence
const CONVERGENCE_MIN_FRAMES = 30;      // Min frames before declaring convergence (~2s)
const ANGLE_BIN_SIZE = 15;              // Degrees per angle bin
const ANGLE_BINS_TOTAL = 360 / ANGLE_BIN_SIZE; // 24 bins

// ---------------------------------------------------------------------------
// Temporal Fusion Engine
// ---------------------------------------------------------------------------

export class TemporalFusionEngine {
  private state: ConvergenceState;
  private startTime: number;

  constructor() {
    this.state = {
      emaParams: new Float32Array(FLAME_DIM),
      variance: new Float32Array(FLAME_DIM).fill(1.0), // Start with high variance
      frameCount: 0,
      converged: false,
      convergedAt: null,
      bestFrontalIdx: 0,
      bestFrontalYaw: 999,
      angleBins: new Set(),
    };
    this.startTime = Date.now();
  }

  /**
   * Process a new frame and update the running average.
   * Returns the current fused state (for SSE preview updates).
   */
  addFrame(frame: TemporalFrame): {
    emaParams: Float32Array;
    converged: boolean;
    frameCount: number;
    angleCoverage: number;
  } {
    const { emaParams, variance } = this.state;
    const params = frame.flameParams;

    if (this.state.frameCount === 0) {
      // First frame: initialize EMA
      emaParams.set(params);
    } else {
      // EMA update: ema = alpha * new + (1 - alpha) * old
      for (let i = 0; i < FLAME_DIM; i++) {
        const prev = emaParams[i];
        const curr = params[i];
        emaParams[i] = EMA_ALPHA * curr + (1 - EMA_ALPHA) * prev;

        // Update running variance (Welford's online algorithm simplified)
        const diff = curr - emaParams[i];
        variance[i] = (1 - EMA_ALPHA) * variance[i] + EMA_ALPHA * diff * diff;
      }
    }

    this.state.frameCount++;

    // Track best frontal frame
    const absYaw = Math.abs(frame.headPose.yaw);
    if (absYaw < this.state.bestFrontalYaw) {
      this.state.bestFrontalYaw = absYaw;
      this.state.bestFrontalIdx = frame.frameIndex;
    }

    // Track angle coverage
    const bin = Math.floor(((frame.headPose.yaw % 360) + 360) % 360 / ANGLE_BIN_SIZE);
    this.state.angleBins.add(bin);

    // Check convergence
    if (this.state.frameCount >= CONVERGENCE_MIN_FRAMES && !this.state.converged) {
      const maxVariance = Math.max(...Array.from(variance.slice(0, 100))); // Check shape dims
      if (maxVariance < CONVERGENCE_THRESHOLD) {
        this.state.converged = true;
        this.state.convergedAt = Date.now();
      }
    }

    return {
      emaParams: new Float32Array(emaParams), // Copy to prevent mutation
      converged: this.state.converged,
      frameCount: this.state.frameCount,
      angleCoverage: this.state.angleBins.size / ANGLE_BINS_TOTAL,
    };
  }

  /**
   * Get the final fusion result after convergence or stream end.
   */
  finalize(): TemporalFusionResult {
    return {
      fusedParams: new Float32Array(this.state.emaParams),
      frameCount: this.state.frameCount,
      convergenceTimeMs: (this.state.convergedAt ?? Date.now()) - this.startTime,
      angleCoverage: this.state.angleBins.size / ANGLE_BINS_TOTAL,
      bestFrontalIdx: this.state.bestFrontalIdx,
      confidence: this.computeConfidence(),
    };
  }

  /** Reset for a new stream session. */
  reset(): void {
    this.state = {
      emaParams: new Float32Array(FLAME_DIM),
      variance: new Float32Array(FLAME_DIM).fill(1.0),
      frameCount: 0,
      converged: false,
      convergedAt: null,
      bestFrontalIdx: 0,
      bestFrontalYaw: 999,
      angleBins: new Set(),
    };
    this.startTime = Date.now();
  }

  private computeConfidence(): number {
    const frameScore = Math.min(this.state.frameCount / 75, 1.0); // Max at 75 frames
    const coverageScore = this.state.angleBins.size / ANGLE_BINS_TOTAL;
    const convergenceScore = this.state.converged ? 1.0 : 0.5;
    return frameScore * 0.4 + coverageScore * 0.3 + convergenceScore * 0.3;
  }
}

// ---------------------------------------------------------------------------
// SPARK/SMIRK Tracking Frame (matches SPARKTrackingFrame from ml-core)
// Redeclared here to avoid circular cross-package dependency.
// ---------------------------------------------------------------------------

export interface SPARKTrackingFrameCompat {
  expression: Float32Array;  // 50-dim
  pose: Float32Array;        // 6-dim (global_rot + jaw)
  camera: Float32Array;      // 3-dim [scale, tx, ty]
  shape: Float32Array;       // 100-dim
  eyelids: Float32Array;     // 2-dim
  timestampMs: number;
  isValid: boolean;
}

export interface VideoFusionResult {
  /** Temporally fused FLAME params (236-dim) — shape(100) + expression(50) + pose(6) + camera(3) + padding */
  fusedParams: Float32Array;
  /** Averaged shape from SMIRK tracking (100-dim) */
  fusedShape: Float32Array;
  /** Most neutral expression from tracking frames */
  neutralExpression: Float32Array;
  /** Best frontal frame index */
  bestFrontalIdx: number;
  /** Number of valid frames used */
  validFrameCount: number;
  /** Angle coverage 0-1 */
  angleCoverage: number;
  /** Overall confidence score */
  confidence: number;
}

/**
 * Fuse video frames using SPARK/SMIRK tracking results for temporally
 * consistent shape averaging. This replaces the independent-frame fusion
 * approach for the P5 video path.
 *
 * Strategy:
 *   1. Filter to valid tracking frames (camera scale within range)
 *   2. Compute trimmed mean of SMIRK shape params (drop top/bottom 10%)
 *   3. Select most-neutral expression (lowest L2 norm of expression params)
 *   4. Feed averaged shape + neutral expression into standard FLAME layout
 *   5. Track angle coverage from pose params for quality scoring
 *
 * Handles variable frame counts: 6 (VideoCapture), 24 (ultra), 100+ (video upload).
 *
 * @param frames FusionImage array (for crop data passed to identity-fusion downstream)
 * @param trackingResults Per-frame SPARK/SMIRK FLAME params
 * @returns Fused result with temporally consistent shape
 */
export function fuseVideoFrames(
  frames: Array<{ headPose: { yaw: number; pitch: number; roll: number }; quality: number }>,
  trackingResults: SPARKTrackingFrameCompat[],
): VideoFusionResult {
  // Filter to valid frames only
  const validIndices: number[] = [];
  for (let i = 0; i < trackingResults.length; i++) {
    if (trackingResults[i].isValid) {
      validIndices.push(i);
    }
  }

  if (validIndices.length === 0) {
    throw new Error("No valid SPARK tracking frames — all frames failed confidence check");
  }

  // ── Step 1: Trimmed mean of shape params (100-dim) ──────────────
  // Drop top/bottom 10% per dimension to reject outlier frames
  const shapeDim = trackingResults[0].shape.length; // 100
  const fusedShape = new Float32Array(shapeDim);
  const trimCount = Math.max(1, Math.floor(validIndices.length * 0.1));

  for (let d = 0; d < shapeDim; d++) {
    // Collect dimension d across all valid frames
    const vals = validIndices.map((idx) => trackingResults[idx].shape[d]);
    vals.sort((a, b) => a - b);

    // Trimmed mean: exclude top/bottom trimCount values
    const lo = trimCount;
    const hi = vals.length - trimCount;
    let sum = 0;
    let count = 0;
    for (let k = lo; k < hi; k++) {
      sum += vals[k];
      count++;
    }
    fusedShape[d] = count > 0 ? sum / count : vals[Math.floor(vals.length / 2)];
  }

  // ── Step 2: Select most neutral expression ──────────────────────
  // Neutral = lowest L2 norm of expression params (closest to zero expression)
  let bestNeutralIdx = validIndices[0];
  let bestNeutralNorm = Infinity;

  for (const idx of validIndices) {
    const expr = trackingResults[idx].expression;
    let norm = 0;
    for (let d = 0; d < expr.length; d++) {
      norm += expr[d] * expr[d];
    }
    if (norm < bestNeutralNorm) {
      bestNeutralNorm = norm;
      bestNeutralIdx = idx;
    }
  }

  const neutralExpression = new Float32Array(trackingResults[bestNeutralIdx].expression);

  // ── Step 3: Best frontal frame (lowest absolute yaw from pose) ──
  // Yaw is encoded in pose[1] (global rotation axis-angle, y-component)
  let bestFrontalIdx = validIndices[0];
  let bestFrontalYaw = Infinity;

  for (const idx of validIndices) {
    // Use head pose from frames if available, else estimate from tracking pose
    const yaw = frames[idx]
      ? Math.abs(frames[idx].headPose.yaw)
      : Math.abs(trackingResults[idx].pose[1]); // axis-angle y ≈ yaw
    if (yaw < bestFrontalYaw) {
      bestFrontalYaw = yaw;
      bestFrontalIdx = idx;
    }
  }

  // ── Step 4: Angle coverage tracking ─────────────────────────────
  const angleBins = new Set<number>();
  for (const idx of validIndices) {
    const yaw = frames[idx]
      ? frames[idx].headPose.yaw
      : trackingResults[idx].pose[1] * (180 / Math.PI); // Rough radians→degrees
    const bin = Math.floor(((yaw % 360) + 360) % 360 / ANGLE_BIN_SIZE);
    angleBins.add(bin);
  }

  // ── Step 5: Assemble 236-dim FLAME params ───────────────────────
  // Layout: shape(100) + expression(50) + pose(6) + camera(3) + padding(77) = 236
  const fusedParams = new Float32Array(FLAME_DIM);
  fusedParams.set(fusedShape, 0);                    // dims 0-99: shape
  fusedParams.set(neutralExpression, 100);            // dims 100-149: expression
  fusedParams.set(trackingResults[bestFrontalIdx].pose, 150);    // dims 150-155: pose
  fusedParams.set(trackingResults[bestFrontalIdx].camera, 156);  // dims 156-158: camera
  // dims 159-235: padding (zeros) — reserved for texture/lighting codes

  // ── Confidence scoring ──────────────────────────────────────────
  const frameScore = Math.min(validIndices.length / 75, 1.0);
  const coverageScore = angleBins.size / ANGLE_BINS_TOTAL;
  const validRatio = validIndices.length / Math.max(trackingResults.length, 1);
  const confidence = frameScore * 0.3 + coverageScore * 0.3 + validRatio * 0.4;

  return {
    fusedParams,
    fusedShape,
    neutralExpression,
    bestFrontalIdx,
    validFrameCount: validIndices.length,
    angleCoverage: angleBins.size / ANGLE_BINS_TOTAL,
    confidence,
  };
}

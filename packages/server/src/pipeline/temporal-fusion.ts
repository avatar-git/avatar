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

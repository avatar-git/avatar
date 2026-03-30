/**
 * Expression Retargeting — Transfer one person's expression to another's avatar.
 *
 * Decomposes FLAME parameters into identity (shape) and expression components.
 * Takes expression from source video, applies to target avatar's identity.
 * Runs at 30fps for real-time face-driven animation.
 *
 * Architecture:
 *   Source video frame → EMOCA/SMIRK → expression params (50-dim)
 *   Target avatar → stored identity shape (300-dim)
 *   Output: target identity + source expression → animated FLAME mesh
 *
 * Use cases: acting, social apps, gaming emotes, accessibility.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ExpressionFrame {
  /** Source expression parameters (50-dim FLAME expression). */
  expression: Float32Array;
  /** Source jaw pose (3-dim: jaw_open, jaw_x, jaw_y). */
  jaw: Float32Array;
  /** Source eyelid parameters (2-dim: left, right). Optional from SMIRK. */
  eyelid?: Float32Array;
  /** Frame timestamp (ms since stream start). */
  timestampMs: number;
}

export interface RetargetConfig {
  /** Target avatar's identity shape (300-dim MICA shape). */
  targetShape: Float32Array;
  /** Target avatar's neutral FLAME params (236-dim). */
  targetNeutralParams: Float32Array;
  /** Expression intensity multiplier (0-2, default 1.0). */
  intensity?: number;
  /** Smoothing factor for temporal stability (0-1, higher = smoother). */
  smoothing?: number;
  /** Which expression dimensions to transfer (null = all). */
  maskDimensions?: number[];
}

export interface RetargetResult {
  /** Full 236-dim FLAME params with target identity + source expression. */
  params: Float32Array;
  /** Just the transferred expression (50-dim). */
  expression: Float32Array;
  /** Frame index for synchronization. */
  frameIndex: number;
}

// ---------------------------------------------------------------------------
// Expression Retargeting Engine
// ---------------------------------------------------------------------------

export class ExpressionRetargeter {
  private config: Omit<Required<RetargetConfig>, 'maskDimensions'> & { maskDimensions: number[] | null };
  private prevExpression: Float32Array | null = null;
  private frameCount = 0;

  constructor(config: RetargetConfig) {
    this.config = {
      ...config,
      intensity: config.intensity ?? 1.0,
      smoothing: config.smoothing ?? 0.3,
      maskDimensions: config.maskDimensions ?? null,
    };
  }

  /**
   * Retarget a single expression frame onto the target identity.
   * Call at 30fps for real-time animation.
   */
  retarget(frame: ExpressionFrame): RetargetResult {
    const { targetNeutralParams, intensity, smoothing } = this.config;

    // Start from target's neutral params (preserves identity)
    const output = new Float32Array(targetNeutralParams);

    // Scale source expression by intensity
    let expr = new Float32Array(frame.expression);
    for (let i = 0; i < expr.length; i++) {
      expr[i] *= intensity;
    }

    // Apply dimension mask (if specified)
    if (this.config.maskDimensions) {
      const masked = new Float32Array(expr.length);
      for (const dim of this.config.maskDimensions) {
        if (dim < expr.length) masked[dim] = expr[dim];
      }
      expr = masked;
    }

    // Temporal smoothing (EMA) for stability
    if (this.prevExpression && smoothing > 0) {
      for (let i = 0; i < expr.length; i++) {
        expr[i] = smoothing * this.prevExpression[i] + (1 - smoothing) * expr[i];
      }
    }
    this.prevExpression = new Float32Array(expr);

    // Apply expression to output params (FLAME layout: expr at [150:200])
    const exprStart = 150;
    for (let i = 0; i < Math.min(expr.length, 50); i++) {
      output[exprStart + i] = expr[i];
    }

    // Apply jaw pose (FLAME layout: pose at [200:206], jaw is last 3 of pose)
    if (frame.jaw && frame.jaw.length >= 3) {
      output[203] = frame.jaw[0] * intensity; // jaw_open
      output[204] = frame.jaw[1] * intensity; // jaw_x
      output[205] = frame.jaw[2] * intensity; // jaw_y
    }

    this.frameCount++;

    return {
      params: output,
      expression: expr,
      frameIndex: this.frameCount,
    };
  }

  /** Reset temporal state (e.g., on stream restart). */
  reset(): void {
    this.prevExpression = null;
    this.frameCount = 0;
  }

  /** Update target avatar (e.g., user switches target). */
  setTarget(shape: Float32Array, neutralParams: Float32Array): void {
    this.config.targetShape = shape;
    this.config.targetNeutralParams = neutralParams;
    this.reset();
  }

  /** Adjust expression intensity in real-time. */
  setIntensity(intensity: number): void {
    this.config.intensity = Math.max(0, Math.min(2, intensity));
  }
}

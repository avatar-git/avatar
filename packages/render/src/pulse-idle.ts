/**
 * Pulse-Driven Idle Animation — Overrides IdleAnimator breathing with live PulseState.
 *
 * When Pulse is active, breathing rate and depth come from bio-signal.
 * When Pulse disconnects, gracefully fades back to default idle breathing.
 */

import type { IdleAnimator } from './idle-animation';
import type { PulseState } from './pulse-state';
import { DEFAULT_PULSE_STATE } from './pulse-state';

export interface PulseIdleConfig {
  /** Transition speed when blending between pulse and idle (0..1). Default 0.08 */
  blendSpeed: number;
  /** Multiplier for jaw-open amplitude during breathing. Default 1.5 */
  breathDepthScale: number;
  /** Whether to modulate pupil dilation. Default true */
  modulatePupils: boolean;
}

const DEFAULT_CONFIG: PulseIdleConfig = {
  blendSpeed: 0.08,
  breathDepthScale: 1.5,
  modulatePupils: true,
};

export class PulseIdleDriver {
  private idle: IdleAnimator;
  private config: PulseIdleConfig;
  private currentState: PulseState = { ...DEFAULT_PULSE_STATE };
  private blendFactor = 0; // 0 = pure idle, 1 = fully pulse-driven

  constructor(idle: IdleAnimator, config?: Partial<PulseIdleConfig>) {
    this.idle = idle;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Feed new pulse state. Call this whenever PulseMapper produces a new state.
   */
  setPulseState(state: PulseState): void {
    this.currentState = state;
  }

  /**
   * Call in the render loop BEFORE idle.update().
   * Blends pulse-driven parameters into the IdleAnimator's config.
   */
  update(_elapsedTime: number): void {
    const { blendSpeed, breathDepthScale } = this.config;
    const { connected, breathRate, arousal } = this.currentState;

    // Blend factor: ramp up when connected, fade out when disconnected
    const targetBlend = connected ? 1 : 0;
    this.blendFactor += (targetBlend - this.blendFactor) * blendSpeed;

    // Override IdleAnimator's breathRate based on blend
    const idleConfig = (this.idle as any).config;
    if (idleConfig) {
      const defaultBreathRate = 0.25; // 15 breaths/min
      idleConfig.breathRate = defaultBreathRate + (breathRate - defaultBreathRate) * this.blendFactor;
    }

    // Modulate blink frequency: aroused → more frequent blinks
    if (idleConfig && this.blendFactor > 0.1) {
      const defaultInterval: [number, number] = [2, 6];
      const arousalFactor = 1 - arousal * 0.4 * this.blendFactor; // Up to 40% more frequent
      idleConfig.blinkIntervalRange = [
        defaultInterval[0] * arousalFactor,
        defaultInterval[1] * arousalFactor,
      ];
    }
  }

  /** Get current blend factor (useful for debug UI) */
  getBlendFactor(): number {
    return this.blendFactor;
  }

  /** Get current pulse state (useful for debug UI) */
  getState(): Readonly<PulseState> {
    return this.currentState;
  }
}

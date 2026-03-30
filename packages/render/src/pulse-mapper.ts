/**
 * Pulse Mapper — Converts raw BPM into avatar-ready parameters.
 *
 * Maps heart rate to: arousal, breathRate, glowIntensity, pupilResponse.
 * All mapping is local — BPM never leaves the client.
 */

import type { PulseState } from './pulse-state';

export interface PulseMapperConfig {
  /** BPM considered resting baseline. Default 65 */
  restingBpm: number;
  /** BPM considered max elevated. Default 140 */
  maxBpm: number;
  /** Smoothing factor 0..1 (higher = more responsive). Default 0.15 */
  smoothing: number;
  /** Whether glow is enabled. Default false (opt-in) */
  glowEnabled: boolean;
  /** Max glow intensity when fully aroused. Default 0.6 */
  maxGlowIntensity: number;
}

const DEFAULT_CONFIG: PulseMapperConfig = {
  restingBpm: 65,
  maxBpm: 140,
  smoothing: 0.15,
  glowEnabled: false,
  maxGlowIntensity: 0.6,
};

export class PulseMapper {
  private config: PulseMapperConfig;
  private smoothedArousal = 0;

  constructor(config?: Partial<PulseMapperConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Map a raw BPM reading to avatar parameters.
   * Call this each time a new BPM sample arrives from the source.
   */
  map(bpm: number, current: PulseState): PulseState {
    const { restingBpm, maxBpm, smoothing, glowEnabled, maxGlowIntensity } = this.config;

    // Clamp BPM to reasonable range
    const clampedBpm = Math.max(40, Math.min(200, bpm));

    // Raw arousal: 0 at resting, 1 at max
    const rawArousal = Math.max(0, Math.min(1,
      (clampedBpm - restingBpm) / (maxBpm - restingBpm)
    ));

    // Exponential smoothing to avoid jitter
    this.smoothedArousal += (rawArousal - this.smoothedArousal) * smoothing;
    const arousal = this.smoothedArousal;

    // Breathing: 12 breaths/min resting (0.20 Hz) → 24 breaths/min elevated (0.40 Hz)
    const breathRate = 0.20 + arousal * 0.20;

    // Glow: only if opted in
    const glowIntensity = glowEnabled ? arousal * maxGlowIntensity : 0;

    // Pupil: dilates with arousal (0.3 resting → 0.9 max)
    const pupilResponse = 0.3 + arousal * 0.6;

    return {
      ...current,
      bpm: clampedBpm,
      arousal,
      breathRate,
      glowIntensity,
      pupilResponse,
      lastUpdateMs: performance.now(),
    };
  }

  /** Update mapper config at runtime (e.g., user toggles glow) */
  updateConfig(partial: Partial<PulseMapperConfig>): void {
    Object.assign(this.config, partial);
  }

  /** Reset smoothing state (e.g., on source disconnect/reconnect) */
  reset(): void {
    this.smoothedArousal = 0;
  }
}

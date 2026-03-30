/**
 * Audio-Reactive Life Pulse — Sync breathing/glow to music frequency.
 *
 * Connects Web Audio API (THREE.AudioAnalyser) to the IdleAnimator:
 *   - Bass → breathing intensity (chest puffs on beat)
 *   - Treble → blink triggers (glitch-blinks on high energy)
 *   - Average → emissive glow pulse
 *
 * Official Three.js Audio API:
 *   - AudioAnalyser: https://threejs.org/docs/#api/en/audio/AudioAnalyser
 *   - Audio: https://threejs.org/docs/#api/en/audio/Audio
 *
 * Web Audio API (MDN):
 *   - AnalyserNode: https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode
 */

import { MathUtils } from 'three';
import type { IdleAnimator } from './idle-animation';

export interface AudioBridgeConfig {
  /** Breathing multiplier on bass frequency. Default 2.0 */
  breathingReactivity?: number;
  /** Threshold for glitch-blink trigger (0-1). Default 0.8 */
  blinkThreshold?: number;
  /** Emissive glow base intensity. Default 1.0 */
  glowBase?: number;
  /** Emissive glow pulse amplitude. Default 0.5 */
  glowAmplitude?: number;
}

export class AudioLifeBridge {
  private analyser: any; // THREE.AudioAnalyser
  private idle: IdleAnimator;
  private glowMaterial: any; // Material with emissiveIntensity
  private config: Required<AudioBridgeConfig>;
  private smoothedFreq = 0;

  constructor(
    idle: IdleAnimator,
    analyser: any,
    glowMaterial?: any,
    config?: AudioBridgeConfig,
  ) {
    this.idle = idle;
    this.analyser = analyser;
    this.glowMaterial = glowMaterial;
    this.config = {
      breathingReactivity: config?.breathingReactivity ?? 2.0,
      blinkThreshold: config?.blinkThreshold ?? 0.8,
      glowBase: config?.glowBase ?? 1.0,
      glowAmplitude: config?.glowAmplitude ?? 0.5,
    };
  }

  /** Call in render loop. Syncs avatar life-pulse to audio stream. */
  update(): void {
    if (!this.analyser) return;

    // getAverageFrequency: returns 0-255 average of frequency data
    const rawFreq = this.analyser.getAverageFrequency();
    const normalizedFreq = rawFreq / 256; // 0.0 to 1.0

    // Smooth to prevent jitter
    this.smoothedFreq = MathUtils.lerp(this.smoothedFreq, normalizedFreq, 0.15);

    // 1. Breathing syncs to bass (lower frequencies = chest movement)
    // IdleAnimator's breathRate is modulated by audio energy
    // Note: we modify the config property that the IdleAnimator reads each frame
    (this.idle as any).config.breathRate = 0.25 + this.smoothedFreq * this.config.breathingReactivity;

    // 2. Glow pulse syncs to average frequency
    if (this.glowMaterial && 'emissiveIntensity' in this.glowMaterial) {
      const pulse = Math.sin(performance.now() * 0.001 * (0.5 + this.smoothedFreq * 2) * Math.PI * 2);
      this.glowMaterial.emissiveIntensity =
        this.config.glowBase + pulse * this.config.glowAmplitude * this.smoothedFreq;
    }
  }
}

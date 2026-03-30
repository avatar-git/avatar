/**
 * Mock Pulse Source — Simulated BPM for dev/demo.
 *
 * Generates realistic BPM patterns for each preset (Calm, Focused, Excited, Elevated).
 * Uses sinusoidal variation + noise for natural heart rate variability.
 */

import { PULSE_PRESETS, type PulsePreset } from '../pulse-state';
import type { PulseSource } from './index';

export class MockPulseSource implements PulseSource {
  readonly type = 'mock' as const;
  private preset: PulsePreset;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private listener: ((bpm: number) => void) | null = null;
  private _connected = false;

  constructor(preset: PulsePreset = 'calm') {
    this.preset = preset;
  }

  get connected(): boolean {
    return this._connected;
  }

  /** Start emitting mock BPM at ~1Hz (matching real HR monitors) */
  async connect(onBpm: (bpm: number) => void): Promise<void> {
    this.listener = onBpm;
    this._connected = true;

    let phase = Math.random() * Math.PI * 2;
    this.intervalId = setInterval(() => {
      const { bpmRange } = PULSE_PRESETS[this.preset];
      const [lo, hi] = bpmRange;
      const mid = (lo + hi) / 2;
      const amp = (hi - lo) / 2;

      // Sinusoidal base + small random noise for HRV realism
      phase += 0.3 + Math.random() * 0.2;
      const sinComponent = Math.sin(phase) * amp * 0.6;
      const noise = (Math.random() - 0.5) * amp * 0.4;
      const bpm = Math.round(mid + sinComponent + noise);

      this.listener?.(Math.max(40, Math.min(200, bpm)));
    }, 1000);
  }

  disconnect(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this._connected = false;
    this.listener = null;
  }

  /** Switch preset at runtime (e.g., demo mode cycling through states) */
  setPreset(preset: PulsePreset): void {
    this.preset = preset;
  }

  getPreset(): PulsePreset {
    return this.preset;
  }
}

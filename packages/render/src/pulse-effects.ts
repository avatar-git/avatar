/**
 * Pulse Effects Orchestrator — Connects source -> mapper -> idle + glow.
 *
 * Single entry point for Morphaze Pulse integration:
 *   const pulse = new PulseEffects(idle, { sourceType: 'mock', glowEnabled: false });
 *   pulse.attach(avatarMeshes);  // optional, for glow
 *   await pulse.start();
 *   // In render loop:
 *   pulse.update(clock.getElapsedTime());
 *   // Cleanup:
 *   pulse.stop();
 */

import type { Mesh } from 'three';
import type { IdleAnimator } from './idle-animation';
import type { PulseSourceType, PulsePreset, PulseState, PulseConsentPayload } from './pulse-state';
import { DEFAULT_PULSE_STATE } from './pulse-state';
import { PulseMapper, type PulseMapperConfig } from './pulse-mapper';
import { PulseIdleDriver, type PulseIdleConfig } from './pulse-idle';
import { PulseGlowEffect, type PulseGlowConfig } from './shaders/pulse-glow';
import { createPulseSource, type PulseSource } from './pulse-sources';

export interface PulseEffectsConfig {
  /** Pulse data source type. Default 'mock' */
  sourceType: PulseSourceType;
  /** Preset for mock source. Default 'calm' */
  mockPreset?: PulsePreset;
  /** Enable glow effect. Default false (opt-in) */
  glowEnabled: boolean;
  /** Mapper config overrides */
  mapper?: Partial<PulseMapperConfig>;
  /** Idle driver config overrides */
  idle?: Partial<PulseIdleConfig>;
  /** Glow config overrides */
  glow?: Partial<PulseGlowConfig>;
  /** Consent scope for server reporting. Default 'presence-only' */
  consentScope?: PulseConsentPayload['consentScope'];
  /** Callback fired on each state update (for UI/debug) */
  onStateChange?: (state: PulseState) => void;
}

const DEFAULT_EFFECTS_CONFIG: PulseEffectsConfig = {
  sourceType: 'mock',
  glowEnabled: false,
  consentScope: 'presence-only',
};

export class PulseEffects {
  private idleAnimator: IdleAnimator;
  private config: PulseEffectsConfig;

  private source: PulseSource | null = null;
  private mapper: PulseMapper;
  private idleDriver: PulseIdleDriver;
  private glowEffect: PulseGlowEffect | null = null;

  private state: PulseState = { ...DEFAULT_PULSE_STATE };
  private running = false;

  constructor(idle: IdleAnimator, config?: Partial<PulseEffectsConfig>) {
    this.idleAnimator = idle;
    this.config = { ...DEFAULT_EFFECTS_CONFIG, ...config };

    this.mapper = new PulseMapper({
      ...this.config.mapper,
      glowEnabled: this.config.glowEnabled,
    });

    this.idleDriver = new PulseIdleDriver(idle, this.config.idle);

    if (this.config.glowEnabled) {
      this.glowEffect = new PulseGlowEffect(this.config.glow);
    }
  }

  /** Attach glow to mesh(es). No-op if glow is disabled. */
  attach(meshes: Mesh | Mesh[]): void {
    this.glowEffect?.attach(meshes);
  }

  /** Connect to pulse source and start receiving BPM. */
  async start(): Promise<void> {
    if (this.running) return;

    this.source = createPulseSource(this.config.sourceType, {
      mockPreset: this.config.mockPreset,
    });

    await this.source.connect((bpm: number) => {
      this.state = this.mapper.map(bpm, this.state);
      this.state.sourceType = this.source!.type;
      this.state.connected = this.source!.connected;
      this.idleDriver.setPulseState(this.state);
      this.config.onStateChange?.(this.state);
    });

    this.state.connected = true;
    this.state.sourceType = this.source.type;
    this.running = true;
  }

  /** Call in render loop. Drives idle breathing + glow from current pulse state. */
  update(elapsedTime: number): void {
    this.idleDriver.update(elapsedTime);
    if (this.glowEffect && this.state.glowIntensity > 0) {
      // Pulse wave frequency matches BPM: bpm/60 = beats per second
      const bps = this.state.bpm > 0 ? this.state.bpm / 60 : 1;
      this.glowEffect.update(this.state.glowIntensity, elapsedTime * bps);
    }
  }

  /** Disconnect source, remove glow, reset state. */
  stop(): void {
    this.source?.disconnect();
    this.source = null;
    this.glowEffect?.detach();
    this.mapper.reset();
    this.state = { ...DEFAULT_PULSE_STATE };
    this.idleDriver.setPulseState(this.state);
    this.running = false;
  }

  /** Get current state (for UI display / consent payload generation) */
  getState(): Readonly<PulseState> {
    return this.state;
  }

  /** Build consent payload for server (no raw BPM) */
  getConsentPayload(): PulseConsentPayload {
    const { bpm, sourceType, lastUpdateMs } = this.state;
    let baselineBucket: string;
    if (bpm < 70) baselineBucket = 'resting';
    else if (bpm < 100) baselineBucket = 'active';
    else baselineBucket = 'elevated';

    return {
      sourceType,
      consentScope: this.config.consentScope ?? 'presence-only',
      baselineBucket,
      freshnessMs: lastUpdateMs > 0 ? performance.now() - lastUpdateMs : Infinity,
    };
  }

  /** Check if pulse is actively running */
  isRunning(): boolean {
    return this.running;
  }

  /** Enable/disable glow at runtime */
  setGlowEnabled(enabled: boolean): void {
    this.config.glowEnabled = enabled;
    this.mapper.updateConfig({ glowEnabled: enabled });
    if (!enabled) {
      this.glowEffect?.detach();
    }
  }
}

/**
 * Morphaze Pulse — Bio-reactive presence state.
 *
 * PulseState is the shared data contract between sources (BLE HR, mock),
 * the mapper, and the render-side effects (breathing, glow, pupil).
 *
 * BPM stays client-side — never sent to server.
 */

export type PulseSourceType = 'mock' | 'web-bluetooth' | 'healthkit' | 'custom';

export type PulsePreset = 'calm' | 'focused' | 'excited' | 'elevated';

export interface PulseState {
  /** Current heart rate in BPM (0 = no signal) */
  bpm: number;
  /** Arousal level 0..1 derived from BPM */
  arousal: number;
  /** Breathing rate in Hz (cycles per second) */
  breathRate: number;
  /** Glow intensity multiplier 0..1 (opt-in) */
  glowIntensity: number;
  /** Pupil dilation factor 0..1 */
  pupilResponse: number;
  /** Which source provided this reading */
  sourceType: PulseSourceType;
  /** Timestamp of last BPM update */
  lastUpdateMs: number;
  /** Whether the source is actively connected */
  connected: boolean;
}

export const DEFAULT_PULSE_STATE: Readonly<PulseState> = {
  bpm: 0,
  arousal: 0,
  breathRate: 0.25, // 15 breaths/min resting
  glowIntensity: 0,
  pupilResponse: 0.5,
  sourceType: 'mock',
  lastUpdateMs: 0,
  connected: false,
};

/** BPM ranges per preset (for mock source + mapper calibration) */
export const PULSE_PRESETS: Record<PulsePreset, { bpmRange: [number, number]; label: string }> = {
  calm:     { bpmRange: [58, 68],   label: 'Calm' },
  focused:  { bpmRange: [72, 82],   label: 'Focused' },
  excited:  { bpmRange: [90, 110],  label: 'Excited' },
  elevated: { bpmRange: [115, 140], label: 'Elevated' },
};

/**
 * Consent scope sent to server (no raw BPM).
 * Server only receives: sourceType, consentScope, baselineBucket, freshnessMs.
 */
export interface PulseConsentPayload {
  sourceType: PulseSourceType;
  consentScope: 'presence-only' | 'presence-and-analytics';
  /** Bucketed baseline: 'resting' | 'active' | 'elevated' (no exact BPM) */
  baselineBucket: string;
  /** How fresh the last reading is, in ms */
  freshnessMs: number;
}

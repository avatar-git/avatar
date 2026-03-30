/**
 * Personality Engine — Dynamic emotional bias for avatar idle behavior.
 *
 * Shifts the avatar's base stance, breathing, and micro-expressions
 * based on a Personality JSON profile. Makes every avatar unique even
 * when using the same Mixamo animation.
 *
 * Usage:
 *   const engine = new PersonalityEngine(idleAnimator, lookAt);
 *   engine.apply({ id: 'confident', breathRate: 0.2, shoulderBias: -0.02, headTilt: 0.01 });
 */

import type { IdleAnimator } from './idle-animation';
import type { LookAtController } from './look-at-controller';

export interface PersonalityProfile {
  id: string;
  label: string;
  /** Breathing rate multiplier (0.5 = calm, 2.5 = agitated). Default 1.0 */
  breathRate?: number;
  /** Shoulder hunch bias in radians (+= hunch, -= rigid). Default 0 */
  shoulderBias?: number;
  /** Head tilt bias in radians. Default 0 */
  headTilt?: number;
  /** Blink frequency multiplier. Default 1.0 */
  blinkFrequency?: number;
  /** Gaze influence (0 = avoids eye contact, 1 = intense). Default 0.8 */
  gazeInfluence?: number;
  /** Sway amplitude multiplier. Default 1.0 */
  swayAmplitude?: number;
}

// Built-in personality presets
export const PERSONALITY_PRESETS: Record<string, PersonalityProfile> = {
  confident: {
    id: 'confident',
    label: 'Confident',
    breathRate: 0.2,
    shoulderBias: -0.02,
    headTilt: 0.01,
    blinkFrequency: 0.8,
    gazeInfluence: 1.0,
    swayAmplitude: 0.5,
  },
  anxious: {
    id: 'anxious',
    label: 'Anxious',
    breathRate: 0.4,
    shoulderBias: 0.05,
    headTilt: -0.02,
    blinkFrequency: 1.5,
    gazeInfluence: 0.4,
    swayAmplitude: 1.5,
  },
  chill: {
    id: 'chill',
    label: 'Chill',
    breathRate: 0.15,
    shoulderBias: 0.01,
    headTilt: 0.02,
    blinkFrequency: 0.6,
    gazeInfluence: 0.6,
    swayAmplitude: 0.8,
  },
  cyberbrat: {
    id: 'cyberbrat',
    label: 'CyberBrat',
    breathRate: 0.35,
    shoulderBias: 0.03,
    headTilt: -0.03,
    blinkFrequency: 1.2,
    gazeInfluence: 0.9,
    swayAmplitude: 1.2,
  },
};

export class PersonalityEngine {
  private idle: IdleAnimator;
  private lookAt: LookAtController | null;
  private currentProfile: PersonalityProfile | null = null;

  constructor(idle: IdleAnimator, lookAt?: LookAtController) {
    this.idle = idle;
    this.lookAt = lookAt ?? null;
  }

  /** Apply a personality profile. Smoothly transitions idle behavior. */
  apply(profile: PersonalityProfile | string): void {
    const p = typeof profile === 'string'
      ? PERSONALITY_PRESETS[profile] ?? PERSONALITY_PRESETS.confident
      : profile;

    this.currentProfile = p;

    // Modify IdleAnimator config
    const idleConfig = (this.idle as any).config;
    if (p.breathRate !== undefined) idleConfig.breathRate = p.breathRate;
    if (p.blinkFrequency !== undefined) {
      const baseRange = idleConfig.blinkIntervalRange as [number, number];
      const factor = 1 / p.blinkFrequency;
      idleConfig.blinkIntervalRange = [baseRange[0] * factor, baseRange[1] * factor];
    }

    // Modify LookAt influence
    if (this.lookAt && p.gazeInfluence !== undefined) {
      (this.lookAt as any).config.influence = p.gazeInfluence;
    }

    console.log(`[Personality] Applied: ${p.label} (breath=${p.breathRate}, gaze=${p.gazeInfluence})`);
  }

  /** Get the current personality. */
  getCurrent(): PersonalityProfile | null {
    return this.currentProfile;
  }
}

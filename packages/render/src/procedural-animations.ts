/**
 * Procedural Animation Generator — Runtime-generated THREE.AnimationClips.
 *
 * Creates animations from keyframe data without external files.
 * Used for the 5 procedural animation presets:
 *   1. Idle Breathing — subtle chest/spine oscillation + blink
 *   2. Head Nod — "yes" gesture via head bone pitch rotation
 *   3. Head Shake — "no" gesture via head bone yaw rotation
 *   4. Look Around — eye saccades with slight head turns
 *   5. Thinking — head tilt + eyes looking upward
 *
 * All clips target standard Mixamo/FLAME bone naming:
 *   - Head, Neck, Spine, Spine1, Spine2
 *   - morph target influences for face shapes
 */

import {
  AnimationClip,
  NumberKeyframeTrack,
  QuaternionKeyframeTrack,
  Quaternion,
  Euler,
} from 'three';

export type ProceduralAnimationType =
  | 'idle'
  | 'nod'
  | 'shake'
  | 'look-around'
  | 'thinking';

/**
 * Create a procedural animation clip that can be played by AnimationMixer.
 *
 * @param type - Which procedural animation to generate
 * @param duration - Override default duration (seconds)
 * @returns THREE.AnimationClip ready for mixer.clipAction()
 */
export function createProceduralAnimation(
  type: ProceduralAnimationType,
  duration?: number,
): AnimationClip {
  switch (type) {
    case 'idle':
      return createIdleBreathing(duration ?? 4.0);
    case 'nod':
      return createHeadNod(duration ?? 1.5);
    case 'shake':
      return createHeadShake(duration ?? 1.8);
    case 'look-around':
      return createLookAround(duration ?? 4.0);
    case 'thinking':
      return createThinking(duration ?? 3.0);
    default:
      return createIdleBreathing(duration ?? 4.0);
  }
}

// ── Helper: euler to quaternion array values ────────────────────────────

function eulerToQuatValues(x: number, y: number, z: number): [number, number, number, number] {
  const q = new Quaternion().setFromEuler(new Euler(x, y, z));
  return [q.x, q.y, q.z, q.w];
}

function identityQuat(): [number, number, number, number] {
  return [0, 0, 0, 1];
}

// ── 1. Idle Breathing ───────────────────────────────────────────────────

function createIdleBreathing(duration: number): AnimationClip {
  const fps = 30;
  const frameCount = Math.round(duration * fps);
  const times: number[] = [];
  const spineQuats: number[] = [];
  const jawValues: number[] = [];
  const blinkLValues: number[] = [];
  const blinkRValues: number[] = [];

  for (let i = 0; i <= frameCount; i++) {
    const t = (i / frameCount) * duration;
    times.push(t);

    // Spine: subtle forward lean on inhale
    const breathPhase = Math.sin((t / duration) * Math.PI * 2);
    const spineAngle = breathPhase * 0.008; // very subtle
    const q = eulerToQuatValues(spineAngle, 0, 0);
    spineQuats.push(...q);

    // Jaw: micro-open on exhale
    jawValues.push(Math.max(0, -breathPhase * 0.015));

    // Blink: one blink cycle around t = duration * 0.6
    const blinkCenter = duration * 0.6;
    const blinkWidth = 0.12;
    const distFromBlink = Math.abs(t - blinkCenter);
    const blinkWeight =
      distFromBlink < blinkWidth
        ? Math.cos((distFromBlink / blinkWidth) * Math.PI * 0.5)
        : 0;
    blinkLValues.push(blinkWeight);
    blinkRValues.push(blinkWeight);
  }

  const tracks = [
    new QuaternionKeyframeTrack('Spine1.quaternion', times, spineQuats),
    new NumberKeyframeTrack('.morphTargetInfluences[jawOpen]', times, jawValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeBlinkLeft]', times, blinkLValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeBlinkRight]', times, blinkRValues),
  ];

  return new AnimationClip('proc_idle_breathing', duration, tracks);
}

// ── 2. Head Nod ─────────────────────────────────────────────────────────

function createHeadNod(duration: number): AnimationClip {
  // Two nods: down-up-down-up-rest
  const nodAngle = 0.15; // radians (~8.6 degrees)
  const times = [0, 0.2, 0.4, 0.6, 0.8, 1.1, duration];

  const quats: number[] = [];
  const angles = [0, nodAngle, 0, nodAngle, 0, 0, 0]; // pitch values

  for (const angle of angles) {
    quats.push(...eulerToQuatValues(angle, 0, 0));
  }

  // Subtle brow raise on nod for expressiveness
  const browValues = [0, 0.2, 0, 0.15, 0, 0, 0];

  const tracks = [
    new QuaternionKeyframeTrack('Head.quaternion', times, quats),
    new NumberKeyframeTrack('.morphTargetInfluences[browInnerUp]', times, browValues),
  ];

  return new AnimationClip('proc_head_nod', duration, tracks);
}

// ── 3. Head Shake ───────────────────────────────────────────────────────

function createHeadShake(duration: number): AnimationClip {
  // Three-part shake: left-right-left-center
  const shakeAngle = 0.18; // radians (~10.3 degrees)
  const times = [0, 0.15, 0.45, 0.75, 1.05, 1.35, duration];

  const quats: number[] = [];
  const yawAngles = [0, -shakeAngle, shakeAngle, -shakeAngle, shakeAngle * 0.5, 0, 0];

  for (const yaw of yawAngles) {
    quats.push(...eulerToQuatValues(0, yaw, 0));
  }

  // Slight frown during shake
  const frownLValues = [0, 0.1, 0.15, 0.15, 0.1, 0, 0];
  const frownRValues = [0, 0.1, 0.15, 0.15, 0.1, 0, 0];

  const tracks = [
    new QuaternionKeyframeTrack('Head.quaternion', times, quats),
    new NumberKeyframeTrack('.morphTargetInfluences[mouthFrownLeft]', times, frownLValues),
    new NumberKeyframeTrack('.morphTargetInfluences[mouthFrownRight]', times, frownRValues),
  ];

  return new AnimationClip('proc_head_shake', duration, tracks);
}

// ── 4. Look Around ──────────────────────────────────────────────────────

function createLookAround(duration: number): AnimationClip {
  const fps = 20;
  const frameCount = Math.round(duration * fps);
  const times: number[] = [];
  const headQuats: number[] = [];
  const lookOutLValues: number[] = [];
  const lookInLValues: number[] = [];
  const lookOutRValues: number[] = [];
  const lookInRValues: number[] = [];
  const lookUpLValues: number[] = [];
  const lookDownLValues: number[] = [];
  const lookUpRValues: number[] = [];
  const lookDownRValues: number[] = [];

  for (let i = 0; i <= frameCount; i++) {
    const t = (i / frameCount) * duration;
    times.push(t);

    // Head follows eyes with lag and reduced amplitude
    const phase = (t / duration) * Math.PI * 2;
    const headYaw = Math.sin(phase * 0.7) * 0.06 + Math.sin(phase * 1.3) * 0.03;
    const headPitch = Math.sin(phase * 0.5 + 1.0) * 0.04;
    headQuats.push(...eulerToQuatValues(headPitch, headYaw, 0));

    // Eye gaze: larger amplitude, faster saccade pattern
    const eyeX = Math.sin(phase * 1.1) * 0.25 + Math.sin(phase * 2.3 + 0.5) * 0.1;
    const eyeY = Math.sin(phase * 0.8 + 2.0) * 0.15;

    // Map eye X to look-left/right morph targets
    // Positive eyeX = looking right = lookOutLeft + lookInRight
    lookOutLValues.push(Math.max(0, eyeX));
    lookInLValues.push(Math.max(0, -eyeX));
    lookOutRValues.push(Math.max(0, -eyeX));
    lookInRValues.push(Math.max(0, eyeX));

    // Map eye Y to look-up/down
    lookUpLValues.push(Math.max(0, eyeY));
    lookDownLValues.push(Math.max(0, -eyeY));
    lookUpRValues.push(Math.max(0, eyeY));
    lookDownRValues.push(Math.max(0, -eyeY));
  }

  const tracks = [
    new QuaternionKeyframeTrack('Head.quaternion', times, headQuats),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookOutLeft]', times, lookOutLValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookInLeft]', times, lookInLValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookOutRight]', times, lookOutRValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookInRight]', times, lookInRValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookUpLeft]', times, lookUpLValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookDownLeft]', times, lookDownLValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookUpRight]', times, lookUpRValues),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookDownRight]', times, lookDownRValues),
  ];

  return new AnimationClip('proc_look_around', duration, tracks);
}

// ── 5. Thinking ─────────────────────────────────────────────────────────

function createThinking(duration: number): AnimationClip {
  // Head tilts slightly right, eyes drift upward, slight squint
  const times = [0, 0.5, 1.0, 1.8, 2.4, duration];

  // Head: tilt right and slightly up
  const headQuats: number[] = [];
  const tiltSequence = [
    [0, 0, 0],           // neutral
    [-0.04, 0, -0.08],   // tilt right, chin up slightly
    [-0.05, 0.03, -0.1], // deeper tilt, slight turn
    [-0.03, -0.02, -0.06], // ease back
    [-0.04, 0, -0.08],   // return to thinking pose
    [0, 0, 0],           // neutral (for loop seamlessness)
  ];
  for (const [x, y, z] of tiltSequence) {
    headQuats.push(...eulerToQuatValues(x, y, z));
  }

  // Eyes drift upward
  const lookUpL = [0, 0.2, 0.3, 0.25, 0.3, 0];
  const lookUpR = [0, 0.2, 0.3, 0.25, 0.3, 0];

  // Slight squint (concentration)
  const squintL = [0, 0.1, 0.2, 0.15, 0.18, 0];
  const squintR = [0, 0.1, 0.2, 0.15, 0.18, 0];

  // Inner brow raise (contemplation)
  const browUp = [0, 0.15, 0.25, 0.2, 0.22, 0];

  const tracks = [
    new QuaternionKeyframeTrack('Head.quaternion', times, headQuats),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookUpLeft]', times, lookUpL),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeLookUpRight]', times, lookUpR),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeSquintLeft]', times, squintL),
    new NumberKeyframeTrack('.morphTargetInfluences[eyeSquintRight]', times, squintR),
    new NumberKeyframeTrack('.morphTargetInfluences[browInnerUp]', times, browUp),
  ];

  return new AnimationClip('proc_thinking', duration, tracks);
}

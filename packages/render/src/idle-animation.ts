/**
 * Procedural Idle Animation — Natural micro-movements without animation files.
 *
 * Generates: blink, breathing, eye saccades, head drift.
 * Zero file size — all computed at runtime from Perlin noise + timers.
 *
 * Usage:
 *   const idle = new IdleAnimator(headMesh, armature);
 *   // In render loop:
 *   idle.update(clock.getElapsedTime());
 */

type SkinnedMesh = import('three').SkinnedMesh;
type Object3D = import('three').Object3D;

export interface IdleConfig {
  enableBlink?: boolean;
  enableBreathing?: boolean;
  enableEyeSaccades?: boolean;
  enableHeadDrift?: boolean;
  blinkIntervalRange?: [number, number]; // [min, max] seconds
  breathRate?: number;                    // Hz (default 0.25 = 15 breaths/min)
}

export class IdleAnimator {
  private headMesh: SkinnedMesh | null;
  private neckBone: Object3D | null;
  private config: Required<IdleConfig>;

  // Blink state
  private nextBlinkTime = 0;
  private blinkPhase = 0; // 0=open, 1=closing, 2=closed, 3=opening
  private blinkTimer = 0;

  // Saccade state
  private nextSaccadeTime = 0;
  private saccadeTargetX = 0;
  private saccadeTargetY = 0;

  constructor(headMesh?: SkinnedMesh, neckBone?: Object3D, config?: IdleConfig) {
    this.headMesh = headMesh ?? null;
    this.neckBone = neckBone ?? null;
    this.config = {
      enableBlink: config?.enableBlink ?? true,
      enableBreathing: config?.enableBreathing ?? true,
      enableEyeSaccades: config?.enableEyeSaccades ?? true,
      enableHeadDrift: config?.enableHeadDrift ?? true,
      blinkIntervalRange: config?.blinkIntervalRange ?? [2, 6],
      breathRate: config?.breathRate ?? 0.25,
    };
    this.nextBlinkTime = this._randomBlinkInterval();
    this.nextSaccadeTime = Math.random() * 2;
  }

  update(elapsedTime: number): void {
    if (this.config.enableBlink) this._updateBlink(elapsedTime);
    if (this.config.enableBreathing) this._updateBreathing(elapsedTime);
    if (this.config.enableEyeSaccades) this._updateSaccades(elapsedTime);
    if (this.config.enableHeadDrift) this._updateHeadDrift(elapsedTime);
  }

  private _updateBlink(time: number): void {
    if (!this.headMesh?.morphTargetDictionary || !this.headMesh.morphTargetInfluences) return;

    const blinkL = this.headMesh.morphTargetDictionary['eyeBlinkLeft'];
    const blinkR = this.headMesh.morphTargetDictionary['eyeBlinkRight'];
    if (blinkL === undefined || blinkR === undefined) return;

    if (time >= this.nextBlinkTime && this.blinkPhase === 0) {
      this.blinkPhase = 1;
      this.blinkTimer = time;
    }

    const dt = time - this.blinkTimer;
    const closeDuration = 0.06;
    const holdDuration = 0.04;
    const openDuration = 0.1;

    let weight = 0;
    if (this.blinkPhase === 1) { // Closing
      weight = Math.min(1, dt / closeDuration);
      if (dt >= closeDuration) { this.blinkPhase = 2; this.blinkTimer = time; }
    } else if (this.blinkPhase === 2) { // Closed
      weight = 1;
      if (dt >= holdDuration) { this.blinkPhase = 3; this.blinkTimer = time; }
    } else if (this.blinkPhase === 3) { // Opening
      weight = Math.max(0, 1 - dt / openDuration);
      if (dt >= openDuration) {
        this.blinkPhase = 0;
        this.nextBlinkTime = time + this._randomBlinkInterval();
      }
    }

    this.headMesh.morphTargetInfluences[blinkL] = weight;
    this.headMesh.morphTargetInfluences[blinkR] = weight;
  }

  private _updateBreathing(time: number): void {
    // Subtle jaw open + mouth funnel for breathing
    if (!this.headMesh?.morphTargetDictionary || !this.headMesh.morphTargetInfluences) return;

    const jawIdx = this.headMesh.morphTargetDictionary['jawOpen'];
    if (jawIdx === undefined) return;

    const breathCycle = Math.sin(time * Math.PI * 2 * this.config.breathRate);
    this.headMesh.morphTargetInfluences[jawIdx] = Math.max(0, breathCycle * 0.02);
  }

  private _updateSaccades(time: number): void {
    if (!this.headMesh?.morphTargetDictionary || !this.headMesh.morphTargetInfluences) return;

    if (time >= this.nextSaccadeTime) {
      this.saccadeTargetX = (Math.random() - 0.5) * 0.3;
      this.saccadeTargetY = (Math.random() - 0.5) * 0.2;
      this.nextSaccadeTime = time + 0.5 + Math.random() * 2;
    }

    // Smoothly interpolate eye look
    const lookLeftL = this.headMesh.morphTargetDictionary['eyeLookOutLeft'];
    const lookRightL = this.headMesh.morphTargetDictionary['eyeLookInLeft'];
    const lookUpL = this.headMesh.morphTargetDictionary['eyeLookUpLeft'];
    const lookDownL = this.headMesh.morphTargetDictionary['eyeLookDownLeft'];

    if (lookLeftL !== undefined && lookRightL !== undefined) {
      const currentX = this.headMesh.morphTargetInfluences[lookLeftL] - this.headMesh.morphTargetInfluences[lookRightL];
      const newX = currentX + (this.saccadeTargetX - currentX) * 0.1;
      this.headMesh.morphTargetInfluences[lookLeftL] = Math.max(0, newX);
      this.headMesh.morphTargetInfluences[lookRightL] = Math.max(0, -newX);
    }

    if (lookUpL !== undefined && lookDownL !== undefined) {
      const currentY = this.headMesh.morphTargetInfluences[lookUpL] - this.headMesh.morphTargetInfluences[lookDownL];
      const newY = currentY + (this.saccadeTargetY - currentY) * 0.1;
      this.headMesh.morphTargetInfluences[lookUpL] = Math.max(0, newY);
      this.headMesh.morphTargetInfluences[lookDownL] = Math.max(0, -newY);
    }
  }

  private _updateHeadDrift(time: number): void {
    if (!this.neckBone) return;
    // Subtle Perlin-like noise via sin composition
    const yaw = Math.sin(time * 0.3) * 0.01 + Math.sin(time * 0.7) * 0.005;
    const pitch = Math.sin(time * 0.4 + 1) * 0.008 + Math.sin(time * 0.9 + 2) * 0.004;
    this.neckBone.rotation.y += (yaw - this.neckBone.rotation.y) * 0.02;
    this.neckBone.rotation.x += (pitch - this.neckBone.rotation.x) * 0.02;
  }

  private _randomBlinkInterval(): number {
    const [min, max] = this.config.blinkIntervalRange;
    return min + Math.random() * (max - min);
  }
}

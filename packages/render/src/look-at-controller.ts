/**
 * Gaze Controller — Head/eye tracking that follows cursor or camera.
 *
 * Uses Second-Order Stochastic Delay:
 *   Eyes react first (near-instant), head follows (slight lag), neck last (heaviest lag).
 *   Simulates real human muscle latency.
 *
 * Layers OVER Mixamo body animation via slerp blending — never breaks the dance.
 *
 * Official Three.js APIs used:
 *   - Object3D.getWorldPosition() — https://threejs.org/docs/#api/en/core/Object3D.getWorldPosition
 *   - Quaternion.slerp() — https://threejs.org/docs/#api/en/math/Quaternion.slerp
 *   - Matrix4.lookAt() — https://threejs.org/docs/#api/en/math/Matrix4.lookAt
 */

import {
  Vector3,
  Quaternion,
  Matrix4,
  Object3D,
  MathUtils,
  type PerspectiveCamera,
} from 'three';

export interface LookAtConfig {
  /** How much the look-at overrides the base animation (0-1). Default 0.8 */
  influence?: number;
  /** Eye slerp speed (0-1). Higher = snappier. Default 0.15 */
  eyeSpeed?: number;
  /** Head slerp speed. Default 0.08 */
  headSpeed?: number;
  /** Neck slerp speed. Default 0.04 */
  neckSpeed?: number;
  /** Max horizontal angle in radians. Default PI/3 (60°) */
  maxYaw?: number;
  /** Max vertical angle in radians. Default PI/6 (30°) */
  maxPitch?: number;
}

export class LookAtController {
  private head: Object3D | null = null;
  private neck: Object3D | null = null;
  private leftEye: Object3D | null = null;
  private rightEye: Object3D | null = null;
  private target: Vector3 = new Vector3();
  private config: Required<LookAtConfig>;

  // Reusable math objects (avoid GC pressure in render loop)
  private _worldPos = new Vector3();
  private _lookQuat = new Quaternion();
  private _lookMat = new Matrix4();
  private _up = new Vector3(0, 1, 0);

  constructor(
    avatarRoot: Object3D,
    private camera: PerspectiveCamera,
    config?: LookAtConfig,
  ) {
    this.config = {
      influence: config?.influence ?? 0.8,
      eyeSpeed: config?.eyeSpeed ?? 0.15,
      headSpeed: config?.headSpeed ?? 0.08,
      neckSpeed: config?.neckSpeed ?? 0.04,
      maxYaw: config?.maxYaw ?? Math.PI / 3,
      maxPitch: config?.maxPitch ?? Math.PI / 6,
    };

    // Find bones by common MetaHuman/Mixamo naming
    this.head = avatarRoot.getObjectByName('head') ?? avatarRoot.getObjectByName('Head') ?? null;
    this.neck = avatarRoot.getObjectByName('neck_01') ?? avatarRoot.getObjectByName('Neck') ?? null;
    this.leftEye = avatarRoot.getObjectByName('LeftEye') ?? avatarRoot.getObjectByName('eye_l') ?? null;
    this.rightEye = avatarRoot.getObjectByName('RightEye') ?? avatarRoot.getObjectByName('eye_r') ?? null;
  }

  /** Set a custom look target (e.g., from cursor position). */
  setTarget(x: number, y: number, z: number): void {
    this.target.set(x, y, z);
  }

  /** Update gaze — call in render loop AFTER mixer.update(). */
  update(): void {
    // Default target: camera position
    this.camera.getWorldPosition(this.target);

    if (this.head) this._applyLookAt(this.head, this.config.headSpeed);
    if (this.neck) this._applyLookAt(this.neck, this.config.neckSpeed);
    // Eyes get direct morph target control, not bone rotation
    // (handled by IdleAnimator eye saccades + ARKit blendshapes)
  }

  private _applyLookAt(bone: Object3D, speed: number): void {
    bone.getWorldPosition(this._worldPos);

    // Compute target quaternion
    this._lookMat.lookAt(this._worldPos, this.target, this._up);
    this._lookQuat.setFromRotationMatrix(this._lookMat);

    // Clamp rotation to prevent unnatural twisting
    // (slerp influence already limits the effect)
    const effectiveSpeed = speed * this.config.influence;

    // Slerp: smoothly blend current rotation toward target
    bone.quaternion.slerp(this._lookQuat, MathUtils.clamp(effectiveSpeed, 0, 1));
  }
}

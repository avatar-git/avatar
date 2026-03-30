/**
 * Avatar Animation Controller — Independent body + face animation blending.
 *
 * Manages two animation layers:
 *   Body: Mixamo skeletal animation (walk, dance, idle)
 *   Face: ARKit 52 morph target animation (blink, smile, talk)
 *
 * These layers blend independently — the face can smile while the body dances.
 *
 * Usage:
 *   const controller = new AvatarAnimationController(mixer, clips);
 *   controller.playBody('dance', { loop: true, speed: 1.0 });
 *   controller.setFaceWeight('mouthSmileLeft', 0.8);
 *   controller.startIdleAnimation();
 */

type AnimationMixer = import('three').AnimationMixer;
type AnimationClip = import('three').AnimationClip;
type AnimationAction = import('three').AnimationAction;
type SkinnedMesh = import('three').SkinnedMesh;

// ARKit 52 blendshape names for face layer detection
const ARKIT_NAMES = new Set([
  'eyeBlinkLeft', 'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft',
  'eyeLookUpLeft', 'eyeSquintLeft', 'eyeWideLeft',
  'eyeBlinkRight', 'eyeLookDownRight', 'eyeLookInRight', 'eyeLookOutRight',
  'eyeLookUpRight', 'eyeSquintRight', 'eyeWideRight',
  'jawForward', 'jawLeft', 'jawRight', 'jawOpen',
  'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthDimpleLeft', 'mouthDimpleRight', 'mouthStretchLeft', 'mouthStretchRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
  'mouthPressLeft', 'mouthPressRight', 'mouthLowerDownLeft', 'mouthLowerDownRight',
  'mouthUpperUpLeft', 'mouthUpperUpRight',
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
  'noseSneerLeft', 'noseSneerRight',
  'tongueOut',
]);

export interface AnimationOptions {
  loop?: boolean;
  speed?: number;
  fadeInDuration?: number;
  weight?: number;
}

export class AvatarAnimationController {
  private mixer: AnimationMixer;
  private bodyClips: Map<string, AnimationClip> = new Map();
  private faceClips: Map<string, AnimationClip> = new Map();
  private currentBodyAction: AnimationAction | null = null;
  private currentFaceAction: AnimationAction | null = null;
  private headMesh: SkinnedMesh | null = null;

  constructor(mixer: AnimationMixer, clips: AnimationClip[], headMesh?: SkinnedMesh) {
    this.mixer = mixer;
    this.headMesh = headMesh ?? null;

    // Separate body clips (skeleton) from face clips (morph targets)
    for (const clip of clips) {
      const hasMorphTracks = clip.tracks.some((t) =>
        t.name.includes('.morphTargetInfluences') ||
        ARKIT_NAMES.has(t.name.split('.').pop() ?? ''),
      );
      const hasSkeletonTracks = clip.tracks.some((t) =>
        t.name.includes('.quaternion') || t.name.includes('.position'),
      );

      if (hasMorphTracks && !hasSkeletonTracks) {
        this.faceClips.set(clip.name, clip);
      } else if (hasSkeletonTracks && !hasMorphTracks) {
        this.bodyClips.set(clip.name, clip);
      } else {
        // Mixed clip — add to both
        this.bodyClips.set(clip.name, clip);
        this.faceClips.set(clip.name + '_face', clip);
      }
    }
  }

  /** Play a body animation (Mixamo skeletal). Crossfades from current. */
  playBody(clipName: string, options?: AnimationOptions): void {
    const clip = this.bodyClips.get(clipName);
    if (!clip) return;

    const action = this.mixer.clipAction(clip);
    const fadeIn = options?.fadeInDuration ?? 0.3;

    if (this.currentBodyAction && this.currentBodyAction !== action) {
      this.currentBodyAction.fadeOut(fadeIn);
    }

    action.reset();
    action.setLoop(options?.loop !== false ? 2201 /* LoopRepeat */ : 2200 /* LoopOnce */, Infinity);
    action.timeScale = options?.speed ?? 1.0;
    action.setEffectiveWeight(options?.weight ?? 1.0);
    action.fadeIn(fadeIn);
    action.play();

    this.currentBodyAction = action;
  }

  /** Play a face animation clip (morph target keyframes). Layers over body. */
  playFace(clipName: string, options?: AnimationOptions): void {
    const clip = this.faceClips.get(clipName);
    if (!clip) return;

    const action = this.mixer.clipAction(clip);

    if (this.currentFaceAction && this.currentFaceAction !== action) {
      this.currentFaceAction.fadeOut(0.2);
    }

    action.reset();
    action.setLoop(options?.loop !== false ? 2201 : 2200, Infinity);
    action.setEffectiveWeight(options?.weight ?? 1.0);
    action.fadeIn(options?.fadeInDuration ?? 0.2);
    action.play();

    this.currentFaceAction = action;
  }

  /** Set individual ARKit blendshape weight (0-1). For real-time face control. */
  setFaceWeight(shapeName: string, weight: number): void {
    if (!this.headMesh?.morphTargetDictionary || !this.headMesh.morphTargetInfluences) return;

    const index = this.headMesh.morphTargetDictionary[shapeName];
    if (index !== undefined) {
      this.headMesh.morphTargetInfluences[index] = Math.max(0, Math.min(1, weight));
    }
  }

  /** Set multiple ARKit blendshape weights at once (for Live Link streaming). */
  setFaceWeights(weights: Record<string, number>): void {
    for (const [name, value] of Object.entries(weights)) {
      this.setFaceWeight(name, value);
    }
  }

  /** Get available body animation clip names. */
  getBodyClipNames(): string[] {
    return Array.from(this.bodyClips.keys());
  }

  /** Get available face animation clip names. */
  getFaceClipNames(): string[] {
    return Array.from(this.faceClips.keys());
  }

  /** Stop all animations. */
  stopAll(): void {
    this.mixer.stopAllAction();
    this.currentBodyAction = null;
    this.currentFaceAction = null;
  }

  /** Update mixer (call in render loop). */
  update(deltaTime: number): void {
    this.mixer.update(deltaTime);
  }
}

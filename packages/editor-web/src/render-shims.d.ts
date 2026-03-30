// Type shims for optional dynamic imports from the render package.
// These modules are loaded at runtime via dynamic import() with .catch() fallbacks.
declare module '../../render/src/idle-animation' {
  export class IdleAnimator {
    constructor(mesh?: any, neckBone?: any);
    update(delta: number): void;
    dispose(): void;
  }
}

declare module '../../render/src/animation-controller' {
  export class AvatarAnimationController {
    constructor(mixer: any, clips: any[]);
    playBody(name: string): void;
    dispose(): void;
  }
}

declare module '../../render/src/post-processing' {
  export class PostProcessingPipeline {
    constructor(renderer: any, scene: any, camera: any);
    initialize(): Promise<void>;
    enableBloom(config: { strength: number; threshold: number }): Promise<void>;
    render(): void;
    dispose(): void;
  }
}

/**
 * Post-Processing Pipeline — Bloom, DoF, Film Grain, Vignette, and Tone Mapping.
 *
 * Uses Three.js EffectComposer with standard passes:
 *   - UnrealBloomPass: Subtle glow on emissive materials
 *   - BokehPass: Depth of field for portrait framing
 *   - Film Grain: Cinematic noise for photographic realism
 *   - Vignette: Gentle edge darkening for portrait focus
 *   - OutputPass: Tone mapping + gamma correction
 *
 * Compatible with WebGPU and WebGL backends.
 * ACES Filmic tone mapping with 1.1 exposure for proper HDR dynamic range.
 *
 * Usage:
 *   const pp = new PostProcessingPipeline(renderer, scene, camera, {
 *     bloom: { enabled: true, strength: 0.15 },
 *     filmGrain: { enabled: true, intensity: 0.03 },
 *   });
 *   await pp.initialize();
 *   // In render loop:
 *   pp.render();
 */

import { ACESFilmicToneMapping } from 'three';

type WebGLRenderer = import('three').WebGLRenderer;
type Scene = import('three').Scene;
type PerspectiveCamera = import('three').PerspectiveCamera;

export interface BloomConfig {
  enabled?: boolean;
  strength?: number;    // Bloom intensity (default 0.15 — subtle portrait glow)
  radius?: number;      // Bloom spread (default 0.4)
  threshold?: number;   // Luminance threshold (default 0.85)
}

export interface DoFConfig {
  enabled?: boolean;
  focus?: number;       // Focus distance (default 1.5m — head distance)
  aperture?: number;    // Lens aperture (default 0.01)
  maxblur?: number;     // Max blur amount (default 0.01)
}

export interface FilmGrainConfig {
  enabled?: boolean;
  intensity?: number;   // Grain intensity (default 0.03 — barely perceptible)
  speed?: number;       // Animation speed (default 1.0)
}

export interface VignetteConfig {
  enabled?: boolean;
  intensity?: number;   // Vignette intensity (default 0.3 — gentle edge darkening)
  smoothness?: number;  // Falloff smoothness (default 0.9)
}

/**
 * Note: bloom, filmGrain, and vignette default to ENABLED if their
 * config object is provided without an explicit `enabled: false`.
 * To disable, pass `{ enabled: false }` for each effect.
 * To disable all post-processing, set `enablePostProcessing: false`
 * on the AvatarRenderConfig instead.
 */
export interface PostProcessingConfig {
  bloom?: BloomConfig;
  dof?: DoFConfig;
  filmGrain?: FilmGrainConfig;
  vignette?: VignetteConfig;
}

/** Film grain shader — subtle photographic noise for cinematic realism. */
const filmGrainShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    intensity: { value: 0.03 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float intensity;
    varying vec2 vUv;

    // Hash-based noise (no texture lookup required)
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      // Animate grain using time to avoid static patterns
      float grain = hash(vUv * 1000.0 + time) * 2.0 - 1.0;
      // Apply grain proportionally to luminance to preserve dark areas
      float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
      float grainAmount = intensity * (1.0 - luma * 0.5);
      color.rgb += grain * grainAmount;
      gl_FragColor = color;
    }
  `,
};

/** Vignette shader — gentle edge darkening for portrait photography focus. */
const vignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    intensity: { value: 0.3 },
    smoothness: { value: 0.9 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float intensity;
    uniform float smoothness;
    varying vec2 vUv;

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float vignette = 1.0 - smoothstep(0.4, smoothness, length(vUv - 0.5) * 1.4);
      color.rgb *= mix(1.0, vignette, intensity);
      gl_FragColor = color;
    }
  `,
};

export class PostProcessingPipeline {
  private composer: any = null;
  private bloomPass: any = null;
  private bokehPass: any = null;
  private filmGrainPass: any = null;
  private vignettePass: any = null;
  private renderer: WebGLRenderer;
  private scene: Scene;
  private camera: PerspectiveCamera;
  private config: PostProcessingConfig;

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera,
    config?: PostProcessingConfig,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.config = config ?? {};

    // Apply ACES Filmic tone mapping for proper HDR dynamic range
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
  }

  async initialize(): Promise<void> {
    try {
      const { EffectComposer } = await import('three/addons/postprocessing/EffectComposer.js');
      const { RenderPass } = await import('three/addons/postprocessing/RenderPass.js');
      const { OutputPass } = await import('three/addons/postprocessing/OutputPass.js');

      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      // Enable configured passes in correct order:
      // 1. Bloom (before tone mapping for HDR glow)
      if (this.config.bloom?.enabled !== false) {
        await this.enableBloom(this.config.bloom);
      }

      // 2. DoF (if enabled — disabled by default for performance)
      if (this.config.dof?.enabled) {
        await this.enableDoF(this.config.dof);
      }

      // 3. Output pass (tone mapping + gamma correction)
      this.composer.addPass(new OutputPass());

      // 4. Film grain (after tone mapping for perceptual accuracy)
      if (this.config.filmGrain?.enabled !== false) {
        await this.enableFilmGrain(this.config.filmGrain);
      }

      // 5. Vignette (final pass — darken edges last)
      if (this.config.vignette?.enabled !== false) {
        await this.enableVignette(this.config.vignette);
      }

      console.log('[PostFX] Pipeline initialized with ACES tone mapping (exposure 1.1)');
    } catch (err) {
      console.warn('[PostFX] Post-processing not available:', err);
    }
  }

  async enableBloom(config?: BloomConfig): Promise<void> {
    if (!this.composer) return;
    try {
      const { UnrealBloomPass } = await import('three/addons/postprocessing/UnrealBloomPass.js');
      const { Vector2 } = await import('three');

      const size = this.renderer.getSize(new Vector2());
      this.bloomPass = new UnrealBloomPass(
        size,
        config?.strength ?? 0.15,
        config?.radius ?? 0.4,
        config?.threshold ?? 0.85,
      );

      // Insert before OutputPass (last pass)
      const passes = this.composer.passes;
      this.composer.insertPass(this.bloomPass, passes.length - 1);

      console.log('[PostFX] Bloom enabled (strength=' + (config?.strength ?? 0.15) + ')');
    } catch (err) {
      console.warn('[PostFX] Bloom not available:', err);
    }
  }

  async enableDoF(config?: DoFConfig): Promise<void> {
    if (!this.composer) return;
    try {
      const { BokehPass } = await import('three/addons/postprocessing/BokehPass.js');

      this.bokehPass = new BokehPass(this.scene, this.camera, {
        focus: config?.focus ?? 1.5,
        aperture: config?.aperture ?? 0.01,
        maxblur: config?.maxblur ?? 0.01,
      });

      const passes = this.composer.passes;
      this.composer.insertPass(this.bokehPass, passes.length - 1);

      console.log('[PostFX] DoF enabled (focus=' + (config?.focus ?? 1.5) + ')');
    } catch (err) {
      console.warn('[PostFX] DoF not available:', err);
    }
  }

  async enableFilmGrain(config?: FilmGrainConfig): Promise<void> {
    if (!this.composer) return;
    try {
      const { ShaderPass } = await import('three/addons/postprocessing/ShaderPass.js');

      this.filmGrainPass = new ShaderPass(filmGrainShader);
      this.filmGrainPass.uniforms.intensity.value = config?.intensity ?? 0.03;
      this.composer.addPass(this.filmGrainPass);

      console.log('[PostFX] Film grain enabled (intensity=' + (config?.intensity ?? 0.03) + ')');
    } catch (err) {
      console.warn('[PostFX] Film grain not available:', err);
    }
  }

  async enableVignette(config?: VignetteConfig): Promise<void> {
    if (!this.composer) return;
    try {
      const { ShaderPass } = await import('three/addons/postprocessing/ShaderPass.js');

      this.vignettePass = new ShaderPass(vignetteShader);
      this.vignettePass.uniforms.intensity.value = config?.intensity ?? 0.3;
      this.vignettePass.uniforms.smoothness.value = config?.smoothness ?? 0.9;
      this.composer.addPass(this.vignettePass);

      console.log('[PostFX] Vignette enabled (intensity=' + (config?.intensity ?? 0.3) + ')');
    } catch (err) {
      console.warn('[PostFX] Vignette not available:', err);
    }
  }

  /** Call in render loop instead of renderer.render(). */
  render(): void {
    if (this.composer) {
      // Update time-dependent uniforms
      if (this.filmGrainPass) {
        this.filmGrainPass.uniforms.time.value = performance.now() * 0.001;
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize(width: number, height: number): void {
    this.composer?.setSize(width, height);
  }

  dispose(): void {
    this.bloomPass?.dispose?.();
    this.bokehPass?.dispose?.();
    this.filmGrainPass?.dispose?.();
    this.vignettePass?.dispose?.();
    this.composer = null;
  }
}

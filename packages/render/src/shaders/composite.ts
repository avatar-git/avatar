/**
 * TSL Composite Post-Processing — Single-Pass 4-Effect Pipeline
 *
 * Avaturn approach: ALL post-processing in ONE shader pass.
 * This avoids multiple render target switches (faster than EffectComposer).
 *
 * Effects:
 * 1. Bloom (glow from bright areas)
 * 2. Brightness/Contrast adjustment
 * 3. LUT Color Grading (cinematic look)
 * 4. Vignette (edge darkening)
 *
 * Each effect has a blendOpacity uniform to mix in/out.
 */

export interface CompositePostConfig {
  /** Bloom intensity [0, 1] */
  bloomIntensity?: number;
  /** Bloom threshold — pixels above this brightness get bloom */
  bloomThreshold?: number;
  /** Brightness adjustment [-1, 1] */
  brightness?: number;
  /** Contrast adjustment [-1, 1] */
  contrast?: number;
  /** Vignette offset (distance from center where darkening starts) [0, 1] */
  vignetteOffset?: number;
  /** Vignette darkness [0, 1] */
  vignetteDarkness?: number;
  /** LUT texture for color grading (optional) */
  lutTexture?: unknown;
  /** Overall effect blend [0, 1] — 0 = no effects, 1 = full effects */
  globalBlend?: number;
}

/**
 * Create post-processing uniforms and the composite shader function.
 *
 * In Three.js r171+, this would be used with the pass system:
 *   const pass = new PostProcessingPass(compositeShader);
 *   renderer.postProcessing.add(pass);
 *
 * For now, we export the configuration for integration with the renderer.
 */
export function createCompositePass(config?: CompositePostConfig) {
  const settings = {
    bloomIntensity: config?.bloomIntensity ?? 0.15,
    bloomThreshold: config?.bloomThreshold ?? 0.8,
    brightness: config?.brightness ?? 0.0,
    contrast: config?.contrast ?? 0.05,
    vignetteOffset: config?.vignetteOffset ?? 0.5,
    vignetteDarkness: config?.vignetteDarkness ?? 0.3,
    globalBlend: config?.globalBlend ?? 1.0,
  };

  return {
    settings,

    /**
     * Apply brightness/contrast to a color value.
     * Can be used in a custom TSL node or as a post-pass.
     */
    applyBrightnessContrast(
      r: number, g: number, b: number
    ): [number, number, number] {
      const br = settings.brightness;
      const co = 1.0 + settings.contrast;
      return [
        Math.max(0, Math.min(1, (r + br - 0.5) * co + 0.5)),
        Math.max(0, Math.min(1, (g + br - 0.5) * co + 0.5)),
        Math.max(0, Math.min(1, (b + br - 0.5) * co + 0.5)),
      ];
    },

    /**
     * Compute vignette factor for a screen-space UV coordinate.
     * Returns a darkening multiplier [0, 1].
     */
    computeVignette(u: number, v: number): number {
      const cx = u - 0.5;
      const cy = v - 0.5;
      const dist = Math.sqrt(cx * cx + cy * cy) * 2; // [0, ~1.414]
      const vignette = 1.0 - Math.max(0, (dist - settings.vignetteOffset)) * settings.vignetteDarkness;
      return Math.max(0, vignette);
    },

    /**
     * Update settings at runtime.
     */
    update(newConfig: Partial<CompositePostConfig>) {
      Object.assign(settings, newConfig);
    },
  };
}

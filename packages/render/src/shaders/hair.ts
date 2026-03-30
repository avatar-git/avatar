/**
 * TSL Hair Shader — PBR Anisotropy + Color Ramp + Hair Cap
 *
 * Implements Avaturn-inspired hair rendering:
 * - Grayscale → color ramp (3-point mapping for infinite hair colors)
 * - Single-lobe GGX anisotropic specular via MeshPhysicalNodeMaterial.anisotropy
 *   (NOT a true Kajiya-Kay dual-lobe model; uses Three.js built-in PBR anisotropy)
 * - Hair cap alpha blending (scalp coverage texture)
 *
 * TSL compiles to WGSL (WebGPU) or GLSL (WebGL) automatically.
 */

import {
  float,
  vec3,
  vec4,
  uniform,
  uv,
  texture,
  mix,
  clamp,
  smoothstep,
  add,
  mul,
} from "three/tsl";
import { MeshPhysicalNodeMaterial } from "three/webgpu";
import { Color, Texture, DoubleSide } from "three";

export interface HairShaderConfig {
  /** Hair diffuse texture (grayscale for recoloring, or full color) */
  diffuseMap: Texture;
  /** Hair cap texture (alpha mask for scalp coverage) */
  hairCapMap?: Texture;
  /** Enable grayscale → color ramp recoloring */
  enableRecolor?: boolean;
  /** Light color in the ramp */
  rampColorLight?: Color;
  /** Mid color in the ramp */
  rampColorMid?: Color;
  /** Dark color in the ramp */
  rampColorDark?: Color;
  /** Hair cap color tint */
  hairCapColor?: Color;
  /** Hair cap opacity multiplier */
  hairCapMultiplier?: number;
}

/**
 * Create a TSL-based hair material with PBR anisotropic highlights.
 *
 * Note: This uses Three.js built-in anisotropy (single-lobe GGX), which gives
 * a reasonable hair highlight but is NOT a true Kajiya-Kay model. A full
 * Kajiya-Kay implementation would require custom tangent-space lighting with
 * separate primary and secondary specular lobes.
 *
 * Avaturn approach: Hair textures are painted in GRAYSCALE.
 * At runtime, a 3-point color ramp maps gray values to the chosen hair color.
 * This allows one hair asset to support infinite color variations.
 */
export function createHairMaterial(config: HairShaderConfig): MeshPhysicalNodeMaterial {
  const material = new MeshPhysicalNodeMaterial();

  // Color ramp uniforms
  const uRampLight = uniform(config.rampColorLight ?? new Color(0.6, 0.5, 0.4));
  const uRampMid = uniform(config.rampColorMid ?? new Color(0.3, 0.2, 0.15));
  const uRampDark = uniform(config.rampColorDark ?? new Color(0.1, 0.07, 0.05));
  const uHairCapColor = uniform(config.hairCapColor ?? new Color(0.2, 0.15, 0.1));
  const uHairCapMul = uniform(config.hairCapMultiplier ?? 0.5);

  // Sample hair diffuse
  const hairTex = texture(config.diffuseMap, uv());

  let finalColor;

  if (config.enableRecolor !== false) {
    // Grayscale → 3-point color ramp
    // luminance of the grayscale texture drives the ramp position
    const luminance = clamp(hairTex.r, 0, 1); // Assuming grayscale texture

    // Dark region: luminance [0, 0.33]
    const darkToMid = smoothstep(float(0.0), float(0.33), luminance);
    // Mid region: luminance [0.33, 0.66]
    const midToLight = smoothstep(float(0.33), float(0.66), luminance);

    // Blend: dark → mid → light
    const rampColor = mix(
      mix(vec3(uRampDark), vec3(uRampMid), darkToMid),
      vec3(uRampLight),
      midToLight
    );

    finalColor = vec4(rampColor, hairTex.a);
  } else {
    finalColor = hairTex;
  }

  // Hair cap blending (scalp texture under hair strands)
  if (config.hairCapMap) {
    const capTex = texture(config.hairCapMap, uv());
    const capContribution = mix(
      vec3(0, 0, 0),
      vec3(uHairCapColor),
      mul(capTex.r, uHairCapMul)
    );
    finalColor = vec4(
      add(finalColor.r, capContribution.x),
      add(finalColor.g, capContribution.y),
      add(finalColor.b, capContribution.z),
      finalColor.a
    );
  }

  material.colorNode = finalColor;

  // Single-lobe GGX anisotropy via Three.js PBR (not Kajiya-Kay dual-lobe)
  material.roughness = 0.45;
  material.metalness = 0.0;
  material.anisotropy = 0.8;
  material.anisotropyRotation = 0; // Along hair strand direction
  material.side = DoubleSide;
  material.transparent = true;
  material.alphaTest = 0.1;

  // Store for runtime color changes
  material.userData.hairUniforms = {
    rampLight: uRampLight,
    rampMid: uRampMid,
    rampDark: uRampDark,
    hairCapColor: uHairCapColor,
    hairCapMultiplier: uHairCapMul,
  };

  return material;
}

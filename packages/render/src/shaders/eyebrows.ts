/**
 * Eyebrow Strand Shader — Anisotropic Alpha-Card Hair Rendering
 *
 * Renders eyebrows as realistic thin hair strands using enhanced alpha cards
 * with the Marschner hair model simplified for card geometry:
 * - Fine alpha cards (thin strips representing 2-3 strands each)
 * - Anisotropic specular highlights oriented along hair growth direction
 * - Two visual specular lobes approximated via clearcoat + base anisotropy:
 *   - Primary: shifted toward root (base anisotropy)
 *   - Secondary: shifted toward tip (clearcoat)
 *
 * Three.js MeshPhysicalMaterial supports `anisotropy` and `anisotropyRotation`
 * natively, which drives the directional specular highlight essential for
 * convincing hair rendering.
 *
 * Growth direction mapping:
 *   left-to-right:  anisotropyRotation = 0
 *   right-to-left:  anisotropyRotation = Math.PI
 *   outward:         anisotropyRotation = 0 (default, arch follows brow bone)
 */

import { MeshPhysicalMaterial, Color, Texture, DoubleSide } from 'three';

/** Growth direction of eyebrow hair strands */
export type EyebrowGrowthDirection = 'left-to-right' | 'right-to-left' | 'outward';

export interface EyebrowConfig {
  /** Eyebrow color (derived from hair color or photo analysis) */
  color?: Color;
  /** Hair thickness multiplier (affects alpha test threshold, 0-1) */
  thickness?: number;
  /** Growth direction for anisotropic highlight orientation */
  growthDirection?: EyebrowGrowthDirection;
  /** Hair alpha texture (grayscale strand map with alpha channel) */
  strandMap?: Texture;
  /** Anisotropy map for per-texel direction control */
  anisotropyMap?: Texture;
}

// Note: `density` was removed from EyebrowConfig. Eyebrow density affects
// card count at the geometry generation stage, not the material shader.
// Pass density to the geometry builder instead.

/**
 * Map growth direction to anisotropy rotation in radians.
 * The rotation orients the specular highlight along the hair strand.
 */
function growthDirectionToRotation(direction: EyebrowGrowthDirection): number {
  switch (direction) {
    case 'left-to-right':
      return 0;
    case 'right-to-left':
      return Math.PI;
    case 'outward':
    default:
      return 0; // Default arch direction
  }
}

/**
 * Create an anisotropic alpha-card eyebrow material.
 *
 * This uses MeshPhysicalMaterial's native anisotropy support to produce
 * directional specular highlights that follow hair strand direction,
 * giving the appearance of individual thin hairs even on flat card geometry.
 *
 * Alpha testing with a strand map texture creates the illusion of
 * separated individual hairs from a small number of geometry cards.
 *
 * @param config - Eyebrow appearance configuration
 * @returns Configured MeshPhysicalMaterial for eyebrow rendering
 */
export function createEyebrowMaterial(config?: EyebrowConfig): MeshPhysicalMaterial {
  const {
    color = new Color(0.15, 0.1, 0.08),  // Dark brown default
    thickness = 0.5,
    growthDirection = 'outward',
    strandMap,
    anisotropyMap,
  } = config ?? {};

  // Alpha test threshold scales inversely with thickness:
  // thicker brows = lower threshold (more pixels pass), thinner = higher
  const alphaThreshold = 0.15 + (1.0 - thickness) * 0.35; // Range: 0.15-0.5

  const material = new MeshPhysicalMaterial({
    color,
    roughness: 0.5,          // Eyebrow hair is slightly rough
    metalness: 0.0,          // Hair is dielectric

    // --- Anisotropic specular (Marschner primary lobe approximation) ---
    // This is the key property for realistic hair highlights.
    // Strong anisotropy creates the characteristic elongated specular
    // highlight that runs perpendicular to the hair strand direction.
    anisotropy: 0.9,
    anisotropyRotation: growthDirectionToRotation(growthDirection),

    // --- Secondary specular approximation via clearcoat ---
    // Real hair has a secondary, shifted specular lobe (Marschner TRT).
    // Clearcoat approximates this with a smooth overlay highlight.
    clearcoat: 0.2,
    clearcoatRoughness: 0.4,

    // --- Surface quality ---
    sheen: 0.3,              // Subtle hair shine
    sheenRoughness: 0.5,
    sheenColor: new Color(0.3, 0.25, 0.2), // Warm hair sheen

    // --- Alpha card rendering ---
    transparent: true,
    alphaTest: alphaThreshold,
    depthWrite: true,         // Prevent sorting artifacts with other transparent objects
    side: DoubleSide,         // Thin cards must be visible from both sides
  });

  // --- Strand map ---
  // A grayscale texture where white = hair strand, black = gap between strands.
  // The alpha channel (or luminance) drives alpha testing to create
  // the visual separation between individual hairs.
  if (strandMap) {
    material.map = strandMap;
    material.alphaMap = strandMap;
  }

  // --- Per-texel anisotropy direction ---
  // For more accurate highlights on curved brow shapes, an anisotropy map
  // can encode the tangent direction per texel.
  if (anisotropyMap) {
    material.anisotropyMap = anisotropyMap;
  }

  material.userData.eyebrowConfig = {
    thickness,
    growthDirection,
    alphaThreshold,
  };

  return material;
}

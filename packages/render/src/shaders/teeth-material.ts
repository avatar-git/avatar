/**
 * Teeth, Gum & Tongue Materials — PBR Materials for Mouth Interior
 *
 * Physically-based materials for ultra-realistic mouth rendering:
 * - Tooth Enamel: High clearcoat, slight translucency, IOR 1.63
 * - Gum Tissue: Subsurface scattering via attenuation, wet sheen
 * - Tongue: Rough papillae surface with wet clearcoat layer
 *
 * These materials use MeshPhysicalMaterial for maximum realism,
 * leveraging clearcoat, transmission, and attenuation for SSS effects.
 *
 * Covers items: #251 (mouth interior), #283 (PBR materials)
 *
 * Teeth, gum, and tongue materials use standard MeshPhysicalMaterial
 * (not TSL MeshPhysicalNodeMaterial) because:
 * 1. Mouth interior geometry is mostly occluded by lips
 * 2. PBR properties (IOR, clearcoat, SSS attenuation) work identically
 *    on both WebGPU and WebGL backends via Three.js abstraction
 * 3. TSL node graphs add complexity without visual benefit for
 *    small, mostly-hidden geometry
 *
 * If advanced per-pixel effects (procedural saliva, blood flow) are
 * needed in future, upgrade to MeshPhysicalNodeMaterial at that time.
 */

import { MeshPhysicalMaterial, Color, type Texture } from "three";

// ---------------------------------------------------------------------------
// Tooth Enamel
// ---------------------------------------------------------------------------

export interface ToothMaterialConfig {
  /** Override enamel color (default: natural warm off-white) */
  color?: Color;
  /** Stain intensity [0, 1] — 0 = pristine, 1 = heavily stained */
  stainLevel?: number;
  /** Wetness [0, 1] — affects clearcoat intensity */
  wetness?: number;
}

/**
 * Create a physically-accurate tooth enamel material.
 *
 * Real tooth enamel properties:
 * - IOR ~1.63 (one of the hardest biological tissues)
 * - Semi-translucent (light passes through thin edges)
 * - Very smooth (low roughness) with a wet clearcoat layer
 * - Color varies: slightly yellow near gumline, whiter at biting edge
 */
export function createToothMaterial(config?: ToothMaterialConfig): MeshPhysicalMaterial {
  const stain = config?.stainLevel ?? 0.0;
  const wetness = config?.wetness ?? 0.8;

  // Base enamel color — warm off-white, shifts yellow with stain
  const baseColor = config?.color ?? new Color().setRGB(
    0.95 - stain * 0.1,
    0.93 - stain * 0.15,
    0.88 - stain * 0.2,
  );

  return new MeshPhysicalMaterial({
    name: "TeethEnamel",
    color: baseColor,
    roughness: 0.15,
    metalness: 0.0,

    // Wet enamel clearcoat
    clearcoat: 0.6 + wetness * 0.35,
    clearcoatRoughness: 0.05,

    // Enamel translucency — light bleeds through thin edges
    transmission: 0.1,
    thickness: 0.5,
    ior: 1.63,

    // Subtle sheen from saliva
    sheen: 0.1 * wetness,
    sheenRoughness: 0.3,
    sheenColor: new Color(1.0, 0.98, 0.95),

    // Attenuation for subsurface color (dentin beneath enamel)
    attenuationColor: new Color(0.9, 0.85, 0.7),
    attenuationDistance: 3.0,
  });
}

// ---------------------------------------------------------------------------
// Gum Tissue
// ---------------------------------------------------------------------------

export interface GumMaterialConfig {
  /** Override gum color */
  color?: Color;
  /** Health [0, 1] — 0 = inflamed (redder), 1 = healthy (pinker) */
  health?: number;
  /** Wetness [0, 1] */
  wetness?: number;
  /** Optional diffuse texture */
  map?: Texture;
}

/**
 * Create a gum tissue material with subsurface scattering approximation.
 *
 * Gum tissue is highly vascularized soft tissue. Key properties:
 * - Strong subsurface scattering (blood visible beneath surface)
 * - Color ranges from healthy coral-pink to inflamed red
 * - Moderately rough with a wet sheen from saliva
 */
export function createGumMaterial(config?: GumMaterialConfig): MeshPhysicalMaterial {
  const health = config?.health ?? 1.0;
  const wetness = config?.wetness ?? 0.7;

  // Healthy = coral pink, inflamed = deeper red
  const baseColor = config?.color ?? new Color().setRGB(
    0.75 + (1.0 - health) * 0.1,
    0.35 + health * 0.1,
    0.35 + health * 0.05,
  );

  return new MeshPhysicalMaterial({
    name: "GumTissue",
    color: baseColor,
    roughness: 0.7,
    metalness: 0.0,

    // SSS approximation via transmission + attenuation
    transmission: 0.05,
    thickness: 2.0,
    attenuationColor: new Color(0.9, 0.2, 0.15),
    attenuationDistance: 1.5,

    // Wet saliva sheen
    sheen: 0.3 * wetness,
    sheenRoughness: 0.5,
    sheenColor: new Color(0.8, 0.4, 0.4),

    // Slight clearcoat for wet mucosa
    clearcoat: 0.15 * wetness,
    clearcoatRoughness: 0.3,

    // Optional texture
    ...(config?.map ? { map: config.map } : {}),
  });
}

// ---------------------------------------------------------------------------
// Tongue
// ---------------------------------------------------------------------------

export interface TongueMaterialConfig {
  /** Override tongue color */
  color?: Color;
  /** Wetness [0, 1] */
  wetness?: number;
  /** Optional bump/normal map for papillae texture */
  bumpMap?: Texture;
  /** Bump scale (default 0.3) */
  bumpScale?: number;
  /** Optional normal map for papillae */
  normalMap?: Texture;
}

/**
 * Create a tongue material with papillae surface detail.
 *
 * The tongue surface has thousands of tiny papillae (taste buds)
 * that create a characteristic rough-but-wet appearance:
 * - High roughness from papillae
 * - Wet clearcoat from saliva
 * - Strong subsurface scattering (highly vascularized)
 * - Pink-red coloring from blood vessels
 */
export function createTongueMaterial(config?: TongueMaterialConfig): MeshPhysicalMaterial {
  const wetness = config?.wetness ?? 0.8;

  const baseColor = config?.color ?? new Color(0.78, 0.45, 0.45);

  return new MeshPhysicalMaterial({
    name: "Tongue",
    color: baseColor,
    roughness: 0.8,
    metalness: 0.0,

    // Wet saliva clearcoat
    clearcoat: 0.2 + wetness * 0.2,
    clearcoatRoughness: 0.2,

    // SSS: tongue is highly vascularized
    transmission: 0.03,
    thickness: 3.0,
    attenuationColor: new Color(0.85, 0.15, 0.1),
    attenuationDistance: 2.0,

    // Papillae bump detail
    ...(config?.bumpMap ? {
      bumpMap: config.bumpMap,
      bumpScale: config?.bumpScale ?? 0.3,
    } : {}),
    ...(config?.normalMap ? { normalMap: config.normalMap } : {}),
  });
}

// ---------------------------------------------------------------------------
// Mouth Interior (palate, inner cheek)
// ---------------------------------------------------------------------------

/**
 * Create a material for the inner mouth cavity (palate, inner cheek).
 * Similar to gum tissue but slightly darker and more uniform.
 */
export function createMouthInteriorMaterial(): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    name: "MouthInterior",
    color: new Color(0.6, 0.25, 0.25),
    roughness: 0.75,
    metalness: 0.0,
    transmission: 0.04,
    thickness: 2.5,
    attenuationColor: new Color(0.85, 0.12, 0.1),
    attenuationDistance: 1.8,
    sheen: 0.2,
    sheenRoughness: 0.6,
    sheenColor: new Color(0.7, 0.3, 0.3),
    clearcoat: 0.1,
    clearcoatRoughness: 0.4,
  });
}

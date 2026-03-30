/**
 * Lip Material — High-SSS, Wet-Surface PBR for Lip Region
 *
 * Lips require distinct rendering from surrounding skin because:
 * - Blood vessels sit extremely close to the surface, producing stronger SSS
 * - Saliva creates a persistent moisture layer with high clearcoat/gloss
 * - Surface roughness is lower than surrounding skin (smoother tissue)
 * - Characteristic vertical wrinkle lines (not horizontal like skin)
 * - The vermillion border (lip edge) needs clean definition against skin
 *
 * Uses MeshPhysicalMaterial transmission + attenuation for SSS approximation.
 * The attenuationColor is a deep blood red with short attenuationDistance
 * to simulate light scattering through thin, highly vascularized tissue.
 *
 * Integration note: FLAME models use a single head mesh. Lip material
 * requires either:
 *   1. A separate lip submesh in the loaded GLB (preferred)
 *   2. A lip mask texture that blends between skin and lip materials
 *      in the skin shader (multi-material approach)
 * The FLAME vertex mask `mask_lips.bin` provides lip region vertex indices
 * for generating such submeshes or masks.
 */

import { MeshPhysicalMaterial, Color, Texture, RepeatWrapping } from 'three';

export interface LipShaderConfig {
  /** Base lip color — should be derived from photo analysis */
  lipColor?: Color;
  /** Lip moisture level (0-1, affects clearcoat intensity) */
  moisture?: number;
  /** Whether to apply lip-specific SSS via transmission/attenuation */
  enableSSS?: boolean;
  /** Lip detail texture (tiled normal map of vertical wrinkle lines) */
  lipDetailMap?: Texture;
  /** Lip gloss map (grayscale, bright = shinier — e.g. center of lower lip) */
  glossMap?: Texture;
  /** Normal map for fine lip surface detail */
  normalMap?: Texture;
  /** Base roughness override (default 0.3) */
  roughness?: number;
}

/**
 * Create a PBR lip material with strong subsurface scattering,
 * moisture clearcoat, and vertical wrinkle detail.
 *
 * Key differences from skin material:
 * - roughness:  0.25-0.35 vs skin 0.55 (lips are smoother)
 * - clearcoat:  0.4-0.7 vs skin 0.15 (moisture layer)
 * - transmission: 0.15 vs skin 0.0 (translucent tissue)
 * - attenuation: deep red at short distance (blood close to surface)
 * - sheen: 0.4 (silky surface quality)
 */
export function createLipMaterial(config?: LipShaderConfig): MeshPhysicalMaterial {
  const {
    lipColor = new Color(0.72, 0.35, 0.35),
    moisture = 0.5,
    enableSSS = true,
    lipDetailMap,
    glossMap,
    normalMap,
    roughness = 0.3,
  } = config ?? {};

  const material = new MeshPhysicalMaterial({
    color: lipColor,
    roughness,
    metalness: 0.0,

    // --- Moisture layer ---
    // Clearcoat simulates the thin saliva film on lip surface.
    // Intensity scales with moisture config (dry lips = low, wet lips = high).
    clearcoat: 0.4 + moisture * 0.3,          // Range: 0.4 (dry) to 0.7 (wet)
    clearcoatRoughness: 0.1,                   // Smooth wet surface

    // --- Subsurface scattering approximation ---
    // Lips are thin tissue with blood vessels very close to the surface.
    // transmission + attenuation simulates light penetrating and scattering
    // through this vascularized tissue.
    ...(enableSSS
      ? {
          transmission: 0.15,
          thickness: 1.5,
          attenuationColor: new Color(0.9, 0.15, 0.1), // Deep blood red
          attenuationDistance: 0.8,                       // Short — blood is close
        }
      : {}),

    // --- Surface quality ---
    sheen: 0.4,                                // Silky lip surface
    sheenRoughness: 0.3,
    sheenColor: new Color(0.9, 0.5, 0.45),     // Warm pinkish sheen
  });

  // --- Lip wrinkle detail ---
  // Lips have characteristic vertical micro-wrinkle lines.
  // A tiled normal map captures this fine surface structure.
  if (lipDetailMap) {
    lipDetailMap.wrapS = RepeatWrapping;
    lipDetailMap.wrapT = RepeatWrapping;
    lipDetailMap.repeat.set(8, 8); // Tile at ~8x UV frequency
    material.normalMap = lipDetailMap;
    material.normalScale?.set(0.5, 0.5); // Subtle wrinkle depth
  }

  // Override with dedicated normal map only if lipDetailMap was not already applied.
  // lipDetailMap is the more specific lip texture (tiled vertical wrinkle detail),
  // so it takes priority over the generic normalMap when both are provided.
  else if (normalMap) {
    material.normalMap = normalMap;
  }

  // --- Gloss variation ---
  // The center of the lower lip is typically shinier than the edges.
  // A gloss map modulates roughness across the lip surface.
  if (glossMap) {
    material.roughnessMap = glossMap;
  }

  material.userData.lipConfig = {
    moisture,
    enableSSS,
  };

  return material;
}

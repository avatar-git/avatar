/**
 * Scene Presets — HDRI environment and background configurations.
 *
 * Provides 12 curated scene presets for avatar rendering:
 *   - Solid color backgrounds (studio lighting)
 *   - Gradient backgrounds (stylized presentations)
 *   - HDRI environments (physically-based lighting from Poly Haven CC0)
 *   - Transparent (for compositing workflows)
 *
 * HDRI assets sourced from Poly Haven (https://polyhaven.com) — CC0 licensed.
 */

export interface ScenePreset {
  id: string;
  name: string;
  category: 'studio' | 'outdoor' | 'abstract' | 'custom';
  /** Background color for solid backgrounds */
  backgroundColor?: string;
  /** Gradient colors [top, bottom] for gradient backgrounds */
  gradientColors?: [string, string];
  /** HDRI URL for environment lighting (Poly Haven CC0) */
  hdriUrl?: string;
  /** HDRI preview thumbnail URL */
  thumbnailUrl?: string;
  /** Environment map intensity */
  envIntensity?: number;
  /** Whether to show HDRI as background or just use for lighting */
  backgroundVisible?: boolean;
  /** Lighting configuration overrides */
  lighting?: {
    keyIntensity?: number;
    fillIntensity?: number;
    rimIntensity?: number;
    ambientIntensity?: number;
  };
}

/** Poly Haven HDRI CDN base URL pattern for 1K resolution */
const PH_HDRI = (name: string) =>
  `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${name}_1k.hdr`;

/** Poly Haven HDRI thumbnail URL pattern */
const PH_THUMB = (name: string) =>
  `https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${name}.jpg`;

export const SCENE_PRESETS: ScenePreset[] = [
  // ── Solid Studio Backgrounds ──────────────────────────────────────────
  {
    id: 'dark_studio',
    name: 'Dark Studio',
    category: 'studio',
    backgroundColor: '#0A0E17',
    envIntensity: 0.3,
    lighting: {
      keyIntensity: 2.0,
      fillIntensity: 0.6,
      rimIntensity: 1.2,
      ambientIntensity: 0.15,
    },
  },
  {
    id: 'light_studio',
    name: 'Light Studio',
    category: 'studio',
    backgroundColor: '#E8E8E8',
    envIntensity: 0.5,
    lighting: {
      keyIntensity: 1.5,
      fillIntensity: 0.8,
      rimIntensity: 0.6,
      ambientIntensity: 0.4,
    },
  },
  {
    id: 'neutral_gray',
    name: 'Neutral Gray',
    category: 'studio',
    backgroundColor: '#808080',
    envIntensity: 0.4,
    lighting: {
      keyIntensity: 1.8,
      fillIntensity: 0.7,
      rimIntensity: 0.8,
      ambientIntensity: 0.25,
    },
  },

  // ── Gradient Backgrounds ──────────────────────────────────────────────
  {
    id: 'gradient_sunset',
    name: 'Gradient Sunset',
    category: 'abstract',
    gradientColors: ['#F97316', '#1E3A5F'],
    envIntensity: 0.4,
    lighting: {
      keyIntensity: 1.6,
      fillIntensity: 0.5,
      rimIntensity: 1.0,
      ambientIntensity: 0.3,
    },
  },
  {
    id: 'gradient_ocean',
    name: 'Gradient Ocean',
    category: 'abstract',
    gradientColors: ['#0D9488', '#0F172A'],
    envIntensity: 0.4,
    lighting: {
      keyIntensity: 1.5,
      fillIntensity: 0.6,
      rimIntensity: 0.9,
      ambientIntensity: 0.25,
    },
  },
  {
    id: 'gradient_forest',
    name: 'Gradient Forest',
    category: 'abstract',
    gradientColors: ['#22C55E', '#14532D'],
    envIntensity: 0.4,
    lighting: {
      keyIntensity: 1.4,
      fillIntensity: 0.6,
      rimIntensity: 0.8,
      ambientIntensity: 0.3,
    },
  },

  // ── HDRI Environments (Poly Haven CC0) ────────────────────────────────
  {
    id: 'photo_studio',
    name: 'Photo Studio',
    category: 'studio',
    hdriUrl: PH_HDRI('studio_small_09'),
    thumbnailUrl: PH_THUMB('studio_small_09'),
    envIntensity: 1.0,
    backgroundVisible: false,
    backgroundColor: '#0A0E17',
    lighting: {
      keyIntensity: 0.5,
      fillIntensity: 0.3,
      rimIntensity: 0.4,
      ambientIntensity: 0.1,
    },
  },
  {
    id: 'softbox_studio',
    name: 'Softbox Studio',
    category: 'studio',
    hdriUrl: PH_HDRI('photo_studio_loft_hall'),
    thumbnailUrl: PH_THUMB('photo_studio_loft_hall'),
    envIntensity: 1.2,
    backgroundVisible: false,
    backgroundColor: '#1A1A1A',
    lighting: {
      keyIntensity: 0.4,
      fillIntensity: 0.3,
      rimIntensity: 0.3,
      ambientIntensity: 0.1,
    },
  },
  {
    id: 'outdoor_park',
    name: 'Outdoor Park',
    category: 'outdoor',
    hdriUrl: PH_HDRI('kloofendal_43d_clear_puresky'),
    thumbnailUrl: PH_THUMB('kloofendal_43d_clear_puresky'),
    envIntensity: 1.0,
    backgroundVisible: true,
    lighting: {
      keyIntensity: 0.3,
      fillIntensity: 0.2,
      rimIntensity: 0.2,
      ambientIntensity: 0.1,
    },
  },
  {
    id: 'urban_night',
    name: 'Urban Night',
    category: 'outdoor',
    hdriUrl: PH_HDRI('urban_street_01'),
    thumbnailUrl: PH_THUMB('urban_street_01'),
    envIntensity: 0.8,
    backgroundVisible: true,
    lighting: {
      keyIntensity: 1.0,
      fillIntensity: 0.4,
      rimIntensity: 0.8,
      ambientIntensity: 0.1,
    },
  },
  {
    id: 'golden_hour',
    name: 'Golden Hour',
    category: 'outdoor',
    hdriUrl: PH_HDRI('golden_bay'),
    thumbnailUrl: PH_THUMB('golden_bay'),
    envIntensity: 1.1,
    backgroundVisible: true,
    lighting: {
      keyIntensity: 0.4,
      fillIntensity: 0.2,
      rimIntensity: 0.3,
      ambientIntensity: 0.1,
    },
  },

  // ── Transparent (Compositing) ─────────────────────────────────────────
  {
    id: 'transparent',
    name: 'Transparent',
    category: 'custom',
    backgroundColor: 'transparent',
    envIntensity: 0.5,
    lighting: {
      keyIntensity: 1.8,
      fillIntensity: 0.7,
      rimIntensity: 1.0,
      ambientIntensity: 0.3,
    },
  },
];

/** Look up a scene preset by ID. Returns the dark studio default if not found. */
export function getScenePreset(id: string): ScenePreset {
  return SCENE_PRESETS.find((p) => p.id === id) ?? SCENE_PRESETS[0];
}

/** Get all presets for a given category. */
export function getPresetsByCategory(category: ScenePreset['category']): ScenePreset[] {
  return SCENE_PRESETS.filter((p) => p.category === category);
}

/** Check whether a preset uses an HDRI environment map. */
export function isHdriPreset(preset: ScenePreset): boolean {
  return preset.hdriUrl !== undefined && preset.hdriUrl.length > 0;
}

/** Check whether a preset uses a gradient background. */
export function isGradientPreset(preset: ScenePreset): boolean {
  return preset.gradientColors !== undefined;
}

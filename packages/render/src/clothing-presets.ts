/**
 * Clothing Presets — Procedural garment definitions for the wardrobe system.
 *
 * Since external GLB garments are not yet available, clothing is represented
 * as procedural geometry modifications: cloned body mesh segments are scaled
 * slightly outward and given fabric materials. This creates a layered clothing
 * effect without requiring 3D fashion assets.
 *
 * Each preset defines:
 * - Which body parts it covers (torso, arms, legs, feet)
 * - Material properties (color, roughness, offset)
 * - Metadata for the UI (name, category, slot, preview color)
 *
 * When GLB garments become available, the `glbUrl` field enables a seamless
 * upgrade path — the system will prefer GLB over procedural.
 *
 * Covers items: #343 (clothing presets), #344 (procedural clothing)
 */

import { Color } from 'three';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

export interface ProceduralClothingConfig {
  /** Which body parts to cover (modify material) */
  coverage: ('torso' | 'arms' | 'legs' | 'feet')[];
  /** Material color */
  color: Color;
  /** Material roughness (0 = glossy, 1 = matte) */
  roughness: number;
  /** Slight geometry offset to prevent z-fighting with body mesh */
  offset: number;
  /** Optional: sheen/metalness for special fabrics */
  metalness?: number;
  /** Optional: transparency for mesh/sheer fabrics */
  opacity?: number;
}

export interface ClothingPreset {
  id: string;
  name: string;
  slot: 'top' | 'bottom' | 'fullbody' | 'shoes' | 'accessory';
  category: string;
  /** GLB URL for high-quality garment (empty = use procedural) */
  glbUrl: string;
  /** Procedural clothing config (used when no GLB available) */
  procedural?: ProceduralClothingConfig;
  /** Preview color for UI thumbnail */
  previewColor: string;
  /** Compatible body types */
  gender: 'male' | 'female' | 'unisex';
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

export const CLOTHING_PRESETS: ClothingPreset[] = [
  // ── TOPS ──

  {
    id: 'tshirt-white',
    name: 'T-Shirt',
    slot: 'top',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['torso'],
      color: new Color(0.92, 0.92, 0.90),
      roughness: 0.85,
      offset: 0.005,
    },
    previewColor: '#EBEBEB',
    gender: 'unisex',
  },
  {
    id: 'polo-navy',
    name: 'Polo',
    slot: 'top',
    category: 'Smart Casual',
    glbUrl: '',
    procedural: {
      coverage: ['torso'],
      color: new Color(0.10, 0.15, 0.32),
      roughness: 0.75,
      offset: 0.006,
    },
    previewColor: '#1A2752',
    gender: 'unisex',
  },
  {
    id: 'hoodie-gray',
    name: 'Hoodie',
    slot: 'top',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['torso', 'arms'],
      color: new Color(0.35, 0.35, 0.38),
      roughness: 0.92,
      offset: 0.012,
    },
    previewColor: '#595961',
    gender: 'unisex',
  },
  {
    id: 'blazer-charcoal',
    name: 'Blazer',
    slot: 'top',
    category: 'Formal',
    glbUrl: '',
    procedural: {
      coverage: ['torso', 'arms'],
      color: new Color(0.18, 0.18, 0.20),
      roughness: 0.65,
      offset: 0.010,
    },
    previewColor: '#2E2E33',
    gender: 'unisex',
  },
  {
    id: 'tank-top-black',
    name: 'Tank Top',
    slot: 'top',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['torso'],
      color: new Color(0.08, 0.08, 0.08),
      roughness: 0.80,
      offset: 0.003,
    },
    previewColor: '#141414',
    gender: 'unisex',
  },

  // ── BOTTOMS ──

  {
    id: 'jeans-blue',
    name: 'Jeans',
    slot: 'bottom',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['legs'],
      color: new Color(0.20, 0.28, 0.45),
      roughness: 0.88,
      offset: 0.007,
    },
    previewColor: '#334873',
    gender: 'unisex',
  },
  {
    id: 'chinos-khaki',
    name: 'Chinos',
    slot: 'bottom',
    category: 'Smart Casual',
    glbUrl: '',
    procedural: {
      coverage: ['legs'],
      color: new Color(0.68, 0.62, 0.50),
      roughness: 0.72,
      offset: 0.006,
    },
    previewColor: '#AD9E80',
    gender: 'unisex',
  },
  {
    id: 'shorts-olive',
    name: 'Shorts',
    slot: 'bottom',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      // Only upper legs covered
      coverage: ['legs'],
      color: new Color(0.32, 0.38, 0.25),
      roughness: 0.80,
      offset: 0.005,
    },
    previewColor: '#526140',
    gender: 'unisex',
  },
  {
    id: 'skirt-black',
    name: 'Skirt',
    slot: 'bottom',
    category: 'Formal',
    glbUrl: '',
    procedural: {
      coverage: ['legs'],
      color: new Color(0.08, 0.08, 0.10),
      roughness: 0.60,
      offset: 0.008,
    },
    previewColor: '#141419',
    gender: 'female',
  },

  // ── FULLBODY ──

  {
    id: 'suit-navy',
    name: 'Business Suit',
    slot: 'fullbody',
    category: 'Formal',
    glbUrl: '',
    procedural: {
      coverage: ['torso', 'arms', 'legs'],
      color: new Color(0.10, 0.12, 0.22),
      roughness: 0.55,
      offset: 0.010,
      metalness: 0.02,
    },
    previewColor: '#1A1E38',
    gender: 'unisex',
  },
  {
    id: 'dress-burgundy',
    name: 'Casual Dress',
    slot: 'fullbody',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['torso', 'legs'],
      color: new Color(0.45, 0.10, 0.15),
      roughness: 0.65,
      offset: 0.008,
    },
    previewColor: '#731A26',
    gender: 'female',
  },

  // ── SHOES ──

  {
    id: 'sneakers-white',
    name: 'Sneakers',
    slot: 'shoes',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['feet'],
      color: new Color(0.90, 0.90, 0.92),
      roughness: 0.70,
      offset: 0.008,
    },
    previewColor: '#E5E5EB',
    gender: 'unisex',
  },
  {
    id: 'dress-shoes-black',
    name: 'Dress Shoes',
    slot: 'shoes',
    category: 'Formal',
    glbUrl: '',
    procedural: {
      coverage: ['feet'],
      color: new Color(0.05, 0.05, 0.06),
      roughness: 0.30,
      offset: 0.006,
      metalness: 0.05,
    },
    previewColor: '#0D0D0F',
    gender: 'unisex',
  },
  {
    id: 'boots-brown',
    name: 'Boots',
    slot: 'shoes',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['feet'],
      color: new Color(0.35, 0.22, 0.12),
      roughness: 0.80,
      offset: 0.012,
    },
    previewColor: '#59381E',
    gender: 'unisex',
  },
  {
    id: 'sandals-tan',
    name: 'Sandals',
    slot: 'shoes',
    category: 'Casual',
    glbUrl: '',
    procedural: {
      coverage: ['feet'],
      color: new Color(0.60, 0.48, 0.35),
      roughness: 0.75,
      offset: 0.004,
    },
    previewColor: '#997A59',
    gender: 'unisex',
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Get all presets for a given slot.
 */
export function getPresetsBySlot(slot: ClothingPreset['slot']): ClothingPreset[] {
  return CLOTHING_PRESETS.filter((p) => p.slot === slot);
}

/**
 * Get all presets compatible with a given gender.
 */
export function getPresetsByGender(gender: 'male' | 'female'): ClothingPreset[] {
  return CLOTHING_PRESETS.filter(
    (p) => p.gender === 'unisex' || p.gender === gender,
  );
}

/**
 * Find a preset by ID.
 */
export function getPresetById(id: string): ClothingPreset | undefined {
  return CLOTHING_PRESETS.find((p) => p.id === id);
}

/**
 * Convert ClothingPresets to ClothingAsset format used by ClothingSelector UI.
 */
export function presetsToClothingAssets(): Array<{
  id: string;
  name: string;
  slot: 'top' | 'bottom' | 'fullbody' | 'shoes' | 'accessory';
  thumbnailUrl: string;
  glbUrl: string;
  tags: string[];
}> {
  return CLOTHING_PRESETS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    slot: preset.slot,
    thumbnailUrl: '', // No thumbnails for procedural presets
    glbUrl: preset.glbUrl,
    tags: [preset.category, preset.gender],
  }));
}

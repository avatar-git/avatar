'use client';

/**
 * LightingPresets — 5 viewport lighting presets for the avatar editor.
 *
 * Presets: Studio, Outdoor, Dramatic, Flat, Custom
 * Each defines ambient intensity, directional light positions/intensities,
 * and environment map preset (drei Environment preset name).
 *
 * REM-VIEWPORT-1089
 */

import { useState, useCallback } from 'react';
import { motion } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Preset definitions                                                 */
/* ------------------------------------------------------------------ */

export interface LightingPreset {
  id: string;
  name: string;
  description: string;
  /** drei Environment preset name */
  environmentPreset: 'studio' | 'sunset' | 'dawn' | 'night' | 'warehouse' | 'forest' | 'apartment' | 'city' | 'park' | 'lobby';
  /** Ambient light intensity */
  ambientIntensity: number;
  /** Ambient light color */
  ambientColor: string;
  /** Key light */
  keyLight: { position: [number, number, number]; intensity: number; color: string };
  /** Fill light */
  fillLight: { position: [number, number, number]; intensity: number; color: string };
  /** Rim/back light */
  rimLight: { position: [number, number, number]; intensity: number; color: string };
  /** Environment map intensity multiplier */
  envMapIntensity: number;
  /** Tone mapping exposure */
  exposure: number;
}

export const LIGHTING_PRESETS: LightingPreset[] = [
  {
    id: 'studio',
    name: 'Studio',
    description: 'Classic 3-point studio lighting',
    environmentPreset: 'studio',
    ambientIntensity: 0.3,
    ambientColor: '#b8d0ff',
    keyLight: { position: [3, 4, 2], intensity: 1.6, color: '#fff5e6' },
    fillLight: { position: [-2, 2, 1], intensity: 0.6, color: '#b8d0ff' },
    rimLight: { position: [0, 3, -3], intensity: 0.9, color: '#d0bcff' },
    envMapIntensity: 1.0,
    exposure: 1.1,
  },
  {
    id: 'outdoor',
    name: 'Outdoor',
    description: 'Warm natural daylight',
    environmentPreset: 'park',
    ambientIntensity: 0.5,
    ambientColor: '#ffe8c4',
    keyLight: { position: [5, 8, 3], intensity: 2.0, color: '#fff2d6' },
    fillLight: { position: [-3, 1, 2], intensity: 0.4, color: '#a8c8ff' },
    rimLight: { position: [1, 2, -4], intensity: 0.3, color: '#ffd4a0' },
    envMapIntensity: 1.3,
    exposure: 1.2,
  },
  {
    id: 'dramatic',
    name: 'Dramatic',
    description: 'High-contrast moody lighting',
    environmentPreset: 'night',
    ambientIntensity: 0.08,
    ambientColor: '#1a1a3a',
    keyLight: { position: [2, 3, 1], intensity: 2.2, color: '#ffeedd' },
    fillLight: { position: [-4, 0, 0], intensity: 0.15, color: '#4466aa' },
    rimLight: { position: [-1, 2, -3], intensity: 1.4, color: '#ff8844' },
    envMapIntensity: 0.4,
    exposure: 0.9,
  },
  {
    id: 'flat',
    name: 'Flat',
    description: 'Even lighting for texture review',
    environmentPreset: 'warehouse',
    ambientIntensity: 0.8,
    ambientColor: '#ffffff',
    keyLight: { position: [0, 5, 3], intensity: 0.8, color: '#ffffff' },
    fillLight: { position: [-3, 3, 2], intensity: 0.7, color: '#ffffff' },
    rimLight: { position: [3, 3, -2], intensity: 0.6, color: '#ffffff' },
    envMapIntensity: 0.8,
    exposure: 1.0,
  },
  {
    id: 'custom',
    name: 'Custom',
    description: 'Adjustable lighting parameters',
    environmentPreset: 'studio',
    ambientIntensity: 0.4,
    ambientColor: '#b1c4de',
    keyLight: { position: [3, 4, 2], intensity: 1.5, color: '#fff5ee' },
    fillLight: { position: [-2, 2, 1], intensity: 0.6, color: '#c4d4ff' },
    rimLight: { position: [0, 3, -3], intensity: 0.8, color: '#ffd4b8' },
    envMapIntensity: 1.0,
    exposure: 1.1,
  },
];

/* ------------------------------------------------------------------ */
/*  Preview swatch colors for each preset                              */
/* ------------------------------------------------------------------ */

const PREVIEW_COLORS: Record<string, string[]> = {
  studio: ['#fff5e6', '#b8d0ff', '#d0bcff'],
  outdoor: ['#fff2d6', '#a8c8ff', '#ffd4a0'],
  dramatic: ['#ffeedd', '#1a1a3a', '#ff8844'],
  flat: ['#ffffff', '#f0f0f0', '#e0e0e0'],
  custom: ['#fff5ee', '#c4d4ff', '#ffd4b8'],
};

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

interface LightingPresetsProps {
  activePresetId?: string;
  onPresetChange?: (preset: LightingPreset) => void;
}

export default function LightingPresets({
  activePresetId = 'studio',
  onPresetChange,
}: LightingPresetsProps) {
  const [active, setActive] = useState(activePresetId);

  const handleSelect = useCallback(
    (preset: LightingPreset) => {
      setActive(preset.id);
      onPresetChange?.(preset);
    },
    [onPresetChange],
  );

  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-[Manrope] text-[10px] font-bold uppercase tracking-widest text-[#A89DB4]">
        Lighting
      </h3>
      <div className="flex gap-2 flex-wrap">
        {LIGHTING_PRESETS.map((preset) => {
          const isActive = active === preset.id;
          const colors = PREVIEW_COLORS[preset.id] ?? ['#888', '#888', '#888'];
          return (
            <motion.button
              key={preset.id}
              onClick={() => handleSelect(preset)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className={`flex flex-col items-center gap-1.5 px-3 py-2 rounded-lg transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#d0bcff]/15 border border-[#d0bcff]/40 shadow-[0_0_12px_rgba(208,188,255,0.15)]'
                  : 'bg-[#131b2e]/60 border border-[#494454]/20 hover:border-[#494454]/40'
              }`}
              title={preset.description}
            >
              {/* Preview thumbnail — 3-dot gradient showing light colors */}
              <div className="flex gap-1 items-center">
                {colors.map((c, i) => (
                  <div
                    key={i}
                    className="w-3 h-3 rounded-full"
                    style={{
                      backgroundColor: c,
                      boxShadow: isActive ? `0 0 6px ${c}` : 'none',
                      opacity: isActive ? 1 : 0.7,
                    }}
                  />
                ))}
              </div>
              <span
                className={`text-[9px] font-[Manrope] font-bold uppercase tracking-wider ${
                  isActive ? 'text-[#d0bcff]' : 'text-[#A89DB4]'
                }`}
              >
                {preset.name}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

export { LightingPresets };

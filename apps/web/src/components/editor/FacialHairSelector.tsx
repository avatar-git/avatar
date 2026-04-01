'use client';

/**
 * Facial Hair Selector — Browse and apply facial hair styles to the avatar.
 *
 * Renders facial hair as procedural alpha-masked UV overlays on the face mesh.
 * Each preset defines per-region coverage masks (chin, cheeks, upper lip, etc.)
 * along with density and length parameters.
 *
 * Ported from packages/editor-web/src/panels/FacialHairSelector.tsx
 */

import { useState, useCallback } from 'react';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

export interface FacialHairCoverage {
  chin: number;
  cheeks: number;
  upperLip: number;
  jawline: number;
  sideburns: number;
  neckline: number;
  soulPatch: number;
}

export interface FacialHairPreset {
  id: string;
  name: string;
  category: 'clean-shaven' | 'stubble' | 'mustache' | 'goatee' | 'full-beard' | 'sideburns';
  density: number;
  length: number;
  coverage: FacialHairCoverage;
  defaultColor: string;
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

export const FACIAL_HAIR_PRESETS: FacialHairPreset[] = [
  {
    id: 'clean_shaven', name: 'Clean Shaven', category: 'clean-shaven',
    density: 0, length: 0,
    coverage: { chin: 0, cheeks: 0, upperLip: 0, jawline: 0, sideburns: 0, neckline: 0, soulPatch: 0 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'five_oclock_shadow', name: "5 O'Clock Shadow", category: 'stubble',
    density: 0.35, length: 0.08,
    coverage: { chin: 0.7, cheeks: 0.5, upperLip: 0.6, jawline: 0.65, sideburns: 0.4, neckline: 0.3, soulPatch: 0.5 },
    defaultColor: '#2b1d12',
  },
  {
    id: 'designer_stubble', name: 'Designer Stubble', category: 'stubble',
    density: 0.55, length: 0.15,
    coverage: { chin: 0.85, cheeks: 0.6, upperLip: 0.75, jawline: 0.8, sideburns: 0.5, neckline: 0.15, soulPatch: 0.7 },
    defaultColor: '#2b1d12',
  },
  {
    id: 'mustache', name: 'Mustache', category: 'mustache',
    density: 0.8, length: 0.45,
    coverage: { chin: 0, cheeks: 0, upperLip: 0.95, jawline: 0, sideburns: 0, neckline: 0, soulPatch: 0 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'goatee', name: 'Goatee', category: 'goatee',
    density: 0.75, length: 0.4,
    coverage: { chin: 0.9, cheeks: 0, upperLip: 0.85, jawline: 0, sideburns: 0, neckline: 0.1, soulPatch: 0.9 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'van_dyke', name: 'Van Dyke', category: 'goatee',
    density: 0.8, length: 0.5,
    coverage: { chin: 0.9, cheeks: 0, upperLip: 0.9, jawline: 0.15, sideburns: 0, neckline: 0.05, soulPatch: 0.85 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'short_full_beard', name: 'Short Full Beard', category: 'full-beard',
    density: 0.7, length: 0.3,
    coverage: { chin: 0.9, cheeks: 0.75, upperLip: 0.85, jawline: 0.9, sideburns: 0.7, neckline: 0.5, soulPatch: 0.8 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'full_beard', name: 'Full Beard', category: 'full-beard',
    density: 0.85, length: 0.7,
    coverage: { chin: 0.95, cheeks: 0.85, upperLip: 0.9, jawline: 0.95, sideburns: 0.8, neckline: 0.7, soulPatch: 0.9 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'mutton_chops', name: 'Mutton Chops', category: 'sideburns',
    density: 0.8, length: 0.55,
    coverage: { chin: 0.05, cheeks: 0.7, upperLip: 0, jawline: 0.85, sideburns: 0.95, neckline: 0.3, soulPatch: 0 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'circle_beard', name: 'Circle Beard', category: 'goatee',
    density: 0.75, length: 0.35,
    coverage: { chin: 0.85, cheeks: 0, upperLip: 0.9, jawline: 0.1, sideburns: 0, neckline: 0.1, soulPatch: 0.9 },
    defaultColor: '#3d2b1f',
  },
];

// ---------------------------------------------------------------------------
// Standalone wrapper (manages its own state for EditorLayout integration)
// ---------------------------------------------------------------------------

export default function FacialHairSelectorPanel() {
  const [currentPresetId, setCurrentPresetId] = useState<string | null>('clean_shaven');
  const [color, setColor] = useState('#3d2b1f');
  const [densityOverride, setDensityOverride] = useState<number | null>(null);
  const [lengthOverride, setLengthOverride] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>('all');

  const activePreset = FACIAL_HAIR_PRESETS.find((p) => p.id === currentPresetId) ?? null;
  const effectiveDensity = densityOverride ?? activePreset?.density ?? 0;
  const effectiveLength = lengthOverride ?? activePreset?.length ?? 0;

  const filteredPresets =
    filter === 'all'
      ? FACIAL_HAIR_PRESETS
      : FACIAL_HAIR_PRESETS.filter((p) => p.category === filter);

  const handleSelect = useCallback((preset: FacialHairPreset) => {
    setDensityOverride(null);
    setLengthOverride(null);
    setColor(preset.defaultColor);
    setCurrentPresetId(preset.id);
  }, []);

  const categories = ['all', 'clean-shaven', 'stubble', 'mustache', 'goatee', 'full-beard', 'sideburns'];

  return (
    <div className="space-y-4">
      <h3 className="font-[Manrope] text-[10px] font-bold uppercase tracking-widest text-[#A89DB4]">
        Facial Hair
      </h3>

      {/* Category filter */}
      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`px-2.5 py-1 rounded-full text-[10px] border transition-colors ${
              filter === cat
                ? 'bg-violet-600 text-white border-violet-600'
                : 'border-slate-700 text-slate-500 hover:text-slate-300 hover:border-slate-500'
            }`}
          >
            {cat === 'all' ? 'All' : cat.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')}
          </button>
        ))}
      </div>

      {/* Preset grid */}
      <div className="grid grid-cols-3 gap-2">
        {filteredPresets.map((preset) => (
          <button
            key={preset.id}
            onClick={() => handleSelect(preset)}
            className={`p-1.5 rounded-lg border-2 text-center transition-colors ${
              preset.id === currentPresetId
                ? 'border-violet-500 bg-violet-500/10'
                : 'border-transparent bg-slate-800/60 hover:bg-slate-800'
            }`}
          >
            <div className="w-full aspect-square rounded bg-slate-900/60 flex items-center justify-center mb-1">
              <PresetIcon preset={preset} />
            </div>
            <span className="text-[10px] text-slate-400 block truncate">{preset.name}</span>
          </button>
        ))}
      </div>

      {/* Controls */}
      {activePreset && activePreset.id !== 'clean_shaven' && (
        <div className="space-y-3 pt-2 border-t border-slate-800">
          {/* Color */}
          <div className="flex items-center gap-3">
            <label className="text-[10px] text-slate-500 w-12 shrink-0">Color</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-7 h-7 border-none rounded cursor-pointer"
            />
            <span className="text-[10px] text-slate-600 font-mono">{color}</span>
          </div>

          {/* Density */}
          <div className="flex items-center gap-3">
            <label className="text-[10px] text-slate-500 w-12 shrink-0">Density</label>
            <input
              type="range" min={0} max={1} step={0.01}
              value={effectiveDensity}
              onChange={(e) => setDensityOverride(parseFloat(e.target.value))}
              className="flex-1 accent-violet-500"
            />
            <span className="text-[10px] text-slate-600 w-8 text-right">{Math.round(effectiveDensity * 100)}%</span>
          </div>

          {/* Length */}
          <div className="flex items-center gap-3">
            <label className="text-[10px] text-slate-500 w-12 shrink-0">Length</label>
            <input
              type="range" min={0} max={1} step={0.01}
              value={effectiveLength}
              onChange={(e) => setLengthOverride(parseFloat(e.target.value))}
              className="flex-1 accent-violet-500"
            />
            <span className="text-[10px] text-slate-600 w-8 text-right">{Math.round(effectiveLength * 100)}%</span>
          </div>

          {/* Coverage bars */}
          <div className="pt-1">
            <span className="text-[9px] font-bold text-slate-600 uppercase tracking-wider block mb-2">Coverage</span>
            <CoverageBars coverage={activePreset.coverage} />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function PresetIcon({ preset }: { preset: FacialHairPreset }) {
  const c = preset.coverage;

  if (preset.id === 'clean_shaven') {
    return (
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="20" cy="18" rx="14" ry="16" stroke="#555" strokeWidth="1.5" fill="none" />
        <circle cx="14" cy="14" r="1.5" fill="#555" />
        <circle cx="26" cy="14" r="1.5" fill="#555" />
        <path d="M15 24 Q20 28 25 24" stroke="#555" strokeWidth="1" fill="none" />
      </svg>
    );
  }

  const hairColor = '#6b5340';
  const baseOpacity = preset.density;

  return (
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="20" cy="18" rx="14" ry="16" stroke="#555" strokeWidth="1" fill="none" />
      {c.sideburns > 0 && (
        <>
          <rect x="5" y="12" width="4" height="10" rx="1" fill={hairColor} opacity={c.sideburns * baseOpacity} />
          <rect x="31" y="12" width="4" height="10" rx="1" fill={hairColor} opacity={c.sideburns * baseOpacity} />
        </>
      )}
      {c.cheeks > 0 && (
        <>
          <ellipse cx="10" cy="24" rx="4" ry="5" fill={hairColor} opacity={c.cheeks * baseOpacity * 0.7} />
          <ellipse cx="30" cy="24" rx="4" ry="5" fill={hairColor} opacity={c.cheeks * baseOpacity * 0.7} />
        </>
      )}
      {c.jawline > 0 && (
        <path d="M8 26 Q20 36 32 26" stroke={hairColor} strokeWidth="3" fill="none" opacity={c.jawline * baseOpacity} />
      )}
      {c.chin > 0 && (
        <ellipse cx="20" cy="31" rx="6" ry="4" fill={hairColor} opacity={c.chin * baseOpacity} />
      )}
      {c.upperLip > 0 && (
        <ellipse cx="20" cy="23" rx="6" ry="2" fill={hairColor} opacity={c.upperLip * baseOpacity} />
      )}
      {c.soulPatch > 0 && (
        <ellipse cx="20" cy="27" rx="1.5" ry="2" fill={hairColor} opacity={c.soulPatch * baseOpacity} />
      )}
      {c.neckline > 0 && (
        <rect x="12" y="33" width="16" height="4" rx="2" fill={hairColor} opacity={c.neckline * baseOpacity * 0.5} />
      )}
      <circle cx="14" cy="14" r="1.5" fill="#555" />
      <circle cx="26" cy="14" r="1.5" fill="#555" />
    </svg>
  );
}

function CoverageBars({ coverage }: { coverage: FacialHairCoverage }) {
  const regions = [
    { label: 'Chin', value: coverage.chin },
    { label: 'Cheeks', value: coverage.cheeks },
    { label: 'Lip', value: coverage.upperLip },
    { label: 'Jaw', value: coverage.jawline },
    { label: 'Sides', value: coverage.sideburns },
    { label: 'Neck', value: coverage.neckline },
    { label: 'Patch', value: coverage.soulPatch },
  ];

  return (
    <div className="flex flex-col gap-1">
      {regions
        .filter((r) => r.value > 0)
        .map((r) => (
          <div key={r.label} className="flex items-center gap-2">
            <span className="text-[9px] text-slate-600 w-8 shrink-0">{r.label}</span>
            <div className="flex-1 h-1 bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-violet-500 rounded"
                style={{ width: `${Math.round(r.value * 100)}%` }}
              />
            </div>
          </div>
        ))}
    </div>
  );
}

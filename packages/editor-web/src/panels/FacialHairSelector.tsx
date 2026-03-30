/**
 * Facial Hair Selector — Browse and apply facial hair styles to the avatar.
 *
 * Renders facial hair as procedural alpha-masked UV overlays on the face mesh,
 * leveraging the same non-destructive compositing pipeline used by TextureLayers.
 *
 * Each preset defines per-region coverage masks (chin, cheeks, upper lip, etc.)
 * along with density and length parameters that control the procedural texture
 * generator in @morphaze/render.
 */

import { useState, useCallback } from 'react';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

export interface FacialHairCoverage {
  /** Chin area coverage 0-1 */
  chin: number;
  /** Cheek area coverage 0-1 */
  cheeks: number;
  /** Upper lip / mustache area coverage 0-1 */
  upperLip: number;
  /** Jawline coverage 0-1 */
  jawline: number;
  /** Sideburn area coverage 0-1 */
  sideburns: number;
  /** Neckline coverage 0-1 */
  neckline: number;
  /** Soul patch (small area below lower lip) coverage 0-1 */
  soulPatch: number;
}

export interface FacialHairPreset {
  id: string;
  name: string;
  category: 'clean-shaven' | 'stubble' | 'mustache' | 'goatee' | 'full-beard' | 'sideburns';
  /** Procedural parameters for generating facial hair texture */
  density: number;      // 0-1 hair density
  length: number;       // 0-1 hair length
  coverage: FacialHairCoverage;
  /** Default color (user can override) */
  defaultColor: string;
}

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

/** SVG icon silhouettes keyed by category for the preset grid. */
const CATEGORY_ICONS: Record<FacialHairPreset['category'], string> = {
  'clean-shaven': '\u{1F9D1}',  // neutral face
  'stubble':      '\u{1F9D4}',  // person with beard (light)
  'mustache':     '\u{1F93C}',  // stylised
  'goatee':       '\u{1F9D4}',
  'full-beard':   '\u{1F9D4}',
  'sideburns':    '\u{1F9D4}',
};

export const FACIAL_HAIR_PRESETS: FacialHairPreset[] = [
  {
    id: 'clean_shaven',
    name: 'Clean Shaven',
    category: 'clean-shaven',
    density: 0,
    length: 0,
    coverage: { chin: 0, cheeks: 0, upperLip: 0, jawline: 0, sideburns: 0, neckline: 0, soulPatch: 0 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'five_oclock_shadow',
    name: "5 O'Clock Shadow",
    category: 'stubble',
    density: 0.35,
    length: 0.08,
    coverage: { chin: 0.7, cheeks: 0.5, upperLip: 0.6, jawline: 0.65, sideburns: 0.4, neckline: 0.3, soulPatch: 0.5 },
    defaultColor: '#2b1d12',
  },
  {
    id: 'designer_stubble',
    name: 'Designer Stubble',
    category: 'stubble',
    density: 0.55,
    length: 0.15,
    coverage: { chin: 0.85, cheeks: 0.6, upperLip: 0.75, jawline: 0.8, sideburns: 0.5, neckline: 0.15, soulPatch: 0.7 },
    defaultColor: '#2b1d12',
  },
  {
    id: 'mustache',
    name: 'Mustache',
    category: 'mustache',
    density: 0.8,
    length: 0.45,
    coverage: { chin: 0, cheeks: 0, upperLip: 0.95, jawline: 0, sideburns: 0, neckline: 0, soulPatch: 0 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'goatee',
    name: 'Goatee',
    category: 'goatee',
    density: 0.75,
    length: 0.4,
    coverage: { chin: 0.9, cheeks: 0, upperLip: 0.85, jawline: 0, sideburns: 0, neckline: 0.1, soulPatch: 0.9 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'van_dyke',
    name: 'Van Dyke',
    category: 'goatee',
    density: 0.8,
    length: 0.5,
    coverage: { chin: 0.9, cheeks: 0, upperLip: 0.9, jawline: 0.15, sideburns: 0, neckline: 0.05, soulPatch: 0.85 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'short_full_beard',
    name: 'Short Full Beard',
    category: 'full-beard',
    density: 0.7,
    length: 0.3,
    coverage: { chin: 0.9, cheeks: 0.75, upperLip: 0.85, jawline: 0.9, sideburns: 0.7, neckline: 0.5, soulPatch: 0.8 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'full_beard',
    name: 'Full Beard',
    category: 'full-beard',
    density: 0.85,
    length: 0.7,
    coverage: { chin: 0.95, cheeks: 0.85, upperLip: 0.9, jawline: 0.95, sideburns: 0.8, neckline: 0.7, soulPatch: 0.9 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'mutton_chops',
    name: 'Mutton Chops',
    category: 'sideburns',
    density: 0.8,
    length: 0.55,
    coverage: { chin: 0.05, cheeks: 0.7, upperLip: 0, jawline: 0.85, sideburns: 0.95, neckline: 0.3, soulPatch: 0 },
    defaultColor: '#3d2b1f',
  },
  {
    id: 'circle_beard',
    name: 'Circle Beard',
    category: 'goatee',
    density: 0.75,
    length: 0.35,
    coverage: { chin: 0.85, cheeks: 0, upperLip: 0.9, jawline: 0.1, sideburns: 0, neckline: 0.1, soulPatch: 0.9 },
    defaultColor: '#3d2b1f',
  },
];

// ---------------------------------------------------------------------------
// Component Props
// ---------------------------------------------------------------------------

interface FacialHairSelectorProps {
  /** Currently selected preset ID (null = clean shaven) */
  currentPresetId: string | null;
  /** Called when user selects a preset */
  onSelectPreset: (preset: FacialHairPreset) => void;
  /** Called when user changes the beard color */
  onColorChange?: (color: string) => void;
  /** Called when user adjusts density override */
  onDensityChange?: (density: number) => void;
  /** Called when user adjusts length override */
  onLengthChange?: (length: number) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FacialHairSelector({
  currentPresetId,
  onSelectPreset,
  onColorChange,
  onDensityChange,
  onLengthChange,
}: FacialHairSelectorProps) {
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

  const handleSelect = useCallback(
    (preset: FacialHairPreset) => {
      // Reset overrides when picking a new preset
      setDensityOverride(null);
      setLengthOverride(null);
      setColor(preset.defaultColor);
      onColorChange?.(preset.defaultColor);
      onSelectPreset(preset);
    },
    [onSelectPreset, onColorChange],
  );

  const handleColorChange = useCallback(
    (c: string) => {
      setColor(c);
      onColorChange?.(c);
    },
    [onColorChange],
  );

  const handleDensityChange = useCallback(
    (d: number) => {
      setDensityOverride(d);
      onDensityChange?.(d);
    },
    [onDensityChange],
  );

  const handleLengthChange = useCallback(
    (l: number) => {
      setLengthOverride(l);
      onLengthChange?.(l);
    },
    [onLengthChange],
  );

  // ── Render ──

  const categories = ['all', 'clean-shaven', 'stubble', 'mustache', 'goatee', 'full-beard', 'sideburns'];

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Facial Hair</h3>

      {/* Category filter */}
      <div style={styles.filters}>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            style={{ ...styles.filterBtn, ...(filter === cat ? styles.filterActive : {}) }}
          >
            {cat === 'all' ? 'All' : cat.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')}
          </button>
        ))}
      </div>

      {/* Preset grid */}
      <div style={styles.grid}>
        {filteredPresets.map((preset) => (
          <button
            key={preset.id}
            onClick={() => handleSelect(preset)}
            style={{
              ...styles.card,
              ...(preset.id === currentPresetId ? styles.cardActive : {}),
            }}
          >
            <div style={styles.thumbnail}>
              <PresetIcon preset={preset} />
            </div>
            <span style={styles.cardLabel}>{preset.name}</span>
          </button>
        ))}
      </div>

      {/* Controls — only show when a non-clean preset is selected */}
      {activePreset && activePreset.id !== 'clean_shaven' && (
        <div style={styles.controls}>
          {/* Color */}
          <div style={styles.controlRow}>
            <label style={styles.controlLabel}>Color</label>
            <input
              type="color"
              value={color}
              onChange={(e) => handleColorChange(e.target.value)}
              style={styles.colorInput}
            />
            <span style={styles.colorHex}>{color}</span>
          </div>

          {/* Density */}
          <div style={styles.controlRow}>
            <label style={styles.controlLabel}>Density</label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={effectiveDensity}
              onChange={(e) => handleDensityChange(parseFloat(e.target.value))}
              style={styles.slider}
            />
            <span style={styles.controlValue}>{Math.round(effectiveDensity * 100)}%</span>
          </div>

          {/* Length */}
          <div style={styles.controlRow}>
            <label style={styles.controlLabel}>Length</label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={effectiveLength}
              onChange={(e) => handleLengthChange(parseFloat(e.target.value))}
              style={styles.slider}
            />
            <span style={styles.controlValue}>{Math.round(effectiveLength * 100)}%</span>
          </div>

          {/* Coverage summary */}
          <div style={styles.coverageSummary}>
            <span style={styles.coverageTitle}>Coverage</span>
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

/**
 * Render a small SVG silhouette that visualises the preset's coverage regions.
 * The SVG draws an abstract lower-face outline with filled regions proportional
 * to the preset's coverage values.
 */
function PresetIcon({ preset }: { preset: FacialHairPreset }) {
  const c = preset.coverage;

  if (preset.id === 'clean_shaven') {
    return (
      <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="20" cy="18" rx="14" ry="16" stroke="#555" strokeWidth="1.5" fill="none" />
        {/* Eyes */}
        <circle cx="14" cy="14" r="1.5" fill="#555" />
        <circle cx="26" cy="14" r="1.5" fill="#555" />
        {/* Mouth */}
        <path d="M15 24 Q20 28 25 24" stroke="#555" strokeWidth="1" fill="none" />
      </svg>
    );
  }

  // Build filled regions based on coverage
  const hairColor = '#6b5340';
  const baseOpacity = preset.density;

  return (
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Face outline */}
      <ellipse cx="20" cy="18" rx="14" ry="16" stroke="#555" strokeWidth="1" fill="none" />

      {/* Sideburns */}
      {c.sideburns > 0 && (
        <>
          <rect x="5" y="12" width="4" height="10" rx="1" fill={hairColor} opacity={c.sideburns * baseOpacity} />
          <rect x="31" y="12" width="4" height="10" rx="1" fill={hairColor} opacity={c.sideburns * baseOpacity} />
        </>
      )}

      {/* Cheeks */}
      {c.cheeks > 0 && (
        <>
          <ellipse cx="10" cy="24" rx="4" ry="5" fill={hairColor} opacity={c.cheeks * baseOpacity * 0.7} />
          <ellipse cx="30" cy="24" rx="4" ry="5" fill={hairColor} opacity={c.cheeks * baseOpacity * 0.7} />
        </>
      )}

      {/* Jawline */}
      {c.jawline > 0 && (
        <path
          d="M8 26 Q20 36 32 26"
          stroke={hairColor}
          strokeWidth="3"
          fill="none"
          opacity={c.jawline * baseOpacity}
        />
      )}

      {/* Chin */}
      {c.chin > 0 && (
        <ellipse cx="20" cy="31" rx="6" ry="4" fill={hairColor} opacity={c.chin * baseOpacity} />
      )}

      {/* Upper lip / mustache */}
      {c.upperLip > 0 && (
        <ellipse cx="20" cy="23" rx="6" ry="2" fill={hairColor} opacity={c.upperLip * baseOpacity} />
      )}

      {/* Soul patch */}
      {c.soulPatch > 0 && (
        <ellipse cx="20" cy="27" rx="1.5" ry="2" fill={hairColor} opacity={c.soulPatch * baseOpacity} />
      )}

      {/* Neckline */}
      {c.neckline > 0 && (
        <rect x="12" y="33" width="16" height="4" rx="2" fill={hairColor} opacity={c.neckline * baseOpacity * 0.5} />
      )}

      {/* Eyes (always visible) */}
      <circle cx="14" cy="14" r="1.5" fill="#555" />
      <circle cx="26" cy="14" r="1.5" fill="#555" />
    </svg>
  );
}

/**
 * Tiny horizontal bars visualising per-region coverage values.
 */
function CoverageBars({ coverage }: { coverage: FacialHairCoverage }) {
  const regions: { label: string; value: number }[] = [
    { label: 'Chin', value: coverage.chin },
    { label: 'Cheeks', value: coverage.cheeks },
    { label: 'Lip', value: coverage.upperLip },
    { label: 'Jaw', value: coverage.jawline },
    { label: 'Sides', value: coverage.sideburns },
    { label: 'Neck', value: coverage.neckline },
    { label: 'Patch', value: coverage.soulPatch },
  ];

  return (
    <div style={styles.coverageBars}>
      {regions
        .filter((r) => r.value > 0)
        .map((r) => (
          <div key={r.label} style={styles.coverageBarRow}>
            <span style={styles.coverageBarLabel}>{r.label}</span>
            <div style={styles.coverageBarTrack}>
              <div
                style={{
                  ...styles.coverageBarFill,
                  width: `${Math.round(r.value * 100)}%`,
                }}
              />
            </div>
          </div>
        ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12, overflowY: 'auto' },
  title: {
    fontSize: 13,
    fontWeight: 600,
    color: '#999',
    textTransform: 'uppercase' as const,
    letterSpacing: 1,
    marginBottom: 8,
  },
  filters: { display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 12 },
  filterBtn: {
    padding: '4px 8px',
    borderRadius: 12,
    border: '1px solid #333',
    background: 'transparent',
    color: '#888',
    cursor: 'pointer',
    fontSize: 10,
  },
  filterActive: { background: '#7c3aed', color: '#fff', borderColor: '#7c3aed' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  card: {
    padding: 6,
    borderRadius: 8,
    border: '2px solid transparent',
    background: '#222',
    cursor: 'pointer',
    textAlign: 'center' as const,
  },
  cardActive: { borderColor: '#7c3aed' },
  thumbnail: {
    width: '100%',
    aspectRatio: '1',
    borderRadius: 6,
    overflow: 'hidden',
    background: '#333',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: { fontSize: 10, color: '#aaa', marginTop: 4, display: 'block' },
  controls: {
    marginTop: 16,
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  controlRow: { display: 'flex', alignItems: 'center', gap: 8 },
  controlLabel: { fontSize: 11, color: '#ccc', width: 50, flexShrink: 0 },
  slider: { flex: 1, accentColor: '#7c3aed' },
  controlValue: { fontSize: 10, color: '#666', width: 34, textAlign: 'right' as const },
  colorInput: { width: 28, height: 28, border: 'none', borderRadius: 4, cursor: 'pointer' },
  colorHex: { fontSize: 11, color: '#666' },
  coverageSummary: { marginTop: 4 },
  coverageTitle: {
    fontSize: 10,
    fontWeight: 600,
    color: '#888',
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
    marginBottom: 4,
    display: 'block',
  },
  coverageBars: { display: 'flex', flexDirection: 'column', gap: 3 },
  coverageBarRow: { display: 'flex', alignItems: 'center', gap: 6 },
  coverageBarLabel: { fontSize: 9, color: '#666', width: 32, flexShrink: 0 },
  coverageBarTrack: {
    flex: 1,
    height: 4,
    background: '#222',
    borderRadius: 2,
    overflow: 'hidden',
  },
  coverageBarFill: {
    height: '100%',
    background: '#7c3aed',
    borderRadius: 2,
  },
};

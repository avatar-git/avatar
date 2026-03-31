/**
 * Hair Selector — Browse and select procedural hair styles.
 *
 * Displays a grid of hair style cards. Clicking one applies it to the avatar
 * by generating procedural ribbon-card geometry from spline definitions.
 *
 * No external GLB assets are required — all hairstyles are generated at
 * runtime using the hair-generator module from @morphaze/render.
 *
 * Supports: procedural hair styles, hair color picker, category filtering.
 */

import { useState, useCallback, useMemo } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface HairSelectorProps {
  /** Currently selected hairstyle ID (null = none) */
  currentHairId: string | null;
  /** Optional additional hair assets from external sources (asset manager uploads) */
  availableHairs?: HairPreset[];
  /**
   * Called when a hairstyle is selected or deselected.
   * Passes the style definition ID that the parent component uses to call
   * generateHairGeometry() from @morphaze/render.
   */
  onSelectHair: (hairId: string | null) => void;
  /** Called when the user changes the hair color via the color picker */
  onColorChange?: (color: string) => void;
}

/** Hair preset descriptor for the UI grid. */
export interface HairPreset {
  /** Unique identifier matching a HairStyleDefinition.id in the registry */
  id: string;
  /** Display name */
  name: string;
  /** Optional thumbnail URL (falls back to initial letter placeholder) */
  thumbnailUrl?: string;
  /** Category for filtering */
  category: 'short' | 'medium' | 'long' | 'bald';
  /** Searchable tags */
  tags: string[];
}

// ---------------------------------------------------------------------------
// Built-in Presets (matching hair-generator.ts registry IDs)
// ---------------------------------------------------------------------------

/**
 * Default hair presets corresponding to the 12 built-in procedural styles.
 * Each entry references a HairStyleDefinition by its ID. The parent component
 * uses this ID to look up the full definition and call generateHairGeometry().
 */
export const DEFAULT_HAIR_PRESETS: HairPreset[] = [
  {
    id: 'bald',
    name: 'Bald',
    category: 'bald',
    tags: ['none', 'clean'],
  },
  {
    id: 'buzz_cut',
    name: 'Buzz Cut',
    category: 'short',
    tags: ['masculine', 'military', 'short'],
  },
  {
    id: 'short_crop',
    name: 'Short Crop',
    category: 'short',
    tags: ['masculine', 'classic', 'short'],
  },
  {
    id: 'undercut',
    name: 'Undercut',
    category: 'medium',
    tags: ['masculine', 'modern', 'trendy'],
  },
  {
    id: 'side_part',
    name: 'Side Part',
    category: 'medium',
    tags: ['unisex', 'classic', 'professional'],
  },
  {
    id: 'slicked_back',
    name: 'Slicked Back',
    category: 'medium',
    tags: ['masculine', 'formal', 'sleek'],
  },
  {
    id: 'pompadour',
    name: 'Pompadour',
    category: 'medium',
    tags: ['masculine', 'volume', 'retro'],
  },
  {
    id: 'bob_cut',
    name: 'Bob Cut',
    category: 'medium',
    tags: ['feminine', 'classic', 'chin-length'],
  },
  {
    id: 'curly_afro',
    name: 'Curly Afro',
    category: 'medium',
    tags: ['unisex', 'curly', 'volume', 'natural'],
  },
  {
    id: 'shoulder_length',
    name: 'Shoulder Length',
    category: 'long',
    tags: ['unisex', 'straight', 'natural'],
  },
  {
    id: 'long_straight',
    name: 'Long Straight',
    category: 'long',
    tags: ['feminine', 'straight', 'flowing'],
  },
  {
    id: 'ponytail',
    name: 'Ponytail',
    category: 'long',
    tags: ['unisex', 'tied', 'practical'],
  },
];

// ---------------------------------------------------------------------------
// Category Label Map
// ---------------------------------------------------------------------------

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All',
  bald: 'Bald',
  short: 'Short',
  medium: 'Medium',
  long: 'Long',
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function HairSelector({
  currentHairId,
  availableHairs,
  onSelectHair,
  onColorChange,
}: HairSelectorProps) {
  const [filter, setFilter] = useState<string>('all');
  const [color, setColor] = useState('#3d2b1f'); // Default brown

  // Merge external assets with built-in presets (external come first if any)
  const presets = useMemo(() => {
    if (availableHairs && availableHairs.length > 0) {
      // Deduplicate by ID, preferring external assets
      const externalIds = new Set(availableHairs.map((h) => h.id));
      const builtIns = DEFAULT_HAIR_PRESETS.filter((h) => !externalIds.has(h.id));
      return [...availableHairs, ...builtIns];
    }
    return DEFAULT_HAIR_PRESETS;
  }, [availableHairs]);

  const filtered = useMemo(
    () => (filter === 'all' ? presets : presets.filter((h) => h.category === filter)),
    [presets, filter],
  );

  const handleColorChange = useCallback(
    (c: string) => {
      setColor(c);
      onColorChange?.(c);
    },
    [onColorChange],
  );

  const handleSelect = useCallback(
    (id: string) => {
      // Toggle: clicking the already-selected style deselects it
      onSelectHair(id === currentHairId ? null : id);
    },
    [currentHairId, onSelectHair],
  );

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Hair Style</h3>

      {/* Category filter */}
      <div style={styles.filters}>
        {Object.entries(CATEGORY_LABELS).map(([cat, label]) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            style={{ ...styles.filterBtn, ...(filter === cat ? styles.filterActive : {}) }}
            aria-pressed={filter === cat ? 'true' : 'false'}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Hair grid */}
      <div style={styles.grid}>
        {filtered.map((preset) => (
          <button
            key={preset.id}
            onClick={() => handleSelect(preset.id)}
            style={{
              ...styles.card,
              ...(preset.id === currentHairId ? styles.cardActive : {}),
            }}
            aria-label={`Select ${preset.name} hairstyle`}
            aria-pressed={preset.id === currentHairId ? 'true' : 'false'}
          >
            <div style={styles.thumbnail}>
              {preset.thumbnailUrl ? (
                <img src={preset.thumbnailUrl} alt={preset.name} style={styles.img} />
              ) : (
                <div style={styles.placeholder}>
                  {preset.category === 'bald' ? '—' : preset.name[0]}
                </div>
              )}
            </div>
            <span style={styles.cardLabel}>{preset.name}</span>
          </button>
        ))}
      </div>

      {/* Hair color picker */}
      <div style={styles.colorRow}>
        <label htmlFor="hair-color-picker" style={styles.colorLabel}>
          Color
        </label>
        <input
          id="hair-color-picker"
          type="color"
          value={color}
          onChange={(e) => handleColorChange(e.target.value)}
          style={styles.colorPicker}
        />
        <span style={styles.colorHex}>{color}</span>
      </div>

      {/* Info text */}
      <p style={styles.info}>
        {currentHairId
          ? `Selected: ${presets.find((p) => p.id === currentHairId)?.name ?? currentHairId}`
          : 'No hairstyle selected'}
      </p>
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
  filters: { display: 'flex', gap: 4, marginBottom: 12, flexWrap: 'wrap' },
  filterBtn: {
    padding: '4px 10px',
    borderRadius: 12,
    border: '1px solid #333',
    background: 'transparent',
    color: '#888',
    cursor: 'pointer',
    fontSize: 11,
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
  img: { width: '100%', height: '100%', objectFit: 'cover' as const },
  placeholder: { fontSize: 20, color: '#555' },
  cardLabel: { fontSize: 10, color: '#aaa', marginTop: 4, display: 'block' },
  colorRow: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 },
  colorLabel: { fontSize: 12, color: '#ccc' },
  colorPicker: { width: 32, height: 32, border: 'none', borderRadius: 4, cursor: 'pointer' },
  colorHex: { fontSize: 11, color: '#666' },
  info: { fontSize: 11, color: '#555', marginTop: 8 },
};

// Aliases for callers using the old names
export type HairAsset = HairPreset;
export const DEFAULT_HAIRS = DEFAULT_HAIR_PRESETS;

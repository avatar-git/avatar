/**
 * Hair Selector — Browse and select hair styles from the asset library.
 *
 * Displays a grid of hair thumbnails. Clicking one applies it to the avatar.
 * Supports: hair groom (cards), hair color picker, hair length slider.
 */

import { useState, useCallback } from 'react';

interface HairSelectorProps {
  currentHairId: string | null;
  availableHairs: HairAsset[];
  onSelectHair: (hairId: string | null) => void;
  onColorChange?: (color: string) => void;
}

export interface HairAsset {
  id: string;
  name: string;
  thumbnailUrl: string;
  glbUrl: string;
  category: 'short' | 'medium' | 'long' | 'bald';
  tags: string[];
}

// Built-in hair presets (expanded by asset manager uploads)
export const DEFAULT_HAIRS: HairAsset[] = [
  { id: 'bald', name: 'Bald', thumbnailUrl: '', glbUrl: '', category: 'bald', tags: [] },
  { id: 'short_01', name: 'Short Crop', thumbnailUrl: '', glbUrl: '', category: 'short', tags: ['masculine'] },
  { id: 'short_02', name: 'Buzz Cut', thumbnailUrl: '', glbUrl: '', category: 'short', tags: ['masculine'] },
  { id: 'medium_01', name: 'Bob', thumbnailUrl: '', glbUrl: '', category: 'medium', tags: ['feminine'] },
  { id: 'medium_02', name: 'Wavy', thumbnailUrl: '', glbUrl: '', category: 'medium', tags: ['unisex'] },
  { id: 'long_01', name: 'Straight Long', thumbnailUrl: '', glbUrl: '', category: 'long', tags: ['feminine'] },
  { id: 'long_02', name: 'Curly Long', thumbnailUrl: '', glbUrl: '', category: 'long', tags: ['unisex'] },
];

export function HairSelector({ currentHairId, availableHairs, onSelectHair, onColorChange }: HairSelectorProps) {
  const [filter, setFilter] = useState<string>('all');
  const [color, setColor] = useState('#3d2b1f'); // Default brown

  const hairs = availableHairs.length > 0 ? availableHairs : DEFAULT_HAIRS;
  const filtered = filter === 'all' ? hairs : hairs.filter((h) => h.category === filter);

  const handleColorChange = useCallback((c: string) => {
    setColor(c);
    onColorChange?.(c);
  }, [onColorChange]);

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Hair Style</h3>

      {/* Category filter */}
      <div style={styles.filters}>
        {['all', 'bald', 'short', 'medium', 'long'].map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            style={{ ...styles.filterBtn, ...(filter === cat ? styles.filterActive : {}) }}
          >
            {cat.charAt(0).toUpperCase() + cat.slice(1)}
          </button>
        ))}
      </div>

      {/* Hair grid */}
      <div style={styles.grid}>
        {filtered.map((hair) => (
          <button
            key={hair.id}
            onClick={() => onSelectHair(hair.id === currentHairId ? null : hair.id)}
            style={{
              ...styles.card,
              ...(hair.id === currentHairId ? styles.cardActive : {}),
            }}
          >
            <div style={styles.thumbnail}>
              {hair.thumbnailUrl ? (
                <img src={hair.thumbnailUrl} alt={hair.name} style={styles.img} />
              ) : (
                <div style={styles.placeholder}>{hair.name[0]}</div>
              )}
            </div>
            <span style={styles.cardLabel}>{hair.name}</span>
          </button>
        ))}
      </div>

      {/* Hair color */}
      <div style={styles.colorRow}>
        <label style={styles.colorLabel}>Color</label>
        <input
          type="color"
          value={color}
          onChange={(e) => handleColorChange(e.target.value)}
          style={styles.colorPicker}
        />
        <span style={styles.colorHex}>{color}</span>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12, overflowY: 'auto' },
  title: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  filters: { display: 'flex', gap: 4, marginBottom: 12 },
  filterBtn: { padding: '4px 10px', borderRadius: 12, border: '1px solid #333', background: 'transparent', color: '#888', cursor: 'pointer', fontSize: 11 },
  filterActive: { background: '#7c3aed', color: '#fff', borderColor: '#7c3aed' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  card: { padding: 6, borderRadius: 8, border: '2px solid transparent', background: '#222', cursor: 'pointer', textAlign: 'center' as const },
  cardActive: { borderColor: '#7c3aed' },
  thumbnail: { width: '100%', aspectRatio: '1', borderRadius: 6, overflow: 'hidden', background: '#333', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  img: { width: '100%', height: '100%', objectFit: 'cover' },
  placeholder: { fontSize: 20, color: '#555' },
  cardLabel: { fontSize: 10, color: '#aaa', marginTop: 4, display: 'block' },
  colorRow: { display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 },
  colorLabel: { fontSize: 12, color: '#ccc' },
  colorPicker: { width: 32, height: 32, border: 'none', borderRadius: 4, cursor: 'pointer' },
  colorHex: { fontSize: 11, color: '#666' },
};

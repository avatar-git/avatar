/**
 * Clothing Selector — Browse and equip garments from the asset library.
 *
 * Supports: tops, bottoms, full outfits, shoes, accessories.
 * Each garment auto-fits to the current body shape via SMPL-X retargeting.
 */

import { useState } from 'react';

interface ClothingSelectorProps {
  equippedItems: Record<string, string>; // slot → assetId
  availableClothing: ClothingAsset[];
  onEquip: (slot: string, assetId: string | null) => void;
}

export interface ClothingAsset {
  id: string;
  name: string;
  slot: 'top' | 'bottom' | 'fullbody' | 'shoes' | 'accessory';
  thumbnailUrl: string;
  glbUrl: string;
  tags: string[];
}

const SLOTS = ['top', 'bottom', 'fullbody', 'shoes', 'accessory'] as const;

export function ClothingSelector({ equippedItems, availableClothing, onEquip }: ClothingSelectorProps) {
  const [activeSlot, setActiveSlot] = useState<string>('top');
  const filtered = availableClothing.filter((c) => c.slot === activeSlot);

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Clothing</h3>

      {/* Slot tabs */}
      <div style={styles.tabs}>
        {SLOTS.map((slot) => (
          <button
            key={slot}
            onClick={() => setActiveSlot(slot)}
            style={{ ...styles.tab, ...(activeSlot === slot ? styles.tabActive : {}) }}
          >
            {slot.charAt(0).toUpperCase() + slot.slice(1)}
            {equippedItems[slot] && <span style={styles.dot} />}
          </button>
        ))}
      </div>

      {/* Item grid */}
      <div style={styles.grid}>
        {/* "None" option to unequip */}
        <button
          onClick={() => onEquip(activeSlot, null)}
          style={{
            ...styles.card,
            ...(!equippedItems[activeSlot] ? styles.cardActive : {}),
          }}
        >
          <div style={styles.thumbnail}>
            <span style={{ fontSize: 20, color: '#555' }}>✕</span>
          </div>
          <span style={styles.cardLabel}>None</span>
        </button>

        {filtered.map((item) => (
          <button
            key={item.id}
            onClick={() => onEquip(activeSlot, item.id)}
            style={{
              ...styles.card,
              ...(equippedItems[activeSlot] === item.id ? styles.cardActive : {}),
            }}
          >
            <div style={styles.thumbnail}>
              {item.thumbnailUrl ? (
                <img src={item.thumbnailUrl} alt={item.name} style={styles.img} />
              ) : (
                <div style={{ fontSize: 16, color: '#555' }}>{item.name[0]}</div>
              )}
            </div>
            <span style={styles.cardLabel}>{item.name}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 && (
        <p style={styles.empty}>No {activeSlot} items available. Upload via Asset Manager.</p>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12, overflowY: 'auto' },
  title: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  tabs: { display: 'flex', gap: 4, marginBottom: 12, flexWrap: 'wrap' },
  tab: { padding: '4px 10px', borderRadius: 12, border: '1px solid #333', background: 'transparent', color: '#888', cursor: 'pointer', fontSize: 11, position: 'relative' as const },
  tabActive: { background: '#7c3aed', color: '#fff', borderColor: '#7c3aed' },
  dot: { position: 'absolute' as const, top: -2, right: -2, width: 6, height: 6, borderRadius: '50%', background: '#22c55e' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  card: { padding: 6, borderRadius: 8, border: '2px solid transparent', background: '#222', cursor: 'pointer', textAlign: 'center' as const },
  cardActive: { borderColor: '#7c3aed' },
  thumbnail: { width: '100%', aspectRatio: '1', borderRadius: 6, overflow: 'hidden', background: '#333', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  img: { width: '100%', height: '100%', objectFit: 'cover' },
  cardLabel: { fontSize: 10, color: '#aaa', marginTop: 4, display: 'block' },
  empty: { fontSize: 12, color: '#555', textAlign: 'center' as const, padding: 24 },
};

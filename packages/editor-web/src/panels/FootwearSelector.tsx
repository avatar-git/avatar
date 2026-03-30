/**
 * Footwear Selector — Shoes, boots, sandals browser.
 *
 * Assets loaded from R2 CDN as GLB files.
 * Attached to foot bones in the avatar skeleton.
 * Supports custom upload (Pro/Enterprise tier).
 */

export interface FootwearAsset {
  id: string;
  name: string;
  thumbnail: string;
  glbUrl: string;
  category: 'sneakers' | 'formal' | 'boots' | 'sandals' | 'barefoot';
}

export const DEFAULT_FOOTWEAR: FootwearAsset[] = [
  { id: 'barefoot', name: 'Barefoot', thumbnail: '', glbUrl: '', category: 'barefoot' },
  { id: 'sneakers_white', name: 'White Sneakers', thumbnail: '', glbUrl: '', category: 'sneakers' },
  { id: 'formal_black', name: 'Black Oxfords', thumbnail: '', glbUrl: '', category: 'formal' },
  { id: 'boots_brown', name: 'Brown Boots', thumbnail: '', glbUrl: '', category: 'boots' },
  { id: 'sandals_tan', name: 'Tan Sandals', thumbnail: '', glbUrl: '', category: 'sandals' },
];

interface FootwearSelectorProps {
  currentFootwearId: string | null;
  footwear: FootwearAsset[];
  onSelectFootwear: (id: string | null) => void;
}

export function FootwearSelector({ currentFootwearId, footwear, onSelectFootwear }: FootwearSelectorProps) {
  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Footwear</h3>
      <div style={styles.grid}>
        {footwear.map((item) => (
          <button
            key={item.id}
            style={{
              ...styles.card,
              ...(currentFootwearId === item.id ? styles.cardActive : {}),
            }}
            onClick={() => onSelectFootwear(item.id === 'barefoot' ? null : item.id)}
          >
            <div style={styles.thumb}>
              {item.thumbnail ? (
                <img src={item.thumbnail} alt={item.name} style={styles.thumbImg} />
              ) : (
                <span style={styles.thumbPlaceholder}>👟</span>
              )}
            </div>
            <span style={styles.itemName}>{item.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  sectionTitle: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 },
  card: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
    padding: 8, borderRadius: 8, border: '1px solid #222', background: '#111', cursor: 'pointer',
  },
  cardActive: { borderColor: '#7c3aed', background: '#1a0f2e' },
  thumb: { width: '100%', aspectRatio: '1.5', borderRadius: 6, background: '#0a0a0a', display: 'flex', alignItems: 'center', justifyContent: 'center' },
  thumbImg: { maxWidth: '80%', maxHeight: '80%', objectFit: 'contain' as const },
  thumbPlaceholder: { fontSize: 28, opacity: 0.3 },
  itemName: { fontSize: 11, color: '#aaa' },
};

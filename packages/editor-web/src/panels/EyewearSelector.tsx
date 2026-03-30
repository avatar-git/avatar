/**
 * Eyewear Selector — Glasses, sunglasses, goggles browser.
 *
 * Assets loaded from R2 CDN as GLB files.
 * Attached to Head bone in the avatar skeleton.
 * Supports custom upload (Pro/Enterprise tier).
 */

export interface EyewearAsset {
  id: string;
  name: string;
  thumbnail: string;
  glbUrl: string;
  category: 'glasses' | 'sunglasses' | 'goggles' | 'other';
  tint?: string;     // Lens tint color for sunglasses
}

export const DEFAULT_EYEWEAR: EyewearAsset[] = [
  { id: 'none', name: 'None', thumbnail: '', glbUrl: '', category: 'other' },
  { id: 'round_glasses', name: 'Round Glasses', thumbnail: '', glbUrl: '', category: 'glasses' },
  { id: 'square_glasses', name: 'Square Frames', thumbnail: '', glbUrl: '', category: 'glasses' },
  { id: 'aviator', name: 'Aviator', thumbnail: '', glbUrl: '', category: 'sunglasses', tint: '#332211' },
  { id: 'wayfarers', name: 'Wayfarers', thumbnail: '', glbUrl: '', category: 'sunglasses', tint: '#111111' },
];

interface EyewearSelectorProps {
  currentEyewearId: string | null;
  eyewear: EyewearAsset[];
  onSelectEyewear: (id: string | null) => void;
}

export function EyewearSelector({ currentEyewearId, eyewear, onSelectEyewear }: EyewearSelectorProps) {
  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Eyewear</h3>
      <div style={styles.grid}>
        {eyewear.map((item) => (
          <button
            key={item.id}
            style={{
              ...styles.card,
              ...(currentEyewearId === item.id ? styles.cardActive : {}),
            }}
            onClick={() => onSelectEyewear(item.id === 'none' ? null : item.id)}
          >
            <div style={styles.thumb}>
              {item.thumbnail ? (
                <img src={item.thumbnail} alt={item.name} style={styles.thumbImg} />
              ) : (
                <span style={styles.thumbPlaceholder}>👓</span>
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

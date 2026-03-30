/**
 * Expression Presets — Quick-access expression buttons.
 *
 * Each preset maps to a set of FLAME expression PCA weights.
 * Clicking a preset smoothly transitions from current expression.
 * Useful for previewing avatar quality across expressions.
 */

export interface ExpressionPreset {
  id: string;
  name: string;
  emoji: string;
  /** Sparse expression params: { pcaIndex: weight } */
  weights: Record<number, number>;
}

export const DEFAULT_PRESETS: ExpressionPreset[] = [
  { id: 'neutral', name: 'Neutral', emoji: '😐', weights: {} },
  { id: 'smile', name: 'Smile', emoji: '😊', weights: { 0: 0.7, 20: 0.3 } },
  { id: 'big_smile', name: 'Big Smile', emoji: '😁', weights: { 0: 1.0, 20: 0.5, 30: 0.3 } },
  { id: 'surprise', name: 'Surprise', emoji: '😮', weights: { 10: 0.8, 20: 0.6, 30: 0.5 } },
  { id: 'sad', name: 'Sad', emoji: '😢', weights: { 5: 0.5, 15: 0.4 } },
  { id: 'angry', name: 'Angry', emoji: '😠', weights: { 15: 0.8, 25: 0.3 } },
  { id: 'wink', name: 'Wink', emoji: '😉', weights: { 0: 0.3, 21: 0.8 } },
  { id: 'pout', name: 'Pout', emoji: '😗', weights: { 35: 0.6, 40: 0.4 } },
];

interface ExpressionPresetsProps {
  activePresetId: string | null;
  presets: ExpressionPreset[];
  onSelectPreset: (preset: ExpressionPreset) => void;
}

export function ExpressionPresets({ activePresetId, presets, onSelectPreset }: ExpressionPresetsProps) {
  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Expression</h3>
      <div style={styles.grid}>
        {presets.map((preset) => (
          <button
            key={preset.id}
            style={{
              ...styles.presetBtn,
              ...(activePresetId === preset.id ? styles.presetActive : {}),
            }}
            onClick={() => onSelectPreset(preset)}
            title={preset.name}
          >
            <span style={styles.emoji}>{preset.emoji}</span>
            <span style={styles.presetName}>{preset.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  sectionTitle: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 },
  presetBtn: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
    padding: '10px 4px', borderRadius: 8, border: '1px solid #222',
    background: '#111', cursor: 'pointer', color: '#ccc',
  },
  presetActive: { borderColor: '#7c3aed', background: '#1a0f2e' },
  emoji: { fontSize: 24 },
  presetName: { fontSize: 9, color: '#888' },
};

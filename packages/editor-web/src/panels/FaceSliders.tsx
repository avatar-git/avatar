/**
 * Face Sliders — FLAME parameter fine-tuning panel.
 *
 * Exposes the first 20 FLAME shape PCA components as named sliders:
 *   - Face width, face length, jaw width, chin height, etc.
 *   - Each slider maps to a specific PCA dimension
 *   - Range: -3σ to +3σ (3 standard deviations from mean)
 *
 * Also includes expression sliders for preview:
 *   - Smile, brow raise, eye open, jaw open
 */

import { useCallback, useRef } from 'react';

function useThrottledCallback<T extends (...args: any[]) => any>(
  callback: T, delayMs: number
): T {
  const lastCall = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return useCallback((...args: any[]) => {
    const now = Date.now();
    if (now - lastCall.current >= delayMs) {
      lastCall.current = now;
      callback(...args);
    } else {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        lastCall.current = Date.now();
        callback(...args);
      }, delayMs);
    }
  }, [callback, delayMs]) as T;
}

interface FaceSlidersProps {
  shapeParams: number[];
  expressionParams: number[];
  onShapeChange: (params: number[]) => void;
  onExpressionChange: (params: number[]) => void;
}

interface SliderDef {
  label: string;
  index: number;
  min: number;
  max: number;
  step: number;
  group: 'shape' | 'expression';
}

const FACE_SLIDERS: SliderDef[] = [
  // Shape sliders (first 20 PCA components with semantic labels)
  { label: 'Face Width', index: 0, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Face Length', index: 1, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Jaw Width', index: 2, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Forehead Height', index: 3, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Chin Prominence', index: 4, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Cheek Volume', index: 5, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Nose Length', index: 6, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Nose Width', index: 7, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Brow Ridge', index: 8, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Eye Spacing', index: 9, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Lip Thickness', index: 10, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Philtrum Length', index: 11, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Ear Size', index: 12, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Temple Width', index: 13, min: -3, max: 3, step: 0.1, group: 'shape' },
  { label: 'Orbital Depth', index: 14, min: -3, max: 3, step: 0.1, group: 'shape' },

  // Expression sliders (for live preview)
  { label: 'Smile', index: 0, min: 0, max: 1, step: 0.05, group: 'expression' },
  { label: 'Brow Raise', index: 10, min: 0, max: 1, step: 0.05, group: 'expression' },
  { label: 'Eye Open', index: 20, min: 0, max: 1, step: 0.05, group: 'expression' },
  { label: 'Jaw Open', index: 30, min: 0, max: 1, step: 0.05, group: 'expression' },
  { label: 'Brow Furrow', index: 15, min: 0, max: 1, step: 0.05, group: 'expression' },
];

export function FaceSliders({
  shapeParams,
  expressionParams,
  onShapeChange,
  onExpressionChange,
}: FaceSlidersProps) {
  const handleChangeRaw = useCallback(
    (slider: SliderDef, value: number) => {
      if (slider.group === 'shape') {
        const newParams = [...shapeParams];
        newParams[slider.index] = value;
        onShapeChange(newParams);
      } else {
        const newParams = [...expressionParams];
        newParams[slider.index] = value;
        onExpressionChange(newParams);
      }
    },
    [shapeParams, expressionParams, onShapeChange, onExpressionChange],
  );

  const handleChange = useThrottledCallback(handleChangeRaw, 16); // 60fps cap

  const shapeSliders = FACE_SLIDERS.filter((s) => s.group === 'shape');
  const exprSliders = FACE_SLIDERS.filter((s) => s.group === 'expression');

  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Face Shape</h3>
      {shapeSliders.map((slider) => (
        <SliderRow
          key={`shape-${slider.index}`}
          slider={slider}
          value={shapeParams[slider.index] ?? 0}
          onChange={handleChange}
        />
      ))}

      <h3 style={{ ...styles.sectionTitle, marginTop: 16 }}>Expression Preview</h3>
      {exprSliders.map((slider) => (
        <SliderRow
          key={`expr-${slider.index}`}
          slider={slider}
          value={expressionParams[slider.index] ?? 0}
          onChange={handleChange}
        />
      ))}

      <button
        style={styles.resetButton}
        onClick={() => {
          onShapeChange(new Array(300).fill(0));
          onExpressionChange(new Array(50).fill(0));
        }}
      >
        Reset All
      </button>
    </div>
  );
}

function SliderRow({
  slider,
  value,
  onChange,
}: {
  slider: SliderDef;
  value: number;
  onChange: (slider: SliderDef, value: number) => void;
}) {
  return (
    <div style={styles.sliderRow}>
      <label style={styles.label}>{slider.label}</label>
      <input
        type="range"
        min={slider.min}
        max={slider.max}
        step={slider.step}
        value={value}
        onChange={(e) => onChange(slider, parseFloat(e.target.value))}
        style={styles.slider}
      />
      <span style={styles.value}>{value.toFixed(1)}</span>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12, overflowY: 'auto', maxHeight: '100%' },
  sectionTitle: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  sliderRow: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 },
  label: { fontSize: 12, color: '#ccc', width: 100, flexShrink: 0 },
  slider: { flex: 1, accentColor: '#7c3aed', height: 4 },
  value: { fontSize: 11, color: '#666', width: 32, textAlign: 'right' as const },
  resetButton: { marginTop: 12, width: '100%', padding: '8px 0', borderRadius: 6, border: '1px solid #333', background: 'transparent', color: '#888', cursor: 'pointer', fontSize: 12 },
};

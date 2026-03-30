/**
 * Body Sliders — SMPL-X body shape adjustment panel.
 *
 * Controls: height, weight/BMI, shoulder width, hip width, chest, waist.
 * Maps to SMPL-X 10 body shape PCA components.
 */

import { useCallback } from 'react';

interface BodySlidersProps {
  bodyParams: BodyParams;
  onBodyChange: (params: BodyParams) => void;
}

export interface BodyParams {
  height: number;     // cm, 140-210
  weight: number;     // 0-1 (lean to heavy)
  shoulders: number;  // -1 to 1 (narrow to broad)
  hips: number;       // -1 to 1
  chest: number;      // -1 to 1
  waist: number;      // -1 to 1
  arms: number;       // -1 to 1 (short to long)
  legs: number;       // -1 to 1
}

export const DEFAULT_BODY: BodyParams = {
  height: 170, weight: 0.5, shoulders: 0, hips: 0,
  chest: 0, waist: 0, arms: 0, legs: 0,
};

const BODY_SLIDERS = [
  { key: 'height', label: 'Height', min: 140, max: 210, step: 1, unit: 'cm' },
  { key: 'weight', label: 'Build', min: 0, max: 1, step: 0.05, unit: '' },
  { key: 'shoulders', label: 'Shoulders', min: -1, max: 1, step: 0.1, unit: '' },
  { key: 'hips', label: 'Hips', min: -1, max: 1, step: 0.1, unit: '' },
  { key: 'chest', label: 'Chest', min: -1, max: 1, step: 0.1, unit: '' },
  { key: 'waist', label: 'Waist', min: -1, max: 1, step: 0.1, unit: '' },
  { key: 'arms', label: 'Arm Length', min: -1, max: 1, step: 0.1, unit: '' },
  { key: 'legs', label: 'Leg Length', min: -1, max: 1, step: 0.1, unit: '' },
] as const;

export function BodySliders({ bodyParams, onBodyChange }: BodySlidersProps) {
  const handleChange = useCallback(
    (key: string, value: number) => {
      onBodyChange({ ...bodyParams, [key]: value });
    },
    [bodyParams, onBodyChange],
  );

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Body Shape</h3>
      {BODY_SLIDERS.map((s) => (
        <div key={s.key} style={styles.row}>
          <label style={styles.label}>{s.label}</label>
          <input
            type="range"
            min={s.min}
            max={s.max}
            step={s.step}
            value={(bodyParams as any)[s.key]}
            onChange={(e) => handleChange(s.key, parseFloat(e.target.value))}
            style={styles.slider}
          />
          <span style={styles.value}>
            {(bodyParams as any)[s.key].toFixed(s.key === 'height' ? 0 : 1)}
            {s.unit}
          </span>
        </div>
      ))}
      <button
        style={styles.reset}
        onClick={() => onBodyChange({ ...DEFAULT_BODY })}
      >
        Reset Body
      </button>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  title: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  row: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 },
  label: { fontSize: 12, color: '#ccc', width: 90, flexShrink: 0 },
  slider: { flex: 1, accentColor: '#7c3aed' },
  value: { fontSize: 11, color: '#666', width: 40, textAlign: 'right' as const },
  reset: { marginTop: 12, width: '100%', padding: '8px 0', borderRadius: 6, border: '1px solid #333', background: 'transparent', color: '#888', cursor: 'pointer', fontSize: 12 },
};

/**
 * Body Sliders — Parametric body shape adjustment panel.
 *
 * Controls: height, weight/BMI, shoulder width, hip width, chest, waist.
 * Maps slider values to BodyConfig parameters consumed by the procedural
 * body mesh generator (body-generator.ts).
 *
 * Slider ranges use human-readable units (cm, -1..1 normalized) which are
 * converted to generator-compatible scale factors via bodyParamsToConfig().
 */

import { useCallback, useEffect, useRef } from 'react';
import type { BodyConfig, BodyResult } from '@morphaze/render';

interface BodySlidersProps {
  bodyParams: BodyParams;
  onBodyChange: (params: BodyParams) => void;
  /** Optional: live body mesh result to update in real-time */
  bodyResult?: BodyResult | null;
  /** Optional: callback with converted BodyConfig for external consumers */
  onBodyConfigChange?: (config: BodyConfig) => void;
  /** Gender presentation toggle */
  presentation?: 'masculine' | 'feminine' | 'neutral';
  onPresentationChange?: (p: 'masculine' | 'feminine' | 'neutral') => void;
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

const PRESENTATIONS = ['masculine', 'feminine', 'neutral'] as const;

/**
 * Convert UI-facing BodyParams (cm, -1..1 ranges) to generator-facing BodyConfig
 * (scale factors). This mapping is the bridge between the slider panel and
 * the procedural body mesh generator.
 */
export function bodyParamsToBodyConfig(
  params: BodyParams,
  presentation: 'masculine' | 'feminine' | 'neutral' = 'neutral',
): BodyConfig {
  return {
    // Height: 170cm = 1.0 scale factor
    height: params.height / 170,
    // Weight/build: 0..1 maps directly
    build: params.weight,
    // Shoulders: -1..1 passes through directly
    shoulders: params.shoulders,
    // Hips: -1..1 passes through directly
    hips: params.hips,
    // Chest maps to musculature when positive (0..1)
    musculature: Math.max(0, params.chest),
    // Gender presentation
    presentation,
  };
}

export function BodySliders({
  bodyParams,
  onBodyChange,
  bodyResult,
  onBodyConfigChange,
  presentation = 'neutral',
  onPresentationChange,
}: BodySlidersProps) {
  // Debounce timer for expensive mesh updates
  const updateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleChange = useCallback(
    (key: string, value: number) => {
      const newParams = { ...bodyParams, [key]: value };
      onBodyChange(newParams);

      // Convert to BodyConfig and notify consumers
      const config = bodyParamsToBodyConfig(newParams, presentation);
      onBodyConfigChange?.(config);

      // Debounced live update of body mesh via bone scaling
      if (bodyResult) {
        if (updateTimerRef.current) {
          clearTimeout(updateTimerRef.current);
        }
        updateTimerRef.current = setTimeout(() => {
          bodyResult.updateConfig(config);
        }, 16); // ~60fps throttle
      }
    },
    [bodyParams, onBodyChange, onBodyConfigChange, bodyResult, presentation],
  );

  // Sync presentation changes to the body config
  useEffect(() => {
    const config = bodyParamsToBodyConfig(bodyParams, presentation);
    onBodyConfigChange?.(config);
    if (bodyResult) {
      bodyResult.updateConfig(config);
    }
  }, [presentation]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (updateTimerRef.current) {
        clearTimeout(updateTimerRef.current);
      }
    };
  }, []);

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Body Shape</h3>

      {/* Presentation toggle */}
      {onPresentationChange && (
        <div style={styles.presentationRow}>
          {PRESENTATIONS.map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => onPresentationChange(p)}
              style={{
                ...styles.presentationBtn,
                ...(presentation === p ? styles.presentationBtnActive : {}),
              }}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      )}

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
            title={`${s.label}: ${(bodyParams as any)[s.key]}`}
            aria-label={s.label}
          />
          <span style={styles.value}>
            {(bodyParams as any)[s.key].toFixed(s.key === 'height' ? 0 : 1)}
            {s.unit}
          </span>
        </div>
      ))}
      <button
        type="button"
        style={styles.reset}
        onClick={() => {
          onBodyChange({ ...DEFAULT_BODY });
          const config = bodyParamsToBodyConfig(DEFAULT_BODY, presentation);
          onBodyConfigChange?.(config);
          if (bodyResult) {
            bodyResult.updateConfig(config);
          }
        }}
      >
        Reset Body
      </button>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  title: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  presentationRow: { display: 'flex', gap: 4, marginBottom: 12 },
  presentationBtn: { flex: 1, padding: '5px 0', borderRadius: 8, border: '1px solid #333', background: 'transparent', color: '#888', cursor: 'pointer', fontSize: 11 },
  presentationBtnActive: { background: '#7c3aed', color: '#fff', borderColor: '#7c3aed' },
  row: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 },
  label: { fontSize: 12, color: '#ccc', width: 90, flexShrink: 0 },
  slider: { flex: 1, accentColor: '#7c3aed' },
  value: { fontSize: 11, color: '#666', width: 40, textAlign: 'right' as const },
  reset: { marginTop: 12, width: '100%', padding: '8px 0', borderRadius: 6, border: '1px solid #333', background: 'transparent', color: '#888', cursor: 'pointer', fontSize: 12 },
};

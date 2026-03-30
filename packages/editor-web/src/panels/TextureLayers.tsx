/**
 * Texture Layers — Non-destructive scar/tattoo/makeup overlay system.
 *
 * Each layer is a UV-space alpha mask applied on top of the base texture.
 * Layers are composited in order (bottom to top) at export time.
 *
 * Layer types:
 *   - Scar: procedural or uploaded mask
 *   - Tattoo: uploaded image in UV space
 *   - Makeup: parametric (eye shadow, lipstick, blush with color picker)
 *   - Face paint: full custom UV overlay
 */

import { useState, useCallback } from 'react';

export interface TextureLayer {
  id: string;
  type: 'scar' | 'tattoo' | 'makeup' | 'face_paint';
  name: string;
  opacity: number;     // 0-1
  color?: string;      // Hex color for makeup
  maskUrl?: string;    // UV-space mask image URL
  visible: boolean;
  order: number;
}

interface TextureLayersProps {
  layers: TextureLayer[];
  onLayersChange: (layers: TextureLayer[]) => void;
}

const PRESET_LAYERS: Omit<TextureLayer, 'id' | 'order'>[] = [
  { type: 'makeup', name: 'Lipstick', opacity: 0.7, color: '#cc3344', visible: true },
  { type: 'makeup', name: 'Eye Shadow', opacity: 0.5, color: '#664488', visible: true },
  { type: 'makeup', name: 'Blush', opacity: 0.3, color: '#dd8877', visible: true },
  { type: 'scar', name: 'Battle Scar', opacity: 0.8, visible: true },
  { type: 'tattoo', name: 'Tribal', opacity: 0.9, visible: true },
  { type: 'face_paint', name: 'War Paint', opacity: 0.6, color: '#223344', visible: true },
];

export function TextureLayers({ layers, onLayersChange }: TextureLayersProps) {
  const [showPresets, setShowPresets] = useState(false);

  const addPreset = useCallback((preset: Omit<TextureLayer, 'id' | 'order'>) => {
    const newLayer: TextureLayer = {
      ...preset,
      id: `layer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      order: layers.length,
    };
    onLayersChange([...layers, newLayer]);
    setShowPresets(false);
  }, [layers, onLayersChange]);

  const removeLayer = useCallback((id: string) => {
    onLayersChange(layers.filter((l) => l.id !== id));
  }, [layers, onLayersChange]);

  const updateLayer = useCallback((id: string, updates: Partial<TextureLayer>) => {
    onLayersChange(layers.map((l) => (l.id === id ? { ...l, ...updates } : l)));
  }, [layers, onLayersChange]);

  const toggleVisibility = useCallback((id: string) => {
    onLayersChange(layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  }, [layers, onLayersChange]);

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h3 style={styles.title}>Texture Layers</h3>
        <button onClick={() => setShowPresets(!showPresets)} style={styles.addBtn}>
          + Add Layer
        </button>
      </div>

      {/* Presets dropdown */}
      {showPresets && (
        <div style={styles.presets}>
          {PRESET_LAYERS.map((preset, i) => (
            <button key={i} onClick={() => addPreset(preset)} style={styles.presetBtn}>
              <span style={styles.presetType}>{preset.type}</span>
              <span>{preset.name}</span>
            </button>
          ))}
        </div>
      )}

      {/* Layer stack */}
      {layers.length === 0 && (
        <p style={styles.empty}>No texture layers. Add scars, tattoos, or makeup above.</p>
      )}

      {layers.map((layer) => (
        <div key={layer.id} style={styles.layerCard}>
          <div style={styles.layerHeader}>
            <button onClick={() => toggleVisibility(layer.id)} style={styles.visBtn}>
              {layer.visible ? '👁' : '👁‍🗨'}
            </button>
            <span style={styles.layerName}>{layer.name}</span>
            <span style={styles.layerType}>{layer.type}</span>
            <button onClick={() => removeLayer(layer.id)} style={styles.removeBtn}>
              ✕
            </button>
          </div>

          <div style={styles.layerControls}>
            <label style={styles.controlLabel}>Opacity</label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={layer.opacity}
              onChange={(e) => updateLayer(layer.id, { opacity: parseFloat(e.target.value) })}
              style={styles.slider}
            />
            <span style={styles.controlValue}>{Math.round(layer.opacity * 100)}%</span>
          </div>

          {layer.color && (
            <div style={styles.layerControls}>
              <label style={styles.controlLabel}>Color</label>
              <input
                type="color"
                value={layer.color}
                onChange={(e) => updateLayer(layer.id, { color: e.target.value })}
                style={styles.colorInput}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1 },
  addBtn: { padding: '4px 10px', borderRadius: 6, border: '1px solid #7c3aed', background: 'transparent', color: '#7c3aed', cursor: 'pointer', fontSize: 11 },
  presets: { display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12, background: '#1a1a1a', borderRadius: 8, padding: 8 },
  presetBtn: { display: 'flex', gap: 8, alignItems: 'center', padding: '6px 8px', borderRadius: 4, border: 'none', background: 'transparent', color: '#ccc', cursor: 'pointer', fontSize: 12, textAlign: 'left' as const },
  presetType: { fontSize: 10, color: '#7c3aed', textTransform: 'uppercase' as const, width: 60 },
  empty: { fontSize: 12, color: '#444', textAlign: 'center' as const, padding: 24 },
  layerCard: { background: '#151515', borderRadius: 8, padding: 10, marginBottom: 8, border: '1px solid #222' },
  layerHeader: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 },
  visBtn: { border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, padding: 0 },
  layerName: { flex: 1, fontSize: 12, fontWeight: 500, color: '#ddd' },
  layerType: { fontSize: 9, color: '#666', textTransform: 'uppercase' as const, background: '#222', padding: '2px 6px', borderRadius: 3 },
  removeBtn: { border: 'none', background: 'transparent', color: '#555', cursor: 'pointer', fontSize: 12 },
  layerControls: { display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 },
  controlLabel: { fontSize: 10, color: '#888', width: 50 },
  slider: { flex: 1, accentColor: '#7c3aed' },
  controlValue: { fontSize: 10, color: '#666', width: 30, textAlign: 'right' as const },
  colorInput: { width: 24, height: 24, border: 'none', borderRadius: 4, cursor: 'pointer' },
};

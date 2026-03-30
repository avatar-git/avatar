/**
 * Scene Selector — Background environment picker (Avaturn-competitive feature).
 *
 * Offers HDRI environment presets + solid color backgrounds.
 * Scene selection affects:
 *   - scene.environment (IBL lighting from HDRI)
 *   - scene.background (visible backdrop)
 *   - Tone mapping adjustment per scene
 */

import { useState } from 'react';

export interface ScenePreset {
  id: string;
  name: string;
  thumbnail: string;  // URL to preview image
  hdriUrl?: string;   // URL to .hdr environment map (null = solid color)
  bgColor?: string;   // Fallback solid color (#hex)
  exposure?: number;   // Tone mapping exposure (default 1.0)
}

export const DEFAULT_SCENES: ScenePreset[] = [
  { id: 'studio_dark', name: 'Studio Dark', thumbnail: '', bgColor: '#0a0a0a', exposure: 1.0 },
  { id: 'studio_light', name: 'Studio Light', thumbnail: '', bgColor: '#e8e4e0', exposure: 0.8 },
  { id: 'studio_blue', name: 'Studio Blue', thumbnail: '', bgColor: '#0d1b2a', exposure: 1.0 },
  { id: 'gradient_warm', name: 'Warm Gradient', thumbnail: '', bgColor: '#1a0f0a', exposure: 1.1 },
  { id: 'gradient_cool', name: 'Cool Gradient', thumbnail: '', bgColor: '#0a0f1a', exposure: 1.1 },
  { id: 'transparent', name: 'Transparent', thumbnail: '', bgColor: 'transparent', exposure: 1.0 },
];

interface SceneSelectorProps {
  currentSceneId: string;
  scenes: ScenePreset[];
  onSelectScene: (sceneId: string) => void;
}

export function SceneSelector({ currentSceneId, scenes, onSelectScene }: SceneSelectorProps) {
  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Background</h3>
      <div style={styles.grid}>
        {scenes.map((scene) => (
          <button
            key={scene.id}
            style={{
              ...styles.sceneCard,
              ...(currentSceneId === scene.id ? styles.sceneActive : {}),
            }}
            onClick={() => onSelectScene(scene.id)}
          >
            <div
              style={{
                ...styles.preview,
                background: scene.bgColor ?? '#111',
              }}
            />
            <span style={styles.sceneName}>{scene.name}</span>
          </button>
        ))}
      </div>

      <h3 style={{ ...styles.sectionTitle, marginTop: 16 }}>Custom Color</h3>
      <input
        type="color"
        defaultValue="#0a0a0a"
        onChange={(e) => {
          onSelectScene(`custom:${e.target.value}`);
        }}
        style={styles.colorPicker}
      />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  sectionTitle: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  sceneCard: {
    border: '2px solid transparent', borderRadius: 8, background: '#111',
    cursor: 'pointer', padding: 4, display: 'flex', flexDirection: 'column',
    alignItems: 'center', gap: 4,
  },
  sceneActive: { borderColor: '#7c3aed' },
  preview: { width: '100%', aspectRatio: '1', borderRadius: 6 },
  sceneName: { fontSize: 10, color: '#888' },
  colorPicker: { width: '100%', height: 40, border: 'none', borderRadius: 6, cursor: 'pointer' },
};

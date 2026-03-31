/**
 * Scene Selector — Background environment picker (Avaturn-competitive feature).
 *
 * Offers HDRI environment presets, solid color backgrounds, and gradients.
 * Scene selection affects:
 *   - scene.environment (IBL lighting from HDRI)
 *   - scene.background (visible backdrop — color, gradient, or HDRI)
 *   - Tone mapping and lighting adjustments per scene
 *
 * HDRI loading uses RGBELoader for .hdr files from Poly Haven (CC0).
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import {
  type ScenePreset,
  SCENE_PRESETS,
  getScenePreset,
  isHdriPreset,
  isGradientPreset,
} from '@morphaze/render';

export { SCENE_PRESETS as DEFAULT_SCENES };

/** HDRI texture cache to avoid re-downloading */
const hdriCache = new Map<string, unknown>();

export interface SceneChangeEvent {
  preset: ScenePreset;
  /** Loaded HDRI texture (PMREMGenerator-processed), if applicable */
  envMap?: unknown;
  /** Custom hex color (from color picker), overrides preset */
  customColor?: string;
}

interface SceneSelectorProps {
  currentSceneId: string;
  onSceneChange: (event: SceneChangeEvent) => void;
}

export function SceneSelector({ currentSceneId, onSceneChange }: SceneSelectorProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Group presets by category for display
  const studioPresets = SCENE_PRESETS.filter((p) => p.category === 'studio');
  const gradientPresets = SCENE_PRESETS.filter((p) => p.category === 'abstract');
  const outdoorPresets = SCENE_PRESETS.filter((p) => p.category === 'outdoor');
  const otherPresets = SCENE_PRESETS.filter((p) => p.category === 'custom');

  const handleSelect = useCallback(
    async (presetId: string) => {
      // Cancel any in-flight HDRI load
      if (abortRef.current) {
        abortRef.current.abort();
      }

      const preset = getScenePreset(presetId);
      setError(null);

      if (isHdriPreset(preset)) {
        // Check cache first
        if (hdriCache.has(preset.hdriUrl!)) {
          onSceneChange({ preset, envMap: hdriCache.get(preset.hdriUrl!) });
          return;
        }

        // Load HDRI asynchronously
        setLoadingId(presetId);
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const envMap = await loadHdriTexture(preset.hdriUrl!, controller.signal);
          if (!controller.signal.aborted) {
            hdriCache.set(preset.hdriUrl!, envMap);
            onSceneChange({ preset, envMap });
            setLoadingId(null);
          }
        } catch (err) {
          if (!controller.signal.aborted) {
            console.error(`[SceneSelector] Failed to load HDRI: ${preset.hdriUrl}`, err);
            setError(`Failed to load ${preset.name} environment`);
            setLoadingId(null);
            // Fall back to preset background color
            onSceneChange({ preset, envMap: undefined });
          }
        }
      } else {
        // Solid color, gradient, or transparent — no async loading needed
        onSceneChange({ preset });
      }
    },
    [onSceneChange],
  );

  const handleCustomColor = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const color = e.target.value;
      const customPreset: ScenePreset = {
        id: `custom_${color}`,
        name: 'Custom',
        category: 'custom',
        backgroundColor: color,
        envIntensity: 0.4,
        lighting: {
          keyIntensity: 1.8,
          fillIntensity: 0.7,
          rimIntensity: 1.0,
          ambientIntensity: 0.25,
        },
      };
      onSceneChange({ preset: customPreset, customColor: color });
    },
    [onSceneChange],
  );

  // Cleanup abort controller on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Studio</h3>
      <div style={styles.grid}>
        {studioPresets.map((preset) => (
          <SceneCard
            key={preset.id}
            preset={preset}
            isActive={currentSceneId === preset.id}
            isLoading={loadingId === preset.id}
            onClick={() => handleSelect(preset.id)}
          />
        ))}
      </div>

      <h3 style={{ ...styles.sectionTitle, marginTop: 16 }}>Gradients</h3>
      <div style={styles.grid}>
        {gradientPresets.map((preset) => (
          <SceneCard
            key={preset.id}
            preset={preset}
            isActive={currentSceneId === preset.id}
            isLoading={loadingId === preset.id}
            onClick={() => handleSelect(preset.id)}
          />
        ))}
      </div>

      <h3 style={{ ...styles.sectionTitle, marginTop: 16 }}>Environments</h3>
      <div style={styles.grid}>
        {outdoorPresets.map((preset) => (
          <SceneCard
            key={preset.id}
            preset={preset}
            isActive={currentSceneId === preset.id}
            isLoading={loadingId === preset.id}
            onClick={() => handleSelect(preset.id)}
          />
        ))}
      </div>

      <h3 style={{ ...styles.sectionTitle, marginTop: 16 }}>Other</h3>
      <div style={styles.grid}>
        {otherPresets.map((preset) => (
          <SceneCard
            key={preset.id}
            preset={preset}
            isActive={currentSceneId === preset.id}
            isLoading={loadingId === preset.id}
            onClick={() => handleSelect(preset.id)}
          />
        ))}
      </div>

      {error && <div style={styles.error}>{error}</div>}

      <h3 style={{ ...styles.sectionTitle, marginTop: 16 }}>Custom Color</h3>
      <input
        type="color"
        defaultValue="#0A0E17"
        onChange={handleCustomColor}
        style={styles.colorPicker}
      />
    </div>
  );
}

// ── Scene Card Component ────────────────────────────────────────────────

interface SceneCardProps {
  preset: ScenePreset;
  isActive: boolean;
  isLoading: boolean;
  onClick: () => void;
}

function SceneCard({ preset, isActive, isLoading, onClick }: SceneCardProps) {
  const previewStyle = getPreviewStyle(preset);

  return (
    <button
      type="button"
      style={{
        ...styles.sceneCard,
        ...(isActive ? styles.sceneActive : {}),
      }}
      onClick={onClick}
      title={preset.name}
    >
      <div style={{ ...styles.preview, ...previewStyle }}>
        {isLoading && <div style={styles.spinner} />}
        {isHdriPreset(preset) && !isLoading && (
          <span style={styles.hdriBadge}>HDR</span>
        )}
      </div>
      <span style={styles.sceneName}>{preset.name}</span>
    </button>
  );
}

// ── Preview style generation ────────────────────────────────────────────

function getPreviewStyle(preset: ScenePreset): React.CSSProperties {
  if (isGradientPreset(preset)) {
    const [top, bottom] = preset.gradientColors!;
    return { background: `linear-gradient(to bottom, ${top}, ${bottom})` };
  }

  if (preset.backgroundColor === 'transparent') {
    // Checkerboard pattern for transparent
    return {
      backgroundImage:
        'linear-gradient(45deg, #333 25%, transparent 25%), ' +
        'linear-gradient(-45deg, #333 25%, transparent 25%), ' +
        'linear-gradient(45deg, transparent 75%, #333 75%), ' +
        'linear-gradient(-45deg, transparent 75%, #333 75%)',
      backgroundSize: '12px 12px',
      backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0',
      backgroundColor: '#222',
    };
  }

  if (isHdriPreset(preset) && preset.thumbnailUrl) {
    return {
      backgroundImage: `url(${preset.thumbnailUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundColor: preset.backgroundColor ?? '#111',
    };
  }

  return { background: preset.backgroundColor ?? '#111' };
}

// ── HDRI Loader ─────────────────────────────────────────────────────────

/**
 * Load an HDRI .hdr file and return a texture suitable for scene.environment.
 * Uses dynamic import for RGBELoader to avoid bundling it when not needed.
 */
async function loadHdriTexture(
  url: string,
  signal: AbortSignal,
): Promise<unknown> {
  // Dynamic import — RGBELoader is only needed when loading HDR environments
  const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader.js');

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const loader = new RGBELoader();
    const onAbort = () => {
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });

    loader.load(
      url,
      (texture) => {
        signal.removeEventListener('abort', onAbort);
        resolve(texture);
      },
      undefined,
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

// ── Styles ──────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: '#999',
    textTransform: 'uppercase' as const,
    letterSpacing: 1,
    marginBottom: 8,
  },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 },
  sceneCard: {
    border: '2px solid transparent',
    borderRadius: 8,
    background: '#111',
    cursor: 'pointer',
    padding: 4,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
  },
  sceneActive: { borderColor: '#7c3aed' },
  preview: {
    width: '100%',
    aspectRatio: '1',
    borderRadius: 6,
    position: 'relative' as const,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sceneName: { fontSize: 10, color: '#888' },
  colorPicker: {
    width: '100%',
    height: 40,
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
  },
  hdriBadge: {
    position: 'absolute' as const,
    top: 4,
    right: 4,
    fontSize: 8,
    fontWeight: 700,
    color: '#fff',
    background: 'rgba(124, 58, 237, 0.7)',
    padding: '1px 4px',
    borderRadius: 3,
    letterSpacing: 0.5,
  },
  spinner: {
    width: 16,
    height: 16,
    border: '2px solid rgba(255,255,255,0.2)',
    borderTopColor: '#7c3aed',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  error: {
    marginTop: 8,
    padding: '6px 8px',
    fontSize: 11,
    color: '#f87171',
    background: 'rgba(248, 113, 113, 0.1)',
    borderRadius: 6,
    border: '1px solid rgba(248, 113, 113, 0.2)',
  },
};

/**
 * Avatar Editor — Main application shell (Avaturn-competitive UI).
 *
 * Layout: Left panel tabs | Center 3D viewport | Bottom timeline
 * Tabs: Face, Body, Hair, Clothing, Shoes, Glasses, Animation, Scene
 * PostMessage: communicates with parent SDK via useParentComms
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { AvatarScene } from './scenes/AvatarScene';
import { FaceSliders } from './panels/FaceSliders';
import { BodySliders, DEFAULT_BODY, type BodyParams } from './panels/BodySliders';
import { HairSelector, DEFAULT_HAIRS, type HairAsset } from './panels/HairSelector';
import { FacialHairSelector, FACIAL_HAIR_PRESETS, type FacialHairPreset } from './panels/FacialHairSelector';
import { ClothingSelector, type ClothingAsset } from './panels/ClothingSelector';
import { TextureLayers, type TextureLayer } from './panels/TextureLayers';
import { SceneSelector, DEFAULT_SCENES } from './panels/SceneSelector';
import { AnimationPicker, DEFAULT_ANIMATIONS } from './panels/AnimationPicker';
import { ExpressionPresets, DEFAULT_PRESETS, type ExpressionPreset } from './panels/ExpressionPresets';
import { EyewearSelector, DEFAULT_EYEWEAR } from './panels/EyewearSelector';
import { FootwearSelector, DEFAULT_FOOTWEAR } from './panels/FootwearSelector';
import { ExportDialog } from './export/ExportDialog';
import { MirrorMode } from './panels/MirrorMode';
import { useFaceTracking } from './hooks/useFaceTracking';
import { AvatarExporter } from '@morphaze/avatar';

type Tab = 'face' | 'body' | 'hair' | 'beard' | 'clothing' | 'shoes' | 'glasses' | 'animation' | 'scene' | 'mirror';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'face', label: 'Face', icon: '👤' },
  { id: 'body', label: 'Body', icon: '🧍' },
  { id: 'hair', label: 'Hair', icon: '💇' },
  { id: 'beard', label: 'Beard', icon: '🧔' },
  { id: 'clothing', label: 'Clothes', icon: '👕' },
  { id: 'shoes', label: 'Shoes', icon: '👟' },
  { id: 'glasses', label: 'Glasses', icon: '👓' },
  { id: 'animation', label: 'Anim', icon: '🎬' },
  { id: 'scene', label: 'Scene', icon: '🌄' },
  { id: 'mirror', label: 'Mirror', icon: '🪞' },
];

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('face');
  const [showExport, setShowExport] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const [avatarId] = useState('editor_preview');

  // Three.js scene ref for GLB export
  const sceneRef = useRef<import('three').Scene | null>(null);
  const exporterRef = useRef<AvatarExporter>(new AvatarExporter());

  // FLAME parameters (wired to viewport via AvatarScene)
  const [shapeParams, setShapeParams] = useState<number[]>(new Array(300).fill(0));
  const [exprParams, setExprParams] = useState<number[]>(new Array(50).fill(0));

  // Body
  const [bodyParams, setBodyParams] = useState<BodyParams>({ ...DEFAULT_BODY });

  // Hair
  const [currentHairId, setCurrentHairId] = useState<string | null>(null);
  const [availableHairs] = useState<HairAsset[]>(DEFAULT_HAIRS);

  // Clothing
  const [equippedItems, setEquippedItems] = useState<Record<string, string>>({});
  const [availableClothing] = useState<ClothingAsset[]>([]);

  // Facial hair
  const [currentFacialHairId, setCurrentFacialHairId] = useState<string | null>(null);

  // Texture layers
  const [textureLayers, setTextureLayers] = useState<TextureLayer[]>([]);

  // Scene
  const [currentSceneId, setCurrentSceneId] = useState('studio_dark');

  // Animation
  const [currentAnimId, setCurrentAnimId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Expression presets
  const [activePresetId, setActivePresetId] = useState<string | null>('neutral');

  // Eyewear
  const [currentEyewearId, setCurrentEyewearId] = useState<string | null>(null);

  // Footwear
  const [currentFootwearId, setCurrentFootwearId] = useState<string | null>(null);

  // Face tracking (Mirror Mode)
  const faceTracking = useFaceTracking();

  /** Play/pause toggle: if an animation is selected, toggles playback;
   *  if no animation is selected, defaults to the first procedural animation. */
  const handlePlayPause = useCallback(() => {
    if (isPlaying) {
      // Pause: clear the active animation
      setCurrentAnimId(null);
      setIsPlaying(false);
    } else {
      // Play: resume current or pick the first procedural animation
      const target = currentAnimId
        ?? DEFAULT_ANIMATIONS.find((a) => a.procedural)?.id
        ?? DEFAULT_ANIMATIONS[0]?.id
        ?? null;
      setCurrentAnimId(target);
      setIsPlaying(true);
    }
  }, [isPlaying, currentAnimId]);

  /** Stop: clear animation and reset play state */
  const handleStop = useCallback(() => {
    setCurrentAnimId(null);
    setIsPlaying(false);
  }, []);

  const handleMirrorToggle = useCallback(() => {
    if (faceTracking.isTracking) {
      faceTracking.stop();
    } else {
      faceTracking.start();
    }
  }, [faceTracking]);

  // Persist editor state to survive page refresh
  useEffect(() => {
    try {
      const saved = localStorage.getItem('morphaze-editor-state');
      if (saved) {
        const s = JSON.parse(saved);
        if (s.shapeParams) setShapeParams(s.shapeParams);
        if (s.exprParams) setExprParams(s.exprParams);
        if (s.currentSceneId) setCurrentSceneId(s.currentSceneId);
        if (s.currentAnimId) setCurrentAnimId(s.currentAnimId);
        if (s.currentHairId) setCurrentHairId(s.currentHairId);
      }
    } catch { /* ignore corrupt localStorage */ }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('morphaze-editor-state', JSON.stringify({
        shapeParams, exprParams, currentSceneId, currentAnimId, currentHairId,
      }));
    } catch { /* localStorage full or unavailable */ }
  }, [shapeParams, exprParams, currentSceneId, currentAnimId, currentHairId]);

  const handleEquip = useCallback((slot: string, assetId: string | null) => {
    setEquippedItems((prev) => {
      const next = { ...prev };
      if (assetId) next[slot] = assetId;
      else delete next[slot];
      return next;
    });
  }, []);

  const handleExpressionPreset = useCallback((preset: ExpressionPreset) => {
    setActivePresetId(preset.id);
    // Apply preset weights to expression params
    const newExpr = new Array(50).fill(0);
    for (const [idx, weight] of Object.entries(preset.weights)) {
      newExpr[Number(idx)] = weight;
    }
    setExprParams(newExpr);
  }, []);

  const handleSceneReady = useCallback((scene: import('three').Scene) => {
    sceneRef.current = scene;
  }, []);

  const handleExport = useCallback(async (format: string): Promise<string> => {
    setExportError(null);

    if (!sceneRef.current) {
      const msg = 'No avatar scene available to export. Load an avatar first.';
      setExportError(msg);
      throw new Error(msg);
    }

    if (format !== 'glb') {
      const msg = `Format "${format}" is not yet supported. Only GLB export is available.`;
      setExportError(msg);
      throw new Error(msg);
    }

    try {
      const result = await exporterRef.current.exportGLB(sceneRef.current, {
        format: 'glb',
        includeMorphTargets: true,
        includeSkeleton: true,
      }, {
        flameParams: {
          shape: shapeParams,
          expression: exprParams,
          pose: [],
        },
        captureMode: 'editor',
        shapeParamsAreReal: false,
      });

      // Trigger browser download
      AvatarExporter.downloadBlob(result.data, result.filename, result.mimeType);

      // Return an object URL so ExportDialog can show a download link
      const blob = new Blob([result.data], { type: result.mimeType });
      return URL.createObjectURL(blob);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed unexpectedly.';
      setExportError(msg);
      throw err;
    }
  }, [shapeParams, exprParams]);

  return (
    <div style={styles.shell}>
      {/* Header */}
      <div style={styles.header}>
        <span style={styles.logo}>Morphaze Avatar Studio</span>
        <div style={styles.headerActions}>
          <button style={styles.saveBtn}>Save</button>
          <button style={styles.exportHeaderBtn} onClick={() => setShowExport(true)}>
            Export ▾
          </button>
        </div>
      </div>

      <div style={styles.main}>
        {/* Left panel */}
        <div style={styles.leftPanel}>
          {/* Tabs */}
          <div style={styles.tabs}>
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  ...styles.tab,
                  ...(activeTab === tab.id ? styles.tabActive : {}),
                }}
                title={tab.label}
              >
                <span style={styles.tabIcon}>{tab.icon}</span>
                <span style={styles.tabLabel}>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Panel content */}
          <div style={styles.panelContent}>
            {activeTab === 'face' && (
              <>
                <ExpressionPresets
                  activePresetId={activePresetId}
                  presets={DEFAULT_PRESETS}
                  onSelectPreset={handleExpressionPreset}
                />
                <FaceSliders
                  shapeParams={shapeParams}
                  expressionParams={exprParams}
                  onShapeChange={setShapeParams}
                  onExpressionChange={setExprParams}
                />
              </>
            )}
            {activeTab === 'body' && (
              <BodySliders bodyParams={bodyParams} onBodyChange={setBodyParams} />
            )}
            {activeTab === 'hair' && (
              <HairSelector
                currentHairId={currentHairId}
                availableHairs={availableHairs}
                onSelectHair={setCurrentHairId}
              />
            )}
            {activeTab === 'beard' && (
              <FacialHairSelector
                currentPresetId={currentFacialHairId}
                onSelectPreset={(preset) => setCurrentFacialHairId(preset.id)}
              />
            )}
            {activeTab === 'clothing' && (
              <ClothingSelector
                equippedItems={equippedItems}
                availableClothing={availableClothing}
                onEquip={handleEquip}
              />
            )}
            {activeTab === 'shoes' && (
              <FootwearSelector
                currentFootwearId={currentFootwearId}
                footwear={DEFAULT_FOOTWEAR}
                onSelectFootwear={setCurrentFootwearId}
              />
            )}
            {activeTab === 'glasses' && (
              <EyewearSelector
                currentEyewearId={currentEyewearId}
                eyewear={DEFAULT_EYEWEAR}
                onSelectEyewear={setCurrentEyewearId}
              />
            )}
            {activeTab === 'animation' && (
              <AnimationPicker
                currentAnimId={currentAnimId}
                animations={DEFAULT_ANIMATIONS}
                onSelectAnimation={(id) => {
                  setCurrentAnimId(id);
                  setIsPlaying(!!id);
                }}
              />
            )}
            {activeTab === 'scene' && (
              <SceneSelector
                currentSceneId={currentSceneId}
                onSceneChange={(e) => setCurrentSceneId(e.preset.id)}
              />
            )}
            {activeTab === 'mirror' && (
              <MirrorMode
                isTracking={faceTracking.isTracking}
                onToggle={handleMirrorToggle}
                fps={faceTracking.fps}
                confidence={faceTracking.currentFrame?.confidence}
                error={faceTracking.error}
                videoRef={faceTracking.videoRef}
              />
            )}
          </div>
        </div>

        {/* Center viewport */}
        <div style={styles.viewport}>
          <AvatarScene
            glbUrl={glbUrl}
            shapeParams={shapeParams}
            exprParams={exprParams}
            activeAnimation={currentAnimId}
            activeSceneId={currentSceneId}
            onSceneReady={handleSceneReady}
            faceTrackingBlendshapes={faceTracking.currentFrame?.blendshapes ?? null}
            faceTrackingHeadRotation={faceTracking.currentFrame?.headRotation ?? null}
          />

          {/* Viewport toolbar */}
          <div style={styles.viewportToolbar}>
            <button style={styles.toolBtn} title="Reset camera">🔄</button>
            <button style={styles.toolBtn} title="Screenshot">📷</button>
            <button style={styles.toolBtn} title="Fullscreen">⛶</button>
          </div>

          {!glbUrl && (
            <div style={styles.placeholder}>
              <p style={{ fontSize: 40, marginBottom: 8 }}>🧑‍🎨</p>
              <p>No avatar loaded</p>
              <p style={{ fontSize: 12, color: '#555', marginTop: 4 }}>
                Create an avatar first, then customize it here
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom timeline bar */}
      <div style={styles.timeline}>
        <button style={styles.playBtn} onClick={handlePlayPause} title={isPlaying ? 'Pause' : 'Play'}>
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button style={styles.playBtn} onClick={handleStop} title="Stop">⏹</button>
        <span style={styles.timelineLabel}>
          {currentAnimId
            ? DEFAULT_ANIMATIONS.find((a) => a.id === currentAnimId)?.name ?? 'Custom'
            : 'No animation'}
        </span>
        <span style={styles.timelineLabel}>|</span>
        <span style={styles.timelineLabel}>
          Expression: {DEFAULT_PRESETS.find((p) => p.id === activePresetId)?.name ?? 'Custom'}
        </span>
        <div style={{ flex: 1 }} />
        {faceTracking.isTracking && (
          <>
            <span style={styles.timelineLabel}>|</span>
            <span style={{ ...styles.timelineLabel, color: '#4ade80' }}>
              Mirror: {faceTracking.fps}fps
            </span>
          </>
        )}
        <span style={styles.timelineLabel} title="Scene">
          🌄 {DEFAULT_SCENES.find((s) => s.id === currentSceneId)?.name ?? 'Custom'}
        </span>
      </div>

      {/* Export dialog */}
      {showExport && (
        <ExportDialog
          avatarId={avatarId}
          onExport={handleExport}
          onClose={() => setShowExport(false)}
        />
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: {
    width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column',
    background: '#0a0a0a', color: '#fff',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Inter", sans-serif',
  },
  header: {
    height: 48, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0 16px', borderBottom: '1px solid #1a1a1a', flexShrink: 0,
  },
  logo: { fontSize: 14, fontWeight: 700, color: '#7c3aed', letterSpacing: -0.5 },
  headerActions: { display: 'flex', gap: 8 },
  saveBtn: {
    padding: '6px 16px', borderRadius: 6, border: '1px solid #333',
    background: 'transparent', color: '#aaa', cursor: 'pointer', fontSize: 12,
  },
  exportHeaderBtn: {
    padding: '6px 16px', borderRadius: 6, border: 'none',
    background: '#7c3aed', color: '#fff', cursor: 'pointer', fontSize: 12, fontWeight: 600,
  },
  main: { flex: 1, display: 'flex', overflow: 'hidden' },
  leftPanel: {
    width: 260, display: 'flex', flexDirection: 'column',
    borderRight: '1px solid #1a1a1a', flexShrink: 0,
  },
  tabs: {
    display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
    borderBottom: '1px solid #1a1a1a',
  },
  tab: {
    padding: '8px 0', border: 'none', background: 'transparent',
    color: '#555', cursor: 'pointer', display: 'flex', flexDirection: 'column',
    alignItems: 'center', gap: 1, fontSize: 10,
  },
  tabActive: { color: '#7c3aed', background: '#0f0a1a' },
  tabIcon: { fontSize: 14 },
  tabLabel: { fontSize: 8, letterSpacing: 0.3 },
  panelContent: { flex: 1, overflowY: 'auto' },
  viewport: {
    flex: 1, position: 'relative', display: 'flex', flexDirection: 'column',
  },
  viewportToolbar: {
    position: 'absolute', top: 12, right: 12, display: 'flex', gap: 6, zIndex: 10,
  },
  toolBtn: {
    width: 32, height: 32, borderRadius: 6, border: '1px solid #333',
    background: 'rgba(0,0,0,0.6)', color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14,
    backdropFilter: 'blur(8px)',
  },
  placeholder: {
    position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center', color: '#444',
    pointerEvents: 'none',
  },
  timeline: {
    height: 36, display: 'flex', alignItems: 'center', gap: 12,
    padding: '0 16px', borderTop: '1px solid #1a1a1a',
    background: '#050505', flexShrink: 0,
  },
  playBtn: {
    width: 24, height: 24, borderRadius: 4, border: '1px solid #333',
    background: 'transparent', color: '#888', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10,
  },
  timelineLabel: { fontSize: 11, color: '#555' },
};

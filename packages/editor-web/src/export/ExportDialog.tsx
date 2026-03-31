/**
 * Export Dialog — Format selection + download for the avatar editor.
 *
 * Supported formats: GLB (VRM and FBX coming soon)
 * GLB includes: mesh + textures + ARKit weight metadata (no skeleton in browser tier)
 */

import { useState, useCallback } from 'react';

interface ExportDialogProps {
  avatarId: string;
  onExport: (format: string) => Promise<string>; // Returns download URL
  onClose: () => void;
}

const FORMATS = [
  { id: 'glb', label: 'GLB', description: 'Universal 3D format. Works in Unity, Three.js, Blender, Godot.', icon: '📦', recommended: true, disabled: false },
  { id: 'vrm', label: 'VRM 1.0', description: 'Requires skeletal mesh (server tier). Not yet deployed.', icon: '🎭', disabled: true },
  { id: 'fbx', label: 'FBX', description: 'Requires server-side FBX conversion via Blender. Not yet deployed.', icon: '🎮', disabled: true },
];

export function ExportDialog({ avatarId, onExport, onClose }: ExportDialogProps) {
  const [selected, setSelected] = useState('glb');
  const [exporting, setExporting] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExport = useCallback(async () => {
    setExporting(true);
    setError(null);
    try {
      const url = await onExport(selected);
      setDownloadUrl(url);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Export failed. Please try again.';
      setError(message);
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  }, [selected, onExport]);

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 style={styles.title}>Export Avatar</h2>

        <div style={styles.formats}>
          {FORMATS.map((fmt) => (
            <button
              key={fmt.id}
              onClick={() => !fmt.disabled && setSelected(fmt.id)}
              disabled={fmt.disabled}
              style={{
                ...styles.formatCard,
                ...(selected === fmt.id ? styles.formatActive : {}),
                ...(fmt.disabled ? styles.formatDisabled : {}),
              }}
            >
              <span style={styles.icon}>{fmt.icon}</span>
              <strong>{fmt.label}</strong>
              {fmt.recommended && <span style={styles.badge}>Recommended</span>}
              <p style={styles.desc}>{fmt.description}</p>
            </button>
          ))}
        </div>

        <div style={styles.options}>
          <label style={styles.option}>
            <input type="checkbox" defaultChecked /> Include ARKit blendshapes (52)
          </label>
          <label style={styles.option}>
            <input type="checkbox" defaultChecked disabled /> Skeleton (not available in browser tier)
          </label>
          <label style={styles.option}>
            <input type="checkbox" disabled /> Include viseme blendshapes (Coming Soon)
          </label>
        </div>

        {error && (
          <p style={styles.error}>{error}</p>
        )}

        <div style={styles.actions}>
          <button onClick={onClose} style={styles.cancelBtn}>Cancel</button>
          {downloadUrl ? (
            <a href={downloadUrl} download={`avatar.${selected}`} style={styles.downloadBtn}>
              Download .{selected.toUpperCase()}
            </a>
          ) : (
            <button
              onClick={handleExport}
              disabled={exporting}
              style={styles.exportBtn}
            >
              {exporting ? 'Exporting...' : `Export as ${selected.toUpperCase()}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  dialog: { background: '#1a1a1a', borderRadius: 16, padding: 24, width: '90%', maxWidth: 480, maxHeight: '80vh', overflowY: 'auto' },
  title: { fontSize: 18, fontWeight: 700, marginBottom: 16 },
  formats: { display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 },
  formatCard: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 12, borderRadius: 8, border: '2px solid #333', background: '#222', cursor: 'pointer', textAlign: 'left' as const, color: '#fff' },
  formatActive: { borderColor: '#7c3aed', background: '#2a1f3d' },
  formatDisabled: { opacity: 0.5, cursor: 'not-allowed' },
  icon: { fontSize: 20 },
  badge: { fontSize: 10, background: '#7c3aed', color: '#fff', padding: '2px 6px', borderRadius: 4 },
  desc: { width: '100%', fontSize: 12, color: '#888', margin: '4px 0 0' },
  options: { display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 },
  option: { fontSize: 12, color: '#ccc', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' },
  actions: { display: 'flex', gap: 12, justifyContent: 'flex-end' },
  cancelBtn: { padding: '10px 20px', borderRadius: 8, border: '1px solid #333', background: 'transparent', color: '#888', cursor: 'pointer' },
  exportBtn: { padding: '10px 24px', borderRadius: 8, border: 'none', background: '#7c3aed', color: '#fff', cursor: 'pointer', fontWeight: 600 },
  downloadBtn: { padding: '10px 24px', borderRadius: 8, border: 'none', background: '#22c55e', color: '#fff', cursor: 'pointer', fontWeight: 600, textDecoration: 'none' },
  error: { fontSize: 12, color: '#f87171', background: 'rgba(248,113,113,0.1)', padding: '8px 12px', borderRadius: 8, marginBottom: 12, border: '1px solid rgba(248,113,113,0.2)' },
};

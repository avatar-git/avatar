/**
 * Export Panel — Format selection and download.
 * Currently simplified — full version will add format picker (GLB/VRM/FBX).
 */

interface ExportPanelProps {
  glbUrl: string;
  onExport: (format: string) => void;
}

export function ExportPanel({ glbUrl: _glbUrl, onExport }: ExportPanelProps) {
  const formats = [
    { id: "glb", label: "GLB (Universal)", description: "Works in Unity, Three.js, Blender", disabled: false },
    { id: "vrm", label: "VRM", description: "Requires skeletal mesh (server tier, not yet deployed)", disabled: true },
    { id: "fbx", label: "FBX", description: "Requires server-side FBX conversion (not yet deployed)", disabled: true },
  ];

  return (
    <div style={styles.container}>
      <h3 style={styles.title}>Export Format</h3>
      {formats.map((fmt) => (
        <button
          key={fmt.id}
          onClick={() => !fmt.disabled && onExport(fmt.id)}
          disabled={fmt.disabled}
          style={{
            ...styles.formatButton,
            ...(fmt.disabled ? styles.formatDisabled : {}),
          }}
        >
          <strong>{fmt.label}</strong>
          <span style={styles.description}>{fmt.description}</span>
        </button>
      ))}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: 600,
    marginBottom: 8,
  },
  formatButton: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    padding: "12px 16px",
    borderRadius: 8,
    border: "1px solid #333",
    background: "#111",
    color: "#fff",
    cursor: "pointer",
    textAlign: "left",
    gap: 4,
  },
  description: {
    fontSize: 12,
    color: "#888",
  },
  formatDisabled: {
    opacity: 0.5,
    cursor: "not-allowed",
  },
};

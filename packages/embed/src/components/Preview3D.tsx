/**
 * 3D Avatar Preview — Three.js viewer with orbit controls.
 *
 * Loads a GLB from the server and displays it with basic lighting.
 * Provides export and retake buttons.
 */

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Environment, useGLTF } from "@react-three/drei";

interface Preview3DProps {
  glbUrl: string;
  onExport: () => void;
  onRetake: () => void;
}

function AvatarModel({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} scale={1} position={[0, -0.5, 0]} />;
}

export function Preview3D({ glbUrl, onExport, onRetake }: Preview3DProps) {
  return (
    <div style={styles.container}>
      <div style={styles.canvasWrapper}>
        <Canvas
          camera={{ position: [0, 0, 2], fov: 35 }}
          style={{ background: "#111" }}
        >
          <ambientLight intensity={0.5} />
          <directionalLight position={[2, 3, 5]} intensity={1} />
          <Suspense fallback={null}>
            <AvatarModel url={glbUrl} />
            <Environment preset="studio" />
          </Suspense>
          <OrbitControls
            enableZoom={true}
            enablePan={false}
            minDistance={1}
            maxDistance={4}
            target={[0, 0, 0]}
          />
        </Canvas>
      </div>

      <div style={styles.buttons}>
        <button onClick={onRetake} style={styles.secondaryButton}>
          Retake
        </button>
        <button onClick={onExport} style={styles.primaryButton}>
          Use This Avatar
        </button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
  },
  canvasWrapper: {
    flex: 1,
    borderRadius: 12,
    overflow: "hidden",
    margin: 12,
  },
  buttons: {
    display: "flex",
    gap: 12,
    padding: "0 16px 16px",
  },
  secondaryButton: {
    flex: 1,
    padding: "12px 0",
    borderRadius: 8,
    border: "1px solid #333",
    background: "transparent",
    color: "#fff",
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 500,
  },
  primaryButton: {
    flex: 2,
    padding: "12px 0",
    borderRadius: 8,
    border: "none",
    background: "#7c3aed",
    color: "#fff",
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 600,
  },
};

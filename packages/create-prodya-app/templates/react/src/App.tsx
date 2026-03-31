/**
 * Morphaze Avatar Demo App
 *
 * This is a working example that shows:
 *   1. Creating an avatar from a selfie
 *   2. Displaying the 3D avatar with orbit controls
 *   3. Exporting as GLB
 *
 * Replace 'ak_live_your_key_here' with your API key from
 * https://dashboard.morphaze.com
 */

import { useState, useCallback, Suspense } from "react";
import { AvatarClient } from "@morphaze/avatar-sdk";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF, Environment } from "@react-three/drei";

// Initialize the SDK client
const client = new AvatarClient({
  apiKey: import.meta.env.VITE_MORPHAZE_API_KEY || "ak_live_your_key_here",
});

function AvatarModel({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} scale={1} position={[0, -0.5, 0]} />;
}

export function App() {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createAvatar = useCallback(async () => {
    // Open file picker
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.capture = "user"; // Prefer selfie camera on mobile

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      setLoading(true);
      setError(null);

      try {
        // One-call convenience method:
        // createSession → prepareImage → upload → reconstruct → poll → getAssets
        const session = await client.createSession({ mode: "quick" });
        await client.uploadFrame(session.sessionId, 0, file);
        const job = await client.startReconstruction(session.sessionId);
        const result = await client.waitForCompletion(job.jobId);

        if (result.status === "completed") {
          const assets = await client.getAssets(job.jobId);
          setAvatarUrl(assets.assets["mesh.glb"] ?? null);
        } else {
          setError(result.error?.message ?? "Avatar creation failed");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    };

    input.click();
  }, []);

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <h1 style={styles.title}>My Avatar App</h1>
        <p style={styles.subtitle}>Powered by Morphaze Avatar SDK</p>
      </header>

      <main style={styles.main}>
        {!avatarUrl && !loading && (
          <div style={styles.empty}>
            <button onClick={createAvatar} style={styles.button}>
              Take a Selfie
            </button>
            <p style={styles.hint}>or upload a photo to create your 3D avatar</p>
          </div>
        )}

        {loading && (
          <div style={styles.loading}>
            <div style={styles.spinner} />
            <p>Creating your avatar...</p>
          </div>
        )}

        {error && (
          <div style={styles.error}>
            <p>{error}</p>
            <button onClick={() => setError(null)} style={styles.button}>
              Try Again
            </button>
          </div>
        )}

        {avatarUrl && (
          <div style={styles.viewer}>
            <Canvas camera={{ position: [0, 0, 2], fov: 35 }}>
              <ambientLight intensity={0.5} />
              <directionalLight position={[2, 3, 5]} intensity={1} />
              <Suspense fallback={null}>
                <AvatarModel url={avatarUrl} />
                <Environment preset="studio" />
              </Suspense>
              <OrbitControls enablePan={false} />
            </Canvas>
            <div style={styles.actions}>
              <button onClick={createAvatar} style={styles.secondaryBtn}>
                New Avatar
              </button>
              <a href={avatarUrl} download="my-avatar.glb" style={styles.button}>
                Download GLB
              </a>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { width: "100vw", height: "100vh", display: "flex", flexDirection: "column", background: "#0a0a0a", color: "#fff", fontFamily: "system-ui, sans-serif" },
  header: { padding: "20px 24px", borderBottom: "1px solid #222" },
  title: { fontSize: 20, fontWeight: 700, margin: 0 },
  subtitle: { fontSize: 13, color: "#888", marginTop: 4 },
  main: { flex: 1, display: "flex", alignItems: "center", justifyContent: "center" },
  empty: { textAlign: "center" as const },
  button: { padding: "12px 32px", borderRadius: 8, border: "none", background: "#7c3aed", color: "#fff", cursor: "pointer", fontSize: 16, fontWeight: 600, textDecoration: "none", display: "inline-block" },
  secondaryBtn: { padding: "12px 24px", borderRadius: 8, border: "1px solid #333", background: "transparent", color: "#fff", cursor: "pointer", fontSize: 14 },
  hint: { fontSize: 13, color: "#666", marginTop: 12 },
  loading: { textAlign: "center" as const },
  spinner: { width: 40, height: 40, border: "3px solid #333", borderTopColor: "#7c3aed", borderRadius: "50%", margin: "0 auto 16px", animation: "spin 1s linear infinite" },
  error: { textAlign: "center" as const, color: "#ef4444" },
  viewer: { width: "100%", height: "100%", display: "flex", flexDirection: "column" },
  actions: { display: "flex", gap: 12, padding: 16, justifyContent: "center" },
};

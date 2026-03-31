/**
 * Avatar Embed Widget — Self-contained avatar creation UI.
 *
 * This is the main entry point for the embeddable iframe widget.
 * It provides a minimal camera-capture → preview → export flow
 * that communicates with the parent window via postMessage.
 *
 * Hosted at: {subdomain}.morphaze.com/embed/avatar-editor
 * Integration: <iframe src="https://sdk.morphaze.com/embed/avatar-editor?key=ak_live_xxx" />
 *
 * PostMessage protocol:
 *   Outgoing (iframe → parent): source = "morphaze-avatar-sdk"
 *   Incoming (parent → iframe): source = "morphaze-avatar-sdk-parent"
 */

import { useState, useCallback, useEffect } from "react";
import { CaptureFlow } from "./components/CaptureFlow";
import { Preview3D } from "./components/Preview3D";
import { ExportPanel as _ExportPanel } from "./components/ExportPanel";
import { useParentComms } from "./hooks/useParentComms";
import type { AvatarResult, EmbedConfig } from "./types";

type Step = "capture" | "processing" | "preview" | "export";

/** True when the widget has a valid apiKey configured. */
function hasApiKey(config: EmbedConfig): boolean {
  return config.apiKey.length > 0;
}

export function App() {
  const [step, setStep] = useState<Step>("capture");
  const [result, setResult] = useState<AvatarResult | null>(null);
  const [config] = useState<EmbedConfig>(() => parseUrlConfig());
  const [previewImages, setPreviewImages] = useState<string[]>([]);

  const isPreviewMode = !hasApiKey(config);

  const { sendEvent } = useParentComms();

  // Notify parent that editor is loaded
  useEffect(() => {
    sendEvent("editor.loaded", undefined);
  }, [sendEvent]);

  // ---------------------------------------------------------------------------
  // Preview-mode capture: display photos locally without server round-trip
  // ---------------------------------------------------------------------------
  const handlePreviewCapture = useCallback(
    (images: Blob[]) => {
      sendEvent("capture.completed", { imageCount: images.length });
      const urls = images.map((b) => URL.createObjectURL(b));
      setPreviewImages(urls);
      setStep("preview");
    },
    [sendEvent],
  );

  // ---------------------------------------------------------------------------
  // Full-mode capture: server-backed reconstruction
  // ---------------------------------------------------------------------------
  const handleFullCapture = useCallback(
    async (images: Blob[]) => {
      setStep("processing");
      sendEvent("capture.completed", { imageCount: images.length });

      try {
        // Upload images to server via pre-signed URLs
        const session = await createSession(config.apiKey, config.mode);
        const uploadUrls = await getUploadUrls(
          config.apiKey,
          session.sessionId,
          images.length,
        );

        // Parallel upload
        await Promise.all(
          images.map((img, i) =>
            fetch(uploadUrls[i], { method: "PUT", body: img }),
          ),
        );

        // Start reconstruction
        const job = await startReconstruction(
          config.apiKey,
          session.sessionId,
          config.tier,
        );

        // Poll for completion (or use SSE in production)
        await pollJob(config.apiKey, job.jobId);
        const assets = await getAssets(config.apiKey, job.jobId);

        const avatarResult: AvatarResult = {
          jobId: job.jobId,
          glbUrl: assets.assets?.["mesh.glb"] ?? "",
          avatarId: job.jobId,
          flameParams: assets.assets?.["flame_params"] ? JSON.parse(assets.assets["flame_params"]) : undefined,
          sizeBytes: 0,
        };

        setResult(avatarResult);
        setStep("preview");
        sendEvent("avatar.created", { jobId: job.jobId });
      } catch (err) {
        sendEvent("editor.error", {
          code: "reconstruction_error",
          message: err instanceof Error ? err.message : "Unknown error",
        });
        setStep("capture");
      }
    },
    [config, sendEvent],
  );

  const handleCapture = isPreviewMode ? handlePreviewCapture : handleFullCapture;

  const handleExport = useCallback(() => {
    if (!result) return;
    sendEvent("avatar.exported", {
      url: result.glbUrl,
      avatarId: result.avatarId,
      flameParams: result.flameParams,
      sizeBytes: result.sizeBytes,
    });
  }, [result, sendEvent]);

  const handleRetake = useCallback(() => {
    setResult(null);
    setPreviewImages([]);
    setStep("capture");
  }, []);

  return (
    <div style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <span style={styles.logo}>Morphaze</span>
        <span style={styles.step}>
          {step === "capture" && "Take a photo"}
          {step === "processing" && "Creating your avatar..."}
          {step === "preview" && !isPreviewMode && "Preview your avatar"}
          {step === "preview" && isPreviewMode && "Photo captured"}
          {step === "export" && "Export"}
        </span>
      </div>

      {/* Preview-mode banner */}
      {isPreviewMode && (
        <div data-testid="preview-mode-banner" style={styles.previewBanner}>
          Browser preview mode — provide an API key for full functionality
        </div>
      )}

      {/* Main content */}
      <div style={styles.content}>
        {step === "capture" && (
          <CaptureFlow
            mode={config.mode}
            onCapture={handleCapture}
          />
        )}

        {step === "processing" && (
          <div style={styles.processing}>
            <div style={styles.spinner} />
            <p>Creating your avatar...</p>
          </div>
        )}

        {/* Full-mode 3D preview */}
        {step === "preview" && !isPreviewMode && result && (
          <Preview3D
            glbUrl={result.glbUrl}
            onExport={handleExport}
            onRetake={handleRetake}
          />
        )}

        {/* Preview-mode local photo display */}
        {step === "preview" && isPreviewMode && (
          <div style={styles.previewLocal}>
            <div style={styles.previewGrid}>
              {previewImages.map((url, i) => (
                <img
                  key={i}
                  src={url}
                  alt={`Captured photo ${i + 1}`}
                  style={styles.previewThumb}
                />
              ))}
            </div>

            <div style={styles.previewActions}>
              <button onClick={handleRetake} style={styles.secondaryButton}>
                Retake
              </button>
              <button disabled style={styles.disabledButton} title="Requires API key">
                Reconstruct 3D Avatar
              </button>
            </div>

            <p style={styles.previewHint}>
              3D reconstruction, saving, and export require an API key.
              Camera capture and local preview work without one.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// URL Config Parser
// ---------------------------------------------------------------------------

function parseUrlConfig(): EmbedConfig {
  const params = new URLSearchParams(window.location.search);
  return {
    apiKey: params.get("key") ?? "",
    mode: (params.get("mode") as "quick" | "standard" | "ultra") ?? "quick",
    tier: params.get("tier") ?? "standard",
    theme: (params.get("theme") as "light" | "dark") ?? "dark",
    headless: params.get("headless") === "true",
    locale: params.get("locale") ?? "en",
  };
}

// ---------------------------------------------------------------------------
// API Helpers (thin wrappers around fetch)
// ---------------------------------------------------------------------------

const API_BASE = "https://api.morphaze.com/v1";

async function createSession(apiKey: string, mode: string) {
  const res = await fetch(`${API_BASE}/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "X-SDK-Type": "embed",
    },
    body: JSON.stringify({ mode }),
  });
  return res.json();
}

async function getUploadUrls(apiKey: string, sessionId: string, count: number) {
  const res = await fetch(`${API_BASE}/sessions/${sessionId}/upload-urls`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ count }),
  });
  const data = await res.json();
  return data.uploadUrls as string[];
}

async function startReconstruction(apiKey: string, sessionId: string, tier: string) {
  const res = await fetch(`${API_BASE}/jobs/reconstruct`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sessionId, outputTier: tier }),
  });
  return res.json();
}

async function pollJob(apiKey: string, jobId: string, maxWaitMs = 120_000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${API_BASE}/jobs/${jobId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const job = await res.json();
    if (job.status === "completed" || job.status === "failed") return job;
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("Job timed out");
}

async function getAssets(apiKey: string, jobId: string) {
  const res = await fetch(`${API_BASE}/assets/${jobId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  return res.json();
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    background: "#0a0a0a",
    color: "#fff",
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px 16px",
    borderBottom: "1px solid #222",
  },
  logo: {
    fontWeight: 700,
    fontSize: 14,
    color: "#7c3aed",
  },
  step: {
    fontSize: 13,
    color: "#888",
  },
  content: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  processing: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
  },
  spinner: {
    width: 40,
    height: 40,
    border: "3px solid #333",
    borderTopColor: "#7c3aed",
    borderRadius: "50%",
    animation: "spin 1s linear infinite",
  },
  previewBanner: {
    padding: "8px 16px",
    background: "rgba(124, 58, 237, 0.15)",
    borderBottom: "1px solid rgba(124, 58, 237, 0.3)",
    color: "#c4b5fd",
    fontSize: 12,
    textAlign: "center" as const,
    lineHeight: 1.4,
  },
  previewLocal: {
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    gap: 16,
    padding: 24,
    width: "100%",
    maxWidth: 480,
  },
  previewGrid: {
    display: "flex",
    gap: 8,
    flexWrap: "wrap" as const,
    justifyContent: "center",
  },
  previewThumb: {
    width: 120,
    height: 160,
    objectFit: "cover" as const,
    borderRadius: 12,
    border: "2px solid #333",
  },
  previewActions: {
    display: "flex",
    gap: 12,
  },
  secondaryButton: {
    padding: "8px 24px",
    borderRadius: 8,
    border: "1px solid #7c3aed",
    background: "transparent",
    color: "#7c3aed",
    cursor: "pointer",
    fontSize: 14,
  },
  disabledButton: {
    padding: "8px 24px",
    borderRadius: 8,
    border: "none",
    background: "#333",
    color: "#666",
    cursor: "not-allowed",
    fontSize: 14,
  },
  previewHint: {
    fontSize: 12,
    color: "#888",
    textAlign: "center" as const,
    lineHeight: 1.5,
    maxWidth: 320,
  },
};

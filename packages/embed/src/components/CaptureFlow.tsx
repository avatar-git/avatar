/**
 * Camera Capture Flow — Guided photo capture for avatar creation.
 *
 * Modes:
 *   quick:    1 photo (frontal selfie)
 *   standard: 3 photos (front + left 3/4 + right 3/4)
 *   ultra:    24 photos (guided turntable with angle overlay)
 */

import { useCallback, useEffect, useRef, useState } from "react";

interface CaptureFlowProps {
  mode: "quick" | "standard" | "ultra";
  onCapture: (images: Blob[]) => void;
}

const MODE_FRAME_COUNTS = { quick: 1, standard: 3, ultra: 24 };

const ANGLE_GUIDES: Record<string, string[]> = {
  quick: ["Look straight at the camera"],
  standard: [
    "Look straight at the camera",
    "Turn your head slightly left",
    "Turn your head slightly right",
  ],
  ultra: Array.from({ length: 24 }, (_, i) => {
    const angle = i * 15;
    if (angle === 0) return "Face forward";
    if (angle <= 90) return `Turn ${angle}\u00b0 right`;
    if (angle <= 180) return `Turn to show your right profile`;
    if (angle <= 270) return `Turn ${360 - angle}\u00b0 left`;
    return `Turn to show your left profile`;
  }),
};

export function CaptureFlow({ mode, onCapture }: CaptureFlowProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [captures, setCaptures] = useState<Blob[]>([]);
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxFrames = MODE_FRAME_COUNTS[mode];
  const guides = ANGLE_GUIDES[mode];

  // Start camera
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch (err) {
        setError("Camera access denied. Please allow camera permissions.");
      }
    })();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Capture a frame
  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = Math.min(video.videoWidth, 1024);
    canvas.height = Math.min(video.videoHeight, 1024);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const newCaptures = [...captures, blob];
        setCaptures(newCaptures);

        if (newCaptures.length >= maxFrames) {
          // All frames captured — stop camera and proceed
          streamRef.current?.getTracks().forEach((t) => t.stop());
          onCapture(newCaptures);
        }
      },
      "image/webp",
      0.85,
    );
  }, [captures, maxFrames, onCapture]);

  if (error) {
    return (
      <div style={styles.error}>
        <p>{error}</p>
        <button onClick={() => window.location.reload()} style={styles.button}>
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {/* Camera preview */}
      <div style={styles.videoContainer}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={styles.video}
        />

        {/* Angle guide overlay */}
        {cameraReady && captures.length < maxFrames && (
          <div style={styles.guide}>
            <p style={styles.guideText}>
              {guides[captures.length]}
            </p>
            <p style={styles.counter}>
              {captures.length + 1} / {maxFrames}
            </p>
          </div>
        )}

        {/* Face outline guide */}
        {cameraReady && (
          <div style={styles.faceOutline} />
        )}
      </div>

      {/* Capture button */}
      {cameraReady && captures.length < maxFrames && (
        <button onClick={captureFrame} style={styles.captureButton}>
          <div style={styles.captureInner} />
        </button>
      )}

      {/* Progress dots */}
      {maxFrames > 1 && (
        <div style={styles.dots}>
          {Array.from({ length: maxFrames }, (_, i) => (
            <div
              key={i}
              style={{
                ...styles.dot,
                background: i < captures.length ? "#7c3aed" : "#333",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
    padding: 16,
  },
  videoContainer: {
    position: "relative",
    width: "100%",
    maxWidth: 400,
    aspectRatio: "3/4",
    borderRadius: 16,
    overflow: "hidden",
    background: "#111",
  },
  video: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: "scaleX(-1)", // Mirror for selfie
  },
  guide: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: "12px 16px",
    background: "linear-gradient(transparent, rgba(0,0,0,0.8))",
    textAlign: "center",
  },
  guideText: { fontSize: 14, fontWeight: 500, color: "#fff" },
  counter: { fontSize: 12, color: "#888", marginTop: 4 },
  faceOutline: {
    position: "absolute",
    top: "15%",
    left: "20%",
    width: "60%",
    height: "55%",
    border: "2px dashed rgba(124, 58, 237, 0.5)",
    borderRadius: "50%",
    pointerEvents: "none",
  },
  captureButton: {
    width: 64,
    height: 64,
    borderRadius: "50%",
    border: "3px solid #7c3aed",
    background: "transparent",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  captureInner: {
    width: 48,
    height: 48,
    borderRadius: "50%",
    background: "#7c3aed",
    transition: "transform 0.1s",
  },
  dots: {
    display: "flex",
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: "50%",
    transition: "background 0.2s",
  },
  error: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 16,
    padding: 32,
    textAlign: "center",
  },
  button: {
    padding: "8px 24px",
    borderRadius: 8,
    border: "none",
    background: "#7c3aed",
    color: "#fff",
    cursor: "pointer",
    fontSize: 14,
  },
};

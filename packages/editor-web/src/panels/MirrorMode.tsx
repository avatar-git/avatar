/**
 * Mirror Mode Panel — Toggle real-time face tracking from webcam to avatar.
 *
 * When enabled, the user's webcam captures face expressions via MediaPipe
 * FaceLandmarker, which returns ARKit-compatible 52 blendshape weights.
 * These weights drive the avatar's morph targets in real-time at 30fps.
 *
 * The webcam preview is shown as a small picture-in-picture overlay.
 */

import { useEffect, useRef, type CSSProperties } from 'react';

interface MirrorModeProps {
  /** Whether face tracking is currently active */
  isTracking: boolean;
  /** Callback to toggle tracking on/off */
  onToggle: () => void;
  /** Current FPS measurement */
  fps: number;
  /** Detection confidence [0, 1] */
  confidence?: number;
  /** Error message if tracking failed */
  error: string | null;
  /** Video element ref for webcam preview */
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

export function MirrorMode({
  isTracking,
  onToggle,
  fps,
  confidence,
  error,
  videoRef,
}: MirrorModeProps) {
  const previewRef = useRef<HTMLVideoElement>(null);

  // Mirror the tracking video into the preview element
  useEffect(() => {
    if (isTracking && videoRef.current && previewRef.current) {
      previewRef.current.srcObject = videoRef.current.srcObject;
      previewRef.current.play().catch(() => {
        // Autoplay may be blocked; user interaction will fix it
      });
    } else if (previewRef.current) {
      previewRef.current.srcObject = null;
    }
  }, [isTracking, videoRef]);

  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Mirror Mode</h3>

      <button
        style={{
          ...styles.toggleBtn,
          ...(isTracking ? styles.toggleActive : {}),
        }}
        onClick={onToggle}
      >
        <span style={styles.toggleIcon}>{isTracking ? '\u23F8' : '\u25B6'}</span>
        <span>{isTracking ? 'Stop Tracking' : 'Start Face Tracking'}</span>
      </button>

      {error && (
        <div style={styles.error}>{error}</div>
      )}

      {isTracking && (
        <>
          <div style={styles.stats}>
            <span style={styles.statLabel}>FPS:</span>
            <span style={{
              ...styles.statValue,
              color: fps >= 25 ? '#4ade80' : fps >= 15 ? '#facc15' : '#f87171',
            }}>
              {fps}
            </span>
            {confidence !== undefined && (
              <>
                <span style={{ ...styles.statLabel, marginLeft: 12 }}>Conf:</span>
                <span style={styles.statValue}>{(confidence * 100).toFixed(0)}%</span>
              </>
            )}
          </div>

          <div style={styles.previewContainer}>
            <video
              ref={previewRef}
              muted
              playsInline
              style={styles.preview}
            />
          </div>

          <p style={styles.hint}>
            Your face drives the avatar in real-time. Move your head, blink, smile!
          </p>
        </>
      )}
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  container: {
    padding: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  toggleBtn: {
    width: '100%',
    padding: '10px 14px',
    border: '1px solid #333',
    borderRadius: 8,
    background: '#1a1a2e',
    color: '#ccc',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 13,
    fontWeight: 500,
    transition: 'all 0.2s ease',
  },
  toggleActive: {
    background: '#1e3a5f',
    borderColor: '#3b82f6',
    color: '#fff',
  },
  toggleIcon: {
    fontSize: 16,
  },
  error: {
    marginTop: 8,
    padding: '6px 10px',
    borderRadius: 6,
    background: '#3b1111',
    color: '#f87171',
    fontSize: 12,
  },
  stats: {
    marginTop: 8,
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 12,
  },
  statLabel: {
    color: '#888',
  },
  statValue: {
    color: '#ddd',
    fontFamily: 'monospace',
    fontWeight: 600,
  },
  previewContainer: {
    marginTop: 8,
    borderRadius: 8,
    overflow: 'hidden',
    border: '1px solid #333',
    aspectRatio: '4/3',
  },
  preview: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    transform: 'scaleX(-1)', // Mirror the webcam horizontally
  },
  hint: {
    marginTop: 6,
    fontSize: 11,
    color: '#666',
    lineHeight: 1.4,
  },
};

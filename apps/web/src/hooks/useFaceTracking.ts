/**
 * useFaceTracking — Real-time browser face tracking via MediaPipe FaceLandmarker.
 *
 * Uses MediaPipe's built-in `outputFaceBlendshapes: true` which returns ARKit-compatible
 * 52 blendshape weights directly — no manual landmark-to-blendshape conversion needed.
 *
 * Also extracts head rotation from `outputFacialTransformationMatrixes`.
 *
 * Runs entirely in the browser at 30fps via requestAnimationFrame — no server round-trip.
 * The server WebSocket path (livelink_face) is for remote tracking apps (iOS ARKit -> server -> browser).
 *
 * Performance budget: <8ms per frame on Tier 1 devices (M1+, RTX 3060+).
 */

import { useRef, useState, useCallback, useEffect } from "react";

// ---- Types ----

export interface FaceTrackingFrame {
  /** ARKit 52 blendshape weights keyed by name (e.g. "eyeBlinkLeft" -> 0.7) */
  blendshapes: Record<string, number>;
  /** Head rotation from the facial transformation matrix */
  headRotation: { pitch: number; yaw: number; roll: number };
  /** Detection confidence [0, 1] */
  confidence: number;
  /** Frame timestamp in milliseconds (performance.now) */
  timestamp: number;
}

export interface FaceTrackingState {
  /** Start face tracking from the user's webcam. Requests camera permission. */
  start: () => Promise<void>;
  /** Stop tracking and release the webcam stream. */
  stop: () => void;
  /** Whether tracking is currently active */
  isTracking: boolean;
  /** The most recent tracking frame (null before first detection) */
  currentFrame: FaceTrackingFrame | null;
  /** Measured frames per second */
  fps: number;
  /** Error message if initialization or tracking failed */
  error: string | null;
  /** The video element (for optional preview display) */
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

// ---- Constants ----

const TARGET_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;

/**
 * Temporal smoothing factor (exponential moving average).
 * 0 = no smoothing (raw values), closer to 1 = heavier smoothing.
 * 0.3 provides jitter reduction without noticeable latency.
 */
const SMOOTHING_ALPHA = 0.3;

// ---- Hook ----

export function useFaceTracking(): FaceTrackingState {
  const [isTracking, setIsTracking] = useState(false);
  const [currentFrame, setCurrentFrame] = useState<FaceTrackingFrame | null>(null);
  const [fps, setFps] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const trackingRef = useRef(false);
  const prevBlendshapesRef = useRef<Record<string, number> | null>(null);

  // FPS measurement
  const fpsFrameCountRef = useRef(0);
  const fpsLastTimeRef = useRef(0);

  /**
   * Initialize MediaPipe FaceLandmarker with VIDEO running mode.
   * This mode is optimized for sequential video frames and enables
   * temporal consistency between detections.
   */
  const initLandmarker = useCallback(async () => {
    if (landmarkerRef.current) return;

    const vision = await import("@mediapipe/tasks-vision");
    const { FaceLandmarker, FilesetResolver } = vision;

    const wasmFileset = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
    );

    landmarkerRef.current = await FaceLandmarker.createFromOptions(wasmFileset, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });
  }, []);

  /**
   * Apply exponential moving average smoothing to blendshape weights.
   * Reduces jitter while preserving responsiveness.
   */
  const smoothBlendshapes = useCallback(
    (
      current: Record<string, number>,
      prev: Record<string, number> | null
    ): Record<string, number> => {
      if (!prev) return current;
      const result: Record<string, number> = {};
      for (const [name, value] of Object.entries(current)) {
        const prevValue = prev[name] ?? 0;
        result[name] = SMOOTHING_ALPHA * prevValue + (1 - SMOOTHING_ALPHA) * value;
      }
      return result;
    },
    []
  );

  /**
   * Extract Euler angles (pitch, yaw, roll) from a 4x4 row-major transformation matrix.
   */
  const extractEulerAngles = useCallback(
    (m: Float32Array): { pitch: number; yaw: number; roll: number } => {
      // Row-major 4x4 matrix
      const r02 = m[2];
      const r10 = m[4], r11 = m[5], r12 = m[6];
      const r22 = m[10];

      const pitch = Math.asin(-r12);
      const yaw = Math.atan2(r02, r22);
      const roll = Math.atan2(r10, r11);

      return { pitch, yaw, roll };
    },
    []
  );

  const start = useCallback(async () => {
    if (trackingRef.current) return;

    try {
      setError(null);

      // 1. Request webcam
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user",
          frameRate: { ideal: 30 },
        },
        audio: false,
      });
      streamRef.current = stream;

      // 2. Create or reuse video element
      if (!videoRef.current) {
        videoRef.current = document.createElement("video");
      }
      const video = videoRef.current;
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;

      await video.play();

      // Wait for video to produce frames
      await new Promise<void>((resolve) => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          resolve();
          return;
        }
        const onLoadedData = () => {
          video.removeEventListener("loadeddata", onLoadedData);
          resolve();
        };
        video.addEventListener("loadeddata", onLoadedData);
      });

      // 3. Initialize MediaPipe
      await initLandmarker();

      // 4. Start processing loop
      trackingRef.current = true;
      setIsTracking(true);
      prevBlendshapesRef.current = null;
      fpsFrameCountRef.current = 0;
      fpsLastTimeRef.current = performance.now();

      let lastFrameTime = 0;

      const processFrame = (timestamp: number) => {
        if (!trackingRef.current) return;

        // Throttle to target FPS
        if (timestamp - lastFrameTime < FRAME_INTERVAL_MS) {
          animFrameRef.current = requestAnimationFrame(processFrame);
          return;
        }
        lastFrameTime = timestamp;

        try {
          const landmarker = landmarkerRef.current;
          if (!landmarker || !video || video.videoWidth === 0) {
            animFrameRef.current = requestAnimationFrame(processFrame);
            return;
          }

          // MediaPipe detectForVideo requires a monotonically increasing timestamp in ms
          const result = landmarker.detectForVideo(video, timestamp);

          if (
            result.faceBlendshapes &&
            result.faceBlendshapes.length > 0 &&
            result.faceBlendshapes[0].categories
          ) {
            // Extract blendshape weights — MediaPipe returns ARKit-compatible names
            const rawBlendshapes: Record<string, number> = {};
            for (const cat of result.faceBlendshapes[0].categories) {
              // Skip the "_neutral" category that MediaPipe includes
              if (cat.categoryName === "_neutral") continue;
              rawBlendshapes[cat.categoryName] = cat.score;
            }

            // Apply temporal smoothing
            const smoothed = smoothBlendshapes(rawBlendshapes, prevBlendshapesRef.current);
            prevBlendshapesRef.current = smoothed;

            // Extract head rotation
            let headRotation = { pitch: 0, yaw: 0, roll: 0 };
            if (result.facialTransformationMatrixes?.[0]) {
              headRotation = extractEulerAngles(result.facialTransformationMatrixes[0].data);
            }

            // Compute confidence from mean blendshape score
            const scores = Object.values(smoothed);
            const meanScore = scores.length > 0
              ? scores.reduce((a, b) => a + b, 0) / scores.length
              : 0;
            const confidence = Math.min(1.0, 0.5 + meanScore * 2.0);

            const frame: FaceTrackingFrame = {
              blendshapes: smoothed,
              headRotation,
              confidence,
              timestamp: performance.now(),
            };

            setCurrentFrame(frame);
          }

          // FPS measurement
          fpsFrameCountRef.current++;
          const elapsed = timestamp - fpsLastTimeRef.current;
          if (elapsed >= 1000) {
            setFps(Math.round((fpsFrameCountRef.current * 1000) / elapsed));
            fpsFrameCountRef.current = 0;
            fpsLastTimeRef.current = timestamp;
          }
        } catch (err) {
          // Transient frame errors — skip and continue
          console.warn("[useFaceTracking] Frame processing error:", err);
        }

        animFrameRef.current = requestAnimationFrame(processFrame);
      };

      animFrameRef.current = requestAnimationFrame(processFrame);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to start face tracking";
      setError(msg);
      setIsTracking(false);
      trackingRef.current = false;
    }
  }, [initLandmarker, smoothBlendshapes, extractEulerAngles]);

  const stop = useCallback(() => {
    trackingRef.current = false;
    setIsTracking(false);
    setCurrentFrame(null);
    setFps(0);
    prevBlendshapesRef.current = null;

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    // Release webcam stream
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    // Clear video source
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stop();
      if (landmarkerRef.current && typeof landmarkerRef.current.close === "function") {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [stop]);

  return {
    start,
    stop,
    isTracking,
    currentFrame,
    fps,
    error,
    videoRef,
  };
}

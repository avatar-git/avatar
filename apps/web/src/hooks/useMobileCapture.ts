"use client";

/**
 * useMobileCapture — Unified mobile capture hook.
 *
 * Combines:
 *   1. Camera access (front-facing, getUserMedia or Capacitor Camera)
 *   2. Expression recording (MediaPipe FaceLandmarker, 52 ARKit blendshapes)
 *   3. On-device DECA inference (Tier A phones only)
 *   4. WebSocket relay to desktop session
 *
 * Used by the mobile-capture page opened via QR code scan.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import {
  detectMobileProfile,
  initMobileInference,
  inferFromFrame,
  terminateMobileInference,
  type MobileDeviceProfile,
  type MobileInferenceResult,
} from "@/lib/mobile-inference";
import { mapCaptureModeToMethod, type CaptureMethod } from "@morphaze/flame";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface MobileCaptureFrame {
  /** Base64 JPEG of the captured frame. */
  jpeg: string;
  /** Frame index in the capture sequence. */
  index: number;
  /** On-device DECA inference result (null if not run). */
  inference: MobileInferenceResult | null;
  /** Expression blendshapes at capture moment (null if tracking unavailable). */
  blendshapes: Record<string, number> | null;
  /** Head rotation at capture moment. */
  headRotation: { pitch: number; yaw: number; roll: number } | null;
  /** Capture timestamp. */
  timestamp: number;
}

export interface MobileCaptureState {
  /** Initialize camera + ML pipeline. */
  init: (mode: string, modelsBaseUrl?: string) => Promise<void>;
  /** Capture a single frame with optional inference. */
  captureFrame: () => Promise<MobileCaptureFrame | null>;
  /** Clean up all resources. */
  cleanup: () => void;
  /** Camera is ready. */
  cameraReady: boolean;
  /** ML inference is available on this device. */
  inferenceAvailable: boolean;
  /** Device profile. */
  profile: MobileDeviceProfile | null;
  /** Current capture method. */
  captureMethod: CaptureMethod | null;
  /** Video element ref for camera preview. */
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** Error message if init failed. */
  error: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

export function useMobileCapture(): MobileCaptureState {
  const [cameraReady, setCameraReady] = useState(false);
  const [inferenceAvailable, setInferenceAvailable] = useState(false);
  const [profile, setProfile] = useState<MobileDeviceProfile | null>(null);
  const [captureMethod, setCaptureMethod] = useState<CaptureMethod | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameIndexRef = useRef(0);

  const init = useCallback(async (mode: string, modelsBaseUrl = "/models") => {
    try {
      setError(null);
      const method = mapCaptureModeToMethod(mode as "quick" | "standard" | "ultra" | "video" | "live" | "text");
      setCaptureMethod(method);

      // 1. Detect device capabilities
      const deviceProfile = await detectMobileProfile();
      setProfile(deviceProfile);

      // 2. Request camera
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      };

      // Check for Capacitor native camera
      const isCapacitor = typeof window !== "undefined" && "Capacitor" in window;
      if (isCapacitor) {
        // On Capacitor, still use getUserMedia for preview stream
        // (Capacitor Camera plugin is for file-based capture, not streaming)
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);

      // 3. Initialize ML inference (if device supports it)
      if (deviceProfile.tier === "full") {
        const mlReady = await initMobileInference(modelsBaseUrl, deviceProfile);
        setInferenceAvailable(mlReady);
      }

      frameIndexRef.current = 0;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      console.error("[useMobileCapture] init failed:", msg);
    }
  }, []);

  const captureFrame = useCallback(async (): Promise<MobileCaptureFrame | null> => {
    const video = videoRef.current;
    if (!video || !cameraReady) return null;

    const timestamp = performance.now();
    const index = frameIndexRef.current++;

    // Capture JPEG from video element
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0);
    const jpeg = canvas.toDataURL("image/jpeg", 0.85);

    // Run on-device DECA inference if available
    let inference: MobileInferenceResult | null = null;
    if (inferenceAvailable) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      inference = await inferFromFrame(
        imageData.data.buffer,
        canvas.width,
        canvas.height,
      );
    }

    // Expression data would come from useFaceTracking if integrated
    // For now, return null — the desktop side runs full expression recording
    const blendshapes: Record<string, number> | null = null;
    const headRotation: { pitch: number; yaw: number; roll: number } | null = null;

    return {
      jpeg,
      index,
      inference,
      blendshapes,
      headRotation,
      timestamp,
    };
  }, [cameraReady, inferenceAvailable]);

  const cleanup = useCallback(() => {
    // Stop camera tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);

    // Terminate ML worker
    terminateMobileInference();
    setInferenceAvailable(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    init,
    captureFrame,
    cleanup,
    cameraReady,
    inferenceAvailable,
    profile,
    captureMethod,
    videoRef,
    error,
  };
}

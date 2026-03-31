"use client";

/**
 * useExpressionRecording — Capture ARKit 52 blendshape time series
 * alongside photo/video capture in any capture mode.
 *
 * Wraps `useFaceTracking` and `ExpressionRecordingBuffer` to provide a
 * composable recording API that any capture component can use.
 *
 * Usage:
 *   const { startRecording, stopRecording, isRecording, recording } = useExpressionRecording("quick_selfie");
 *   // Start when capture begins
 *   await startRecording();
 *   // ... user takes photo / records video ...
 *   const result = stopRecording();
 *   // result is ExpressionRecording with frames, bestNeutralIndex, etc.
 */

import { useRef, useState, useCallback, useEffect } from "react";
import { useFaceTracking, type FaceTrackingFrame } from "./useFaceTracking";
import {
  ExpressionRecordingBuffer,
  computeExpressionConfidence,
  type ExpressionRecording,
  type CaptureMethod,
} from "@morphaze/flame";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ExpressionRecordingState {
  /** Start recording expression data (also starts face tracking). */
  startRecording: () => Promise<void>;
  /** Stop recording and return the completed ExpressionRecording. */
  stopRecording: () => ExpressionRecording | null;
  /** Whether expression recording is currently active. */
  isRecording: boolean;
  /** The completed recording (available after stopRecording). */
  recording: ExpressionRecording | null;
  /** Most recent tracking frame (for live preview). */
  currentFrame: FaceTrackingFrame | null;
  /** Measured FPS. */
  fps: number;
  /** Confidence score of the recording so far [0, 1]. */
  liveConfidence: number;
  /** Error if recording failed to start. */
  error: string | null;
  /** Video element ref (for displaying camera preview). */
  videoRef: React.RefObject<HTMLVideoElement | null>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** Maximum frames to buffer per recording session (30fps × 60s = 1800). */
const MAX_FRAMES = 1800;

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

export function useExpressionRecording(
  captureMethod: CaptureMethod,
): ExpressionRecordingState {
  const tracking = useFaceTracking();
  const bufferRef = useRef<ExpressionRecordingBuffer | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recording, setRecording] = useState<ExpressionRecording | null>(null);
  const [liveConfidence, setLiveConfidence] = useState(0);

  // Pipe tracking frames into the recording buffer
  useEffect(() => {
    if (!isRecording || !tracking.currentFrame || !bufferRef.current) return;

    const frame = tracking.currentFrame;
    bufferRef.current.addFrame({
      timestamp: frame.timestamp,
      blendshapes: frame.blendshapes,
      headRotation: frame.headRotation,
      confidence: frame.confidence,
    });

    // Update live confidence every 10 frames
    if (bufferRef.current.length % 10 === 0) {
      const partial = bufferRef.current.getRecording();
      setLiveConfidence(computeExpressionConfidence(partial));
    }
  }, [isRecording, tracking.currentFrame]);

  const startRecording = useCallback(async () => {
    // Initialize buffer
    bufferRef.current = new ExpressionRecordingBuffer(MAX_FRAMES, captureMethod);
    setRecording(null);
    setLiveConfidence(0);

    // Start face tracking (requests camera permission if needed)
    await tracking.start();
    setIsRecording(true);
  }, [captureMethod, tracking]);

  const stopRecording = useCallback((): ExpressionRecording | null => {
    setIsRecording(false);

    // Stop face tracking
    tracking.stop();

    // Finalize the recording
    if (!bufferRef.current || bufferRef.current.length === 0) {
      return null;
    }

    const result = bufferRef.current.getRecording();
    setRecording(result);
    setLiveConfidence(computeExpressionConfidence(result));
    return result;
  }, [tracking]);

  return {
    startRecording,
    stopRecording,
    isRecording,
    recording,
    currentFrame: tracking.currentFrame,
    fps: tracking.fps,
    liveConfidence,
    error: tracking.error,
    videoRef: tracking.videoRef,
  };
}

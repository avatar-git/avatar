"use client";

/**
 * LiveCameraCapture — Real-time face tracking with expression mirroring
 *
 * Persistent webcam feed that tracks face in real-time.
 * Shows blendshape indicators, FPS counter, and tracking confidence.
 * Supports "Mirror Mode" for live avatar expression mirroring.
 * "Record" captures a session of face tracking data for playback.
 */

import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import CaptureQualityIndicator from "./CaptureQualityIndicator";

/** Simulated blendshape values (52 ARKit blendshapes reduced to key indicators). */
interface BlendshapeIndicators {
  browUp: number;
  browDown: number;
  eyeBlinkL: number;
  eyeBlinkR: number;
  mouthOpen: number;
  mouthSmile: number;
  jawOpen: number;
  cheekPuff: number;
}

/** A single tracking frame with timestamp and blendshape data. */
export interface TrackingFrame {
  timestamp: number;
  blendshapes: BlendshapeIndicators;
  confidence: number;
}

interface Props {
  /** Called with recorded tracking session data and a snapshot photo for texture projection. */
  onSessionRecorded?: (frames: TrackingFrame[], bestPhoto: ImageData) => void;
  /** Called each frame with live blendshape data for avatar mirroring. */
  onLiveFrame?: (frame: TrackingFrame) => void;
}

/** Default blendshape values. */
const DEFAULT_BLENDSHAPES: BlendshapeIndicators = {
  browUp: 0,
  browDown: 0,
  eyeBlinkL: 0,
  eyeBlinkR: 0,
  mouthOpen: 0,
  mouthSmile: 0,
  jawOpen: 0,
  cheekPuff: 0,
};

/** Blendshape display labels and colors. */
const BLENDSHAPE_CONFIG: { key: keyof BlendshapeIndicators; label: string; color: string }[] = [
  { key: "browUp", label: "Brow Up", color: "bg-cyan-500" },
  { key: "browDown", label: "Brow Down", color: "bg-cyan-400" },
  { key: "eyeBlinkL", label: "Blink L", color: "bg-indigo-500" },
  { key: "eyeBlinkR", label: "Blink R", color: "bg-indigo-400" },
  { key: "mouthOpen", label: "Mouth", color: "bg-violet-500" },
  { key: "mouthSmile", label: "Smile", color: "bg-violet-400" },
  { key: "jawOpen", label: "Jaw", color: "bg-pink-500" },
  { key: "cheekPuff", label: "Cheek", color: "bg-pink-400" },
];

export default function LiveCameraCapture({ onSessionRecorded, onLiveFrame }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const fpsFramesRef = useRef<number[]>([]);
  const sessionFramesRef = useRef<TrackingFrame[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [mirrorMode, setMirrorMode] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [fps, setFps] = useState(0);
  const [confidence, setConfidence] = useState(0);
  const [blendshapes, setBlendshapes] = useState<BlendshapeIndicators>(DEFAULT_BLENDSHAPES);
  const [recordedFrameCount, setRecordedFrameCount] = useState(0);
  const [trackingReady, setTrackingReady] = useState(false);

  // Start webcam
  useEffect(() => {
    let stream: MediaStream | null = null;
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          // Start tracking loop after stream is ready
          setTrackingReady(true);
        }
      } catch {
        setError("Camera access required for live face tracking.");
      }
    };
    start();
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Real-time tracking loop using requestAnimationFrame
  useEffect(() => {
    if (!trackingReady) return;

    const trackingLoop = () => {
      const now = performance.now();

      // FPS calculation
      fpsFramesRef.current.push(now);
      // Keep only frames from the last second
      fpsFramesRef.current = fpsFramesRef.current.filter((t) => now - t < 1000);
      setFps(fpsFramesRef.current.length);

      // Face tracking placeholder:
      // Real implementation would use MediaPipe FaceMesh or similar here.
      // For now, generate simulated data based on time to demonstrate the UI.
      const t = now / 1000;
      const simulatedConfidence = 0.85 + Math.sin(t * 0.5) * 0.1;
      setConfidence(Math.max(0, Math.min(1, simulatedConfidence)));

      const simulatedBlendshapes: BlendshapeIndicators = {
        browUp: Math.max(0, Math.sin(t * 1.2) * 0.5 + 0.2),
        browDown: Math.max(0, Math.cos(t * 0.8) * 0.3),
        eyeBlinkL: Math.max(0, Math.sin(t * 3.0) > 0.95 ? 1 : 0),
        eyeBlinkR: Math.max(0, Math.sin(t * 3.0 + 0.1) > 0.95 ? 1 : 0),
        mouthOpen: Math.max(0, Math.sin(t * 1.5) * 0.4 + 0.1),
        mouthSmile: Math.max(0, Math.cos(t * 0.7) * 0.6 + 0.2),
        jawOpen: Math.max(0, Math.sin(t * 1.5) * 0.3),
        cheekPuff: Math.max(0, Math.sin(t * 0.4) * 0.2),
      };
      setBlendshapes(simulatedBlendshapes);

      const frame: TrackingFrame = {
        timestamp: now,
        blendshapes: simulatedBlendshapes,
        confidence: simulatedConfidence,
      };

      // Send live frame for avatar mirroring
      if (mirrorMode && onLiveFrame) {
        onLiveFrame(frame);
      }

      // Record frame if session recording is active
      if (isRecording) {
        sessionFramesRef.current.push(frame);
        setRecordedFrameCount(sessionFramesRef.current.length);
      }

      rafRef.current = requestAnimationFrame(trackingLoop);
    };

    rafRef.current = requestAnimationFrame(trackingLoop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [trackingReady, mirrorMode, isRecording, onLiveFrame]);

  const startRecording = useCallback(() => {
    sessionFramesRef.current = [];
    setRecordedFrameCount(0);
    setIsRecording(true);
  }, []);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    const frames = [...sessionFramesRef.current];
    if (onSessionRecorded && frames.length > 0) {
      // Capture a snapshot from the live video feed for texture projection
      let bestPhoto: ImageData;
      const video = videoRef.current;
      if (video && video.videoWidth > 0 && video.videoHeight > 0) {
        const snapCanvas = document.createElement("canvas");
        snapCanvas.width = video.videoWidth;
        snapCanvas.height = video.videoHeight;
        const ctx = snapCanvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0);
          bestPhoto = ctx.getImageData(0, 0, snapCanvas.width, snapCanvas.height);
        } else {
          bestPhoto = new ImageData(224, 224);
        }
      } else {
        bestPhoto = new ImageData(224, 224);
      }
      onSessionRecorded(frames, bestPhoto);
    }
  }, [onSessionRecorded]);

  // Confidence color
  const confidenceColor =
    confidence >= 0.9
      ? "text-green-400"
      : confidence >= 0.7
        ? "text-yellow-400"
        : "text-red-400";

  const confidenceBg =
    confidence >= 0.9
      ? "bg-green-500"
      : confidence >= 0.7
        ? "bg-yellow-500"
        : "bg-red-500";

  // Derive quality scores for CaptureQualityIndicator from live tracking data
  const qualityScores = useMemo(() => {
    // Sharpness: based on FPS — higher FPS means better capture conditions
    const blurScore = Math.min(1, fps / 30);
    // Lighting: approximate from confidence — well-lit faces track better
    const lightingScore = confidence;
    // Angle: estimate from blendshape symmetry — asymmetric values suggest off-angle
    const asymmetry = Math.abs(blendshapes.eyeBlinkL - blendshapes.eyeBlinkR);
    const angleScore = Math.max(0, 1 - asymmetry * 2);
    return { blurScore, lightingScore, angleScore };
  }, [fps, confidence, blendshapes.eyeBlinkL, blendshapes.eyeBlinkR]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-12">
        <div className="glass-panel px-6 py-4 rounded-xl text-amber-400 text-sm text-center max-w-sm">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6 py-6">
      {/* Coming Soon badge — tracking is simulated */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30"
      >
        <span className="text-xs font-medium text-amber-400">
          Coming Soon: Real face tracking (MediaPipe integration in progress)
        </span>
      </motion.div>

      {/* Main layout: video + blendshapes side by side on larger screens */}
      <div className="flex flex-col sm:flex-row gap-4 items-start">
        {/* Video feed */}
        <div className="relative w-80 h-60 sm:w-96 sm:h-72 rounded-2xl overflow-hidden border border-white/10 bg-slate-900">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${mirrorMode ? "scale-x-[-1]" : ""}`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {/* Face tracking overlay — center guide */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-44 sm:w-40 sm:h-52 border border-white/10 rounded-[50%]" />
          </div>

          {/* Top-left: FPS counter */}
          <div className="absolute top-3 left-3 glass-panel px-2.5 py-1 rounded-lg flex items-center gap-1.5">
            <div className={`w-1.5 h-1.5 rounded-full ${fps >= 25 ? "bg-green-500" : fps >= 15 ? "bg-yellow-500" : "bg-red-500"}`} />
            <span className="text-[10px] font-mono text-slate-300">{fps} FPS</span>
          </div>

          {/* Top-right: Confidence */}
          <div className="absolute top-3 right-3 glass-panel px-2.5 py-1 rounded-lg flex items-center gap-1.5">
            <div className={`w-1.5 h-1.5 rounded-full ${confidenceBg}`} />
            <span className={`text-[10px] font-mono ${confidenceColor}`}>
              {Math.round(confidence * 100)}%
            </span>
          </div>

          {/* Recording indicator */}
          {isRecording && (
            <div className="absolute bottom-3 left-3 flex items-center gap-2">
              <motion.div
                animate={{ opacity: [1, 0.3, 1] }}
                transition={{ repeat: Infinity, duration: 1 }}
                className="w-3 h-3 rounded-full bg-red-500"
              />
              <span className="text-xs font-medium text-white bg-black/40 px-2 py-0.5 rounded-full">
                {recordedFrameCount} frames
              </span>
            </div>
          )}
        </div>

        {/* Capture quality indicator — real-time feedback */}
        <div className="hidden sm:block">
          <CaptureQualityIndicator
            blurScore={qualityScores.blurScore}
            lightingScore={qualityScores.lightingScore}
            angleScore={qualityScores.angleScore}
          />
        </div>

        {/* Blendshape indicators panel */}
        <div className="glass-panel p-4 rounded-xl w-80 sm:w-48 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            Blendshapes
          </h3>
          {BLENDSHAPE_CONFIG.map(({ key, label, color }) => (
            <div key={key} className="flex items-center gap-2 text-[11px]">
              <span className="w-14 text-slate-500 truncate">{label}</span>
              <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  className={`h-full rounded-full ${color}`}
                  animate={{ width: `${Math.round(blendshapes[key] * 100)}%` }}
                  transition={{ duration: 0.05 }}
                />
              </div>
              <span className="w-7 text-end text-slate-600 font-mono text-[9px]">
                {blendshapes[key].toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {/* Mirror Mode toggle */}
        <button
          onClick={() => setMirrorMode(!mirrorMode)}
          className={`
            px-4 py-2 rounded-full text-sm font-medium
            border transition-all duration-200
            ${mirrorMode
              ? "text-indigo-400 border-indigo-500/40 bg-indigo-500/10"
              : "text-slate-400 border-white/10 bg-white/5 hover:bg-white/8"
            }
          `}
        >
          {mirrorMode ? "Mirror: ON" : "Mirror: OFF"}
        </button>

        {/* Record toggle */}
        <AnimatePresence mode="wait">
          {!isRecording ? (
            <motion.button
              key="start-record"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={startRecording}
              className="px-6 py-2.5 rounded-full text-sm font-medium text-white
                         bg-gradient-to-r from-red-500 to-pink-500
                         hover:from-red-400 hover:to-pink-400
                         shadow-lg shadow-red-500/25 transition-all duration-200"
            >
              Record Session
            </motion.button>
          ) : (
            <motion.button
              key="stop-record"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={stopRecording}
              className="px-6 py-2.5 rounded-full text-sm font-medium text-white
                         bg-red-600 hover:bg-red-500
                         shadow-lg shadow-red-500/25 transition-all duration-200
                         ring-2 ring-red-500/50 ring-offset-2 ring-offset-slate-950"
            >
              Stop ({recordedFrameCount})
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Instructions */}
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="text-xs text-slate-500 text-center max-w-sm"
      >
        Face the camera and move your head naturally. Blendshape data
        updates in real-time. Toggle Mirror Mode to see your avatar react live.
      </motion.p>
    </div>
  );
}

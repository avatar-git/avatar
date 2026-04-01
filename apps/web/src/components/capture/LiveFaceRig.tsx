"use client";

/**
 * LiveFaceRig — Scaffold for real-time face rig with ARKit blendshape output.
 *
 * Provides:
 * 1. Webcam feed display via the existing useFaceTracking hook
 * 2. MediaPipe Face Mesh landmark detection (52 ARKit blendshapes)
 * 3. Blendshape weight output (onBlendshapeFrame callback)
 * 4. Simple UI showing detected expressions with real-time bar visualization
 *
 * This is a SCAFFOLD — it does not drive a 3D mesh yet. It outputs blendshape
 * weights that can be consumed by an R3F avatar component to drive morph targets.
 */

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { useFaceTracking, type FaceTrackingFrame } from "@/hooks/useFaceTracking";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Full 52 ARKit blendshape weights (subset shown in UI) */
export interface ARKitBlendshapes {
  [name: string]: number;
}

/** Detected expression label derived from blendshape analysis */
export type DetectedExpression =
  | "neutral"
  | "smile"
  | "frown"
  | "surprise"
  | "blink"
  | "mouth-open"
  | "kiss"
  | "squint";

/** A single rig frame emitted to consumers */
export interface RigFrame {
  /** All 52 ARKit blendshape weights */
  blendshapes: ARKitBlendshapes;
  /** Head rotation (Euler angles in radians) */
  headRotation: { pitch: number; yaw: number; roll: number };
  /** Dominant detected expression */
  expression: DetectedExpression;
  /** Detection confidence [0, 1] */
  confidence: number;
  /** Timestamp (performance.now) */
  timestamp: number;
}

interface Props {
  /** Called each frame with rig data — wire this to your R3F avatar morph targets */
  onRigFrame?: (frame: RigFrame) => void;
  /** Show/hide the blendshape panel (default: true) */
  showBlendshapes?: boolean;
  /** Show/hide the expression label (default: true) */
  showExpression?: boolean;
  /** Compact mode — smaller video feed for embedding in sidebars */
  compact?: boolean;
}

// ---------------------------------------------------------------------------
// Expression detection from blendshape weights
// ---------------------------------------------------------------------------

/** Key blendshapes grouped for display */
const DISPLAY_BLENDSHAPES: { key: string; label: string; color: string }[] = [
  { key: "browInnerUp", label: "Brow Up", color: "bg-cyan-500" },
  { key: "browDownLeft", label: "Brow Down", color: "bg-cyan-400" },
  { key: "eyeBlinkLeft", label: "Blink L", color: "bg-indigo-500" },
  { key: "eyeBlinkRight", label: "Blink R", color: "bg-indigo-400" },
  { key: "eyeSquintLeft", label: "Squint L", color: "bg-blue-500" },
  { key: "eyeSquintRight", label: "Squint R", color: "bg-blue-400" },
  { key: "mouthSmileLeft", label: "Smile L", color: "bg-violet-500" },
  { key: "mouthSmileRight", label: "Smile R", color: "bg-violet-400" },
  { key: "mouthFrownLeft", label: "Frown L", color: "bg-rose-500" },
  { key: "mouthFrownRight", label: "Frown R", color: "bg-rose-400" },
  { key: "jawOpen", label: "Jaw Open", color: "bg-pink-500" },
  { key: "mouthPucker", label: "Pucker", color: "bg-amber-500" },
  { key: "cheekPuff", label: "Cheek Puff", color: "bg-emerald-500" },
  { key: "tongueOut", label: "Tongue", color: "bg-orange-500" },
];

function detectExpression(bs: ARKitBlendshapes): DetectedExpression {
  const smile = Math.max(bs["mouthSmileLeft"] ?? 0, bs["mouthSmileRight"] ?? 0);
  const frown = Math.max(bs["mouthFrownLeft"] ?? 0, bs["mouthFrownRight"] ?? 0);
  const blink = Math.max(bs["eyeBlinkLeft"] ?? 0, bs["eyeBlinkRight"] ?? 0);
  const browUp = bs["browInnerUp"] ?? 0;
  const jawOpen = bs["jawOpen"] ?? 0;
  const pucker = bs["mouthPucker"] ?? 0;
  const squint = Math.max(bs["eyeSquintLeft"] ?? 0, bs["eyeSquintRight"] ?? 0);

  // Priority-ordered detection
  if (blink > 0.6) return "blink";
  if (browUp > 0.5 && jawOpen > 0.3) return "surprise";
  if (smile > 0.4) return "smile";
  if (frown > 0.3) return "frown";
  if (jawOpen > 0.4) return "mouth-open";
  if (pucker > 0.4) return "kiss";
  if (squint > 0.4) return "squint";
  return "neutral";
}

/** Expression display config */
const EXPRESSION_CONFIG: Record<DetectedExpression, { emoji: string; label: string }> = {
  neutral: { emoji: "\u{1F610}", label: "Neutral" },
  smile: { emoji: "\u{1F60A}", label: "Smile" },
  frown: { emoji: "\u{1F641}", label: "Frown" },
  surprise: { emoji: "\u{1F62E}", label: "Surprise" },
  blink: { emoji: "\u{1F609}", label: "Blink" },
  "mouth-open": { emoji: "\u{1F62E}", label: "Mouth Open" },
  kiss: { emoji: "\u{1F618}", label: "Kiss" },
  squint: { emoji: "\u{1F60F}", label: "Squint" },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function LiveFaceRig({
  onRigFrame,
  showBlendshapes = true,
  showExpression = true,
  compact = false,
}: Props) {
  const tracking = useFaceTracking();
  const [initError, setInitError] = useState<string | null>(null);
  const onRigFrameRef = useRef(onRigFrame);
  onRigFrameRef.current = onRigFrame;

  // Start tracking on mount
  useEffect(() => {
    tracking.start().catch(() => {
      setInitError("Failed to initialize face tracking. Check camera permissions.");
    });
    return () => {
      tracking.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derive expression and emit rig frame
  const expression = useMemo<DetectedExpression>(() => {
    if (!tracking.currentFrame) return "neutral";
    return detectExpression(tracking.currentFrame.blendshapes);
  }, [tracking.currentFrame]);

  // Emit rig frames to consumer
  useEffect(() => {
    if (!tracking.currentFrame || !onRigFrameRef.current) return;
    const frame: RigFrame = {
      blendshapes: tracking.currentFrame.blendshapes,
      headRotation: tracking.currentFrame.headRotation,
      expression,
      confidence: tracking.currentFrame.confidence,
      timestamp: tracking.currentFrame.timestamp,
    };
    onRigFrameRef.current(frame);
  }, [tracking.currentFrame, expression]);

  const confidence = tracking.currentFrame?.confidence ?? 0;
  const fps = tracking.fps;
  const blendshapes = tracking.currentFrame?.blendshapes ?? {};

  const handleRetry = useCallback(() => {
    setInitError(null);
    tracking.start().catch(() => {
      setInitError("Failed to initialize face tracking. Check camera permissions.");
    });
  }, [tracking]);

  // Error state
  const displayError = initError || tracking.error;
  if (displayError) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-8">
        <div className="glass-panel px-6 py-4 rounded-xl text-amber-400 text-sm text-center max-w-sm">
          {displayError}
        </div>
        <button
          onClick={handleRetry}
          className="px-4 py-2 rounded-full text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 transition-all"
        >
          Retry
        </button>
      </div>
    );
  }

  const videoSizeClass = compact
    ? "w-48 h-36"
    : "w-80 h-60 sm:w-96 sm:h-72";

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

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Loading state */}
      {!tracking.isTracking && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/30"
        >
          <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse" />
          <span className="text-xs font-medium text-indigo-300">
            Initializing face rig...
          </span>
        </motion.div>
      )}

      <div className="flex flex-col sm:flex-row gap-4 items-start">
        {/* Video feed */}
        <div className={`relative ${videoSizeClass} rounded-2xl overflow-hidden border border-white/10 bg-slate-900`}>
          <video
            ref={tracking.videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />

          {/* Face oval guide */}
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-40 sm:w-36 sm:h-48 border border-white/10 rounded-[50%]" />
          </div>

          {/* FPS */}
          <div className="absolute top-2 left-2 glass-panel px-2 py-0.5 rounded-lg flex items-center gap-1.5">
            <div className={`w-1.5 h-1.5 rounded-full ${fps >= 25 ? "bg-green-500" : fps >= 15 ? "bg-yellow-500" : "bg-red-500"}`} />
            <span className="text-[10px] font-mono text-slate-300">{fps} FPS</span>
          </div>

          {/* Confidence */}
          <div className="absolute top-2 right-2 glass-panel px-2 py-0.5 rounded-lg flex items-center gap-1.5">
            <div className={`w-1.5 h-1.5 rounded-full ${confidenceBg}`} />
            <span className={`text-[10px] font-mono ${confidenceColor}`}>
              {Math.round(confidence * 100)}%
            </span>
          </div>

          {/* Expression label overlay */}
          {showExpression && tracking.isTracking && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 glass-panel px-3 py-1 rounded-full">
              <span className="text-xs font-medium text-white">
                {EXPRESSION_CONFIG[expression].emoji} {EXPRESSION_CONFIG[expression].label}
              </span>
            </div>
          )}
        </div>

        {/* Blendshape panel */}
        {showBlendshapes && (
          <div className={`glass-panel p-4 rounded-xl space-y-2 ${compact ? "w-40" : "w-56"}`}>
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-2">
              Face Rig Output
            </h3>
            {DISPLAY_BLENDSHAPES.map(({ key, label, color }) => {
              const value = blendshapes[key] ?? 0;
              return (
                <div key={key} className="flex items-center gap-2 text-[11px]">
                  <span className={`${compact ? "w-10" : "w-16"} text-slate-500 truncate`}>
                    {label}
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <motion.div
                      className={`h-full rounded-full ${color}`}
                      animate={{ width: `${Math.round(value * 100)}%` }}
                      transition={{ duration: 0.05 }}
                    />
                  </div>
                  <span className="w-7 text-end text-slate-600 font-mono text-[9px]">
                    {value.toFixed(2)}
                  </span>
                </div>
              );
            })}

            {/* Total active blendshapes count */}
            <div className="pt-2 border-t border-white/5 flex justify-between text-[10px] text-slate-600">
              <span>Active</span>
              <span className="font-mono">
                {Object.values(blendshapes).filter((v) => v > 0.05).length} / {Object.keys(blendshapes).length}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Head rotation display */}
      {tracking.currentFrame && (
        <div className="flex gap-4 text-[10px] text-slate-500 font-mono">
          <span>
            Pitch: {((tracking.currentFrame.headRotation.pitch * 180) / Math.PI).toFixed(1)}
          </span>
          <span>
            Yaw: {((tracking.currentFrame.headRotation.yaw * 180) / Math.PI).toFixed(1)}
          </span>
          <span>
            Roll: {((tracking.currentFrame.headRotation.roll * 180) / Math.PI).toFixed(1)}
          </span>
        </div>
      )}

      {!compact && (
        <p className="text-xs text-slate-500 text-center max-w-sm">
          Face the camera naturally. Blendshape weights update at {fps > 0 ? fps : "~30"} FPS.
          Wire the onRigFrame callback to drive avatar morph targets.
        </p>
      )}
    </div>
  );
}

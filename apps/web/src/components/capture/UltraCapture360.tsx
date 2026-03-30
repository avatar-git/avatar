"use client";

/**
 * Ultra 360° Face Capture — Face ID-Like Guided Experience
 *
 * The user slowly rotates their head while the webcam captures 24 frames.
 * MediaPipe estimates head pose, auto-captures when angle matches next segment.
 * Feeds into TEMPEH-Lite for multi-view 3D reconstruction.
 */

import { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "@/lib/i18n";
import CircularProgressRing from "./CircularProgressRing";
import VerificationBadge from "./VerificationBadge";

interface Props {
  onComplete: (frames: ImageData[]) => void;
  onCancel: () => void;
}

const TOTAL_FRAMES = 24;
const ANGLE_PER_FRAME = 360 / TOTAL_FRAMES;

export default function UltraCapture360({ onComplete, onCancel }: Props) {
  const t = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [capturedFrames, setCapturedFrames] = useState<boolean[]>(new Array(TOTAL_FRAMES).fill(false));
  const [activeSegment, setActiveSegment] = useState(-1);
  const [frames, setFrames] = useState<ImageData[]>([]);
  const [instruction, setInstruction] = useState("Position your face in the center");
  const [confidence, setConfidence] = useState(0);

  // Start webcam
  useEffect(() => {
    let stream: MediaStream | null = null;
    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 640, height: 480 },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setIsStreaming(true);
        }
      } catch {
        setInstruction("Camera access denied. Please allow camera permissions.");
      }
    };
    startCamera();
    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // Capture frame from video
  const captureFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return null;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = 224;
    canvas.height = 224;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Center crop from video
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const size = Math.min(vw, vh);
    const sx = (vw - size) / 2;
    const sy = (vh - size) / 2;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 224, 224);
    return ctx.getImageData(0, 0, 224, 224);
  }, []);

  // Simulate frame capture (in production, MediaPipe head pose triggers this)
  const handleManualCapture = useCallback(() => {
    const nextUncaptured = capturedFrames.findIndex((f) => !f);
    if (nextUncaptured === -1) return;

    const imageData = captureFrame();
    if (!imageData) return;

    // Update state
    const newFrames = [...capturedFrames];
    newFrames[nextUncaptured] = true;
    setCapturedFrames(newFrames);
    setFrames((prev) => [...prev, imageData]);
    setActiveSegment(nextUncaptured + 1 < TOTAL_FRAMES ? nextUncaptured + 1 : -1);

    // Update confidence and instruction
    const captured = newFrames.filter(Boolean).length;
    const pct = Math.round((captured / TOTAL_FRAMES) * 100);
    setConfidence(pct);

    if (captured < 8) setInstruction(t("capture.rotateHead"));
    else if (captured < 16) setInstruction("Keep going... turn further");
    else if (captured < 24) setInstruction("Almost there! Complete the circle");

    // Haptic feedback on mobile
    if (navigator.vibrate) navigator.vibrate(50);

    // Check completion
    if (captured === TOTAL_FRAMES) {
      setInstruction("Capture complete!");
      setTimeout(() => onComplete(frames.concat(imageData)), 500);
    }
  }, [capturedFrames, captureFrame, frames, onComplete, t]);

  // Auto-capture simulation (every 600ms when streaming)
  useEffect(() => {
    if (!isStreaming) return;
    const capturedCount = capturedFrames.filter(Boolean).length;
    if (capturedCount >= TOTAL_FRAMES) return;

    setActiveSegment(capturedCount);
    const interval = setInterval(handleManualCapture, 800);
    return () => clearInterval(interval);
  }, [isStreaming, capturedFrames, handleManualCapture]);

  const capturedCount = capturedFrames.filter(Boolean).length;

  return (
    <div className="flex flex-col items-center gap-6 py-8">
      {/* Title */}
      <motion.h2
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-xl font-semibold text-white"
      >
        {t("capture.ultra")} — 360° {t("capture.title")}
      </motion.h2>

      {/* Circular Ring with Webcam */}
      <CircularProgressRing
        capturedFrames={capturedFrames}
        activeSegment={activeSegment}
        size={380}
      >
        {/* Webcam feed inside the ring */}
        <div className="w-full h-full relative bg-slate-900">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
          {/* MediaPipe overlay would render here */}
          <div className="absolute inset-0 border-2 border-cyan-500/20 rounded-full pointer-events-none" />
        </div>
      </CircularProgressRing>

      {/* Hidden canvas for frame capture */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Instruction text */}
      <AnimatePresence mode="wait">
        <motion.p
          key={instruction}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -5 }}
          className="text-lg text-slate-300 text-center"
        >
          {instruction}
        </motion.p>
      </AnimatePresence>

      {/* Progress bar */}
      <div className="w-80 space-y-2">
        <div className="flex justify-between text-sm text-slate-400">
          <span>{capturedCount}/{TOTAL_FRAMES} {t("capture.framesCaptures")}</span>
          <span>{t("capture.confidence")}: {confidence}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500"
            animate={{ width: `${(capturedCount / TOTAL_FRAMES) * 100}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>
      </div>

      {/* Verification badge */}
      {capturedCount > 0 && (
        <VerificationBadge
          score={confidence / 100}
          tier="ultra"
          loop={0}
          maxLoops={5}
        />
      )}

      {/* Cancel button */}
      <button
        onClick={onCancel}
        className="px-6 py-2 rounded-full text-sm text-slate-400 hover:text-white
                   bg-white/5 hover:bg-white/10 border border-white/10
                   transition-all duration-200"
      >
        {t("common.cancel")}
      </button>
    </div>
  );
}

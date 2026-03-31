"use client";

/**
 * Processing Choreography — Cinematic Pipeline Loading Experience
 *
 * Replaces the basic spinner with a premium, stage-aware loading animation.
 * Each pipeline stage has its own color, icon, and description.
 * Features:
 *   - 200px circular progress ring with gradient stroke
 *   - Animated stage icon inside the ring
 *   - Connected stage dots showing pipeline progression
 *   - Floating particle effects around the ring
 *   - Radial background glow matching the current stage color
 */

import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { PipelineStatus } from "@/hooks/useAvatarPipeline";
import CircularProgressRing from "@/components/capture/CircularProgressRing";

interface ProcessingChoreographyProps {
  status: PipelineStatus;
  progress: number;
  captureMode: string;
}

interface StageConfig {
  key: string;
  label: string;
  description: string;
  color: string;
  glowColor: string;
  icon: string;
}

const STAGES: StageConfig[] = [
  {
    key: "detecting-face",
    label: "Preparing Image",
    description: "Processing input photo",
    color: "#06B6D4",
    glowColor: "rgba(6, 182, 212, 0.25)",
    icon: "M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z",
  },
  {
    key: "predicting-params",
    label: "Computing Shape",
    description: "Deriving 3D parameters from input",
    color: "#6366F1",
    glowColor: "rgba(99, 102, 241, 0.25)",
    icon: "M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z",
  },
  {
    key: "building-mesh",
    label: "Generating 3D Mesh",
    description: "Building face geometry from parameters",
    color: "#8B5CF6",
    glowColor: "rgba(139, 92, 246, 0.25)",
    icon: "M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5",
  },
  {
    key: "generating-texture",
    label: "Projecting Texture",
    description: "Mapping photo onto 3D surface",
    color: "#F59E0B",
    glowColor: "rgba(245, 158, 11, 0.25)",
    icon: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
  },
  {
    key: "verifying-identity",
    label: "Finalizing Avatar",
    description: "Completing avatar generation",
    color: "#10B981",
    glowColor: "rgba(16, 185, 129, 0.25)",
    icon: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z",
  },
];

const PROCESSING_STATUSES = STAGES.map((s) => s.key);

function getActiveStageIndex(status: PipelineStatus): number {
  const idx = PROCESSING_STATUSES.indexOf(status);
  return idx >= 0 ? idx : 0;
}

/** Floating particle around the circle */
function Particle({ index, color, total }: { index: number; color: string; total: number }) {
  const angle = (index / total) * 360;
  const delay = index * 0.4;
  const duration = 3 + (index % 3);
  const radius = 120 + (index % 3) * 15;

  return (
    <motion.div
      className="absolute rounded-full"
      style={{
        width: 3 + (index % 3),
        height: 3 + (index % 3),
        backgroundColor: color,
        top: "50%",
        left: "50%",
      }}
      animate={{
        x: [
          Math.cos((angle * Math.PI) / 180) * radius,
          Math.cos(((angle + 60) * Math.PI) / 180) * (radius + 10),
          Math.cos(((angle + 120) * Math.PI) / 180) * radius,
          Math.cos((angle * Math.PI) / 180) * radius,
        ],
        y: [
          Math.sin((angle * Math.PI) / 180) * radius,
          Math.sin(((angle + 60) * Math.PI) / 180) * (radius + 10),
          Math.sin(((angle + 120) * Math.PI) / 180) * radius,
          Math.sin((angle * Math.PI) / 180) * radius,
        ],
        opacity: [0.2, 0.7, 0.2],
      }}
      transition={{
        duration,
        delay,
        repeat: Infinity,
        ease: "easeInOut",
      }}
    />
  );
}

export default function ProcessingChoreography({
  status,
  progress,
  captureMode,
}: ProcessingChoreographyProps) {
  const activeIndex = getActiveStageIndex(status);
  const currentStage = STAGES[activeIndex];

  const circumference = 2 * Math.PI * 90;
  const strokeOffset = circumference - (progress / 100) * circumference;

  const modeLabel = useMemo(() => {
    switch (captureMode) {
      case "quick": return "Quick mode";
      case "standard": return "Standard mode";
      case "ultra": return "Ultra mode";
      default: return "";
    }
  }, [captureMode]);

  return (
    <div className="relative flex flex-col items-center justify-center min-h-[70vh] gap-8">
      {/* Radial background glow */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
        style={{
          background: `radial-gradient(600px circle at 50% 40%, ${currentStage.glowColor}, transparent 70%)`,
        }}
        key={currentStage.key + "-bg"}
      />

      {/* Particle effects */}
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
        {Array.from({ length: 8 }).map((_, i) => (
          <Particle
            key={i}
            index={i}
            color={currentStage.color}
            total={8}
          />
        ))}
      </div>

      {/* Main circular progress — wrapped in 24-segment ring */}
      <CircularProgressRing
        capturedFrames={Array.from({ length: 24 }, (_, i) => i < Math.floor((progress / 100) * 24))}
        activeSegment={progress < 100 ? Math.min(23, Math.floor((progress / 100) * 24)) : -1}
        size={240}
      >
      <div className="relative" style={{ width: 200, height: 200 }}>
        <svg
          width={200}
          height={200}
          viewBox="0 0 200 200"
          className="absolute inset-0 -rotate-90"
        >
          {/* Background track */}
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="none"
            stroke="rgba(30, 41, 59, 0.6)"
            strokeWidth="5"
          />
          {/* Progress arc with gradient */}
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="none"
            stroke="url(#choreography-gradient)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
            className="transition-all duration-500 ease-out"
          />
          {/* Glow overlay */}
          <circle
            cx="100"
            cy="100"
            r="90"
            fill="none"
            stroke={currentStage.color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
            opacity="0.4"
            className="transition-all duration-500 ease-out"
            filter="url(#glow)"
          />
          <defs>
            <linearGradient id="choreography-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={currentStage.color} />
              <stop offset="100%" stopColor="#818cf8" />
            </linearGradient>
            <filter id="glow">
              <feGaussianBlur stdDeviation="4" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
        </svg>

        {/* Center icon + percentage */}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStage.key}
              initial={{ opacity: 0, scale: 0.7, rotate: -20 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.7, rotate: 20 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              <svg
                width="36"
                height="36"
                viewBox="0 0 24 24"
                fill="none"
                stroke={currentStage.color}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={currentStage.icon} />
              </svg>
            </motion.div>
          </AnimatePresence>

          <motion.span
            className="text-2xl font-bold text-white tabular-nums"
            key={Math.round(progress)}
            initial={{ opacity: 0.6 }}
            animate={{ opacity: 1 }}
          >
            {Math.round(progress)}%
          </motion.span>
        </div>
      </div>
      </CircularProgressRing>

      {/* Stage name and description */}
      <div className="text-center space-y-2 relative z-10" aria-live="polite" role="status">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStage.key}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3 }}
            className="space-y-1"
          >
            <p className="text-lg font-semibold text-white">
              {currentStage.label}
            </p>
            <p className="text-sm text-slate-400">
              {currentStage.description}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Pipeline stage dots */}
      <div className="flex items-center gap-0 relative z-10">
        {STAGES.map((stage, i) => {
          const isActive = i === activeIndex;
          const isComplete = i < activeIndex;

          return (
            <div key={stage.key} className="flex items-center">
              {/* Connecting line (not before first dot) */}
              {i > 0 && (
                <div
                  className="h-[2px] w-8 sm:w-12 transition-colors duration-500"
                  style={{
                    backgroundColor: isComplete
                      ? STAGES[i - 1].color
                      : "rgba(71, 85, 105, 0.4)",
                  }}
                />
              )}

              {/* Stage dot */}
              <motion.div
                className="relative flex items-center justify-center"
                animate={isActive ? { scale: [1, 1.2, 1] } : { scale: 1 }}
                transition={
                  isActive
                    ? { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
                    : {}
                }
              >
                <div
                  className="w-3.5 h-3.5 rounded-full border-2 transition-all duration-500"
                  style={{
                    borderColor: isActive || isComplete ? stage.color : "rgba(71, 85, 105, 0.5)",
                    backgroundColor:
                      isComplete
                        ? stage.color
                        : isActive
                          ? `${stage.color}33`
                          : "transparent",
                  }}
                />
                {/* Glow ring for active */}
                {isActive && (
                  <motion.div
                    className="absolute inset-[-4px] rounded-full"
                    style={{
                      border: `1px solid ${stage.color}`,
                      opacity: 0.4,
                    }}
                    animate={{ scale: [1, 1.5], opacity: [0.4, 0] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut" }}
                  />
                )}
              </motion.div>
            </div>
          );
        })}
      </div>

      {/* Capture mode label */}
      <p className="text-xs text-slate-500 relative z-10">{modeLabel}</p>

      {/* Error state */}
      {status === "error" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-2"
        >
          {/* TODO: i18n — t("processing.failed") and t("processing.tryAgain") */}
          <p className="text-red-400 font-medium">Processing failed</p>
          <p className="text-sm text-slate-500">Please try again with a different photo</p>
        </motion.div>
      )}
    </div>
  );
}

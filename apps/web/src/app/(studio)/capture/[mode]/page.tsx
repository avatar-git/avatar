"use client";

/**
 * Dynamic Capture Workspace — renders the appropriate capture component
 * based on the [mode] route parameter.
 */

import { useParams, useRouter } from "next/navigation";
import { useState, useCallback, useEffect, Suspense, lazy } from "react";
import { motion } from "framer-motion";
import type { CaptureModeId } from "@/components/capture/CaptureModeTabs";
import { useExpressionRecording } from "@/hooks/useExpressionRecording";
import { mapCaptureModeToMethod } from "@morphaze/flame";

const SinglePhotoCapture = lazy(() => import("@/components/capture/SinglePhotoCapture"));
const ThreePhotoCapture = lazy(() => import("@/components/capture/ThreePhotoCapture"));
const UltraCapture360 = lazy(() => import("@/components/capture/UltraCapture360"));
const VideoCapture = lazy(() => import("@/components/capture/VideoCapture"));
const LiveCameraCapture = lazy(() => import("@/components/capture/LiveCameraCapture"));
const DescriptionCapture = lazy(() => import("@/components/capture/DescriptionCapture"));

const VALID_MODES: CaptureModeId[] = ["quick", "standard", "ultra", "video", "live", "text"];

const MODE_GUIDANCE: Record<CaptureModeId, { title: string; instructions: string }> = {
  quick: {
    title: "Quick Capture",
    instructions: "Upload a single front-facing photo or take a selfie. Best with even lighting and a neutral expression.",
  },
  standard: {
    title: "Standard Capture",
    instructions: "Provide front, left 3/4, and right 3/4 photos. Keep head position consistent across all three.",
  },
  ultra: {
    title: "Ultra 360 Capture",
    instructions: "Slowly rotate your head through multiple angles. The system captures 8+ keyframes for best geometry coverage.",
  },
  video: {
    title: "Video Capture",
    instructions: "Record a short clip (3-10 seconds). The pipeline will auto-select the best neutral frame for mesh generation.",
  },
  live: {
    title: "Live Camera",
    instructions: "Real-time face tracking via MediaPipe. Resolution is lower due to real-time processing constraints.",
  },
  text: {
    title: "Text Description",
    instructions: "Describe the face you want. This generates FLAME parameters without any photo — no likeness matching.",
  },
};

function CaptureLoading() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      <span className="ml-3 text-sm text-slate-400">Loading capture module...</span>
    </div>
  );
}

export default function CaptureModePage() {
  const params = useParams();
  const router = useRouter();
  const mode = params.mode as string;
  const [captured, setCaptured] = useState(false);

  const isValidMode = VALID_MODES.includes(mode as CaptureModeId);
  const captureMethod = isValidMode
    ? mapCaptureModeToMethod(mode as "quick" | "standard" | "ultra" | "video" | "live" | "text")
    : "quick_selfie";
  const expression = useExpressionRecording(captureMethod);

  // Start expression recording when capture begins (skip for text mode)
  useEffect(() => {
    if (isValidMode && mode !== "text" && !captured) {
      expression.startRecording().catch(() => {
        // Expression recording is optional — camera may not be available yet
      });
    }
    return () => {
      if (expression.isRecording) {
        expression.stopRecording();
      }
    };
  }, [isValidMode, mode, captured]); // eslint-disable-line react-hooks/exhaustive-deps
  const guidance = isValidMode ? MODE_GUIDANCE[mode as CaptureModeId] : null;

  const handleCapture = useCallback(
    (_data: ImageData | ImageData[]) => {
      // Stop expression recording and log result
      const recording = expression.stopRecording();
      if (recording) {
        console.log(
          `[Expression] Captured ${recording.frames.length} frames, ` +
          `${recording.fps.toFixed(1)} fps, best neutral at index ${recording.bestNeutralIndex}`
        );
      }
      setCaptured(true);
      router.push("/processing");
    },
    [router, expression],
  );

  const handleVideoCapture = useCallback(
    (_frames: unknown[]) => {
      setCaptured(true);
      router.push("/processing");
    },
    [router],
  );

  if (!isValidMode) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <h1 className="text-xl font-bold text-red-400 mb-2">Invalid Capture Mode</h1>
        <p className="text-sm text-slate-400 mb-4">
          Mode &ldquo;{mode}&rdquo; is not recognized. Valid modes: {VALID_MODES.join(", ")}.
        </p>
        <a
          href="/"
          className="text-sm text-indigo-400 hover:text-indigo-300 underline"
        >
          Back to Studio Lobby
        </a>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col items-center p-6 gap-6 overflow-y-auto">
      {/* Back button */}
      <div className="w-full max-w-2xl">
        <button
          onClick={() => router.push("/")}
          className="text-sm text-slate-400 hover:text-white transition-colors"
        >
          &larr; Back to Lobby
        </button>
      </div>

      {/* Mode header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center max-w-lg"
      >
        <h1 className="text-2xl font-bold text-white mb-2">{guidance!.title}</h1>
        <p className="text-sm text-slate-400">{guidance!.instructions}</p>
      </motion.div>

      {/* Capture Component */}
      {!captured && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="w-full max-w-2xl"
        >
          <Suspense fallback={<CaptureLoading />}>
            {mode === "quick" && <SinglePhotoCapture onCapture={handleCapture} />}
            {mode === "standard" && <ThreePhotoCapture onCapture={handleCapture} />}
            {mode === "ultra" && <UltraCapture360 onComplete={handleCapture} onCancel={() => router.push("/capture")} />}
            {mode === "video" && <VideoCapture onCapture={handleVideoCapture} />}
            {mode === "live" && <LiveCameraCapture onSessionRecorded={(_frames, bestPhoto) => handleCapture(bestPhoto)} />}
            {mode === "text" && <DescriptionCapture apiKey="" projectId="default" onAvatarReady={() => {}} />}
          </Suspense>
        </motion.div>
      )}
    </div>
  );
}

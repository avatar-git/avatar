"use client";

/**
 * VideoCapture — Records 5-10s webcam video for multi-view reconstruction
 *
 * Captures a short video clip, showing live preview with face detection overlay.
 * Extracts key frames (front, left turn, right turn) for 3D reconstruction.
 * Uses MediaRecorder API for video capture.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  onCapture: (frames: ImageData[]) => void;
  maxDuration?: number; // seconds, default 10
  minDuration?: number; // seconds, default 5
}

type RecordingState = "idle" | "countdown" | "recording" | "processing" | "done";

/** Guidance prompts shown during recording to encourage head rotation. */
const RECORDING_PROMPTS = [
  { time: 0, text: "Look straight at the camera", icon: "👤" },
  { time: 2, text: "Slowly turn left", icon: "👈" },
  { time: 4, text: "Back to center", icon: "👤" },
  { time: 6, text: "Slowly turn right", icon: "👉" },
  { time: 8, text: "Back to center", icon: "👤" },
];

/** Extract evenly-spaced key frames from a video element. */
function extractKeyFrames(
  video: HTMLVideoElement,
  count: number,
  width: number,
  height: number,
): Promise<ImageData[]> {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const frames: ImageData[] = [];
    const duration = video.duration;
    const interval = duration / (count + 1);
    let frameIndex = 1;

    const seekNext = () => {
      if (frameIndex > count) {
        resolve(frames);
        return;
      }
      video.currentTime = interval * frameIndex;
    };

    video.onseeked = () => {
      ctx.drawImage(video, 0, 0, width, height);
      frames.push(ctx.getImageData(0, 0, width, height));
      frameIndex++;
      seekNext();
    };

    seekNext();
  });
}

export default function VideoCapture({
  onCapture,
  maxDuration = 10,
  minDuration = 5,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [state, setState] = useState<RecordingState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [currentPrompt, setCurrentPrompt] = useState(RECORDING_PROMPTS[0]);
  const [extractedCount, setExtractedCount] = useState(0);

  // Start webcam on mount
  useEffect(() => {
    let stream: MediaStream | null = null;
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setError("Camera access required for video capture.");
      }
    };
    start();
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) clearInterval(timerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  // Update guidance prompt based on elapsed time
  useEffect(() => {
    const prompt = [...RECORDING_PROMPTS]
      .reverse()
      .find((p) => elapsed >= p.time);
    if (prompt) setCurrentPrompt(prompt);
  }, [elapsed]);

  const startCountdown = useCallback(() => {
    setState("countdown");
    setCountdown(3);
    let count = 3;
    countdownRef.current = setInterval(() => {
      count--;
      setCountdown(count);
      if (count <= 0) {
        if (countdownRef.current) clearInterval(countdownRef.current);
        startRecording();
      }
    }, 1000);
  }, []);

  const startRecording = useCallback(() => {
    if (!streamRef.current) return;

    chunksRef.current = [];
    setElapsed(0);
    setState("recording");

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    recorderRef.current = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      processRecording();
    };

    recorder.start(100); // collect data every 100ms

    // Elapsed timer
    const startTime = Date.now();
    timerRef.current = setInterval(() => {
      const sec = (Date.now() - startTime) / 1000;
      setElapsed(sec);
      if (sec >= maxDuration) {
        stopRecording();
      }
    }, 100);
  }, [maxDuration]);

  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === "recording") {
      recorderRef.current.stop();
    }
  }, []);

  const processRecording = useCallback(async () => {
    setState("processing");
    const blob = new Blob(chunksRef.current, { type: "video/webm" });
    const url = URL.createObjectURL(blob);

    // Load into a temporary video element for frame extraction
    const tempVideo = document.createElement("video");
    tempVideo.muted = true;
    tempVideo.playsInline = true;
    tempVideo.src = url;

    tempVideo.onloadedmetadata = async () => {
      // Extract 6 key frames: front, left-turn, center, right-turn, center, final
      const frameCount = 6;
      setExtractedCount(0);
      const frames = await extractKeyFrames(tempVideo, frameCount, 224, 224);
      setExtractedCount(frames.length);
      URL.revokeObjectURL(url);
      setState("done");

      // Short delay so user sees "done" state, then fire callback
      setTimeout(() => {
        onCapture(frames);
      }, 600);
    };

    tempVideo.onerror = () => {
      setError("Failed to process video recording.");
      URL.revokeObjectURL(url);
      setState("idle");
    };

    tempVideo.load();
  }, [onCapture]);

  const reset = useCallback(() => {
    setState("idle");
    setElapsed(0);
    setExtractedCount(0);
    setError(null);
    chunksRef.current = [];
  }, []);

  const progressPct = Math.min(100, (elapsed / maxDuration) * 100);
  const canStop = elapsed >= minDuration;

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-12">
        <div className="glass-panel px-6 py-4 rounded-xl text-amber-400 text-sm text-center max-w-sm">
          {error}
        </div>
        <button
          onClick={reset}
          className="px-5 py-2 rounded-full text-sm text-slate-300 bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6 py-8">
      {/* Video preview area */}
      <div className="relative w-80 h-60 sm:w-[28rem] sm:h-[21rem] rounded-2xl overflow-hidden border border-white/10 bg-slate-900">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover scale-x-[-1]"
        />

        {/* Face detection overlay — simple crosshair guide */}
        {(state === "idle" || state === "countdown" || state === "recording") && (
          <div className="absolute inset-0 pointer-events-none">
            {/* Center guide oval */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-36 h-48 sm:w-44 sm:h-56 border-2 border-dashed border-white/20 rounded-[50%]" />
          </div>
        )}

        {/* Countdown overlay */}
        <AnimatePresence>
          {state === "countdown" && (
            <motion.div
              key="countdown"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm"
            >
              <motion.span
                key={countdown}
                initial={{ scale: 2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ type: "spring", bounce: 0.3 }}
                className="text-7xl font-bold text-white"
              >
                {countdown}
              </motion.span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Recording indicator */}
        {state === "recording" && (
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <motion.div
              animate={{ opacity: [1, 0.3, 1] }}
              transition={{ repeat: Infinity, duration: 1 }}
              className="w-3 h-3 rounded-full bg-red-500"
            />
            <span className="text-xs font-medium text-white bg-black/40 px-2 py-0.5 rounded-full">
              REC {elapsed.toFixed(1)}s
            </span>
          </div>
        )}

        {/* Guidance prompt during recording */}
        <AnimatePresence mode="wait">
          {state === "recording" && currentPrompt && (
            <motion.div
              key={currentPrompt.text}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute bottom-3 left-3 right-3 flex items-center justify-center"
            >
              <div className="glass-panel px-4 py-2 rounded-full flex items-center gap-2">
                <span className="text-lg">{currentPrompt.icon}</span>
                <span className="text-sm font-medium text-white">{currentPrompt.text}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Processing overlay */}
        {state === "processing" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 backdrop-blur-sm"
          >
            <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm text-white">Extracting key frames...</span>
          </motion.div>
        )}

        {/* Done overlay */}
        {state === "done" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", bounce: 0.4 }}
              className="w-14 h-14 rounded-full bg-green-500/20 border border-green-500/50 flex items-center justify-center"
            >
              <span className="text-2xl text-green-400">&#10003;</span>
            </motion.div>
            <span className="text-sm text-white">{extractedCount} frames extracted</span>
          </motion.div>
        )}
      </div>

      {/* Progress bar */}
      {(state === "recording" || state === "processing" || state === "done") && (
        <div className="w-80 sm:w-[28rem]">
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.1 }}
            />
          </div>
          <div className="flex justify-between mt-1 text-[10px] text-slate-500">
            <span>{minDuration}s min</span>
            <span>{maxDuration}s max</span>
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-3">
        {state === "idle" && (
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={startCountdown}
            className="px-8 py-3 rounded-full text-sm font-medium text-white
                       bg-gradient-to-r from-indigo-500 to-violet-500
                       hover:from-indigo-400 hover:to-violet-400
                       shadow-lg shadow-indigo-500/25 transition-all duration-200"
          >
            Start Recording
          </motion.button>
        )}

        {state === "recording" && (
          <motion.button
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={stopRecording}
            disabled={!canStop}
            className="px-8 py-3 rounded-full text-sm font-medium text-white
                       bg-red-500 hover:bg-red-400 disabled:opacity-40
                       disabled:cursor-not-allowed shadow-lg shadow-red-500/25
                       transition-all duration-200"
          >
            {canStop ? "Stop Recording" : `Wait ${(minDuration - elapsed).toFixed(0)}s...`}
          </motion.button>
        )}

        {state === "done" && (
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            whileTap={{ scale: 0.98 }}
            onClick={reset}
            className="px-5 py-2.5 rounded-full text-sm text-slate-300
                       bg-white/5 hover:bg-white/10 border border-white/10
                       transition-colors"
          >
            Record Again
          </motion.button>
        )}
      </div>

      {/* Tip text */}
      {state === "idle" && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-xs text-slate-500 text-center max-w-xs"
        >
          Record a {minDuration}-{maxDuration} second video while slowly turning your head
          left and right for best results.
        </motion.p>
      )}
    </div>
  );
}

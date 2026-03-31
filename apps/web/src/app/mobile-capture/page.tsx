"use client";

/**
 * Mobile Capture Page — Standalone camera capture page for phones.
 *
 * Opened via QR code scan from the desktop QRCaptureFlow component.
 * Reads `session` and `mode` from URL search params, opens the front
 * camera, and relays captured frames back to the desktop client over
 * WebSocket.
 *
 * URL format: /mobile-capture?session=<token>&mode=<quick|standard|ultra|video|live>
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import {
  detectMobileProfile,
  initMobileInference,
  inferFromFrame,
  terminateMobileInference,
  type MobileDeviceProfile,
  type MobileInferenceResult,
} from "@/lib/mobile-inference";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ConnectionStatus = "connecting" | "connected" | "sending" | "done" | "error";

/** Number of photos required per capture mode. */
const MODE_FRAME_COUNT: Record<string, number> = {
  quick: 1,
  standard: 3,
  ultra: 24,
  video: 1,  // video mode captures a single frame burst
  live: 1,
};

const MODE_INSTRUCTIONS: Record<string, string> = {
  quick: "Take one front-facing photo.",
  standard: "Take 3 photos: front, left, and right.",
  ultra: "Slowly rotate your head. We will capture 24 angles.",
  video: "Hold still for a short video capture.",
  live: "Take one photo for live tracking setup.",
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build WS URL from the current page origin. */
function buildWsUrl(sessionToken: string): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/v1/ws?token=ak_mobile_qr&sessionId=${encodeURIComponent(sessionToken)}`;
}

/** Capture a frame from a video element and return as base64 JPEG. */
function captureFrame(video: HTMLVideoElement, quality = 0.85): string {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.drawImage(video, 0, 0);
  // Return the data URL (includes the data:image/jpeg;base64, prefix)
  return canvas.toDataURL("image/jpeg", quality);
}

// ---------------------------------------------------------------------------
// Inner component (needs useSearchParams which requires Suspense boundary)
// ---------------------------------------------------------------------------

function MobileCaptureInner() {
  const searchParams = useSearchParams();
  const sessionToken = searchParams.get("session") ?? "";
  const mode = searchParams.get("mode") ?? "quick";

  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [capturedCount, setCapturedCount] = useState(0);
  const [totalRequired] = useState(MODE_FRAME_COUNT[mode] ?? 1);

  const [deviceProfile, setDeviceProfile] = useState<MobileDeviceProfile | null>(null);
  const [inferenceReady, setInferenceReady] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const isDone = capturedCount >= totalRequired;

  // -----------------------------------------------------------------------
  // Camera setup
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (!sessionToken) {
      setStatus("error");
      setErrorMessage("Missing session token. Please scan the QR code again.");
      return;
    }

    let cancelled = false;

    async function initCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            setCameraReady(true);
          };
        }
      } catch {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage("Camera permission denied. Please allow camera access and refresh.");
        }
      }
    }

    initCamera();

    // Detect device profile and optionally init GPU inference
    detectMobileProfile().then(async (profile) => {
      if (cancelled) return;
      setDeviceProfile(profile);
      if (profile.tier === "full") {
        const ready = await initMobileInference("/models", profile);
        if (!cancelled) setInferenceReady(ready);
      }
    }).catch(() => {/* non-critical — capture works without inference */});

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      terminateMobileInference();
    };
  }, [sessionToken]);

  // -----------------------------------------------------------------------
  // WebSocket connection
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (!sessionToken) return;

    const wsUrl = buildWsUrl(sessionToken);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      // Notify the desktop that a mobile client has connected
      ws.send(JSON.stringify({
        type: "mobile_connect",
        data: { sessionToken, role: "mobile", mode },
      }));
      setStatus("connected");
    };

    ws.onerror = () => {
      setStatus("error");
      setErrorMessage("Failed to connect to desktop. Check your network.");
    };

    ws.onclose = () => {
      // Only flag error if we haven't finished
      setStatus((prev) => (prev === "done" ? prev : "error"));
    };

    ws.onmessage = () => {
      // Desktop may send acknowledgments; we ignore them for now
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [sessionToken, mode]);

  // -----------------------------------------------------------------------
  // Capture handler
  // -----------------------------------------------------------------------
  const handleCapture = useCallback(async () => {
    const video = videoRef.current;
    const ws = wsRef.current;
    if (!video || !ws || ws.readyState !== WebSocket.OPEN) return;

    setStatus("sending");

    const base64 = captureFrame(video);
    const frameIndex = capturedCount;

    // Run on-device DECA inference if available (Tier A phones)
    let onDeviceInference: MobileInferenceResult | null = null;
    if (inferenceReady) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          onDeviceInference = await inferFromFrame(
            imageData.data.buffer,
            canvas.width,
            canvas.height,
          );
        }
      } catch {
        // Inference failure is non-fatal — desktop processes the raw frame
      }
    }

    ws.send(JSON.stringify({
      type: "mobile_frame",
      data: {
        sessionToken,
        frame: base64,
        index: frameIndex,
        timestamp: Date.now(),
        mode,
        // Include on-device inference results when available
        inference: onDeviceInference?.inferredOnDevice ? {
          shape: onDeviceInference.shape,
          expression: onDeviceInference.expression,
          pose: onDeviceInference.pose,
          executionProvider: onDeviceInference.executionProvider,
          inferenceTimeMs: onDeviceInference.inferenceTimeMs,
        } : undefined,
        deviceTier: deviceProfile?.tier ?? "unknown",
      },
    }));

    const newCount = frameIndex + 1;
    setCapturedCount(newCount);

    // Check if we have all required frames
    if (newCount >= totalRequired) {
      ws.send(JSON.stringify({
        type: "mobile_complete",
        data: {
          sessionToken,
          totalFrames: newCount,
          mode,
          deviceTier: deviceProfile?.tier ?? "unknown",
          inferenceUsed: inferenceReady,
        },
      }));
      setStatus("done");

      // Stop camera + ML worker
      streamRef.current?.getTracks().forEach((t) => t.stop());
      terminateMobileInference();
    }
  }, [capturedCount, sessionToken, totalRequired, mode, inferenceReady, deviceProfile]);

  // -----------------------------------------------------------------------
  // Angle guidance for standard/ultra modes
  // -----------------------------------------------------------------------
  const ANGLE_LABELS = ["Front", "Left 45", "Right 45"];
  const currentAngleLabel =
    mode === "standard" && capturedCount < ANGLE_LABELS.length
      ? ANGLE_LABELS[capturedCount]
      : null;

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------

  // Error state
  if (status === "error") {
    return (
      <div className="min-h-dvh bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
          <svg className="w-7 h-7 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <p className="text-red-400 text-sm font-medium mb-2">Connection Error</p>
        <p className="text-slate-500 text-xs max-w-xs">{errorMessage}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 px-5 py-2.5 rounded-full text-sm font-medium text-white
                     bg-indigo-500 hover:bg-indigo-400 transition-all"
        >
          Retry
        </button>
      </div>
    );
  }

  // Done state
  if (status === "done") {
    return (
      <div className="min-h-dvh bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center mb-4">
          <svg className="w-8 h-8 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <p className="text-green-400 text-base font-semibold mb-1">Done!</p>
        <p className="text-slate-500 text-sm">
          {capturedCount} photo{capturedCount !== 1 ? "s" : ""} sent to desktop.
        </p>
        <p className="text-slate-600 text-xs mt-3">
          You can close this page now.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-slate-950 flex flex-col relative overflow-hidden">
      {/* Status bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-950/80 backdrop-blur-sm border-b border-white/[0.06] z-10">
        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full ${
              status === "connected" || status === "sending"
                ? "bg-green-400"
                : "bg-amber-400 animate-pulse"
            }`}
          />
          <span className="text-xs font-medium text-slate-400">
            {status === "connecting" && "Connecting..."}
            {status === "connected" && "Connected to desktop"}
            {status === "sending" && "Sending..."}
          </span>
        </div>
        <span className="text-xs font-mono text-slate-600">
          {capturedCount}/{totalRequired}
        </span>
      </div>

      {/* Camera viewport */}
      <div className="flex-1 relative">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
        />

        {/* Camera loading overlay */}
        {!cameraReady && (
          <div className="absolute inset-0 bg-slate-950 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-slate-500">Starting camera...</span>
            </div>
          </div>
        )}

        {/* Face guide overlay */}
        {cameraReady && !isDone && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-52 h-64 border-2 border-white/15 rounded-[50%]" />
          </div>
        )}

        {/* Angle label for multi-shot modes */}
        {currentAngleLabel && cameraReady && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 z-10">
            <span className="text-sm font-semibold text-indigo-300">{currentAngleLabel}</span>
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <div className="bg-slate-950/90 backdrop-blur-sm border-t border-white/[0.06] px-6 py-5 flex flex-col items-center gap-3 z-10">
        {/* Instructions */}
        <p className="text-xs text-slate-500 text-center max-w-xs">
          {MODE_INSTRUCTIONS[mode] ?? "Take a photo to continue."}
        </p>

        {/* Capture button */}
        <button
          type="button"
          onClick={handleCapture}
          disabled={!cameraReady || isDone || status === "connecting"}
          className="w-16 h-16 rounded-full border-4 border-white/80 bg-white/10
                     hover:bg-white/20 active:scale-95 disabled:opacity-30
                     disabled:cursor-not-allowed transition-all duration-150
                     flex items-center justify-center"
          aria-label="Capture photo"
        >
          <div className="w-12 h-12 rounded-full bg-white/90" />
        </button>

        {/* Progress dots for multi-shot */}
        {totalRequired > 1 && (
          <div className="flex items-center gap-2">
            {Array.from({ length: totalRequired }, (_, i) => (
              <div
                key={i}
                className={`w-2 h-2 rounded-full transition-colors ${
                  i < capturedCount
                    ? "bg-green-400"
                    : i === capturedCount
                      ? "bg-indigo-400 animate-pulse"
                      : "bg-white/20"
                }`}
              />
            )).slice(0, 10) /* cap at 10 visible dots for ultra mode */}
            {totalRequired > 10 && (
              <span className="text-[10px] text-slate-600 font-mono">
                +{totalRequired - 10}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page export (with Suspense boundary for useSearchParams)
// ---------------------------------------------------------------------------

export default function MobileCapturePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-slate-950 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <MobileCaptureInner />
    </Suspense>
  );
}

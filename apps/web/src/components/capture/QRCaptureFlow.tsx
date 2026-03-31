"use client";

/**
 * QRCaptureFlow — Desktop-to-mobile capture bridge via QR code.
 *
 * Generates a unique session token, renders a branded QR code pointing to
 * the mobile capture page, then relays camera frames from the phone back
 * to the desktop over WebSocket.
 *
 * Status progression:
 *   "Scan QR with your phone" -> "Phone connected" -> "Receiving frames..." -> "Capture complete"
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { generateAvatarQR } from "@/lib/qr-generator";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface QRCaptureFlowProps {
  captureMethod: string; // "quick" | "standard" | "ultra" | "video" | "live"
  onCapture: (frames: ImageData[], expressionData?: any) => void;
  onCancel: () => void;
}

type ConnectionStatus =
  | "generating"    // building QR
  | "waiting"       // QR shown, waiting for phone scan
  | "connected"     // phone connected
  | "receiving"     // frames arriving
  | "complete"      // capture done
  | "error";        // something went wrong

interface IncomingFrame {
  /** Base64-encoded JPEG */
  data: string;
  /** Frame index from the mobile client */
  index: number;
  /** Capture timestamp (ms) */
  timestamp: number;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Decode a base64 JPEG string into an ImageData object via an offscreen canvas. */
async function base64ToImageData(base64: string): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Failed to get 2d context"));
        return;
      }
      ctx.drawImage(img, 0, 0);
      resolve(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };
    img.onerror = () => reject(new Error("Failed to decode base64 image"));
    img.src = base64.startsWith("data:") ? base64 : `data:image/jpeg;base64,${base64}`;
  });
}

/** Build the WebSocket URL from the current page origin. */
function buildWsUrl(sessionToken: string): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/v1/ws?token=ak_mobile_qr&sessionId=${encodeURIComponent(sessionToken)}`;
}

// ---------------------------------------------------------------------------
// Status display config
// ---------------------------------------------------------------------------

const STATUS_CONFIG: Record<ConnectionStatus, { label: string; dotClass: string }> = {
  generating: { label: "Generating QR code...", dotClass: "bg-slate-400 animate-pulse" },
  waiting:    { label: "Scan QR with your phone", dotClass: "bg-indigo-400 animate-pulse" },
  connected:  { label: "Phone connected", dotClass: "bg-green-400" },
  receiving:  { label: "Receiving frames...", dotClass: "bg-amber-400 animate-pulse" },
  complete:   { label: "Capture complete", dotClass: "bg-green-500" },
  error:      { label: "Connection lost", dotClass: "bg-red-500" },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function QRCaptureFlow({ captureMethod, onCapture, onCancel }: QRCaptureFlowProps) {
  const [status, setStatus] = useState<ConnectionStatus>("generating");
  const [qrBlobUrl, setQrBlobUrl] = useState<string | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const sessionTokenRef = useRef<string>(crypto.randomUUID());
  const framesRef = useRef<IncomingFrame[]>([]);
  const expressionDataRef = useRef<any>(null);

  // -----------------------------------------------------------------------
  // Generate QR code on mount
  // -----------------------------------------------------------------------
  useEffect(() => {
    const token = sessionTokenRef.current;
    const mobileUrl = `${window.location.origin}/mobile-capture?session=${encodeURIComponent(token)}&mode=${encodeURIComponent(captureMethod)}`;

    let cancelled = false;

    generateAvatarQR(mobileUrl, { size: 280 })
      .then((blob) => {
        if (cancelled) return;
        setQrBlobUrl(URL.createObjectURL(blob));
        setStatus("waiting");
      })
      .catch(() => {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage("Failed to generate QR code.");
      });

    return () => {
      cancelled = true;
    };
  }, [captureMethod]);

  // -----------------------------------------------------------------------
  // WebSocket lifecycle
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (status === "generating") return; // wait until QR is ready

    const wsUrl = buildWsUrl(sessionTokenRef.current);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      // Send a join message so the server knows about this session
      ws.send(JSON.stringify({
        type: "mobile_capture_join",
        data: { sessionToken: sessionTokenRef.current, role: "desktop" },
      }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        handleWsMessage(msg);
      } catch {
        // ignore malformed messages
      }
    };

    ws.onerror = () => {
      setStatus("error");
      setErrorMessage("WebSocket connection failed. Check your network.");
    };

    ws.onclose = () => {
      // Only mark error if we haven't completed
      if (status !== "complete") {
        setStatus((prev) => (prev === "complete" ? prev : "error"));
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrBlobUrl]); // re-run once QR is generated

  // -----------------------------------------------------------------------
  // Message handlers
  // -----------------------------------------------------------------------
  const handleWsMessage = useCallback((msg: { type: string; data?: any }) => {
    switch (msg.type) {
      case "mobile_connect": {
        setStatus("connected");
        break;
      }

      case "mobile_frame": {
        setStatus("receiving");
        const frame: IncomingFrame = {
          data: msg.data?.frame ?? msg.data?.data ?? "",
          index: msg.data?.index ?? framesRef.current.length,
          timestamp: msg.data?.timestamp ?? Date.now(),
        };
        framesRef.current.push(frame);
        setFrameCount(framesRef.current.length);
        break;
      }

      case "mobile_expression": {
        expressionDataRef.current = msg.data;
        break;
      }

      case "mobile_complete": {
        setStatus("complete");
        assembleAndDeliver();
        break;
      }

      default:
        // Ignore unknown message types (connected, pong, etc.)
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -----------------------------------------------------------------------
  // Assemble frames and deliver to parent
  // -----------------------------------------------------------------------
  const assembleAndDeliver = useCallback(async () => {
    try {
      const sorted = [...framesRef.current].sort((a, b) => a.index - b.index);
      const imageDataArr: ImageData[] = [];

      for (const frame of sorted) {
        if (frame.data) {
          const imgData = await base64ToImageData(frame.data);
          imageDataArr.push(imgData);
        }
      }

      onCapture(imageDataArr, expressionDataRef.current ?? undefined);
    } catch {
      setStatus("error");
      setErrorMessage("Failed to process captured frames.");
    }
  }, [onCapture]);

  // -----------------------------------------------------------------------
  // Cleanup blob URL on unmount
  // -----------------------------------------------------------------------
  useEffect(() => {
    return () => {
      if (qrBlobUrl) URL.revokeObjectURL(qrBlobUrl);
    };
  }, [qrBlobUrl]);

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  const { label: statusLabel, dotClass } = STATUS_CONFIG[status];

  return (
    <div className="flex flex-col items-center gap-6 py-8">
      {/* Status indicator */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/[0.03] border border-white/[0.08]"
      >
        <div className={`w-2 h-2 rounded-full ${dotClass}`} />
        <span className="text-sm font-medium text-slate-300">{statusLabel}</span>
        {status === "receiving" && (
          <span className="text-xs text-slate-500 font-mono">{frameCount} frames</span>
        )}
      </motion.div>

      {/* QR code display */}
      <AnimatePresence mode="wait">
        {(status === "generating" || !qrBlobUrl) && (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-72 h-72 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-center"
          >
            <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          </motion.div>
        )}

        {qrBlobUrl && status !== "complete" && status !== "generating" && (
          <motion.div
            key="qr"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="relative"
          >
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] shadow-lg shadow-indigo-500/5">
              <img
                src={qrBlobUrl}
                alt="Scan this QR code with your phone"
                className="w-72 h-72 rounded-xl"
              />
            </div>

            {/* Connected overlay */}
            {status === "connected" && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute top-3 end-3 px-3 py-1 rounded-full bg-green-500/20 border border-green-500/40 text-green-400 text-xs font-medium"
              >
                Phone connected
              </motion.div>
            )}

            {/* Frame counter overlay */}
            {status === "receiving" && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute bottom-3 start-3 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-400 text-xs font-mono"
              >
                {frameCount} frame{frameCount !== 1 ? "s" : ""} received
              </motion.div>
            )}
          </motion.div>
        )}

        {status === "complete" && (
          <motion.div
            key="done"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-72 h-72 rounded-2xl bg-green-500/10 border border-green-500/30 flex flex-col items-center justify-center gap-3"
          >
            <div className="w-14 h-14 rounded-full bg-green-500/20 flex items-center justify-center">
              <svg className="w-7 h-7 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <span className="text-sm font-medium text-green-400">
              {frameCount} frame{frameCount !== 1 ? "s" : ""} captured
            </span>
            <span className="text-xs text-slate-500">Processing...</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error message */}
      {status === "error" && errorMessage && (
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm text-center max-w-sm"
        >
          {errorMessage}
        </motion.div>
      )}

      {/* Instructions */}
      {(status === "waiting" || status === "generating") && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="text-xs text-slate-500 text-center max-w-xs leading-relaxed"
        >
          Open your phone camera and scan the QR code above.
          The mobile capture page will guide you through taking photos
          for your avatar.
        </motion.p>
      )}

      {/* Mode indicator */}
      <div className="px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.08]">
        <span className="text-[11px] font-medium text-slate-500 uppercase tracking-widest">
          Mode: {captureMethod}
        </span>
      </div>

      {/* Cancel button */}
      <button
        onClick={onCancel}
        className="px-5 py-2.5 rounded-full text-sm text-slate-300
                   bg-white/5 hover:bg-white/10 border border-white/10
                   transition-all duration-200"
      >
        Cancel
      </button>
    </div>
  );
}

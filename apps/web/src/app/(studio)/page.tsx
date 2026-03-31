"use client";

/**
 * Studio Lobby — Capture mode selection and recent avatars.
 * Entry point for studio.morphaze.com.
 */

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import CaptureModeTabs, { type CaptureModeId } from "@/components/capture/CaptureModeTabs";

/** Detect approximate GPU tier from WebGL renderer string. */
function useGPUTier(): { label: string; color: string } {
  const [tier, setTier] = useState<{ label: string; color: string }>({
    label: "Detecting...",
    color: "text-slate-400",
  });

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) {
        setTier({ label: "No WebGL", color: "text-red-400" });
        return;
      }
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : "Unknown";
      const rendererLower = (renderer as string).toLowerCase();

      if (/apple m[2-9]|nvidia rtx|radeon rx 7/i.test(rendererLower)) {
        setTier({ label: `High — ${renderer}`, color: "text-green-400" });
      } else if (/nvidia|radeon|intel (iris|arc)/i.test(rendererLower)) {
        setTier({ label: `Medium — ${renderer}`, color: "text-yellow-400" });
      } else {
        setTier({ label: `Basic — ${renderer}`, color: "text-orange-400" });
      }
    } catch {
      setTier({ label: "Detection failed", color: "text-slate-500" });
    }
  }, []);

  return tier;
}

const MODE_DESCRIPTIONS: Record<CaptureModeId, { summary: string; quality: string }> = {
  quick: {
    summary: "Single photo upload or selfie. Fastest path to a 3D mesh.",
    quality: "Basic likeness from FLAME parameter estimation. Texture from photo projection.",
  },
  standard: {
    summary: "Front + left + right photos for improved shape accuracy.",
    quality: "Better shape params from multi-view averaging. Same texture projection.",
  },
  ultra: {
    summary: "360-degree turntable capture from 8+ angles.",
    quality: "Best shape coverage. Multi-angle texture blending (when server tier is active).",
  },
  video: {
    summary: "Short video clip processed frame-by-frame.",
    quality: "Expression-aware capture. Best neutral frame auto-selected.",
  },
  live: {
    summary: "Real-time webcam feed with live face tracking.",
    quality: "Continuous tracking with MediaPipe. Lower resolution due to real-time constraints.",
  },
  text: {
    summary: "Describe the face you want in natural language.",
    quality: "Generative params — no photo likeness. Experimental feature.",
  },
};

export default function StudioLobbyPage() {
  const [selectedMode, setSelectedMode] = useState<CaptureModeId>("quick");
  const gpuTier = useGPUTier();
  const modeInfo = MODE_DESCRIPTIONS[selectedMode];

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 gap-8 overflow-y-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <h1 className="text-3xl font-bold tracking-tight text-white mb-2">
          Avatar Studio
        </h1>
        <p className="text-sm text-slate-400 max-w-md">
          Choose a capture mode to begin creating your 3D face mesh.
          Quality and processing time vary by method.
        </p>
      </motion.div>

      {/* GPU Tier Badge */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08]"
      >
        <div className="w-2 h-2 rounded-full bg-current" />
        <span className={`text-xs font-medium ${gpuTier.color}`}>
          GPU: {gpuTier.label}
        </span>
      </motion.div>

      {/* Capture Mode Tabs */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="w-full max-w-2xl"
      >
        <CaptureModeTabs
          selected={selectedMode}
          onSelect={(mode) => setSelectedMode(mode)}
        />
      </motion.div>

      {/* Mode Description Card */}
      <motion.div
        key={selectedMode}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-lg rounded-xl border border-white/[0.08] bg-white/[0.03] p-6"
      >
        <h3 className="text-sm font-semibold text-white mb-2 capitalize">
          {selectedMode} Capture
        </h3>
        <p className="text-sm text-slate-400 mb-3">{modeInfo.summary}</p>
        <div className="text-xs text-slate-500 border-t border-white/[0.06] pt-3">
          <span className="font-medium text-slate-400">Expected quality:</span>{" "}
          {modeInfo.quality}
        </div>
      </motion.div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-3">
        <a
          href={`/capture/${selectedMode}`}
          className="px-8 py-3 rounded-full text-sm font-semibold text-white bg-indigo-500 hover:bg-indigo-400 transition-colors shadow-lg shadow-indigo-500/20"
        >
          Start {selectedMode.charAt(0).toUpperCase() + selectedMode.slice(1)} Capture
        </a>
        <button
          className="px-6 py-3 rounded-full text-sm text-slate-400 border border-white/[0.1] hover:border-white/[0.2] hover:bg-white/[0.03] transition-colors"
          title="Scan QR code to capture from your phone's camera"
        >
          Capture from Phone (QR)
        </button>
      </div>

      {/* Recent Avatars — empty state */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="w-full max-w-2xl mt-4"
      >
        <h2 className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-3">
          Recent Avatars
        </h2>
        <div className="rounded-xl border border-dashed border-white/[0.08] bg-white/[0.01] p-8 text-center">
          <p className="text-sm text-slate-500">
            No avatars yet. Create one to see it here.
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Avatars are stored in your browser (IndexedDB). Nothing is uploaded unless you choose to export.
          </p>
        </div>
      </motion.div>
    </div>
  );
}

"use client";

/**
 * Studio Lobby -- Capture mode selection and recent avatars.
 * Entry point for studio.morphaze.com.
 */

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import CaptureModeTabs, { type CaptureModeId } from "@/components/capture/CaptureModeTabs";

/** Detect approximate GPU tier from WebGL renderer string. */
function useGPUTier(): { label: string; color: string } {
  const [tier, setTier] = useState<{ label: string; color: string }>({
    label: "Detecting...",
    color: "text-[#6E6E73]",
  });

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) {
        setTier({ label: "No WebGL", color: "text-red-600" });
        return;
      }
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : "Unknown";
      const rendererLower = (renderer as string).toLowerCase();

      if (/apple m[2-9]|nvidia rtx|radeon rx 7/i.test(rendererLower)) {
        setTier({ label: `High -- ${renderer}`, color: "text-green-600" });
      } else if (/nvidia|radeon|intel (iris|arc)/i.test(rendererLower)) {
        setTier({ label: `Medium -- ${renderer}`, color: "text-amber-600" });
      } else {
        setTier({ label: `Basic -- ${renderer}`, color: "text-orange-600" });
      }
    } catch {
      setTier({ label: "Detection failed", color: "text-[#6E6E73]" });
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
    quality: "Generative params -- no photo likeness. Experimental feature.",
  },
};

/**
 * Card material class sets for each capture mode.
 * Quick=WHITE, Standard=DIAMOND (recommended), Ultra=CHARCOAL,
 * Video=WHITE, Live=DIAMOND, Text=CHARCOAL
 */
const MODE_CARD_STYLE: Record<CaptureModeId, string> = {
  quick: "bg-white rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]",
  standard: "bg-white/85 backdrop-blur-[30px] border border-black/[0.08] rounded-[28px] ring-1 ring-[#CEFF00]/40",
  ultra: "bg-[#1D1D1F] text-white rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]",
  video: "bg-white rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]",
  live: "bg-white/85 backdrop-blur-[30px] border border-black/[0.08] rounded-[28px]",
  text: "bg-[#1D1D1F] text-white rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]",
};

/** Whether the mode card is dark (charcoal) so inner text colors adapt */
const MODE_IS_DARK: Record<CaptureModeId, boolean> = {
  quick: false,
  standard: false,
  ultra: true,
  video: false,
  live: false,
  text: true,
};

export default function StudioLobbyPage() {
  const [selectedMode, setSelectedMode] = useState<CaptureModeId>("quick");
  const gpuTier = useGPUTier();
  const modeInfo = MODE_DESCRIPTIONS[selectedMode];
  const isDark = MODE_IS_DARK[selectedMode];

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 gap-8 overflow-y-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center"
      >
        <h1 className="text-3xl font-bold tracking-tight text-[#1D1D1F] mb-2">
          Avatar Studio
        </h1>
        <p className="text-sm text-[#6E6E73] max-w-md">
          Choose a capture mode to begin creating your 3D face mesh.
          Quality and processing time vary by method.
        </p>
      </motion.div>

      {/* GPU Tier Badge */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-black/[0.08] shadow-[0_2px_8px_rgba(0,0,0,0.04)]"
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
          active={selectedMode}
          onChange={(mode: CaptureModeId) => setSelectedMode(mode)}
        />
      </motion.div>

      {/* Mode Description Card — material varies by selected mode */}
      <motion.div
        key={selectedMode}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className={`w-full max-w-lg p-6 ${MODE_CARD_STYLE[selectedMode]}`}
      >
        <div className="flex items-center justify-between mb-2">
          <h3 className={`text-sm font-semibold capitalize ${isDark ? "text-white" : "text-[#1D1D1F]"}`}>
            {selectedMode} Capture
          </h3>
          {selectedMode === "standard" && (
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#CEFF00] bg-[#1D1D1F] px-2 py-0.5 rounded-full">
              Recommended
            </span>
          )}
        </div>
        <p className={`text-sm mb-3 ${isDark ? "text-white/70" : "text-[#6E6E73]"}`}>{modeInfo.summary}</p>
        <div className={`text-xs border-t pt-3 ${isDark ? "border-white/[0.1] text-white/50" : "border-black/[0.08] text-[#6E6E73]"}`}>
          <span className={`font-medium ${isDark ? "text-white/70" : "text-[#1D1D1F]"}`}>Expected quality:</span>{" "}
          {modeInfo.quality}
        </div>
      </motion.div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-3">
        <a
          href={`/capture/${selectedMode}`}
          className="px-8 py-3 rounded-full text-sm font-semibold text-white bg-[#1D1D1F] hover:bg-[#333336] transition-colors shadow-lg shadow-black/10"
        >
          Start {selectedMode.charAt(0).toUpperCase() + selectedMode.slice(1)} Capture
        </a>
        <button
          className="px-6 py-3 rounded-full text-sm text-[#6E6E73] border border-black/[0.1] hover:border-black/[0.2] hover:bg-white transition-colors"
          title="Scan QR code to capture from your phone's camera"
        >
          Capture from Phone (QR)
        </button>
      </div>

      {/* Recent Avatars -- empty state */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="w-full max-w-2xl mt-4"
      >
        <h2 className="text-xs font-bold uppercase tracking-widest text-[#6E6E73] mb-3">
          Recent Avatars
        </h2>
        <div className="rounded-[28px] border border-dashed border-black/[0.08] bg-white p-8 text-center shadow-[0_10px_40px_rgba(0,0,0,0.04)]">
          <p className="text-sm text-[#6E6E73]">
            No avatars yet. Create one to see it here.
          </p>
          <p className="text-xs text-[#6E6E73]/70 mt-1">
            Avatars are stored in your browser (IndexedDB). Nothing is uploaded unless you choose to export.
          </p>
        </div>
      </motion.div>
    </div>
  );
}

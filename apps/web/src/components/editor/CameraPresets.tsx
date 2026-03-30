"use client";

/**
 * Camera Presets — Quick-access camera angle buttons for the 3D viewport.
 *
 * Provides 5 preset camera positions:
 *   1. Front — face-on view
 *   2. Left Profile — 90 degrees left
 *   3. Right Profile — 90 degrees right
 *   4. 3/4 View — 45 degree angle
 *   5. Full Body — zoomed out
 *
 * Each preset exports normalized camera position data (position, target, fov)
 * that the viewport consumer can apply to its Three.js camera.
 */

import { useState, useCallback } from "react";
import { motion } from "framer-motion";

export interface CameraPosition {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface CameraPreset {
  id: string;
  label: string;
  icon: string;
  camera: CameraPosition;
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: "front",
    label: "Front",
    icon: "M12 4.5v15m7.5-7.5h-15",
    camera: {
      position: [0, 0, 2.5],
      target: [0, 0, 0],
      fov: 35,
    },
  },
  {
    id: "left-profile",
    label: "Left Profile",
    icon: "M15.75 19.5L8.25 12l7.5-7.5",
    camera: {
      position: [-2.5, 0, 0],
      target: [0, 0, 0],
      fov: 35,
    },
  },
  {
    id: "right-profile",
    label: "Right Profile",
    icon: "M8.25 4.5l7.5 7.5-7.5 7.5",
    camera: {
      position: [2.5, 0, 0],
      target: [0, 0, 0],
      fov: 35,
    },
  },
  {
    id: "three-quarter",
    label: "3/4 View",
    icon: "M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15",
    camera: {
      position: [1.8, 0.3, 1.8],
      target: [0, 0, 0],
      fov: 35,
    },
  },
  {
    id: "full-body",
    label: "Full Body",
    icon: "M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z",
    camera: {
      position: [0, 0.5, 5],
      target: [0, -0.5, 0],
      fov: 40,
    },
  },
];

interface CameraPresetsProps {
  activePreset?: string;
  onSelect?: (preset: CameraPreset) => void;
}

export default function CameraPresets({
  activePreset: controlledPreset,
  onSelect,
}: CameraPresetsProps) {
  const [internalActive, setInternalActive] = useState("front");
  const active = controlledPreset ?? internalActive;

  const handleSelect = useCallback(
    (preset: CameraPreset) => {
      setInternalActive(preset.id);
      onSelect?.(preset);
    },
    [onSelect]
  );

  return (
    <nav
      className="flex flex-wrap gap-2"
      role="toolbar"
      aria-label="Camera angle presets"
    >
      {CAMERA_PRESETS.map((preset) => {
        const isActive = active === preset.id;

        return (
          <motion.button
            key={preset.id}
            onClick={() => handleSelect(preset)}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            className={`
              relative flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-medium
              backdrop-blur-md border transition-all duration-200
              focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:ring-offset-1 focus:ring-offset-transparent
              ${
                isActive
                  ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-300 shadow-[0_0_12px_rgba(99,102,241,0.2)]"
                  : "bg-white/5 border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/8 hover:border-white/20"
              }
            `}
            aria-pressed={isActive}
            aria-label={`${preset.label} camera angle`}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={preset.icon} />
            </svg>
            <span>{preset.label}</span>

            {/* Active glow indicator */}
            {isActive && (
              <motion.div
                layoutId="camera-preset-glow"
                className="absolute inset-0 rounded-full border border-indigo-500/30"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
              />
            )}
          </motion.button>
        );
      })}
    </nav>
  );
}

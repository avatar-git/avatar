"use client";

/**
 * Circular Progress Ring — Face ID-Like 24-Segment Ring
 *
 * SVG circle divided into 24 arc segments (each 15°).
 * Each segment independently colored based on capture state.
 * Animated transitions between states.
 *
 * Used in Ultra 360° capture mode.
 */

import { motion } from "framer-motion";

interface Props {
  /** Which frames have been captured (24 booleans) */
  capturedFrames: boolean[];
  /** Currently capturing segment index (-1 if none) */
  activeSegment: number;
  /** Size of the ring in pixels */
  size?: number;
  /** Children rendered inside the ring (webcam feed) */
  children?: React.ReactNode;
}

const TOTAL_SEGMENTS = 24;
const SEGMENT_ANGLE = 360 / TOTAL_SEGMENTS;
const GAP_ANGLE = 2; // Gap between segments in degrees

export default function CircularProgressRing({
  capturedFrames,
  activeSegment,
  size = 400,
  children,
}: Props) {
  const radius = (size - 20) / 2;
  const center = size / 2;
  const strokeWidth = 6;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      {/* SVG Ring */}
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="absolute inset-0"
      >
        {Array.from({ length: TOTAL_SEGMENTS }).map((_, i) => {
          const startAngle = i * SEGMENT_ANGLE + GAP_ANGLE / 2 - 90; // -90 to start from top
          const endAngle = (i + 1) * SEGMENT_ANGLE - GAP_ANGLE / 2 - 90;

          const startRad = (startAngle * Math.PI) / 180;
          const endRad = (endAngle * Math.PI) / 180;

          const x1 = center + radius * Math.cos(startRad);
          const y1 = center + radius * Math.sin(startRad);
          const x2 = center + radius * Math.cos(endRad);
          const y2 = center + radius * Math.sin(endRad);

          const largeArc = SEGMENT_ANGLE - GAP_ANGLE > 180 ? 1 : 0;

          const path = `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`;

          const isCaptured = capturedFrames[i];
          const isActive = i === activeSegment;

          let color = "rgba(148, 163, 184, 0.15)"; // uncaptured: dark slate
          if (isCaptured) color = "#22C55E"; // captured: green
          if (isActive) color = "#6366F1"; // capturing: indigo

          return (
            <motion.path
              key={i}
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              className={isActive ? "segment-capturing" : ""}
              initial={{ opacity: 0.3 }}
              animate={{
                opacity: isCaptured || isActive ? 1 : 0.3,
                strokeWidth: isActive ? strokeWidth + 2 : strokeWidth,
              }}
              transition={{ duration: 0.3 }}
            />
          );
        })}
      </svg>

      {/* Inner content (webcam feed) — clipped to circle */}
      <div
        className="absolute rounded-full overflow-hidden"
        style={{
          top: strokeWidth + 12,
          left: strokeWidth + 12,
          right: strokeWidth + 12,
          bottom: strokeWidth + 12,
        }}
      >
        {children}
      </div>

      {/* Center count */}
      <div className="absolute inset-0 flex items-end justify-center pb-8 pointer-events-none">
        <div className="glass-panel px-4 py-1.5 rounded-full">
          <span className="text-sm font-medium text-white">
            {capturedFrames.filter(Boolean).length}/{TOTAL_SEGMENTS}
          </span>
        </div>
      </div>
    </div>
  );
}

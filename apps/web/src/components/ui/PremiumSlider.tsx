"use client";

/**
 * Premium Slider — High-end range input with animated value display.
 *
 * Features:
 *   - Label row with animated value readout
 *   - Gradient-filled track from center to current value
 *   - Glowing thumb with ring on hover/drag
 *   - Center mark for plus/minus ranges
 *   - Keyboard accessible (arrow keys, Home/End)
 *   - Framer Motion animations for thumb and value
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";

interface PremiumSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Accent color for the track fill and glow */
  color?: string;
  /** Optional unit suffix (e.g. "%", "px", "mm") */
  unit?: string;
  /** Step increment for keyboard and fine control */
  step?: number;
}

export default function PremiumSlider({
  label,
  value,
  min,
  max,
  onChange,
  color = "#6366F1",
  unit = "",
  step = 0.01,
}: PremiumSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  // Animated display value
  const displayMotion = useMotionValue(value);
  const displayRounded = useTransform(displayMotion, (v) => {
    const decimals = step < 1 ? (step < 0.1 ? 2 : 1) : 0;
    return v.toFixed(decimals);
  });
  const [displayValue, setDisplayValue] = useState(value.toFixed(step < 1 ? (step < 0.1 ? 2 : 1) : 0));

  useEffect(() => {
    const controls = animate(displayMotion, value, {
      duration: 0.15,
      ease: "easeOut",
    });
    const unsub = displayRounded.on("change", (v) => setDisplayValue(v));
    return () => {
      controls.stop();
      unsub();
    };
  }, [value, displayMotion, displayRounded]);

  // Compute the percentage position of the value within the range
  const range = max - min;
  const pct = ((value - min) / range) * 100;

  // Compute center position (for ranges that cross zero)
  const hasCenter = min < 0 && max > 0;
  const centerPct = hasCenter ? ((0 - min) / range) * 100 : 0;

  const clampAndEmit = useCallback(
    (clientX: number) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const rawPct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const rawValue = min + rawPct * range;
      // Snap to step
      const snapped = Math.round(rawValue / step) * step;
      const clamped = Math.max(min, Math.min(max, snapped));
      onChange(clamped);
    },
    [min, max, range, step, onChange]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      setIsDragging(true);
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      clampAndEmit(e.clientX);
    },
    [clampAndEmit]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (isDragging) clampAndEmit(e.clientX);
    },
    [isDragging, clampAndEmit]
  );

  const handlePointerUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      let newValue = value;
      const bigStep = step * 10;

      switch (e.key) {
        case "ArrowRight":
        case "ArrowUp":
          newValue = Math.min(max, value + (e.shiftKey ? bigStep : step));
          break;
        case "ArrowLeft":
        case "ArrowDown":
          newValue = Math.max(min, value - (e.shiftKey ? bigStep : step));
          break;
        case "Home":
          newValue = min;
          break;
        case "End":
          newValue = max;
          break;
        default:
          return;
      }

      e.preventDefault();
      onChange(Math.round(newValue / step) * step);
    },
    [value, min, max, step, onChange]
  );

  // Track fill gradient: from center (if bipolar) or from start
  const fillStyle = hasCenter
    ? {
        left: `${Math.min(centerPct, pct)}%`,
        width: `${Math.abs(pct - centerPct)}%`,
      }
    : {
        left: "0%",
        width: `${pct}%`,
      };

  return (
    <div className="space-y-2.5">
      {/* Label row */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <motion.span
          className="text-xs font-semibold tabular-nums"
          style={{ color }}
          key={displayValue}
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 1 }}
        >
          {displayValue}
          {unit}
        </motion.span>
      </div>

      {/* Track */}
      <div
        ref={trackRef}
        className="relative h-6 flex items-center cursor-pointer touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onKeyDown={handleKeyDown}
      >
        {/* Background track line */}
        <div className="absolute left-0 right-0 h-[3px] rounded-full bg-slate-700/60" />

        {/* Filled portion */}
        <motion.div
          className="absolute h-[3px] rounded-full"
          style={{
            ...fillStyle,
            background: `linear-gradient(90deg, ${color}66, ${color})`,
          }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.1 }}
        />

        {/* Center mark */}
        {hasCenter && (
          <div
            className="absolute w-[2px] h-2.5 rounded-full bg-slate-500"
            style={{ left: `${centerPct}%`, transform: "translateX(-50%)" }}
          />
        )}

        {/* Min/Max ticks */}
        <div className="absolute left-0 w-[1px] h-1.5 rounded-full bg-slate-600" />
        <div className="absolute right-0 w-[1px] h-1.5 rounded-full bg-slate-600" />

        {/* Thumb */}
        <motion.div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10"
          style={{ left: `${pct}%` }}
        >
          {/* Outer glow ring */}
          <motion.div
            className="absolute inset-[-6px] rounded-full"
            style={{ backgroundColor: `${color}15` }}
            animate={{
              scale: isDragging ? 1.6 : isHovered ? 1.3 : 1,
              opacity: isDragging ? 1 : isHovered ? 0.7 : 0,
            }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
          />
          {/* Thumb dot */}
          <motion.div
            className="w-3.5 h-3.5 rounded-full border-2"
            style={{
              backgroundColor: color,
              borderColor: color,
              boxShadow: isDragging
                ? `0 0 12px ${color}80, 0 0 4px ${color}40`
                : `0 0 6px ${color}40`,
            }}
            animate={{
              scale: isDragging ? 1.2 : 1,
            }}
            transition={{ type: "spring", stiffness: 500, damping: 25 }}
          />
        </motion.div>
      </div>
    </div>
  );
}

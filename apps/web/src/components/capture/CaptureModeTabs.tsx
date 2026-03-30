"use client";

import { useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "@/lib/i18n";

interface CaptureMode {
  id: "quick" | "standard" | "ultra";
  labelKey: "capture.quick" | "capture.standard" | "capture.ultra";
  descKey: "capture.quickDesc" | "capture.standardDesc" | "capture.ultraDesc";
  icon: string;
  tier: string;
  accentColor: string;
  glowColor: string;
}

const MODES: CaptureMode[] = [
  { id: "quick", labelKey: "capture.quick", descKey: "capture.quickDesc", icon: "📸", tier: "Basic", accentColor: "text-cyan-400", glowColor: "shadow-cyan-500/20" },
  { id: "standard", labelKey: "capture.standard", descKey: "capture.standardDesc", icon: "📷", tier: "Enhanced", accentColor: "text-indigo-400", glowColor: "shadow-indigo-500/20" },
  { id: "ultra", labelKey: "capture.ultra", descKey: "capture.ultraDesc", icon: "🎯", tier: "Premium", accentColor: "text-violet-400", glowColor: "shadow-violet-500/20" },
];

interface Props {
  active: "quick" | "standard" | "ultra";
  onChange: (mode: "quick" | "standard" | "ultra") => void;
}

export default function CaptureModeTabs({ active, onChange }: Props) {
  const t = useTranslation();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      nextIndex = (currentIndex + 1) % MODES.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      nextIndex = (currentIndex - 1 + MODES.length) % MODES.length;
    } else if (e.key === "Home") {
      e.preventDefault();
      nextIndex = 0;
    } else if (e.key === "End") {
      e.preventDefault();
      nextIndex = MODES.length - 1;
    }
    if (nextIndex !== null) {
      onChange(MODES[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  }, [onChange]);

  return (
    <div role="tablist" aria-label="Capture mode" className="flex gap-2 sm:gap-3 p-1.5 rounded-2xl bg-white/[0.03] backdrop-blur-sm border border-white/[0.08]">
      {MODES.map((mode, index) => {
        const isActive = active === mode.id;
        return (
          <motion.button
            key={mode.id}
            ref={(el: HTMLButtonElement | null) => { tabRefs.current[index] = el; }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(mode.id)}
            onKeyDown={(e: React.KeyboardEvent) => handleKeyDown(e, index)}
            whileHover={{ scale: isActive ? 1 : 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`
              relative flex-1 flex flex-col items-center gap-2 px-3 sm:px-5 py-3.5 rounded-xl
              transition-colors duration-200 cursor-pointer
              ${isActive ? "text-white" : "text-slate-400 hover:text-slate-200"}
            `}
          >
            {isActive && (
              <motion.div
                layoutId="capture-tab-bg"
                className="absolute inset-0 bg-gradient-to-b from-indigo-500/15 to-indigo-500/5 border border-indigo-500/30 rounded-xl shadow-lg shadow-indigo-500/10"
                transition={{ type: "spring", bounce: 0.15, duration: 0.5 }}
              />
            )}
            <span className="relative z-10 text-2xl">{mode.icon}</span>
            <span className="relative z-10 text-sm font-semibold tracking-wide">{t(mode.labelKey)}</span>
            <span className={`relative z-10 text-[11px] leading-tight text-center ${isActive ? "text-slate-300" : "text-slate-500"}`}>
              {t(mode.descKey)}
            </span>
            {isActive && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`relative z-10 mt-0.5 text-[10px] font-bold uppercase tracking-widest ${mode.accentColor}`}
              >
                {mode.tier}
              </motion.div>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}

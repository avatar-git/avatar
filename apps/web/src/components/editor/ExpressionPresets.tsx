'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface ExpressionPreset {
  id: string;
  name: string;
  emoji: string;
  /** Sparse FLAME expression PCA weights: { pcaIndex: weight } */
  weights: Record<number, number>;
}

interface ExpressionPresetsProps {
  presets?: ExpressionPreset[];
  active?: string | null;
  onSelect?: (preset: ExpressionPreset) => void;
}

/* ------------------------------------------------------------------ */
/*  Default presets — ported from packages/editor-web                   */
/* ------------------------------------------------------------------ */

const DEFAULT_PRESETS: ExpressionPreset[] = [
  { id: 'neutral', name: 'Neutral', emoji: '\u{1F610}', weights: {} },
  { id: 'happy', name: 'Happy', emoji: '\u{1F60A}', weights: { 0: 0.7, 20: 0.3 } },
  { id: 'sad', name: 'Sad', emoji: '\u{1F622}', weights: { 5: 0.5, 15: 0.4 } },
  { id: 'surprised', name: 'Surprised', emoji: '\u{1F62E}', weights: { 10: 0.8, 20: 0.6, 30: 0.5 } },
  { id: 'angry', name: 'Angry', emoji: '\u{1F620}', weights: { 15: 0.8, 25: 0.3 } },
  { id: 'disgusted', name: 'Disgusted', emoji: '\u{1F922}', weights: { 15: 0.5, 35: 0.6, 25: 0.2 } },
  { id: 'fearful', name: 'Fearful', emoji: '\u{1F628}', weights: { 10: 0.6, 20: 0.7, 15: 0.3 } },
  { id: 'wink', name: 'Wink', emoji: '\u{1F609}', weights: { 0: 0.3, 21: 0.8 } },
];

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function ExpressionPresets({
  presets = DEFAULT_PRESETS,
  active: controlledActive,
  onSelect,
}: ExpressionPresetsProps) {
  const [internalActive, setInternalActive] = useState<string | null>(controlledActive ?? 'neutral');
  const active = controlledActive !== undefined ? controlledActive : internalActive;

  const handleSelect = (preset: ExpressionPreset) => {
    setInternalActive(preset.id);
    onSelect?.(preset);
  };

  return (
    <section className="space-y-4">
      <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc]">
        Expressions
      </h3>

      {/* 2x4 grid */}
      <div className="grid grid-cols-4 gap-2">
        {presets.map((preset, index) => {
          const isActive = active === preset.id;
          return (
            <motion.button
              key={preset.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.04 }}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => handleSelect(preset)}
              className={`relative flex flex-col items-center gap-1.5 py-3 px-1 rounded-[0.25rem] backdrop-blur-[20px] transition-all ${
                isActive
                  ? 'bg-[#131b2e]/60 border-2 border-[#d0bcff]/50 shadow-[0_0_16px_rgba(208,188,255,0.2)]'
                  : 'bg-[#131b2e]/40 border border-[#494454]/20 hover:border-[#494454]/40 hover:bg-[#131b2e]/50'
              }`}
            >
              <span className="text-xl leading-none" role="img" aria-hidden="true">
                {preset.emoji}
              </span>
              <span className={`text-[7px] font-[Inter] uppercase tracking-wider transition-colors leading-tight ${
                isActive ? 'text-[#d0bcff]' : 'text-[#958ea0]'
              }`}>
                {preset.name}
              </span>

              {/* Active glow ring */}
              {isActive && (
                <motion.div
                  layoutId="expression-glow"
                  className="absolute inset-0 rounded-[0.25rem] border border-[#d0bcff]/30"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

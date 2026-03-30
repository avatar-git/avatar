'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface HairStyle {
  id: string;
  name: string;
  category: 'bald' | 'short' | 'medium' | 'long';
  /** Placeholder gradient used until real thumbnails arrive in Wave 1 */
  gradient: string;
}

interface HairStyleSelectorProps {
  styles?: HairStyle[];
  selected?: string | null;
  onChange?: (id: string | null) => void;
}

/* ------------------------------------------------------------------ */
/*  Default presets — ported from packages/editor-web HairSelector     */
/* ------------------------------------------------------------------ */

const DEFAULT_STYLES: HairStyle[] = [
  { id: 'bald', name: 'None (Bald)', category: 'bald', gradient: 'linear-gradient(135deg, #1a1a2e 0%, #2d2d44 100%)' },
  { id: 'short_01', name: 'Short Crop', category: 'short', gradient: 'linear-gradient(135deg, #3d2b1f 0%, #6b4226 100%)' },
  { id: 'short_02', name: 'Buzz Cut', category: 'short', gradient: 'linear-gradient(135deg, #2c2c3a 0%, #4a4a5e 100%)' },
  { id: 'medium_01', name: 'Bob', category: 'medium', gradient: 'linear-gradient(135deg, #6b4226 0%, #8b5a3e 100%)' },
  { id: 'medium_02', name: 'Wavy', category: 'medium', gradient: 'linear-gradient(135deg, #4a3728 0%, #7a5f4a 100%)' },
  { id: 'long_01', name: 'Straight Long', category: 'long', gradient: 'linear-gradient(135deg, #1a1a2e 0%, #3d3050 100%)' },
  { id: 'long_02', name: 'Curly Long', category: 'long', gradient: 'linear-gradient(135deg, #5c3310 0%, #8b5524 100%)' },
];

const CATEGORIES = ['all', 'bald', 'short', 'medium', 'long'] as const;

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function HairStyleSelector({
  styles: hairStyles = DEFAULT_STYLES,
  selected: controlledSelected,
  onChange,
}: HairStyleSelectorProps) {
  const [internalSelected, setInternalSelected] = useState<string | null>(controlledSelected ?? null);
  const [filter, setFilter] = useState<string>('all');
  const selected = controlledSelected !== undefined ? controlledSelected : internalSelected;

  const filtered = filter === 'all' ? hairStyles : hairStyles.filter((h) => h.category === filter);

  const handleSelect = (id: string) => {
    const next = id === selected ? null : id;
    setInternalSelected(next);
    onChange?.(next);
  };

  return (
    <section className="space-y-4">
      <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc]">
        Hair Style
      </h3>

      {/* Category filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => {
          const isActive = filter === cat;
          return (
            <motion.button
              key={cat}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setFilter(cat)}
              className={`px-3 py-1 rounded-full text-[9px] font-[Manrope] uppercase tracking-widest font-bold border transition-all ${
                isActive
                  ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/40 text-[#d0bcff]'
                  : 'bg-white/[0.03] border-[#494454]/20 text-slate-500 hover:text-slate-400 hover:border-[#494454]/40'
              }`}
            >
              {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
            </motion.button>
          );
        })}
      </div>

      {/* Thumbnail grid — 3 columns */}
      <div className="grid grid-cols-3 gap-2">
        {filtered.map((style, index) => {
          const isSelected = selected === style.id;
          return (
            <motion.button
              key={style.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleSelect(style.id)}
              className={`group relative flex flex-col items-center gap-1.5 p-2 rounded-[0.25rem] backdrop-blur-[20px] transition-all ${
                isSelected
                  ? 'bg-[#131b2e]/60 border-2 border-[#d0bcff]/50 shadow-[0_0_16px_rgba(208,188,255,0.2)]'
                  : 'bg-[#131b2e]/40 border border-[#494454]/20 hover:border-[#494454]/40 hover:bg-[#131b2e]/50'
              }`}
            >
              {/* Thumbnail placeholder — gradient square */}
              <div
                className={`w-full aspect-square rounded-[0.125rem] transition-all ${
                  isSelected ? 'opacity-100' : 'opacity-70 group-hover:opacity-100'
                }`}
                style={{ background: style.gradient }}
              >
                {style.category === 'bald' && (
                  <div className="w-full h-full flex items-center justify-center">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-500">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </div>
                )}
              </div>

              {/* Label */}
              <span className={`text-[8px] font-[Inter] uppercase tracking-wider transition-colors ${
                isSelected ? 'text-[#d0bcff]' : 'text-[#958ea0]'
              }`}>
                {style.name}
              </span>

              {/* Active glow ring */}
              {isSelected && (
                <motion.div
                  layoutId="hair-style-glow"
                  className="absolute inset-0 rounded-[0.25rem] border border-[#d0bcff]/30"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
            </motion.button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="text-[10px] font-[Inter] text-[#958ea0] text-center py-6 uppercase tracking-widest">
          No styles in this category
        </p>
      )}
    </section>
  );
}

'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface AnimationClip {
  id: string;
  label: string;
  duration: string;
  category: AnimationCategory;
  premium?: boolean;
  enterprise?: boolean;
  thumbnailGradient: string; // placeholder gradient
}

type AnimationCategory = 'idle' | 'walk' | 'dance' | 'gesture' | 'combat' | 'sport' | 'custom';

interface BlendControls {
  upperBody: string | null;
  lowerBody: string | null;
  blendFactor: number;
}

interface AnimationLibraryScreenProps {
  onSelect?: (id: string) => void;
  onBlendChange?: (blend: BlendControls) => void;
  onCaptureMotion?: () => void;
}

/* ------------------------------------------------------------------ */
/*  Data                                                               */
/* ------------------------------------------------------------------ */

const CATEGORIES: { id: AnimationCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'idle', label: 'Idle', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="4" r="2"/><path d="M12 6v14"/><path d="M8 10h8"/></svg> },
  { id: 'walk', label: 'Walk', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="14" cy="4" r="2"/><path d="m7 21 3-7"/><path d="m14 10-2 3 3 3 4-3"/><path d="m10 13-1-4 5-2"/></svg> },
  { id: 'dance', label: 'Dance', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="3" r="2"/><path d="M9 7l3 3 3-3"/><path d="M12 10v6"/><path d="M8 20l4-4 4 4"/></svg> },
  { id: 'gesture', label: 'Gesture', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 11V6a2 2 0 0 0-4 0v1"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg> },
  { id: 'combat', label: 'Combat', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14.5 4l6 6-8 8-6-6 8-8z"/><path d="M3 21l3.5-3.5"/></svg> },
  { id: 'sport', label: 'Sport', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg> },
  { id: 'custom', label: 'Custom', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg> },
];

const ANIMATIONS: AnimationClip[] = [
  // Idle
  { id: 'idle-breathe', label: 'Breathing', duration: '4.0s', category: 'idle', thumbnailGradient: 'from-slate-700 to-slate-800' },
  { id: 'idle-shift', label: 'Weight Shift', duration: '3.2s', category: 'idle', thumbnailGradient: 'from-slate-700 to-indigo-900' },
  { id: 'idle-look', label: 'Look Around', duration: '5.0s', category: 'idle', thumbnailGradient: 'from-slate-800 to-slate-700' },
  { id: 'idle-phone', label: 'Check Phone', duration: '6.0s', category: 'idle', thumbnailGradient: 'from-indigo-900 to-slate-800' },
  // Walk
  { id: 'walk-casual', label: 'Casual Walk', duration: '2.0s', category: 'walk', thumbnailGradient: 'from-green-900 to-emerald-800' },
  { id: 'walk-confident', label: 'Confident Stride', duration: '1.8s', category: 'walk', thumbnailGradient: 'from-emerald-900 to-green-800' },
  { id: 'walk-sneak', label: 'Sneak', duration: '3.0s', category: 'walk', thumbnailGradient: 'from-green-950 to-slate-900' },
  // Dance
  { id: 'dance-groove', label: 'Groove', duration: '4.0s', category: 'dance', thumbnailGradient: 'from-pink-900 to-purple-800' },
  { id: 'dance-hip-hop', label: 'Hip Hop', duration: '3.5s', category: 'dance', thumbnailGradient: 'from-purple-900 to-pink-800', premium: true },
  { id: 'dance-salsa', label: 'Salsa', duration: '4.2s', category: 'dance', thumbnailGradient: 'from-rose-900 to-orange-800', premium: true },
  { id: 'dance-robot', label: 'Robot', duration: '3.0s', category: 'dance', thumbnailGradient: 'from-cyan-900 to-blue-800' },
  // Gesture
  { id: 'gesture-wave', label: 'Wave', duration: '1.5s', category: 'gesture', thumbnailGradient: 'from-amber-900 to-yellow-800' },
  { id: 'gesture-thumbsup', label: 'Thumbs Up', duration: '1.2s', category: 'gesture', thumbnailGradient: 'from-yellow-900 to-amber-800' },
  { id: 'gesture-clap', label: 'Applause', duration: '2.0s', category: 'gesture', thumbnailGradient: 'from-orange-900 to-amber-800' },
  { id: 'gesture-point', label: 'Point', duration: '1.0s', category: 'gesture', thumbnailGradient: 'from-amber-900 to-orange-800' },
  // Combat
  { id: 'combat-punch', label: 'Jab', duration: '0.8s', category: 'combat', thumbnailGradient: 'from-red-900 to-rose-800', premium: true },
  { id: 'combat-kick', label: 'Roundhouse', duration: '1.2s', category: 'combat', thumbnailGradient: 'from-rose-900 to-red-800', premium: true },
  { id: 'combat-block', label: 'Block', duration: '0.6s', category: 'combat', thumbnailGradient: 'from-red-950 to-rose-900', premium: true },
  // Sport
  { id: 'sport-run', label: 'Sprint', duration: '1.5s', category: 'sport', thumbnailGradient: 'from-sky-900 to-cyan-800' },
  { id: 'sport-jump', label: 'Jump Shot', duration: '1.8s', category: 'sport', thumbnailGradient: 'from-cyan-900 to-sky-800' },
  { id: 'sport-yoga', label: 'Tree Pose', duration: '6.0s', category: 'sport', thumbnailGradient: 'from-teal-900 to-emerald-800' },
  // Custom
  { id: 'custom-placeholder', label: 'Upload Custom', duration: '--', category: 'custom', thumbnailGradient: 'from-slate-800 to-slate-700' },
];

/* ------------------------------------------------------------------ */
/*  Animation Card                                                     */
/* ------------------------------------------------------------------ */

function AnimationCard({
  clip,
  isSelected,
  isBlendTarget,
  onSelect,
}: {
  clip: AnimationClip;
  isSelected: boolean;
  isBlendTarget: 'upper' | 'lower' | null;
  onSelect: () => void;
}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.button
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      onClick={onSelect}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative rounded-xl overflow-hidden border text-left transition-all ${
        isSelected
          ? 'border-[#6366F1]/50 shadow-[0_0_16px_rgba(99,102,241,0.2)]'
          : 'border-white/[0.05] hover:border-white/[0.12]'
      }`}
    >
      {/* Thumbnail / Preview GIF area */}
      <div className={`aspect-[3/4] bg-gradient-to-br ${clip.thumbnailGradient} relative overflow-hidden`}>
        {/* Animated preview placeholder */}
        <AnimatePresence>
          {isHovered && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/30 flex items-center justify-center"
            >
              {/* Simulated skeleton animation */}
              <motion.div
                animate={{ rotate: [0, 5, -5, 0] }}
                transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
              >
                <svg width="40" height="60" viewBox="0 0 40 60" fill="none" stroke="white" strokeWidth="1.5" opacity={0.7}>
                  <circle cx="20" cy="8" r="5" />
                  <line x1="20" y1="13" x2="20" y2="35" />
                  <line x1="8" y1="22" x2="32" y2="22" />
                  <line x1="20" y1="35" x2="12" y2="55" />
                  <line x1="20" y1="35" x2="28" y2="55" />
                </svg>
              </motion.div>
              <div className="absolute bottom-2 left-2 right-2 flex justify-center">
                <span className="text-[8px] text-white/60 bg-black/50 px-2 py-0.5 rounded-md backdrop-blur-sm">
                  Preview
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Badges */}
        <div className="absolute top-1.5 right-1.5 flex flex-col gap-1">
          {clip.premium && (
            <span className="px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider rounded-md bg-[#F59E0B]/20 border border-[#F59E0B]/30 text-[#F59E0B]">
              Pro
            </span>
          )}
          {clip.enterprise && (
            <span className="px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider rounded-md bg-[#EC4899]/20 border border-[#EC4899]/30 text-[#EC4899]">
              Ent
            </span>
          )}
        </div>

        {/* Blend indicator */}
        {isBlendTarget && (
          <div className="absolute top-1.5 left-1.5">
            <span className={`px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider rounded-md ${
              isBlendTarget === 'upper'
                ? 'bg-[#6366F1]/30 border border-[#6366F1]/40 text-[#818CF8]'
                : 'bg-[#06B6D4]/30 border border-[#06B6D4]/40 text-[#22D3EE]'
            }`}>
              {isBlendTarget === 'upper' ? 'Upper' : 'Lower'}
            </span>
          </div>
        )}

        {/* Selected checkmark */}
        {isSelected && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[#6366F1] flex items-center justify-center"
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
          </motion.div>
        )}
      </div>

      {/* Label */}
      <div className="p-2 bg-white/[0.02]">
        <p className="text-[10px] font-[Manrope] font-bold text-slate-300 truncate">{clip.label}</p>
        <p className="text-[8px] text-slate-600 tabular-nums">{clip.duration}</p>
      </div>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

export default function AnimationLibraryScreen({
  onSelect,
  onBlendChange,
  onCaptureMotion,
}: AnimationLibraryScreenProps) {
  const [activeCategory, setActiveCategory] = useState<AnimationCategory>('idle');
  const [selectedAnimation, setSelectedAnimation] = useState<string | null>(null);
  const [blendMode, setBlendMode] = useState(false);
  const [blend, setBlend] = useState<BlendControls>({ upperBody: null, lowerBody: null, blendFactor: 0.5 });

  const filteredAnimations = ANIMATIONS.filter((a) => a.category === activeCategory);

  const handleSelect = (id: string) => {
    if (blendMode) {
      // In blend mode, alternate between upper and lower assignment
      if (!blend.upperBody) {
        const newBlend = { ...blend, upperBody: id };
        setBlend(newBlend);
        onBlendChange?.(newBlend);
      } else if (!blend.lowerBody) {
        const newBlend = { ...blend, lowerBody: id };
        setBlend(newBlend);
        onBlendChange?.(newBlend);
      } else {
        // Reset and start fresh
        const newBlend = { upperBody: id, lowerBody: null, blendFactor: blend.blendFactor };
        setBlend(newBlend);
        onBlendChange?.(newBlend);
      }
    } else {
      setSelectedAnimation(id);
      onSelect?.(id);
    }
  };

  const getBlendTarget = (id: string): 'upper' | 'lower' | null => {
    if (blend.upperBody === id) return 'upper';
    if (blend.lowerBody === id) return 'lower';
    return null;
  };

  return (
    <section className="h-full flex flex-col space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-slate-300">
          Animations
        </h3>
        <div className="flex items-center gap-2">
          {/* Blend toggle */}
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={() => { setBlendMode(!blendMode); if (blendMode) setBlend({ upperBody: null, lowerBody: null, blendFactor: 0.5 }); }}
            className={`px-2 py-1 rounded-lg text-[9px] font-[Manrope] font-bold uppercase tracking-wider transition-all ${
              blendMode
                ? 'bg-[#8B5CF6]/15 text-[#8B5CF6] border border-[#8B5CF6]/25'
                : 'text-slate-600 hover:text-slate-400 border border-transparent hover:border-white/[0.05]'
            }`}
          >
            Blend
          </motion.button>
        </div>
      </div>

      {/* Category Tabs — scrollable */}
      <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none">
        {CATEGORIES.map((cat) => (
          <motion.button
            key={cat.id}
            whileTap={{ scale: 0.97 }}
            onClick={() => setActiveCategory(cat.id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-[9px] font-[Manrope] font-bold uppercase tracking-wider whitespace-nowrap transition-all shrink-0 ${
              activeCategory === cat.id
                ? 'bg-[#6366F1]/15 text-[#6366F1] border border-[#6366F1]/20'
                : 'text-slate-500 hover:text-slate-400 hover:bg-white/[0.03] border border-transparent'
            }`}
          >
            {cat.icon}
            {cat.label}
          </motion.button>
        ))}
      </div>

      {/* Capture Motion Button (Enterprise) */}
      <motion.button
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
        onClick={onCaptureMotion}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-dashed border-[#EC4899]/30 bg-[#EC4899]/[0.03] hover:bg-[#EC4899]/[0.06] transition-all group"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#EC4899" strokeWidth="1.5">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
        <span className="text-[10px] font-[Manrope] font-bold uppercase tracking-wider text-[#EC4899]">
          Capture Motion
        </span>
        <span className="px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider rounded-md bg-[#EC4899]/20 border border-[#EC4899]/30 text-[#EC4899]">
          Enterprise
        </span>
      </motion.button>

      {/* Animation Grid */}
      <div className="flex-1 overflow-y-auto">
        <div className="grid grid-cols-3 gap-2">
          <AnimatePresence mode="popLayout">
            {filteredAnimations.map((clip, i) => (
              <motion.div
                key={clip.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: i * 0.03, type: 'spring', stiffness: 300, damping: 25 }}
                layout
              >
                <AnimationCard
                  clip={clip}
                  isSelected={selectedAnimation === clip.id}
                  isBlendTarget={getBlendTarget(clip.id)}
                  onSelect={() => handleSelect(clip.id)}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {/* Blend Controls — visible when blend mode active */}
      <AnimatePresence>
        {blendMode && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="overflow-hidden"
          >
            <div className="glass-panel p-4 space-y-3">
              <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">
                Upper / Lower Body Blend
              </span>
              <div className="flex gap-3">
                <div className="flex-1 p-2 rounded-lg bg-[#6366F1]/[0.06] border border-[#6366F1]/20 text-center">
                  <span className="text-[8px] text-[#6366F1] font-bold uppercase tracking-wider">Upper</span>
                  <p className="text-[10px] text-slate-300 mt-0.5 truncate">
                    {blend.upperBody ? ANIMATIONS.find((a) => a.id === blend.upperBody)?.label ?? '--' : 'Select...'}
                  </p>
                </div>
                <div className="flex-1 p-2 rounded-lg bg-[#06B6D4]/[0.06] border border-[#06B6D4]/20 text-center">
                  <span className="text-[8px] text-[#06B6D4] font-bold uppercase tracking-wider">Lower</span>
                  <p className="text-[10px] text-slate-300 mt-0.5 truncate">
                    {blend.lowerBody ? ANIMATIONS.find((a) => a.id === blend.lowerBody)?.label ?? '--' : 'Select...'}
                  </p>
                </div>
              </div>
              {/* Blend factor slider */}
              <div className="space-y-1">
                <div className="flex justify-between text-[8px] font-[Manrope] uppercase tracking-wider">
                  <span className="text-[#6366F1]">Upper</span>
                  <span className="text-slate-600 tabular-nums">{Math.round(blend.blendFactor * 100)}%</span>
                  <span className="text-[#06B6D4]">Lower</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={blend.blendFactor}
                  onChange={(e) => {
                    const newBlend = { ...blend, blendFactor: Number(e.target.value) };
                    setBlend(newBlend);
                    onBlendChange?.(newBlend);
                  }}
                  className="w-full h-1.5 appearance-none rounded-full bg-gradient-to-r from-[#6366F1]/30 to-[#06B6D4]/30 cursor-pointer
                    [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5
                    [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#0A0E17]
                    [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#8B5CF6]
                    [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(139,92,246,0.4)]
                    [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing"
                  aria-label="Blend factor"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

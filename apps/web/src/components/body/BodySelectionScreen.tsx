'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface BodyPreset {
  id: string;
  label: string;
  height: string;      // e.g. "170 cm"
  weight: string;      // e.g. "68 kg"
  silhouette: 'slim' | 'average' | 'athletic' | 'curvy' | 'muscular' | 'tall' | 'petite' | 'broad';
}

type SelectionPath = 'choose' | 'capture' | null;

interface BodySelectionScreenProps {
  onPresetSelect?: (preset: BodyPreset) => void;
  onCaptureStart?: () => void;
  onBack?: () => void;
  faceComplete?: boolean;
}

/* ------------------------------------------------------------------ */
/*  20 Gender-Neutral Body Presets                                     */
/* ------------------------------------------------------------------ */

const BODY_PRESETS: BodyPreset[] = [
  { id: 'bp-01', label: 'Compact', height: '157 cm', weight: '52 kg', silhouette: 'petite' },
  { id: 'bp-02', label: 'Lean', height: '165 cm', weight: '56 kg', silhouette: 'slim' },
  { id: 'bp-03', label: 'Lithe', height: '170 cm', weight: '58 kg', silhouette: 'slim' },
  { id: 'bp-04', label: 'Average A', height: '170 cm', weight: '65 kg', silhouette: 'average' },
  { id: 'bp-05', label: 'Average B', height: '175 cm', weight: '70 kg', silhouette: 'average' },
  { id: 'bp-06', label: 'Average C', height: '168 cm', weight: '68 kg', silhouette: 'average' },
  { id: 'bp-07', label: 'Toned', height: '172 cm', weight: '67 kg', silhouette: 'athletic' },
  { id: 'bp-08', label: 'Athletic A', height: '178 cm', weight: '75 kg', silhouette: 'athletic' },
  { id: 'bp-09', label: 'Athletic B', height: '175 cm', weight: '72 kg', silhouette: 'athletic' },
  { id: 'bp-10', label: 'Muscular A', height: '180 cm', weight: '85 kg', silhouette: 'muscular' },
  { id: 'bp-11', label: 'Muscular B', height: '176 cm', weight: '88 kg', silhouette: 'muscular' },
  { id: 'bp-12', label: 'Curvy A', height: '165 cm', weight: '72 kg', silhouette: 'curvy' },
  { id: 'bp-13', label: 'Curvy B', height: '170 cm', weight: '78 kg', silhouette: 'curvy' },
  { id: 'bp-14', label: 'Tall Slim', height: '185 cm', weight: '72 kg', silhouette: 'tall' },
  { id: 'bp-15', label: 'Tall Average', height: '188 cm', weight: '82 kg', silhouette: 'tall' },
  { id: 'bp-16', label: 'Tall Broad', height: '190 cm', weight: '90 kg', silhouette: 'broad' },
  { id: 'bp-17', label: 'Broad A', height: '178 cm', weight: '92 kg', silhouette: 'broad' },
  { id: 'bp-18', label: 'Petite A', height: '155 cm', weight: '48 kg', silhouette: 'petite' },
  { id: 'bp-19', label: 'Petite Toned', height: '160 cm', weight: '55 kg', silhouette: 'petite' },
  { id: 'bp-20', label: 'Balanced', height: '173 cm', weight: '69 kg', silhouette: 'average' },
];

/* ------------------------------------------------------------------ */
/*  Silhouette SVG — abstract body outline for preset card             */
/* ------------------------------------------------------------------ */

function SilhouetteSVG({ type, className }: { type: BodyPreset['silhouette']; className?: string }) {
  // Parametric silhouette widths for shoulders/waist/hips
  const profiles: Record<string, { sh: number; wa: number; hi: number; ht: number }> = {
    slim:     { sh: 28, wa: 20, hi: 24, ht: 72 },
    average:  { sh: 32, wa: 26, hi: 30, ht: 68 },
    athletic: { sh: 36, wa: 24, hi: 28, ht: 70 },
    curvy:    { sh: 30, wa: 22, hi: 36, ht: 66 },
    muscular: { sh: 40, wa: 28, hi: 32, ht: 68 },
    tall:     { sh: 30, wa: 24, hi: 28, ht: 80 },
    petite:   { sh: 26, wa: 20, hi: 24, ht: 58 },
    broad:    { sh: 40, wa: 32, hi: 36, ht: 68 },
  };
  const p = profiles[type] ?? profiles.average;
  const cx = 50;

  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Head */}
      <circle cx={cx} cy={12} r={7} stroke="currentColor" strokeWidth="1.5" opacity={0.6} />
      {/* Neck */}
      <line x1={cx} y1={19} x2={cx} y2={24} stroke="currentColor" strokeWidth="1.5" opacity={0.4} />
      {/* Body outline — shoulders → waist → hips */}
      <path
        d={`M${cx - p.sh / 2} 26 Q${cx - p.wa / 2} ${26 + (p.ht - 26) * 0.4} ${cx - p.hi / 2} ${26 + (p.ht - 26) * 0.65} L${cx - 8} ${p.ht + 8} L${cx + 8} ${p.ht + 8} L${cx + p.hi / 2} ${26 + (p.ht - 26) * 0.65} Q${cx + p.wa / 2} ${26 + (p.ht - 26) * 0.4} ${cx + p.sh / 2} 26`}
        stroke="currentColor"
        strokeWidth="1.5"
        opacity={0.5}
      />
      {/* Shoulder line */}
      <line x1={cx - p.sh / 2} y1={26} x2={cx + p.sh / 2} y2={26} stroke="currentColor" strokeWidth="1.5" opacity={0.3} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  BMI Panel                                                          */
/* ------------------------------------------------------------------ */

function BMIPanel({ height, weight }: { height: string; weight: string }) {
  const h = parseFloat(height) / 100; // cm → m
  const w = parseFloat(weight);
  const bmi = w / (h * h);
  const category = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';
  const color = bmi < 18.5 ? '#F59E0B' : bmi < 25 ? '#22C55E' : bmi < 30 ? '#F59E0B' : '#EF4444';
  const pct = Math.min(100, Math.max(0, ((bmi - 15) / 25) * 100));

  return (
    <div className="glass-panel p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">
          Body Metrics
        </span>
        <span className="text-[10px] font-mono tabular-nums text-slate-400">
          BMI {bmi.toFixed(1)}
        </span>
      </div>
      <div className="flex gap-6 text-xs">
        <div>
          <span className="text-slate-500 text-[9px] uppercase tracking-wider">Height</span>
          <p className="text-slate-200 font-medium">{height}</p>
          <p className="text-[10px] text-slate-600">{(parseFloat(height) / 2.54 / 12).toFixed(0)}&apos;{Math.round((parseFloat(height) / 2.54) % 12)}&quot;</p>
        </div>
        <div>
          <span className="text-slate-500 text-[9px] uppercase tracking-wider">Weight</span>
          <p className="text-slate-200 font-medium">{weight}</p>
          <p className="text-[10px] text-slate-600">{(parseFloat(weight) * 2.205).toFixed(0)} lbs</p>
        </div>
      </div>
      {/* BMI bar */}
      <div className="space-y-1">
        <div className="relative h-1.5 w-full rounded-full bg-white/[0.04]">
          <motion.div
            className="absolute top-0 bottom-0 left-0 rounded-full"
            style={{ backgroundColor: color }}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ type: 'spring', stiffness: 120, damping: 20 }}
          />
        </div>
        <div className="flex justify-between text-[8px] text-slate-600 uppercase tracking-wider">
          <span>15</span>
          <span style={{ color }} className="font-semibold">{category}</span>
          <span>40</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Component                                                     */
/* ------------------------------------------------------------------ */

export default function BodySelectionScreen({
  onPresetSelect,
  onCaptureStart,
  onBack,
  faceComplete = true,
}: BodySelectionScreenProps) {
  const [path, setPath] = useState<SelectionPath>(null);
  const [selectedPreset, setSelectedPreset] = useState<BodyPreset | null>(null);
  const [hoveredPreset, setHoveredPreset] = useState<BodyPreset | null>(null);

  const displayedPreset = hoveredPreset ?? selectedPreset;

  const handleSelect = useCallback((preset: BodyPreset) => {
    setSelectedPreset(preset);
    onPresetSelect?.(preset);
  }, [onPresetSelect]);

  return (
    <div className="relative min-h-screen bg-[#0A0E17] text-[#F1F5F9] overflow-hidden">
      {/* Background ambient glow */}
      <div className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute top-1/3 left-1/4 w-[700px] h-[700px] bg-[#6366F1]/[0.04] blur-[150px] rounded-full" />
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-[#06B6D4]/[0.04] blur-[120px] rounded-full" />
      </div>

      {/* Face Complete → Body Selection transition header */}
      <AnimatePresence>
        {faceComplete && path === null && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="text-center pt-24 pb-8"
          >
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 20, delay: 0.2 }}
              className="inline-flex items-center gap-2 mb-4 px-4 py-1.5 rounded-full bg-[#22C55E]/10 border border-[#22C55E]/20"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span className="text-[#22C55E] text-xs font-medium">Face capture complete</span>
            </motion.div>
            <h1 className="font-[Manrope] text-3xl font-black tracking-tight mb-2">
              Now, choose your body
            </h1>
            <p className="text-slate-500 text-sm max-w-md mx-auto">
              Select from presets or scan your own body for a perfect match
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Path Selection Cards — shown when no path is chosen */}
      <AnimatePresence mode="wait">
        {path === null && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -30 }}
            transition={{ type: 'spring', stiffness: 200, damping: 25 }}
            className="flex justify-center gap-6 px-8 pb-12"
          >
            {/* Choose Body Type — Free */}
            <motion.button
              whileHover={{ y: -4, scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setPath('choose')}
              className="glass-card-hover w-[340px] p-8 text-left group relative overflow-hidden"
            >
              <div className="absolute top-4 right-4 badge-success">Free</div>
              <div className="w-16 h-16 mb-6 rounded-2xl bg-[#6366F1]/10 border border-[#6366F1]/20 flex items-center justify-center">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#6366F1" strokeWidth="1.5">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
              </div>
              <h2 className="font-[Manrope] text-lg font-bold mb-2">Choose Body Type</h2>
              <p className="text-sm text-slate-500 leading-relaxed">
                Pick from 20 gender-neutral body presets. Adjust proportions freely afterward.
              </p>
              <div className="mt-6 flex items-center gap-2 text-[#6366F1] text-xs font-semibold group-hover:gap-3 transition-all">
                <span>Browse presets</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </div>
            </motion.button>

            {/* Capture Your Body — Premium */}
            <motion.button
              whileHover={{ y: -4, scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => { setPath('capture'); onCaptureStart?.(); }}
              className="glass-card-hover w-[340px] p-8 text-left group relative overflow-hidden"
            >
              <div className="absolute top-4 right-4">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-gradient-to-r from-[#F59E0B]/20 to-[#EC4899]/20 border border-[#F59E0B]/30 text-[#F59E0B]">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" /></svg>
                  Premium
                </span>
              </div>
              <div className="w-16 h-16 mb-6 rounded-2xl bg-[#06B6D4]/10 border border-[#06B6D4]/20 flex items-center justify-center">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#06B6D4" strokeWidth="1.5">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
              </div>
              <h2 className="font-[Manrope] text-lg font-bold mb-2">Capture Your Body</h2>
              <p className="text-sm text-slate-500 leading-relaxed">
                Use your camera with guided body outline. AI generates your exact proportions.
              </p>
              <div className="mt-6 flex items-center gap-2 text-[#06B6D4] text-xs font-semibold group-hover:gap-3 transition-all">
                <span>Start scan</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </div>
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Preset Grid — shown when "Choose Body Type" path is selected */}
      <AnimatePresence mode="wait">
        {path === 'choose' && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -40 }}
            transition={{ type: 'spring', stiffness: 180, damping: 22 }}
            className="px-8 pb-12"
          >
            {/* Back + Title */}
            <div className="flex items-center gap-4 mb-8 pt-8">
              <motion.button
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setPath(null)}
                className="btn-ghost px-3 py-2"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              </motion.button>
              <div>
                <h2 className="font-[Manrope] text-xl font-bold">Body Presets</h2>
                <p className="text-xs text-slate-500">20 gender-neutral options — click to select</p>
              </div>
            </div>

            <div className="flex gap-8">
              {/* Grid */}
              <div className="flex-1 grid grid-cols-4 xl:grid-cols-5 gap-3">
                {BODY_PRESETS.map((preset, i) => {
                  const isSelected = selectedPreset?.id === preset.id;
                  return (
                    <motion.button
                      key={preset.id}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.02, type: 'spring', stiffness: 300, damping: 25 }}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => handleSelect(preset)}
                      onMouseEnter={() => setHoveredPreset(preset)}
                      onMouseLeave={() => setHoveredPreset(null)}
                      className={`relative p-4 rounded-2xl border text-center transition-all duration-200 ${
                        isSelected
                          ? 'bg-[#6366F1]/10 border-[#6366F1]/40 shadow-[0_0_20px_rgba(99,102,241,0.2)]'
                          : 'bg-white/[0.02] border-white/[0.05] hover:bg-white/[0.05] hover:border-white/[0.1]'
                      }`}
                    >
                      {isSelected && (
                        <motion.div
                          layoutId="body-selected"
                          className="absolute inset-0 rounded-2xl border-2 border-[#6366F1]/60"
                          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                        />
                      )}
                      <SilhouetteSVG
                        type={preset.silhouette}
                        className={`w-full h-20 mb-2 transition-colors ${isSelected ? 'text-[#6366F1]' : 'text-slate-600'}`}
                      />
                      <p className="font-[Manrope] text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                        {preset.label}
                      </p>
                      <p className="text-[9px] text-slate-600 tabular-nums">
                        {preset.height} &middot; {preset.weight}
                      </p>
                    </motion.button>
                  );
                })}
              </div>

              {/* Sidebar — BMI + measurement panel */}
              <div className="w-[260px] shrink-0 space-y-4">
                <AnimatePresence mode="wait">
                  {displayedPreset ? (
                    <motion.div
                      key={displayedPreset.id}
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                    >
                      <BMIPanel height={displayedPreset.height} weight={displayedPreset.weight} />
                      <div className="mt-4 glass-panel p-4">
                        <div className="flex items-center gap-3 mb-3">
                          <SilhouetteSVG type={displayedPreset.silhouette} className="w-12 h-12 text-[#6366F1]" />
                          <div>
                            <p className="font-[Manrope] text-sm font-bold">{displayedPreset.label}</p>
                            <p className="text-[10px] text-slate-500 capitalize">{displayedPreset.silhouette} build</p>
                          </div>
                        </div>
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => onPresetSelect?.(displayedPreset)}
                          className="btn-primary w-full mt-2"
                        >
                          Continue with this body
                        </motion.button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="glass-panel p-6 text-center"
                    >
                      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="mx-auto text-slate-700 mb-3">
                        <circle cx="12" cy="4" r="2" /><path d="m8 8 4 2 4-2" /><path d="M12 10v12" /><path d="m8 20 4-4 4 4" />
                      </svg>
                      <p className="text-xs text-slate-600">Hover over a preset to preview</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Camera Capture Interface — shown when "Capture" path is selected */}
      <AnimatePresence mode="wait">
        {path === 'capture' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 200, damping: 25 }}
            className="flex flex-col items-center pt-8 px-8 pb-12"
          >
            <div className="flex items-center gap-4 mb-8 self-start">
              <motion.button
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setPath(null)}
                className="btn-ghost px-3 py-2"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 12H5M12 19l-7-7 7-7" />
                </svg>
              </motion.button>
              <div>
                <h2 className="font-[Manrope] text-xl font-bold">Body Capture</h2>
                <p className="text-xs text-slate-500">Stand 2m from camera, align with the guide</p>
              </div>
            </div>

            {/* Camera viewport with body outline guide */}
            <div className="relative w-[480px] h-[640px] rounded-3xl overflow-hidden border border-white/[0.08] bg-black/40">
              {/* Camera feed placeholder */}
              <div className="absolute inset-0 bg-gradient-to-b from-slate-900/20 to-slate-900/60" />

              {/* Body outline guide overlay */}
              <svg viewBox="0 0 480 640" className="absolute inset-0 w-full h-full" fill="none" xmlns="http://www.w3.org/2000/svg">
                {/* Dashed body outline */}
                <ellipse cx="240" cy="100" rx="35" ry="42" stroke="#06B6D4" strokeWidth="2" strokeDasharray="6 4" opacity={0.6} />
                <path
                  d="M190 155 Q160 200 155 280 Q150 360 170 440 L185 560 L215 560 L225 380 L240 360 L255 380 L265 560 L295 560 L310 440 Q330 360 325 280 Q320 200 290 155"
                  stroke="#06B6D4"
                  strokeWidth="2"
                  strokeDasharray="8 4"
                  opacity={0.5}
                />
                {/* Corner markers */}
                <path d="M60 60 L60 100 M60 60 L100 60" stroke="#06B6D4" strokeWidth="2.5" opacity={0.8} />
                <path d="M420 60 L420 100 M420 60 L380 60" stroke="#06B6D4" strokeWidth="2.5" opacity={0.8} />
                <path d="M60 580 L60 540 M60 580 L100 580" stroke="#06B6D4" strokeWidth="2.5" opacity={0.8} />
                <path d="M420 580 L420 540 M420 580 L380 580" stroke="#06B6D4" strokeWidth="2.5" opacity={0.8} />
              </svg>

              {/* Status bar */}
              <div className="absolute top-4 left-4 right-4 flex justify-between items-center">
                <span className="px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[10px] text-slate-300 font-medium">
                  Align your body
                </span>
                <span className="px-3 py-1 rounded-full bg-[#06B6D4]/20 border border-[#06B6D4]/30 text-[10px] text-[#06B6D4] font-bold">
                  LIVE
                </span>
              </div>

              {/* Capture button */}
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.92 }}
                  className="w-16 h-16 rounded-full bg-[#06B6D4] shadow-[0_0_30px_rgba(6,182,212,0.4)] flex items-center justify-center"
                >
                  <div className="w-12 h-12 rounded-full border-2 border-white/80" />
                </motion.button>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-medium">
                  Tap to capture
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

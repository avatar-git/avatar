'use client';

import { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface BodySliderDef {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
  group: 'proportion' | 'dimensions';
}

interface BodyPresetQuick {
  id: string;
  label: string;
  icon: string;
  values: Record<string, number>;
}

interface BodyCustomizationPanelProps {
  values?: Record<string, number>;
  onChange?: (id: string, value: number) => void;
  height?: number;       // cm
  onHeightChange?: (cm: number) => void;
}

/* ------------------------------------------------------------------ */
/*  Slider Definitions — 10 body proportion sliders                    */
/* ------------------------------------------------------------------ */

const PROPORTION_SLIDERS: BodySliderDef[] = [
  { id: 'body-shoulder-width',  label: 'Shoulder Width',  min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-chest-depth',     label: 'Chest Depth',     min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-waist-width',     label: 'Waist Width',     min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-hip-width',       label: 'Hip Width',       min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-arm-length',      label: 'Arm Length',      min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-arm-thickness',   label: 'Arm Thickness',   min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-leg-length',      label: 'Leg Length',      min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-leg-thickness',   label: 'Leg Thickness',   min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-torso-length',    label: 'Torso Length',    min: -3, max: 3, step: 0.1, group: 'proportion' },
  { id: 'body-neck-thickness',  label: 'Neck Thickness',  min: -3, max: 3, step: 0.1, group: 'proportion' },
];

/* ------------------------------------------------------------------ */
/*  Quick Presets                                                       */
/* ------------------------------------------------------------------ */

const QUICK_PRESETS: BodyPresetQuick[] = [
  { id: 'athletic', label: 'Athletic', icon: '🏃', values: { 'body-shoulder-width': 1.5, 'body-chest-depth': 1.0, 'body-waist-width': -0.5, 'body-hip-width': 0.0, 'body-arm-thickness': 0.8, 'body-leg-thickness': 0.5 } },
  { id: 'average',  label: 'Average',  icon: '🧍', values: {} },
  { id: 'slim',     label: 'Slim',     icon: '🦢', values: { 'body-shoulder-width': -0.8, 'body-chest-depth': -0.5, 'body-waist-width': -1.0, 'body-hip-width': -0.5, 'body-arm-thickness': -0.6, 'body-leg-thickness': -0.8 } },
  { id: 'curvy',    label: 'Curvy',    icon: '🌊', values: { 'body-shoulder-width': 0.3, 'body-chest-depth': 0.5, 'body-waist-width': -0.3, 'body-hip-width': 1.5, 'body-leg-thickness': 0.5 } },
  { id: 'muscular', label: 'Muscular', icon: '💪', values: { 'body-shoulder-width': 2.0, 'body-chest-depth': 1.5, 'body-waist-width': 0.5, 'body-hip-width': 0.5, 'body-arm-thickness': 2.0, 'body-leg-thickness': 1.5, 'body-neck-thickness': 1.0 } },
];

/* ------------------------------------------------------------------ */
/*  Height Display                                                     */
/* ------------------------------------------------------------------ */

function HeightDisplay({ cm, onChange }: { cm: number; onChange?: (v: number) => void }) {
  const totalInches = cm / 2.54;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  const pct = ((cm - 140) / (210 - 140)) * 100;

  return (
    <div className="glass-panel p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">Height</span>
        <div className="flex items-baseline gap-1.5">
          <span className="text-lg font-bold tabular-nums text-slate-200">{cm}</span>
          <span className="text-[10px] text-slate-500">cm</span>
          <span className="text-[10px] text-slate-600 ml-1">{feet}&apos;{inches}&quot;</span>
        </div>
      </div>
      <div className="relative">
        <input
          type="range"
          min={140}
          max={210}
          step={1}
          value={cm}
          onChange={(e) => onChange?.(Number(e.target.value))}
          className="w-full h-1.5 appearance-none rounded-full bg-white/[0.04] cursor-pointer
            [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4
            [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#0A0E17]
            [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#6366F1]
            [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(99,102,241,0.4)]
            [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing"
          aria-label="Height"
        />
        <div className="flex justify-between text-[8px] text-slate-700 mt-1 tabular-nums">
          <span>140 cm</span>
          <span>210 cm</span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Weight + BMI Indicator                                             */
/* ------------------------------------------------------------------ */

function WeightBMI({ height, values }: { height: number; values: Record<string, number> }) {
  // Estimate weight from proportion sliders (heuristic)
  const bulk = (
    (values['body-shoulder-width'] ?? 0) * 3 +
    (values['body-chest-depth'] ?? 0) * 2.5 +
    (values['body-waist-width'] ?? 0) * 2 +
    (values['body-hip-width'] ?? 0) * 2 +
    (values['body-arm-thickness'] ?? 0) * 1 +
    (values['body-leg-thickness'] ?? 0) * 1.5
  );
  const baseWeight = (height - 100) * 0.9;
  const estimatedWeight = Math.round(baseWeight + bulk * 2);
  const hMeters = height / 100;
  const bmi = estimatedWeight / (hMeters * hMeters);
  const category = bmi < 18.5 ? 'Under' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Over' : 'High';
  const color = bmi < 18.5 ? '#F59E0B' : bmi < 25 ? '#22C55E' : bmi < 30 ? '#F59E0B' : '#EF4444';

  return (
    <div className="glass-panel p-4 flex items-center justify-between">
      <div>
        <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">Est. Weight</span>
        <p className="text-sm font-bold tabular-nums text-slate-200 mt-0.5">{estimatedWeight} kg</p>
      </div>
      <div className="text-right">
        <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">BMI</span>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-sm font-bold tabular-nums text-slate-200">{bmi.toFixed(1)}</span>
          <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full" style={{ color, background: `${color}20`, border: `1px solid ${color}30` }}>
            {category}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Bidirectional Proportion Slider (matches FaceSliders exactly)       */
/* ------------------------------------------------------------------ */

function BodySlider({
  config,
  value,
  onChange,
}: {
  config: BodySliderDef;
  value: number;
  onChange: (v: number) => void;
}) {
  const { label, min, max, step } = config;
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const range = max - min;
  const percentage = ((value - min) / range) * 100;
  const centerPct = ((0 - min) / range) * 100;
  const isModified = Math.abs(value) > 0.05;
  const displayValue = value >= 0 ? `+${value.toFixed(1)}` : value.toFixed(1);

  const updateValue = useCallback((clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const raw = (pct / 100) * range + min;
    const snapped = Math.round(raw / step) * step;
    onChange(Math.max(min, Math.min(max, snapped)));
  }, [onChange, min, max, range, step]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(max, Math.round((value + step) * 10) / 10));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(min, Math.round((value - step) * 10) / 10));
    } else if (e.key === 'Home') {
      onChange(min);
    } else if (e.key === 'End') {
      onChange(max);
    }
  }, [value, min, max, step, onChange]);

  const fillLeft = Math.min(percentage, centerPct);
  const fillWidth = Math.abs(percentage - centerPct);

  return (
    <div className="space-y-2 group">
      <div className="flex justify-between items-center text-[10px] font-[Manrope] uppercase tracking-widest font-bold">
        <span className={`transition-colors ${isModified ? 'text-slate-200' : 'text-slate-500'}`}>{label}</span>
        <motion.span
          key={displayValue}
          initial={{ opacity: 0.5, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          className={`tabular-nums ${isModified ? 'text-cyan-400' : 'text-slate-600'}`}
        >
          {displayValue}
        </motion.span>
      </div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(1))}
        className="relative h-[6px] w-full rounded-full bg-white/[0.04] cursor-pointer group-hover:bg-white/[0.06] transition-colors"
        onPointerDown={(e) => { setIsDragging(true); (e.target as HTMLElement).setPointerCapture(e.pointerId); updateValue(e.clientX); }}
        onPointerMove={(e) => { if (isDragging) updateValue(e.clientX); }}
        onPointerUp={() => setIsDragging(false)}
        onKeyDown={handleKeyDown}
      >
        {/* Center mark */}
        <div className="absolute top-0 bottom-0 w-px bg-white/10" style={{ left: `${centerPct}%` }} />
        {/* Fill */}
        {isModified && (
          <motion.div
            className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-cyan-500/40 to-cyan-400/60"
            style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }}
            layout
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
          />
        )}
        {/* Thumb */}
        <motion.div
          className="absolute top-1/2 w-3.5 h-3.5 rounded-full cursor-grab active:cursor-grabbing border-2 border-cyan-400/80 bg-[#0A0E17]"
          style={{
            left: `${percentage}%`,
            transform: 'translate(-50%, -50%)',
            boxShadow: isDragging
              ? '0 0 16px rgba(6,182,212,0.7), 0 0 4px rgba(6,182,212,0.4)'
              : isModified
                ? '0 0 8px rgba(6,182,212,0.3)'
                : 'none',
          }}
          animate={{ scale: isDragging ? 1.2 : 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Panel                                                         */
/* ------------------------------------------------------------------ */

export default function BodyCustomizationPanel({
  values: controlledValues,
  onChange,
  height: controlledHeight,
  onHeightChange,
}: BodyCustomizationPanelProps) {
  const [internalValues, setInternalValues] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    PROPORTION_SLIDERS.forEach((s) => { init[s.id] = 0; });
    return init;
  });
  const [internalHeight, setInternalHeight] = useState(175);
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const values = controlledValues ?? internalValues;
  const height = controlledHeight ?? internalHeight;

  const handleChange = (id: string, v: number) => {
    setInternalValues((prev) => ({ ...prev, [id]: v }));
    setActivePreset(null);
    onChange?.(id, v);
  };

  const handleHeight = (v: number) => {
    setInternalHeight(v);
    onHeightChange?.(v);
  };

  const applyPreset = (preset: BodyPresetQuick) => {
    const newValues: Record<string, number> = {};
    PROPORTION_SLIDERS.forEach((s) => {
      const v = preset.values[s.id] ?? 0;
      newValues[s.id] = v;
      onChange?.(s.id, v);
    });
    setInternalValues(newValues);
    setActivePreset(preset.id);
  };

  const hasChanges = PROPORTION_SLIDERS.some((s) => Math.abs(values[s.id] ?? 0) > 0.05);

  const handleReset = () => {
    const reset: Record<string, number> = {};
    PROPORTION_SLIDERS.forEach((s) => {
      reset[s.id] = 0;
      onChange?.(s.id, 0);
    });
    setInternalValues(reset);
    setActivePreset(null);
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-slate-300">
          Body Shape
        </h3>
        <AnimatePresence>
          {hasChanges && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={handleReset}
              className="text-[10px] uppercase tracking-wider text-slate-500 hover:text-cyan-400 transition-colors font-medium"
            >
              Reset
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Quick Presets */}
      <div className="space-y-2">
        <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">
          Quick Presets
        </span>
        <div className="flex gap-2">
          {QUICK_PRESETS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <motion.button
                key={preset.id}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => applyPreset(preset)}
                className={`flex-1 py-2 px-1 rounded-xl text-center border transition-all text-[10px] font-[Manrope] font-bold uppercase tracking-wider ${
                  isActive
                    ? 'bg-[#6366F1]/10 border-[#6366F1]/40 text-[#6366F1] shadow-[0_0_12px_rgba(99,102,241,0.15)]'
                    : 'bg-white/[0.02] border-white/[0.05] text-slate-500 hover:bg-white/[0.05] hover:border-white/[0.1] hover:text-slate-400'
                }`}
              >
                <div className="text-sm mb-0.5">{preset.icon}</div>
                {preset.label}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Height Control */}
      <HeightDisplay cm={height} onChange={handleHeight} />

      {/* Weight + BMI */}
      <WeightBMI height={height} values={values} />

      {/* Proportion Sliders */}
      <div className="space-y-4">
        <span className="font-[Manrope] text-[9px] uppercase tracking-[0.15em] font-bold text-slate-500">
          Proportions
        </span>
        {PROPORTION_SLIDERS.map((slider, i) => (
          <motion.div
            key={slider.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.025 }}
          >
            <BodySlider
              config={slider}
              value={values[slider.id] ?? 0}
              onChange={(v) => handleChange(slider.id, v)}
            />
          </motion.div>
        ))}
      </div>
    </section>
  );
}

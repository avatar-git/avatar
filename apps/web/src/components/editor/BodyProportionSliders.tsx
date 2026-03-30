'use client';

import { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface SliderConfig {
  id: string;
  label: string;
  min?: number;
  max?: number;
  defaultValue?: number;
}

interface BodyProportionSlidersProps {
  sliders?: SliderConfig[];
  values?: Record<string, number>;
  onChange?: (id: string, value: number) => void;
}

/**
 * Default sliders mapped to FLAME shape PCA coefficients.
 * Each id is "shape-N" where N is the PCA index.
 * Labels are approximate semantic descriptions of what each PCA component affects.
 *
 * Range [-3, +3] corresponds to ±3 standard deviations in the PCA space.
 */
const defaultSliders: SliderConfig[] = [
  { id: 'shape-0', label: 'Face Scale', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-1', label: 'Jaw Width', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-2', label: 'Face Length', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-3', label: 'Nose Size', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-4', label: 'Cheekbone', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-5', label: 'Forehead', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-6', label: 'Nose Length', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-7', label: 'Lip Thickness', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-8', label: 'Eye Spacing', min: -3, max: 3, defaultValue: 0 },
  { id: 'shape-9', label: 'Brow Ridge', min: -3, max: 3, defaultValue: 0 },
];

export default function BodyProportionSliders({ sliders = defaultSliders, values: controlledValues, onChange }: BodyProportionSlidersProps) {
  const [internalValues, setInternalValues] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    sliders.forEach((s) => { init[s.id] = s.defaultValue ?? 0; });
    return init;
  });
  const values = controlledValues ?? internalValues;

  const hasChanges = sliders.some((s) => (values[s.id] ?? 0) !== (s.defaultValue ?? 0));

  const handleReset = () => {
    const reset: Record<string, number> = {};
    sliders.forEach((s) => {
      reset[s.id] = s.defaultValue ?? 0;
      onChange?.(s.id, s.defaultValue ?? 0);
    });
    setInternalValues(reset);
  };

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-slate-300">
          Face Shape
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
      <div className="space-y-4">
        {sliders.map((slider, index) => (
          <motion.div
            key={slider.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.03 }}
          >
            <ProportionSlider
              config={slider}
              value={values[slider.id] ?? slider.defaultValue ?? 0}
              onChange={(val) => { setInternalValues((prev) => ({ ...prev, [slider.id]: val })); onChange?.(slider.id, val); }}
            />
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function ProportionSlider({ config, value, onChange }: { config: SliderConfig; value: number; onChange: (v: number) => void }) {
  const { id, label, min = -3, max = 3 } = config;
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const range = max - min;
  const percentage = ((value - min) / range) * 100;
  const centerPct = ((0 - min) / range) * 100;
  const displayValue = value >= 0 ? `+${value.toFixed(1)}` : value.toFixed(1);
  const isModified = Math.abs(value - (config.defaultValue ?? 0)) > 0.05;

  const updateValue = useCallback((clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    onChange(Math.round(((pct / 100) * range + min) * 10) / 10);
  }, [onChange, min, range]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    const step = 0.1;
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
  }, [value, min, max, onChange]);

  // Fill bar from center to thumb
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
        aria-valuemin={Number(min)}
        aria-valuemax={Number(max)}
        aria-valuenow={Number(value.toFixed(1))}
        className="relative h-[6px] w-full rounded-full bg-white/[0.04] cursor-pointer group-hover:bg-white/[0.06] transition-colors"
        onPointerDown={(e) => { setIsDragging(true); (e.target as HTMLElement).setPointerCapture(e.pointerId); updateValue(e.clientX); }}
        onPointerMove={(e) => { if (isDragging) updateValue(e.clientX); }}
        onPointerUp={() => setIsDragging(false)}
        onKeyDown={handleKeyDown}
      >
        {/* Center mark */}
        <div
          className="absolute top-0 bottom-0 w-px bg-white/10"
          style={{ left: `${centerPct}%` }}
        />
        {/* Fill from center to value */}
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

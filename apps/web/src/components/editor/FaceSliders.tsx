'use client';

import { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface SliderDef {
  id: string;
  label: string;
  index: number;
  min: number;
  max: number;
  step: number;
  group: 'shape' | 'expression';
}

interface SliderGroup {
  id: string;
  label: string;
  sliders: SliderDef[];
}

interface FaceSlidersProps {
  shapeValues?: Record<string, number>;
  expressionValues?: Record<string, number>;
  onShapeChange?: (id: string, value: number) => void;
  onExpressionChange?: (id: string, value: number) => void;
}

/* ------------------------------------------------------------------ */
/*  Slider definitions — ported from packages/editor-web FaceSliders   */
/* ------------------------------------------------------------------ */

const SHAPE_SLIDERS: SliderDef[] = [
  // Upper Face
  { id: 'face-forehead-height', label: 'Forehead Height', index: 3, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-brow-ridge', label: 'Brow Ridge', index: 8, min: -3, max: 3, step: 0.1, group: 'shape' },
  // Eyes
  { id: 'face-eye-spacing', label: 'Eye Spacing', index: 9, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-orbital-depth', label: 'Eye Depth', index: 14, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-temple-width', label: 'Temple Width', index: 13, min: -3, max: 3, step: 0.1, group: 'shape' },
  // Nose
  { id: 'face-nose-width', label: 'Nose Width', index: 7, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-nose-length', label: 'Nose Length', index: 6, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-philtrum', label: 'Philtrum Length', index: 11, min: -3, max: 3, step: 0.1, group: 'shape' },
  // Mouth
  { id: 'face-face-width', label: 'Face Width', index: 0, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-lip-thickness', label: 'Lip Thickness', index: 10, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-cheek-volume', label: 'Cheek Volume', index: 5, min: -3, max: 3, step: 0.1, group: 'shape' },
  // Jaw
  { id: 'face-jaw-width', label: 'Jaw Width', index: 2, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-chin-prominence', label: 'Chin Depth', index: 4, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-face-length', label: 'Face Length', index: 1, min: -3, max: 3, step: 0.1, group: 'shape' },
  { id: 'face-ear-size', label: 'Ear Size', index: 12, min: -3, max: 3, step: 0.1, group: 'shape' },
];

const EXPRESSION_SLIDERS: SliderDef[] = [
  { id: 'expr-smile', label: 'Smile', index: 0, min: 0, max: 1, step: 0.05, group: 'expression' },
  { id: 'expr-brow-raise', label: 'Brow Raise', index: 10, min: 0, max: 1, step: 0.05, group: 'expression' },
  { id: 'expr-eye-open', label: 'Eye Open', index: 20, min: 0, max: 1, step: 0.05, group: 'expression' },
  { id: 'expr-jaw-open', label: 'Jaw Open', index: 30, min: 0, max: 1, step: 0.05, group: 'expression' },
  { id: 'expr-brow-furrow', label: 'Brow Furrow', index: 15, min: 0, max: 1, step: 0.05, group: 'expression' },
];

const SLIDER_GROUPS: SliderGroup[] = [
  {
    id: 'upper-face',
    label: 'Upper Face',
    sliders: SHAPE_SLIDERS.filter((s) => ['face-forehead-height', 'face-brow-ridge'].includes(s.id)),
  },
  {
    id: 'eyes',
    label: 'Eyes',
    sliders: SHAPE_SLIDERS.filter((s) => ['face-eye-spacing', 'face-orbital-depth', 'face-temple-width'].includes(s.id)),
  },
  {
    id: 'nose',
    label: 'Nose',
    sliders: SHAPE_SLIDERS.filter((s) => ['face-nose-width', 'face-nose-length', 'face-philtrum'].includes(s.id)),
  },
  {
    id: 'mouth',
    label: 'Mouth',
    sliders: SHAPE_SLIDERS.filter((s) => ['face-face-width', 'face-lip-thickness', 'face-cheek-volume'].includes(s.id)),
  },
  {
    id: 'jaw',
    label: 'Jaw',
    sliders: SHAPE_SLIDERS.filter((s) => ['face-jaw-width', 'face-chin-prominence', 'face-face-length', 'face-ear-size'].includes(s.id)),
  },
  {
    id: 'expression',
    label: 'Expression Preview',
    sliders: EXPRESSION_SLIDERS,
  },
];

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function FaceSliders({
  shapeValues: controlledShape,
  expressionValues: controlledExpr,
  onShapeChange,
  onExpressionChange,
}: FaceSlidersProps) {
  const allSliders = [...SHAPE_SLIDERS, ...EXPRESSION_SLIDERS];

  const [internalValues, setInternalValues] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    allSliders.forEach((s) => { init[s.id] = 0; });
    return init;
  });

  const getValue = (slider: SliderDef): number => {
    if (slider.group === 'shape' && controlledShape) return controlledShape[slider.id] ?? 0;
    if (slider.group === 'expression' && controlledExpr) return controlledExpr[slider.id] ?? 0;
    return internalValues[slider.id] ?? 0;
  };

  const handleChange = (slider: SliderDef, value: number) => {
    setInternalValues((prev) => ({ ...prev, [slider.id]: value }));
    if (slider.group === 'shape') onShapeChange?.(slider.id, value);
    else onExpressionChange?.(slider.id, value);
  };

  const hasChanges = allSliders.some((s) => Math.abs(getValue(s)) > 0.05);

  const handleReset = () => {
    const reset: Record<string, number> = {};
    allSliders.forEach((s) => {
      reset[s.id] = 0;
      if (s.group === 'shape') onShapeChange?.(s.id, 0);
      else onExpressionChange?.(s.id, 0);
    });
    setInternalValues(reset);
  };

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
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

      <div className="space-y-3">
        {SLIDER_GROUPS.map((group) => {
          const isCollapsed = collapsedGroups[group.id] ?? false;
          const groupHasChanges = group.sliders.some((s) => Math.abs(getValue(s)) > 0.05);

          return (
            <div key={group.id}>
              {/* Group header */}
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                className="w-full flex items-center justify-between py-2 group/header"
              >
                <div className="flex items-center gap-2">
                  <motion.svg
                    width="10"
                    height="10"
                    viewBox="0 0 10 10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    className="text-slate-600"
                    animate={{ rotate: isCollapsed ? -90 : 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                  >
                    <path d="M2 3l3 3 3-3" />
                  </motion.svg>
                  <span className="text-[9px] font-[Manrope] uppercase tracking-[0.15em] font-bold text-slate-500 group-hover/header:text-slate-400 transition-colors">
                    {group.label}
                  </span>
                </div>
                {groupHasChanges && (
                  <div className="w-1 h-1 rounded-full bg-cyan-400 shadow-[0_0_4px_rgba(6,182,212,0.6)]" />
                )}
              </button>

              {/* Sliders */}
              <AnimatePresence initial={false}>
                {!isCollapsed && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-4 pb-2">
                      {group.sliders.map((slider, index) => (
                        <motion.div
                          key={slider.id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.02 }}
                        >
                          <FaceProportionSlider
                            config={slider}
                            value={getValue(slider)}
                            onChange={(val) => handleChange(slider, val)}
                          />
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Individual slider — matches BodyProportionSliders design exactly    */
/* ------------------------------------------------------------------ */

function FaceProportionSlider({
  config,
  value,
  onChange,
}: {
  config: SliderDef;
  value: number;
  onChange: (v: number) => void;
}) {
  const { label, min, max } = config;
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const range = max - min;
  const percentage = ((value - min) / range) * 100;
  const centerPct = ((0 - min) / range) * 100;
  const isModified = Math.abs(value) > 0.05;

  // Expression sliders (0..1) show plain value; shape sliders (-3..3) show +/-
  const isBidirectional = min < 0;
  const displayValue = isBidirectional
    ? value >= 0 ? `+${value.toFixed(1)}` : value.toFixed(1)
    : value.toFixed(2);

  const updateValue = useCallback((clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const raw = (pct / 100) * range + min;
    const snapped = Math.round(raw / config.step) * config.step;
    onChange(Math.max(min, Math.min(max, snapped)));
  }, [onChange, min, max, range, config.step]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(max, Math.round((value + config.step) * 100) / 100));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(min, Math.round((value - config.step) * 100) / 100));
    } else if (e.key === 'Home') {
      onChange(min);
    } else if (e.key === 'End') {
      onChange(max);
    }
  }, [value, min, max, config.step, onChange]);

  // Fill bar from center (bidirectional) or from left (unidirectional)
  const fillLeft = isBidirectional ? Math.min(percentage, centerPct) : 0;
  const fillWidth = isBidirectional ? Math.abs(percentage - centerPct) : percentage;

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
        aria-valuenow={Number(value.toFixed(2))}
        className="relative h-[6px] w-full rounded-full bg-white/[0.04] cursor-pointer group-hover:bg-white/[0.06] transition-colors"
        onPointerDown={(e) => { setIsDragging(true); (e.target as HTMLElement).setPointerCapture(e.pointerId); updateValue(e.clientX); }}
        onPointerMove={(e) => { if (isDragging) updateValue(e.clientX); }}
        onPointerUp={() => setIsDragging(false)}
        onKeyDown={handleKeyDown}
      >
        {/* Center mark (only for bidirectional sliders) */}
        {isBidirectional && (
          <div
            className="absolute top-0 bottom-0 w-px bg-white/10"
            style={{ left: `${centerPct}%` }}
          />
        )}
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

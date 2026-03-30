'use client';

import { useState, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';

interface SkinToneSliderProps {
  value?: number;
  onChange?: (value: number) => void;
  label?: string;
}

export default function SkinToneSlider({ value: controlledValue, onChange, label = 'Skin Tone' }: SkinToneSliderProps) {
  const [internalValue, setInternalValue] = useState(controlledValue ?? 33);
  const value = controlledValue ?? internalValue;
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const toneLabel = value < 25 ? 'LIGHT TONE' : value < 50 ? 'WARM TONE' : value < 75 ? 'MEDIUM TONE' : 'DEEP TONE';

  const updateValue = useCallback((clientX: number) => {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    setInternalValue(pct);
    onChange?.(pct);
  }, [onChange]);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    updateValue(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => { if (isDragging) updateValue(e.clientX); };
  const handlePointerUp = () => setIsDragging(false);

  return (
    <section>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc]">{label}</h3>
        <motion.span key={toneLabel} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-[10px] font-[Inter] text-[#06B6D4]">{toneLabel}</motion.span>
      </div>
      <div
        ref={trackRef}
        className="relative h-2 w-full rounded-full cursor-pointer"
        style={{ background: 'linear-gradient(to right, #FDE6D2, #D4A574, #8D5524, #5C3310, #2D1606)' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <motion.div
          className="absolute top-1/2 w-1.5 h-6 bg-white rounded-full cursor-grab active:cursor-grabbing"
          style={{ left: `${value}%`, transform: 'translate(-50%, -50%)', boxShadow: isDragging ? '0 0 16px rgba(255,255,255,0.8)' : '0 0 10px rgba(255,255,255,0.5)' }}
          animate={{ scale: isDragging ? 1.2 : 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        />
      </div>
    </section>
  );
}

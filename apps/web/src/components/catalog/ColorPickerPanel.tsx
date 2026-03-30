'use client';

import { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface ColorPickerPanelProps {
  isOpen?: boolean;
  onClose?: () => void;
  selectedColor?: string;
  onColorChange?: (color: string) => void;
  label?: string;
}

const presetColors = [
  '#FFFFFF', '#1a1a2e', '#8B5CF6', '#06B6D4', '#F59E0B', '#EC4899',
  '#10B981', '#EF4444', '#3B82F6', '#F97316', '#6366F1', '#14B8A6',
  '#D946EF', '#84CC16', '#F43F5E', '#0EA5E9', '#A855F7', '#22D3EE',
];

export default function ColorPickerPanel({
  isOpen = true,
  onClose,
  selectedColor: controlledColor,
  onColorChange,
  label = 'Customize Color',
}: ColorPickerPanelProps) {
  const [internalColor, setInternalColor] = useState(controlledColor ?? '#8B5CF6');
  const color = controlledColor ?? internalColor;
  const [hue, setHue] = useState(0);
  const [saturation, setSaturation] = useState(80);
  const [lightness, setLightness] = useState(50);
  const hueRef = useRef<HTMLDivElement>(null);

  const handleColorSelect = (c: string) => {
    setInternalColor(c);
    onColorChange?.(c);
  };

  const updateHue = useCallback((clientX: number) => {
    if (!hueRef.current) return;
    const rect = hueRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const h = Math.round((pct / 100) * 360);
    setHue(h);
    const hslColor = `hsl(${h}, ${saturation}%, ${lightness}%)`;
    setInternalColor(hslColor);
    onColorChange?.(hslColor);
  }, [saturation, lightness, onColorChange]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          className="bg-[#060e20]/90 backdrop-blur-[40px] border border-[#494454]/20 rounded-[0.5rem] p-6 w-80 shadow-2xl"
        >
          {/* Header */}
          <div className="flex justify-between items-center mb-6">
            <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc]">{label}</h3>
            {onClose && (
              <button onClick={onClose} className="text-[#494454] hover:text-[#cbc3d7] transition-colors">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            )}
          </div>

          {/* Color Preview */}
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 rounded-[0.25rem] border border-[#494454]/30 shadow-[0_0_15px_rgba(0,0,0,0.3)]" style={{ backgroundColor: color }} />
            <div>
              <p className="text-xs font-[Inter] text-[#dae2fc] uppercase tracking-widest">{color}</p>
              <p className="text-[9px] font-[Inter] text-[#494454] uppercase tracking-widest mt-1">Active Tint</p>
            </div>
          </div>

          {/* Hue Slider */}
          <div className="mb-6">
            <p className="text-[9px] font-[Inter] text-[#cbc3d7] uppercase tracking-widest mb-2">Hue</p>
            <div
              ref={hueRef}
              className="h-3 rounded-full cursor-pointer"
              style={{ background: 'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)' }}
              onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); updateHue(e.clientX); }}
              onPointerMove={(e) => { if (e.buttons) updateHue(e.clientX); }}
            >
              <div className="relative h-full">
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-[0_0_8px_rgba(0,0,0,0.5)]"
                  style={{ left: `${(hue / 360) * 100}%`, transform: 'translate(-50%, -50%)', backgroundColor: `hsl(${hue}, 100%, 50%)` }}
                />
              </div>
            </div>
          </div>

          {/* Preset Colors Grid */}
          <div>
            <p className="text-[9px] font-[Inter] text-[#cbc3d7] uppercase tracking-widest mb-2">Presets</p>
            <div className="grid grid-cols-6 gap-2">
              {presetColors.map((c) => (
                <motion.button
                  key={c}
                  whileHover={{ scale: 1.2 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => handleColorSelect(c)}
                  className={`w-full aspect-square rounded-[0.125rem] transition-all ${color === c ? 'ring-2 ring-[#8B5CF6] ring-offset-1 ring-offset-[#060e20]' : 'hover:ring-1 hover:ring-white/20'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {/* Apply Button */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="w-full mt-6 py-2.5 bg-gradient-to-r from-[#8B5CF6] to-[#a078ff] text-[#060e20] font-[Manrope] font-bold text-xs uppercase tracking-widest rounded-[0.125rem] shadow-[0_0_15px_rgba(139,92,246,0.3)]"
          >
            Apply Color
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

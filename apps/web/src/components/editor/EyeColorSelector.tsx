'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';

interface EyeColorOption {
  id: string;
  color: string;
  irisGradient: string;
  label: string;
}

interface EyeColorSelectorProps {
  options?: EyeColorOption[];
  selected?: string;
  onChange?: (id: string) => void;
  heterochromia?: boolean;
  onToggleHeterochromia?: (enabled: boolean) => void;
}

const defaultOptions: EyeColorOption[] = [
  { id: 'brown', color: '#634e34', irisGradient: 'radial-gradient(circle, #8B6914 20%, #634e34 70%)', label: 'Hazel Brown' },
  { id: 'dark-brown', color: '#3B2507', irisGradient: 'radial-gradient(circle, #5C3D1A 20%, #3B2507 70%)', label: 'Deep Amber' },
  { id: 'green', color: '#2E6B3D', irisGradient: 'radial-gradient(circle, #4CAF50 20%, #2E6B3D 70%)', label: 'Emerald' },
  { id: 'blue', color: '#2563EB', irisGradient: 'radial-gradient(circle, #60A5FA 20%, #2563EB 70%)', label: 'Arctic Blue' },
  { id: 'gray', color: '#6B7280', irisGradient: 'radial-gradient(circle, #9CA3AF 20%, #6B7280 70%)', label: 'Steel Gray' },
  { id: 'violet', color: '#8B5CF6', irisGradient: 'radial-gradient(circle, #A78BFA 20%, #8B5CF6 70%)', label: 'Cyber Violet' },
  { id: 'cyan', color: '#06B6D4', irisGradient: 'radial-gradient(circle, #22D3EE 20%, #06B6D4 70%)', label: 'Neon Cyan' },
  { id: 'amber', color: '#F59E0B', irisGradient: 'radial-gradient(circle, #FBBF24 20%, #F59E0B 70%)', label: 'Solar Amber' },
];

export default function EyeColorSelector({ options = defaultOptions, selected: controlledSelected, onChange, heterochromia = false, onToggleHeterochromia }: EyeColorSelectorProps) {
  const [internalSelected, setInternalSelected] = useState(controlledSelected ?? 'brown');
  const selected = controlledSelected ?? internalSelected;
  const [heteroEnabled, setHeteroEnabled] = useState(heterochromia);
  const selectedOption = options.find((o) => o.id === selected);

  const handleSelect = (id: string) => { setInternalSelected(id); onChange?.(id); };

  return (
    <section className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc]">Eye Color</h3>
        {selectedOption && <motion.span key={selectedOption.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[10px] font-[Inter] text-[#06B6D4] uppercase tracking-widest">{selectedOption.label}</motion.span>}
      </div>

      {/* Eye Preview */}
      <div className="flex justify-center gap-6 py-2">
        {[0, 1].map((eyeIdx) => (
          <motion.div key={eyeIdx} animate={{ scale: [1, 1.02, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut', delay: eyeIdx * 0.5 }} className="relative w-16 h-10 bg-[#F5F0EA] rounded-[50%] overflow-hidden border border-[#494454]/30 shadow-[inset_0_2px_8px_rgba(0,0,0,0.3)]">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full transition-all duration-500" style={{ background: selectedOption?.irisGradient, boxShadow: `0 0 8px ${selectedOption?.color}80` }}>
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-black" />
              <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-white/80" />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Color Grid */}
      <div className="grid grid-cols-4 gap-3" role="radiogroup" aria-label="Eye color options">
        {options.map((option) => {
          const isSelected = selected === option.id;
          return (
            <motion.button key={option.id} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={() => handleSelect(option.id)} role="radio" aria-checked={isSelected} aria-label={option.label} className="flex flex-col items-center gap-1.5">
              <div className={`w-8 h-8 rounded-full transition-all ${isSelected ? 'ring-2 ring-[#8B5CF6] ring-offset-2 ring-offset-[#060e20] shadow-[0_0_12px_rgba(139,92,246,0.4)]' : 'ring-1 ring-[#494454]/30'}`} style={{ background: option.irisGradient }} />
              <span className="text-[8px] font-[Inter] uppercase tracking-wider text-[#cbc3d7]/60">{option.label.split(' ')[0]}</span>
            </motion.button>
          );
        })}
      </div>

      {/* Heterochromia Toggle */}
      <div className="flex items-center justify-between cursor-pointer pt-2">
        <span id="heterochromia-label" className="text-[10px] font-[Inter] uppercase tracking-widest text-[#cbc3d7]">Heterochromia</span>
        <motion.div
          role="switch"
          tabIndex={0}
          aria-checked={heteroEnabled}
          aria-labelledby="heterochromia-label"
          whileTap={{ scale: 0.9 }}
          onClick={() => { const next = !heteroEnabled; setHeteroEnabled(next); onToggleHeterochromia?.(next); }}
          onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const next = !heteroEnabled; setHeteroEnabled(next); onToggleHeterochromia?.(next); } }}
          className={`w-10 h-5 rounded-full relative transition-colors border ${heteroEnabled ? 'bg-[#8B5CF6]/20 border-[#8B5CF6]/30' : 'bg-[#222a3d] border-[#494454]/30'}`}
        >
          <motion.div animate={{ x: heteroEnabled ? 20 : 2 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className={`absolute top-1 w-3 h-3 rounded-full ${heteroEnabled ? 'bg-[#8B5CF6] shadow-[0_0_8px_rgba(139,92,246,0.8)]' : 'bg-[#958ea0]/40'}`} />
        </motion.div>
      </div>
    </section>
  );
}

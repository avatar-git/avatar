'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';

interface HairColorOption {
  id: string;
  color: string;
  label: string;
}

interface HairColorPickerProps {
  colors?: HairColorOption[];
  selected?: string;
  onChange?: (id: string) => void;
}

const defaultColors: HairColorOption[] = [
  { id: 'black', color: '#1a1a2e', label: 'Obsidian' },
  { id: 'dark-brown', color: '#3D2B1F', label: 'Dark Espresso' },
  { id: 'brown', color: '#6B4226', label: 'Chestnut' },
  { id: 'auburn', color: '#8B3A2E', label: 'Auburn' },
  { id: 'ginger', color: '#C45C33', label: 'Ginger' },
  { id: 'blonde', color: '#D4A76A', label: 'Honey Blonde' },
  { id: 'platinum', color: '#E8DCC8', label: 'Platinum' },
  { id: 'white', color: '#F0EDE8', label: 'Silver' },
  { id: 'purple', color: '#8B5CF6', label: 'Cyber Violet' },
  { id: 'cyan', color: '#06B6D4', label: 'Neo Cyan' },
  { id: 'pink', color: '#EC4899', label: 'Hot Pink' },
  { id: 'amber', color: '#F59E0B', label: 'Amber Glow' },
];

export default function HairColorPicker({ colors = defaultColors, selected: controlledSelected, onChange }: HairColorPickerProps) {
  const [internalSelected, setInternalSelected] = useState(controlledSelected ?? 'dark-brown');
  const selected = controlledSelected ?? internalSelected;
  const selectedColor = colors.find((c) => c.id === selected);

  const handleSelect = (id: string) => { setInternalSelected(id); onChange?.(id); };

  return (
    <section>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc]">Hair Color</h3>
        {selectedColor && (
          <motion.span key={selectedColor.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="text-[10px] font-[Inter] text-[#06B6D4] uppercase tracking-widest">{selectedColor.label}</motion.span>
        )}
      </div>
      <div className="grid grid-cols-6 gap-2">
        {colors.map((color) => {
          const isSelected = selected === color.id;
          const isLight = ['platinum', 'white', 'blonde'].includes(color.id);
          return (
            <motion.button
              key={color.id}
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleSelect(color.id)}
              className={`relative w-full aspect-square rounded-[0.125rem] transition-all ${isSelected ? 'ring-2 ring-[#8B5CF6] ring-offset-2 ring-offset-[#060e20] shadow-[0_0_12px_rgba(139,92,246,0.4)]' : 'hover:ring-1 hover:ring-[#494454]'}`}
              style={{ backgroundColor: color.color }}
              title={color.label}
            >
              {isSelected && (
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute inset-0 flex items-center justify-center">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={isLight ? '#1a1a2e' : 'white'} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20,6 9,17 4,12"/></svg>
                </motion.div>
              )}
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}

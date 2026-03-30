'use client';

import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

interface BodyTypeOption {
  id: string;
  label: string;
  imageUrl?: string;
}

interface PropertiesPanelProps {
  bodyTypes?: BodyTypeOption[];
  activeBodyType?: string;
  onBodyTypeChange?: (id: string) => void;
  onResetAll?: () => void;
  children?: ReactNode;
}

const defaultBodyTypes: BodyTypeOption[] = [
  { id: 'slim', label: 'Slim' },
  { id: 'average', label: 'Average' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'muscular', label: 'Muscular' },
  { id: 'heavy', label: 'Heavy' },
];

export default function PropertiesPanel({
  bodyTypes = defaultBodyTypes,
  activeBodyType = 'average',
  onBodyTypeChange,
  onResetAll,
  children,
}: PropertiesPanelProps) {
  const [selected, setSelected] = useState(activeBodyType);

  const handleSelect = (id: string) => {
    setSelected(id);
    onBodyTypeChange?.(id);
  };

  return (
    <div className="flex flex-col gap-8 h-full">
      <section>
        <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc] mb-6">Body Type</h3>
        <div className="flex justify-between gap-2">
          {bodyTypes.map((type) => {
            const isActive = selected === type.id;
            const widthMap: Record<string, string> = { slim: '30%', average: '38%', athletic: '42%', muscular: '50%', heavy: '55%' };
            return (
              <motion.button
                key={type.id}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleSelect(type.id)}
                className={`group flex-1 aspect-[2/3] bg-[#222a3d] rounded-[0.25rem] overflow-hidden transition-all ${
                  isActive ? 'border-2 border-[#8B5CF6] shadow-[0_0_15px_rgba(139,92,246,0.3)]' : 'border border-[#494454]/10 hover:border-[#8B5CF6]/50'
                }`}
              >
                {type.imageUrl ? (
                  <img src={type.imageUrl} alt={type.label} className={`w-full h-full object-cover transition-opacity ${isActive ? 'opacity-100' : 'opacity-60 group-hover:opacity-100'}`} />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2">
                    <div className={`rounded-full transition-all ${isActive ? 'bg-[#8B5CF6]/40' : 'bg-[#494454]/30'}`} style={{ height: '60%', width: widthMap[type.id] || '38%' }} />
                    <span className="text-[8px] font-[Inter] uppercase tracking-widest text-[#cbc3d7]/50">{type.label}</span>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>
      </section>

      {children}

      <div className="mt-auto">
        <motion.button
          whileHover={{ backgroundColor: 'rgba(255,255,255,0.05)' }}
          whileTap={{ scale: 0.98 }}
          onClick={onResetAll}
          className="w-full py-4 border border-[#494454]/20 text-[#F59E0B] font-[Manrope] text-[10px] font-black uppercase tracking-[0.3em] transition-all"
        >
          Reset All Attributes
        </motion.button>
      </div>
    </div>
  );
}

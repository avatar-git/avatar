'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';

interface AssetCardProps {
  id: string;
  name: string;
  category: string;
  imageUrl?: string;
  gender?: 'M' | 'F' | 'U';
  isNew?: boolean;
  isSelected?: boolean;
  onSelect?: (id: string) => void;
  onEquip?: (id: string) => void;
}

export default function AssetCard({
  id,
  name,
  category,
  imageUrl,
  gender = 'U',
  isNew = false,
  isSelected = false,
  onSelect,
  onEquip,
}: AssetCardProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      onClick={() => onSelect?.(id)}
      className={`group relative aspect-square bg-[#131b2e] overflow-hidden transition-all duration-500 cursor-pointer ${
        isSelected
          ? 'border border-[#06B6D4]/40 shadow-[0_0_20px_rgba(76,215,246,0.15)]'
          : 'border border-transparent hover:shadow-[0_0_30px_rgba(208,188,255,0.2)] hover:border-[#8B5CF6]/50'
      }`}
    >
      {/* Image */}
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={name}
          className={`w-full h-full object-cover transition-all duration-700 ${
            isSelected ? 'opacity-80' : 'opacity-60 group-hover:opacity-100'
          } group-hover:scale-105`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[#171f32]">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#494454" strokeWidth="1"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
        </div>
      )}

      {/* Badges */}
      {isNew && (
        <div className="absolute top-3 left-3">
          <span className="bg-[#F59E0B] text-[#472a00] px-2 py-0.5 text-[9px] font-[Inter] font-black tracking-tighter">NEW</span>
        </div>
      )}

      <div className="absolute top-3 right-3">
        <span className="bg-[#2d3448]/80 backdrop-blur-md px-2 py-0.5 text-[9px] font-[Inter] font-bold text-[#cbc3d7] uppercase border border-white/5">
          {gender}
        </span>
      </div>

      {/* Selection Indicator */}
      {isSelected && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 border-2 border-[#06B6D4] pointer-events-none">
          <div className="absolute top-0 right-0 bg-[#06B6D4] text-[#060e20] p-1">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
          </div>
        </motion.div>
      )}

      {/* Equip Button (Hover) */}
      <motion.div
        initial={false}
        animate={{ opacity: hovered && !isSelected ? 1 : 0 }}
        className="absolute inset-0 flex items-center justify-center bg-[#060e20]/40 backdrop-blur-[2px] pointer-events-none"
      >
        <motion.button
          initial={{ y: 16 }}
          animate={{ y: hovered ? 0 : 16 }}
          transition={{ duration: 0.3 }}
          onClick={(e) => { e.stopPropagation(); onEquip?.(id); }}
          className="bg-[#8B5CF6] text-[#060e20] px-6 py-2 text-xs font-[Inter] font-bold tracking-widest rounded-[0.125rem] pointer-events-auto"
        >
          EQUIP_ASSET
        </motion.button>
      </motion.div>

      {/* Metadata Overlay */}
      <div className="absolute bottom-0 left-0 w-full p-4 bg-gradient-to-t from-[#060e20] to-transparent">
        <p className="text-[10px] font-[Inter] tracking-widest text-[#cbc3d7] mb-1">{category}</p>
        <h3 className="font-[Manrope] font-bold text-sm tracking-tight">{name}</h3>
      </div>
    </motion.div>
  );
}

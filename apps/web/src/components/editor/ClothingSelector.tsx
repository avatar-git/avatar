'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import EmptyState from '@/components/ui/EmptyState';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface ClothingItem {
  id: string;
  name: string;
  slot: 'top' | 'bottom' | 'shoes' | 'accessory';
  gradient: string;
}

interface ClothingSelectorProps {
  items?: ClothingItem[];
  equipped?: Record<string, string | null>;
  onEquip?: (slot: string, itemId: string | null) => void;
}

/* ------------------------------------------------------------------ */
/*  Built-in catalog — placeholder items per slot                      */
/* ------------------------------------------------------------------ */

const DEFAULT_ITEMS: ClothingItem[] = [
  // Tops
  { id: 'top_tshirt', name: 'T-Shirt', slot: 'top', gradient: 'linear-gradient(135deg, #2d3a5e 0%, #3d4f7a 100%)' },
  { id: 'top_hoodie', name: 'Hoodie', slot: 'top', gradient: 'linear-gradient(135deg, #3a2d5e 0%, #5a4080 100%)' },
  { id: 'top_jacket', name: 'Jacket', slot: 'top', gradient: 'linear-gradient(135deg, #1a2030 0%, #2a3448 100%)' },
  { id: 'top_tank', name: 'Tank Top', slot: 'top', gradient: 'linear-gradient(135deg, #4a3020 0%, #6a4830 100%)' },
  // Bottoms
  { id: 'bot_jeans', name: 'Jeans', slot: 'bottom', gradient: 'linear-gradient(135deg, #1a2a4a 0%, #2a3a6a 100%)' },
  { id: 'bot_shorts', name: 'Shorts', slot: 'bottom', gradient: 'linear-gradient(135deg, #2a3040 0%, #3a4050 100%)' },
  { id: 'bot_skirt', name: 'Skirt', slot: 'bottom', gradient: 'linear-gradient(135deg, #4a2040 0%, #6a3060 100%)' },
  // Shoes
  { id: 'shoe_sneakers', name: 'Sneakers', slot: 'shoes', gradient: 'linear-gradient(135deg, #303040 0%, #505060 100%)' },
  { id: 'shoe_boots', name: 'Boots', slot: 'shoes', gradient: 'linear-gradient(135deg, #3a2a1a 0%, #5a4a3a 100%)' },
  // Accessories
  { id: 'acc_glasses', name: 'Glasses', slot: 'accessory', gradient: 'linear-gradient(135deg, #202830 0%, #384050 100%)' },
  { id: 'acc_hat', name: 'Hat', slot: 'accessory', gradient: 'linear-gradient(135deg, #2a2020 0%, #4a3838 100%)' },
  { id: 'acc_watch', name: 'Watch', slot: 'accessory', gradient: 'linear-gradient(135deg, #3a3020 0%, #5a4830 100%)' },
];

const SLOTS = [
  { id: 'top', label: 'Top', icon: 'M6 2l3 4h6l3-4' },
  { id: 'bottom', label: 'Bottom', icon: 'M6 6h12v14H6z' },
  { id: 'shoes', label: 'Shoes', icon: 'M2 18h20v2H2zM4 18V8l4-4 2 2 4-2 6 6v8' },
  { id: 'accessory', label: 'Accessory', icon: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5' },
] as const;

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function ClothingSelector({
  items = DEFAULT_ITEMS,
  equipped: controlledEquipped,
  onEquip,
}: ClothingSelectorProps) {
  const [internalEquipped, setInternalEquipped] = useState<Record<string, string | null>>({
    top: null, bottom: null, shoes: null, accessory: null,
  });
  const [activeSlot, setActiveSlot] = useState<string>('top');

  const equipped = controlledEquipped ?? internalEquipped;
  const filtered = items.filter((item) => item.slot === activeSlot);

  const handleEquip = (slot: string, itemId: string | null) => {
    setInternalEquipped((prev) => ({ ...prev, [slot]: itemId }));
    onEquip?.(slot, itemId);
  };

  return (
    <section className="space-y-4">
      <h3 className="font-[Manrope] text-xs font-black uppercase tracking-[0.2em] text-[#dae2fc]">
        Outfit
      </h3>

      {/* Slot tabs */}
      <div className="flex gap-1.5">
        {SLOTS.map((slot) => {
          const isActive = activeSlot === slot.id;
          const hasItem = !!equipped[slot.id];
          return (
            <motion.button
              key={slot.id}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setActiveSlot(slot.id)}
              className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[9px] font-[Manrope] uppercase tracking-widest font-bold border transition-all ${
                isActive
                  ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/40 text-[#d0bcff]'
                  : 'bg-white/[0.03] border-[#494454]/20 text-slate-500 hover:text-slate-400 hover:border-[#494454]/40'
              }`}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d={slot.icon} />
              </svg>
              {slot.label}
              {hasItem && (
                <div className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-green-400 shadow-[0_0_4px_rgba(74,222,128,0.6)]" />
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Item grid — 3 columns */}
      <div className="grid grid-cols-3 gap-2">
        {/* "None" option */}
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => handleEquip(activeSlot, null)}
          className={`group relative flex flex-col items-center gap-1.5 p-2 rounded-[0.25rem] backdrop-blur-[20px] transition-all ${
            !equipped[activeSlot]
              ? 'bg-[#131b2e]/60 border-2 border-[#d0bcff]/50 shadow-[0_0_16px_rgba(208,188,255,0.2)]'
              : 'bg-[#131b2e]/40 border border-[#494454]/20 hover:border-[#494454]/40 hover:bg-[#131b2e]/50'
          }`}
        >
          <div className="w-full aspect-square rounded-[0.125rem] bg-white/[0.03] flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-600">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </div>
          <span className={`text-[8px] font-[Inter] uppercase tracking-wider ${
            !equipped[activeSlot] ? 'text-[#d0bcff]' : 'text-[#958ea0]'
          }`}>
            None
          </span>
        </motion.button>

        {filtered.map((item, index) => {
          const isEquipped = equipped[activeSlot] === item.id;
          return (
            <motion.button
              key={item.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleEquip(activeSlot, item.id)}
              className={`group relative flex flex-col items-center gap-1.5 p-2 rounded-[0.25rem] backdrop-blur-[20px] transition-all ${
                isEquipped
                  ? 'bg-[#131b2e]/60 border-2 border-[#d0bcff]/50 shadow-[0_0_16px_rgba(208,188,255,0.2)]'
                  : 'bg-[#131b2e]/40 border border-[#494454]/20 hover:border-[#494454]/40 hover:bg-[#131b2e]/50'
              }`}
            >
              {/* Thumbnail placeholder */}
              <div
                className={`w-full aspect-square rounded-[0.125rem] transition-all ${
                  isEquipped ? 'opacity-100' : 'opacity-70 group-hover:opacity-100'
                }`}
                style={{ background: item.gradient }}
              />
              <span className={`text-[8px] font-[Inter] uppercase tracking-wider transition-colors ${
                isEquipped ? 'text-[#d0bcff]' : 'text-[#958ea0]'
              }`}>
                {item.name}
              </span>
            </motion.button>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <EmptyState
          title="No Items Yet"
          description="There are no clothing items available for this slot. More items are coming soon."
        />
      )}
    </section>
  );
}

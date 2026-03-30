'use client';

import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

interface AssetCatalogProps {
  title?: string;
  subtitle?: string;
  totalItems?: number;
  selectedCount?: number;
  children?: ReactNode;
  onCustomizeColor?: () => void;
  onApply?: () => void;
  filterBar?: ReactNode;
  genderFilter?: 'male' | 'female' | 'all';
  onGenderChange?: (gender: 'male' | 'female' | 'all') => void;
}

export default function AssetCatalog({
  title = 'WARDROBE_MODULE',
  subtitle = 'Active Session: Alpha_Protocols',
  totalItems = 42,
  selectedCount = 1,
  children,
  onCustomizeColor,
  onApply,
  filterBar,
  genderFilter = 'all',
  onGenderChange,
}: AssetCatalogProps) {
  const [gender, setGender] = useState(genderFilter);

  const handleGender = (g: 'male' | 'female' | 'all') => {
    setGender(g);
    onGenderChange?.(g);
  };

  return (
    <div className="min-h-screen bg-[#0b1325] text-[#dae2fc] font-[Manrope] selection:bg-purple-500/30">
      {/* Top Nav */}
      <nav className="fixed top-0 w-full z-50 flex justify-between items-center px-6 h-16 bg-slate-950/40 backdrop-blur-xl border-b border-white/10 shadow-[0_0_15px_rgba(208,188,255,0.1)]">
        <div className="flex items-center gap-12">
          <span className="text-xl font-black tracking-tighter text-purple-300">STUDIO_CATALOG</span>
          <div className="hidden md:flex gap-8 items-center">
            {['All', 'Outfits', 'Hair', 'Accessories', 'Skins'].map((tab, i) => (
              <a key={tab} href="#" className={`font-[Manrope] tracking-tight font-bold uppercase ${i === 1 ? 'text-purple-300 border-b-2 border-purple-400 pb-1' : 'text-slate-400 hover:text-slate-200 transition-colors'}`}>{tab}</a>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="relative group">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input className="bg-[#060e20]/50 border-none text-xs font-[Inter] tracking-widest pl-10 pr-4 py-2 w-64 focus:ring-1 focus:ring-[#8B5CF6]/50 transition-all rounded-[0.125rem] text-[#dae2fc] placeholder-slate-500" placeholder="SEARCH ASSETS..." type="text" />
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="pt-24 pb-32 px-8 max-w-[1600px] mx-auto">
        {/* Header */}
        <div className="flex justify-between items-end mb-10">
          <div>
            <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-4xl font-extrabold tracking-tighter text-[#dae2fc] mb-2">{title}</motion.h1>
            <p className="text-xs font-[Inter] tracking-[0.2em] text-[#06B6D4] uppercase">{subtitle}</p>
          </div>
          {/* Gender Toggle */}
          <div className="flex bg-[#131b2e] p-1 rounded-[0.125rem] border border-[#494454]/20">
            {(['male', 'female', 'all'] as const).map((g) => (
              <button key={g} onClick={() => handleGender(g)} className={`px-6 py-1.5 text-[10px] font-[Inter] font-bold tracking-widest transition-colors ${gender === g ? 'bg-[#31394d] text-[#d0bcff] border border-[#d0bcff]/20' : 'text-slate-500 hover:text-[#dae2fc]'}`}>
                {g === 'all' ? 'ALL_GENRE' : g.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Filter Bar */}
        {filterBar}

        {/* Asset Grid */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ staggerChildren: 0.05 }} className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
          {children}
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 w-full z-50 flex justify-between items-center px-8 py-4 bg-slate-900/60 backdrop-blur-2xl border-t border-white/5 shadow-[0_-4px_20px_rgba(0,0,0,0.5)]">
        <div className="flex items-center gap-6">
          <span className="font-[Inter] uppercase tracking-widest text-xs text-[#cbc3d7]">{totalItems} ITEMS FOUND</span>
          <div className="h-4 w-px bg-white/10" />
          <span className="font-[Inter] uppercase tracking-widest text-xs text-[#06B6D4]">{selectedCount} ITEMS SELECTED</span>
        </div>
        <div className="flex items-center gap-4">
          <motion.button whileHover={{ scale: 1.02, boxShadow: '0 0 15px rgba(76,215,246,0.4)' }} whileTap={{ scale: 1 }} onClick={onCustomizeColor} className="font-[Inter] uppercase tracking-widest text-xs text-[#06B6D4] border border-[#06B6D4]/30 px-6 py-2 rounded-[0.125rem] transition-all">Customize Color</motion.button>
          <motion.button whileHover={{ scale: 1.02, boxShadow: '0 0 20px rgba(160,120,255,0.4)' }} whileTap={{ scale: 1 }} onClick={onApply} className="bg-gradient-to-r from-purple-400 to-purple-600 text-slate-950 px-8 py-2 rounded-[0.125rem] font-bold font-[Inter] uppercase tracking-widest text-xs transition-all">Apply & Close</motion.button>
        </div>
      </footer>
    </div>
  );
}

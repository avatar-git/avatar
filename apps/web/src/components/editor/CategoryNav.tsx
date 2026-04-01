'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';

interface CategoryItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface CategoryNavProps {
  categories?: CategoryItem[];
  activeCategory?: string;
  onCategoryChange?: (id: string) => void;
  onRandomize?: () => void;
}

const iconMap: Record<string, React.ReactNode> = {
  body: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="4" r="2"/><path d="m8 8 4 2 4-2"/><path d="M12 10v12"/><path d="m8 20 4-4 4 4"/></svg>,
  hair: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>,
  face: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>,
  outfit: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 2l3 4h6l3-4"/><path d="M3 10h18v12H3z"/></svg>,
  eyes: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>,
  beard: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="8" r="5"/><path d="M5 13c0 6 3 9 7 9s7-3 7-9"/><path d="M9 16c0 2 1.5 4 3 4s3-2 3-4"/></svg>,
  eyewear: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="7" cy="12" r="4"/><circle cx="17" cy="12" r="4"/><path d="M11 12h2"/><path d="M3 12H1"/><path d="M23 12h-2"/></svg>,
  shoes: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 18h20v2H2z"/><path d="M4 18V8l4-4 2 2 4-2 6 6v8"/></svg>,
  animation: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="14" cy="4" r="2"/><path d="m7 21 3-7"/><path d="m14 10-2 3 3 3 4-3"/><path d="m10 13-1-4 5-2"/></svg>,
  scene: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>,
  export: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>,
};

const defaultCategories = [
  { id: 'body', label: 'Body' },
  { id: 'hair', label: 'Hair' },
  { id: 'face', label: 'Face' },
  { id: 'outfit', label: 'Outfit' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'beard', label: 'Beard' },
  { id: 'eyewear', label: 'Eyewear' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'animation', label: 'Animation' },
  { id: 'scene', label: 'Scene' },
  { id: 'export', label: 'Export' },
];

export default function CategoryNav({
  activeCategory = 'body',
  onCategoryChange,
  onRandomize,
}: CategoryNavProps) {
  const [active, setActive] = useState(activeCategory);

  const handleClick = (id: string) => {
    setActive(id);
    onCategoryChange?.(id);
  };

  return (
    <nav className="flex-1 space-y-2">
      {defaultCategories.map((cat) => {
        const isActive = active === cat.id;
        return (
          <motion.button
            key={cat.id}
            onClick={() => handleClick(cat.id)}
            whileTap={{ scale: 0.97 }}
            className={`w-full flex items-center gap-4 p-3 transition-all duration-200 ${
              isActive
                ? 'bg-slate-800 text-violet-400 rounded-[0.25rem] border-l-4 border-violet-500 shadow-[0_0_15px_rgba(139,92,246,0.3)] translate-x-1'
                : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
            }`}
          >
            <span className="w-6 h-6 flex items-center justify-center">{iconMap[cat.id]}</span>
            <span className="font-[Manrope] uppercase tracking-widest text-xs font-bold">{cat.label}</span>
            {isActive && (
              <motion.div layoutId="cat-dot" className="ml-auto w-1.5 h-1.5 rounded-full bg-violet-400 shadow-[0_0_6px_rgba(139,92,246,0.8)]" />
            )}
          </motion.button>
        );
      })}

      <div className="mt-8 pt-6 border-t border-[#494454]/10 space-y-2">
        <motion.button
          whileHover={{ x: 4 }}
          whileTap={{ scale: 0.95 }}
          onClick={onRandomize}
          className="w-full text-left flex items-center gap-4 text-[#F59E0B] p-3 hover:bg-white/5 transition-all text-xs font-bold uppercase tracking-widest"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="2"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="16" cy="8" r="1.5" fill="currentColor"/><circle cx="8" cy="16" r="1.5" fill="currentColor"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>
          Randomize
        </motion.button>
      </div>
    </nav>
  );
}

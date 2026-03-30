'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';

interface FilterCategory {
  id: string;
  label: string;
  count?: number;
}

interface AssetFilterProps {
  categories?: FilterCategory[];
  activeCategory?: string;
  onCategoryChange?: (id: string) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  sortBy?: string;
  onSortChange?: (sort: string) => void;
}

const defaultCategories: FilterCategory[] = [
  { id: 'all', label: 'All Assets', count: 42 },
  { id: 'street', label: 'Street Protocol', count: 8 },
  { id: 'tactical', label: 'Tactical Gear', count: 6 },
  { id: 'couture', label: 'Couture Core', count: 5 },
  { id: 'legacy', label: 'Legacy Plate', count: 4 },
  { id: 'kinetic', label: 'Kinetic Flow', count: 7 },
  { id: 'basic', label: 'Basic Data', count: 12 },
];

export default function AssetFilter({
  categories = defaultCategories,
  activeCategory = 'all',
  onCategoryChange,
  searchQuery: controlledQuery,
  onSearchChange,
  sortBy = 'newest',
  onSortChange,
}: AssetFilterProps) {
  const [active, setActive] = useState(activeCategory);
  const [query, setQuery] = useState(controlledQuery ?? '');
  const [sort, setSort] = useState(sortBy);

  const handleCategory = (id: string) => {
    setActive(id);
    onCategoryChange?.(id);
  };

  return (
    <div className="mb-8 space-y-4">
      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => {
          const isActive = active === cat.id;
          return (
            <motion.button
              key={cat.id}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleCategory(cat.id)}
              className={`px-4 py-1.5 text-[10px] font-[Inter] font-bold uppercase tracking-widest transition-all rounded-full ${
                isActive
                  ? 'bg-[#8B5CF6]/20 text-[#d0bcff] border border-[#8B5CF6]/40 shadow-[0_0_10px_rgba(139,92,246,0.2)]'
                  : 'text-[#cbc3d7]/60 border border-[#494454]/20 hover:border-[#494454]/40 hover:text-[#cbc3d7]'
              }`}
            >
              {cat.label}
              {cat.count !== undefined && (
                <span className={`ml-2 ${isActive ? 'text-[#06B6D4]' : 'text-[#494454]'}`}>{cat.count}</span>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Search + Sort Row */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-xs">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            value={query}
            onChange={(e) => { setQuery(e.target.value); onSearchChange?.(e.target.value); }}
            className="w-full bg-[#060e20]/50 border border-[#494454]/20 text-xs font-[Inter] tracking-widest pl-10 pr-4 py-2 rounded-[0.125rem] text-[#dae2fc] placeholder-slate-500 focus:ring-1 focus:ring-[#8B5CF6]/50 focus:border-[#8B5CF6]/30 transition-all"
            placeholder="Filter by name..."
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[9px] font-[Inter] uppercase tracking-widest text-[#494454]">Sort:</span>
          {['newest', 'popular', 'name'].map((s) => (
            <button
              key={s}
              onClick={() => { setSort(s); onSortChange?.(s); }}
              className={`text-[9px] font-[Inter] uppercase tracking-widest px-2 py-1 rounded transition-colors ${
                sort === s ? 'text-[#06B6D4] bg-[#06B6D4]/10' : 'text-[#494454] hover:text-[#cbc3d7]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

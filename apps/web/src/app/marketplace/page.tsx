'use client';

import { useState } from 'react';
import AssetCatalog from '@/components/catalog/AssetCatalog';
import AssetCard from '@/components/catalog/AssetCard';
import AssetFilter from '@/components/catalog/AssetFilter';
import Link from 'next/link';

// ---------------------------------------------------------------------------
// Placeholder asset data
// ---------------------------------------------------------------------------

interface PlaceholderAsset {
  id: string;
  name: string;
  category: string;
  gender: 'M' | 'F' | 'U';
  isNew: boolean;
}

const PLACEHOLDER_ASSETS: PlaceholderAsset[] = [
  // Hair
  { id: 'hair-01', name: 'Swept Undercut', category: 'Hair', gender: 'M', isNew: true },
  { id: 'hair-02', name: 'Loose Waves', category: 'Hair', gender: 'F', isNew: false },
  { id: 'hair-03', name: 'Buzz Fade', category: 'Hair', gender: 'U', isNew: false },
  { id: 'hair-04', name: 'Braided Crown', category: 'Hair', gender: 'F', isNew: true },
  // Clothing
  { id: 'cloth-01', name: 'Tech Hoodie', category: 'Clothing', gender: 'U', isNew: false },
  { id: 'cloth-02', name: 'Utility Vest', category: 'Clothing', gender: 'M', isNew: true },
  { id: 'cloth-03', name: 'Cropped Jacket', category: 'Clothing', gender: 'F', isNew: false },
  { id: 'cloth-04', name: 'Oversized Tee', category: 'Clothing', gender: 'U', isNew: false },
  // Accessories
  { id: 'acc-01', name: 'AR Visor', category: 'Accessories', gender: 'U', isNew: true },
  { id: 'acc-02', name: 'Chain Necklace', category: 'Accessories', gender: 'U', isNew: false },
  { id: 'acc-03', name: 'Tactical Earpiece', category: 'Accessories', gender: 'U', isNew: false },
  { id: 'acc-04', name: 'Wrist Module', category: 'Accessories', gender: 'U', isNew: true },
  // Animations
  { id: 'anim-01', name: 'Idle Breathe', category: 'Animations', gender: 'U', isNew: false },
  { id: 'anim-02', name: 'Wave Greeting', category: 'Animations', gender: 'U', isNew: true },
  { id: 'anim-03', name: 'Power Stance', category: 'Animations', gender: 'U', isNew: false },
  { id: 'anim-04', name: 'Walk Cycle', category: 'Animations', gender: 'U', isNew: false },
];

const CATEGORIES = [
  { id: 'all', label: 'All Assets', count: PLACEHOLDER_ASSETS.length },
  { id: 'Hair', label: 'Hair', count: PLACEHOLDER_ASSETS.filter(a => a.category === 'Hair').length },
  { id: 'Clothing', label: 'Clothing', count: PLACEHOLDER_ASSETS.filter(a => a.category === 'Clothing').length },
  { id: 'Accessories', label: 'Accessories', count: PLACEHOLDER_ASSETS.filter(a => a.category === 'Accessories').length },
  { id: 'Animations', label: 'Animations', count: PLACEHOLDER_ASSETS.filter(a => a.category === 'Animations').length },
];

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

export default function MarketplacePage() {
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const filtered = activeCategory === 'all'
    ? PLACEHOLDER_ASSETS
    : PLACEHOLDER_ASSETS.filter(a => a.category === activeCategory);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="relative min-h-screen bg-[#060e20]">
      {/* Back to editor link */}
      <Link
        href="/editor"
        className="fixed top-5 right-6 z-[60] flex items-center gap-2 text-[10px] font-[Inter] uppercase tracking-widest text-slate-400 hover:text-purple-300 transition-colors"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        Back to Editor
      </Link>

      <AssetCatalog
        title="Asset Marketplace"
        subtitle="Browse and equip assets for your avatar"
        totalItems={filtered.length}
        selectedCount={selectedIds.size}
        filterBar={
          <AssetFilter
            categories={CATEGORIES}
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
          />
        }
      >
        {filtered.map(asset => (
          <AssetCard
            key={asset.id}
            id={asset.id}
            name={asset.name}
            category={asset.category}
            gender={asset.gender}
            isNew={asset.isNew}
            isSelected={selectedIds.has(asset.id)}
            onSelect={toggleSelect}
            onEquip={toggleSelect}
          />
        ))}
      </AssetCatalog>
    </div>
  );
}

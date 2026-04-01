'use client';

/**
 * Footwear Selector — Shoes, boots, sandals browser.
 *
 * Ported from packages/editor-web/src/panels/FootwearSelector.tsx
 * Self-contained with local state for EditorLayout integration.
 */

import { useState } from 'react';

export interface FootwearAsset {
  id: string;
  name: string;
  thumbnail: string;
  glbUrl: string;
  category: 'sneakers' | 'formal' | 'boots' | 'sandals' | 'barefoot';
}

const DEFAULT_FOOTWEAR: FootwearAsset[] = [
  { id: 'barefoot', name: 'Barefoot', thumbnail: '', glbUrl: '', category: 'barefoot' },
  { id: 'sneakers_white', name: 'White Sneakers', thumbnail: '', glbUrl: '', category: 'sneakers' },
  { id: 'formal_black', name: 'Black Oxfords', thumbnail: '', glbUrl: '', category: 'formal' },
  { id: 'boots_brown', name: 'Brown Boots', thumbnail: '', glbUrl: '', category: 'boots' },
  { id: 'sandals_tan', name: 'Tan Sandals', thumbnail: '', glbUrl: '', category: 'sandals' },
];

export default function FootwearSelectorPanel() {
  const [currentId, setCurrentId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <h3 className="font-[Manrope] text-[10px] font-bold uppercase tracking-widest text-[#A89DB4]">
        Footwear
      </h3>

      <div className="grid grid-cols-2 gap-2">
        {DEFAULT_FOOTWEAR.map((item) => (
          <button
            key={item.id}
            onClick={() => setCurrentId(item.id === 'barefoot' ? null : item.id)}
            className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors ${
              currentId === item.id || (item.id === 'barefoot' && currentId === null)
                ? 'border-violet-500 bg-violet-500/10'
                : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800/80'
            }`}
          >
            <div className="w-full aspect-[1.5] rounded bg-slate-900/60 flex items-center justify-center">
              {item.thumbnail ? (
                <img src={item.thumbnail} alt={item.name} className="max-w-[80%] max-h-[80%] object-contain" />
              ) : (
                <span className="text-2xl opacity-30">
                  {item.id === 'barefoot' ? '\u{1F9B6}' : '\uD83D\uDC5F'}
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400">{item.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

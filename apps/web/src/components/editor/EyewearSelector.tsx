'use client';

/**
 * Eyewear Selector — Glasses, sunglasses, goggles browser.
 *
 * Ported from packages/editor-web/src/panels/EyewearSelector.tsx
 * Self-contained with local state for EditorLayout integration.
 */

import { useState } from 'react';

export interface EyewearAsset {
  id: string;
  name: string;
  thumbnail: string;
  glbUrl: string;
  category: 'glasses' | 'sunglasses' | 'goggles' | 'other';
  tint?: string;
}

const DEFAULT_EYEWEAR: EyewearAsset[] = [
  { id: 'none', name: 'None', thumbnail: '', glbUrl: '', category: 'other' },
  { id: 'round_glasses', name: 'Round Glasses', thumbnail: '', glbUrl: '', category: 'glasses' },
  { id: 'square_glasses', name: 'Square Frames', thumbnail: '', glbUrl: '', category: 'glasses' },
  { id: 'aviator', name: 'Aviator', thumbnail: '', glbUrl: '', category: 'sunglasses', tint: '#332211' },
  { id: 'wayfarers', name: 'Wayfarers', thumbnail: '', glbUrl: '', category: 'sunglasses', tint: '#111111' },
];

export default function EyewearSelectorPanel() {
  const [currentId, setCurrentId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <h3 className="font-[Manrope] text-[10px] font-bold uppercase tracking-widest text-[#A89DB4]">
        Eyewear
      </h3>

      <div className="grid grid-cols-2 gap-2">
        {DEFAULT_EYEWEAR.map((item) => (
          <button
            key={item.id}
            onClick={() => setCurrentId(item.id === 'none' ? null : item.id)}
            className={`flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-colors ${
              currentId === item.id || (item.id === 'none' && currentId === null)
                ? 'border-violet-500 bg-violet-500/10'
                : 'border-slate-800 bg-slate-800/40 hover:bg-slate-800/80'
            }`}
          >
            <div className="w-full aspect-[1.5] rounded bg-slate-900/60 flex items-center justify-center">
              {item.thumbnail ? (
                <img src={item.thumbnail} alt={item.name} className="max-w-[80%] max-h-[80%] object-contain" />
              ) : (
                <span className="text-2xl opacity-30">
                  {item.id === 'none' ? '\u2205' : '\uD83D\uDC53'}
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

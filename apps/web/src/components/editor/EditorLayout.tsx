'use client';

import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

interface EditorLayoutProps {
  sidebar?: ReactNode;
  viewport?: ReactNode;
  properties?: ReactNode;
  avatarName?: string;
  avatarSubtitle?: string;
  avatarImageUrl?: string;
  onSave?: () => void;
}

export default function EditorLayout({
  sidebar,
  viewport,
  properties,
  avatarName = 'AVATAR_ID_082',
  avatarSubtitle = 'High-Poly Synthetic',
  avatarImageUrl,
  onSave,
}: EditorLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className="relative h-screen flex bg-[#060e20] text-[#dae2fc] font-sans overflow-hidden selection:bg-purple-500/30">
      {/* Top Navigation Bar */}
      <header className="fixed top-0 w-full z-50 flex justify-between items-center px-8 py-4 bg-transparent backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          className="text-xl font-black text-transparent bg-clip-text bg-gradient-to-br from-violet-300 to-violet-600 tracking-[0.2em] uppercase font-[Manrope]"
        >
          Morphaze
        </motion.div>

        <nav className="hidden md:flex gap-8">
          {['Visualizer', 'Marketplace', 'Gallery'].map((item, i) => (
            <a
              key={item}
              href="#"
              className={`font-[Manrope] uppercase tracking-widest text-xs transition-colors ${
                i === 1
                  ? 'text-violet-400 font-bold border-b-2 border-violet-500 pb-1'
                  : 'text-slate-400 font-medium hover:text-slate-200'
              }`}
            >
              {item}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-6">
          <div className="flex gap-4">
            <button className="text-[#cbc3d7] hover:text-[#d0bcff] transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </button>
            <button className="text-[#cbc3d7] hover:text-[#d0bcff] transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            </button>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={onSave}
            className="bg-gradient-to-br from-[#d0bcff] to-[#a078ff] text-[#3c0091] font-[Manrope] font-bold px-6 py-2 rounded-[0.25rem] transition-all"
          >
            Save Avatar
          </motion.button>
        </div>
      </header>

      <main className="relative h-screen flex w-full">
        {/* Left Sidebar */}
        <motion.aside
          initial={{ x: -280 }}
          animate={{ x: 0 }}
          className="fixed left-0 top-0 h-full flex flex-col pt-24 pb-8 px-6 z-40 bg-slate-900/80 backdrop-blur-2xl w-[280px]"
        >
          <div className="mb-8 px-3">
            <div className="flex items-center gap-4 mb-1">
              {avatarImageUrl && (
                <img src={avatarImageUrl} alt="Character Preview" className="w-12 h-12 rounded-full border border-[#d0bcff]/30 object-cover" />
              )}
              <div>
                <h2 className="font-[Manrope] text-[#dae2fc] text-sm font-black tracking-tight">{avatarName}</h2>
                <p className="text-[10px] text-[#cbc3d7] uppercase tracking-widest">{avatarSubtitle}</p>
              </div>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-[#494454] scrollbar-track-transparent">
            {sidebar}
          </div>
        </motion.aside>

        {/* Center Viewport */}
        <section className="flex-1 relative flex items-center justify-center bg-[#0b1325] overflow-hidden">
          <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ backgroundImage: 'linear-gradient(to right, rgba(203,195,215,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(203,195,215,0.05) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060e20] via-transparent to-transparent opacity-80 pointer-events-none" />
          {viewport}
        </section>

        {/* Right Properties Panel */}
        <motion.aside
          initial={{ x: 320 }}
          animate={{ x: 0 }}
          className="fixed right-0 top-0 h-full w-[320px] bg-[#131b2e]/80 backdrop-blur-2xl z-40 p-8 pt-28 flex flex-col gap-8 overflow-y-auto scrollbar-thin scrollbar-thumb-[#494454] scrollbar-track-transparent"
        >
          {properties}
        </motion.aside>
      </main>

      {/* Background Ambient Decoration */}
      <div className="fixed top-0 left-0 w-full h-full pointer-events-none -z-10">
        <div className="absolute top-1/4 -left-20 w-[600px] h-[600px] bg-[#8B5CF6]/5 blur-[120px] rounded-full" />
        <div className="absolute bottom-1/4 -right-20 w-[600px] h-[600px] bg-[#06B6D4]/5 blur-[120px] rounded-full" />
      </div>
    </div>
  );
}

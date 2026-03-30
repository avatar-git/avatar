'use client';

import { motion } from 'framer-motion';

interface ViewportBadge {
  id: string;
  label: string;
  value?: string;
  color?: 'primary' | 'secondary' | 'tertiary';
}

interface ViewportOverlayProps {
  badges?: ViewportBadge[];
  likenessScore?: number;
  showOrbitControls?: boolean;
  avatarImageUrl?: string;
}

const colorMap = {
  primary: { text: 'text-[#d0bcff]', bg: 'bg-[#8B5CF6]', glow: 'rgba(139,92,246,0.15)' },
  secondary: { text: 'text-[#4cd7f6]', bg: 'bg-[#06B6D4]', glow: 'rgba(6,182,212,0.15)' },
  tertiary: { text: 'text-[#ffb95f]', bg: 'bg-[#F59E0B]', glow: 'rgba(245,158,11,0.15)' },
};

export default function ViewportOverlay({
  badges = [],
  likenessScore,
  showOrbitControls = true,
  avatarImageUrl,
}: ViewportOverlayProps) {
  return (
    <div className="absolute inset-0 pointer-events-none z-10">
      {/* Top-Left Badge: Identity Match Score */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="absolute top-28 left-[320px] pointer-events-auto">
        <div className="backdrop-blur-[20px] bg-[#131b2e]/40 border border-[#494454]/20 px-4 py-2 rounded-[0.25rem]">
          <span className="text-[10px] font-[Manrope] uppercase tracking-widest text-[#d0bcff] font-bold">{likenessScore != null ? `${likenessScore}% Identity Match` : 'Avatar Ready'}</span>
        </div>
      </motion.div>


      {/* Custom Badges */}
      {badges.map((badge, i) => (
        <motion.div key={badge.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + i * 0.1 }} className="absolute pointer-events-auto" style={{ top: `${140 + i * 48}px`, left: '320px' }}>
          <div className="backdrop-blur-[20px] bg-[#131b2e]/40 border border-[#494454]/20 px-3 py-1.5 rounded-[0.25rem] flex items-center gap-2" style={{ boxShadow: `0 0 15px ${colorMap[badge.color || 'secondary'].glow}` }}>
            <div className={`w-1.5 h-1.5 rounded-full ${colorMap[badge.color || 'secondary'].bg}`} />
            <span className={`text-[9px] font-[Inter] uppercase tracking-widest ${colorMap[badge.color || 'secondary'].text}`}>{badge.label}{badge.value ? `: ${badge.value}` : ''}</span>
          </div>
        </motion.div>
      ))}

      {/* Bottom-Right: Orbit Controls */}
      {showOrbitControls && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="absolute bottom-8 right-[360px] flex items-center gap-3 text-[#cbc3d7]/60">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l3 3-3 3M19 9l3 3-3 3"/><circle cx="12" cy="12" r="3"/></svg>
          <span className="text-[10px] font-[Manrope] uppercase tracking-widest">Orbit Controls Active</span>
        </motion.div>
      )}

      {/* Avatar Image */}
      {avatarImageUrl && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <img src={avatarImageUrl} alt="Avatar Model" className="max-h-[85%] object-contain drop-shadow-[0_0_50px_rgba(139,92,246,0.15)]" />
        </div>
      )}
    </div>
  );
}

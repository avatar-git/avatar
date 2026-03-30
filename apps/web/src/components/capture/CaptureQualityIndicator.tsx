"use client";

import { motion } from "framer-motion";

interface Props {
  blurScore: number;    // 0-1, higher = sharper
  lightingScore: number; // 0-1, higher = better lit
  angleScore: number;    // 0-1, higher = better angle match
}

function ScoreBar({ label, value, icon }: { label: string; value: number; icon: string }) {
  const pct = Math.round(value * 100);
  const color = pct >= 70 ? "bg-green-500" : pct >= 40 ? "bg-yellow-500" : "bg-red-500";

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-4 text-center">{icon}</span>
      <span className="w-16 text-slate-400">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${color}`}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.3 }}
        />
      </div>
      <span className="w-8 text-end text-slate-500">{pct}%</span>
    </div>
  );
}

export default function CaptureQualityIndicator({ blurScore, lightingScore, angleScore }: Props) {
  return (
    <div className="glass-panel p-3 rounded-xl space-y-2 w-56">
      <ScoreBar label="Sharpness" value={blurScore} icon="📷" />
      <ScoreBar label="Lighting" value={lightingScore} icon="💡" />
      <ScoreBar label="Angle" value={angleScore} icon="🎯" />
    </div>
  );
}

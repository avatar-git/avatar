"use client";

import { motion } from "framer-motion";
import { useTranslation } from "@/lib/i18n";

interface Props {
  score: number; // 0.0 - 1.0
  tier: "quick" | "standard" | "ultra" | "server";
  loop: number;
  maxLoops: number;
}

const TIER_LABELS = {
  quick: "Quick",
  standard: "Standard",
  ultra: "Ultra",
  server: "Server",
};

export default function VerificationBadge({ score, tier, loop, maxLoops }: Props) {
  const t = useTranslation();
  const pct = Math.round(score * 100 * 10) / 10; // 1 decimal

  const color =
    pct >= 95 ? "text-green-400 border-green-500/50 bg-green-500/10"
    : pct >= 85 ? "text-cyan-400 border-cyan-500/50 bg-cyan-500/10"
    : pct >= 75 ? "text-yellow-400 border-yellow-500/50 bg-yellow-500/10"
    : "text-red-400 border-red-500/50 bg-red-500/10";

  const icon = pct >= 95 ? "✓" : pct >= 75 ? "⟳" : "⚠";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border ${color} backdrop-blur-sm`}
    >
      <span className="text-lg">{icon}</span>
      <div className="flex flex-col">
        <motion.span
          key={pct}
          initial={{ y: -5, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="text-sm font-semibold"
        >
          {pct}% {t("editor.likeness")}
        </motion.span>
        <span className="text-[10px] opacity-60">
          {TIER_LABELS[tier]} • Loop {loop}/{maxLoops}
        </span>
      </div>
    </motion.div>
  );
}

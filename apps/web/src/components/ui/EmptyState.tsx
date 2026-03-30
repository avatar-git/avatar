"use client";

/**
 * Empty State — Reusable placeholder for empty views.
 *
 * Displays a centered layout with icon, title, description,
 * and an optional action button inside a glass-panel container.
 * Responsive sizing with consistent Morphaze dark-theme styling.
 */

import type { ReactNode } from "react";
import { motion } from "framer-motion";

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Optional custom icon element rendered in the icon area */
  icon?: ReactNode;
}

export default function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="w-full max-w-md mx-auto"
    >
      <div className="flex flex-col items-center text-center px-8 py-12 rounded-2xl backdrop-blur-md bg-white/[0.03] border border-white/[0.06]">
        {/* Icon area */}
        <div className="mb-6 flex items-center justify-center w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/[0.06]">
          {icon ?? (
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="rgba(148,163,184,0.5)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          )}
        </div>

        {/* Title */}
        <h3 className="text-base font-semibold text-white mb-2">{title}</h3>

        {/* Description */}
        <p className="text-sm text-slate-400 leading-relaxed mb-6 max-w-xs">
          {description}
        </p>

        {/* Action button */}
        {actionLabel && onAction && (
          <button
            onClick={onAction}
            className="px-6 py-2.5 rounded-full text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/20 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:ring-offset-2 focus:ring-offset-[#0a0e1a]"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </motion.div>
  );
}

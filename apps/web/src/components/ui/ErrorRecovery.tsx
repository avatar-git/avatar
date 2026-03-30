"use client";

/**
 * Error Recovery — Intelligent error display with suggestions and recovery actions.
 *
 * Shows the error message, a list of actionable suggestions for the user,
 * and two recovery buttons: "Try Again" (primary) and "Go Back" (ghost).
 * Glass-panel styling consistent with the Morphaze dark theme.
 */

import { motion } from "framer-motion";

interface ErrorRecoveryProps {
  error: string;
  onRetry: () => void;
  onGoBack: () => void;
  suggestions?: string[];
}

const DEFAULT_SUGGESTIONS = [
  "Try a different photo",
  "Ensure good lighting",
  "Use a frontal face photo",
];

export default function ErrorRecovery({
  error,
  onRetry,
  onGoBack,
  suggestions = DEFAULT_SUGGESTIONS,
}: ErrorRecoveryProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="w-full max-w-md mx-auto"
    >
      <div className="flex flex-col items-center text-center px-8 py-10 rounded-2xl backdrop-blur-md bg-white/[0.03] border border-red-500/15">
        {/* Error icon */}
        <div className="mb-5 flex items-center justify-center w-14 h-14 rounded-full bg-red-500/10 border border-red-500/20">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#EF4444"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            role="img"
            aria-label="Error"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        {/* Error message */}
        <h3 className="text-base font-semibold text-white mb-1">
          Something went wrong
        </h3>
        <p className="text-sm text-red-400/80 mb-6">{error}</p>

        {/* Suggestions */}
        {suggestions.length > 0 && (
          <div className="w-full mb-6">
            <p className="text-[11px] uppercase tracking-wider text-slate-500 mb-3 font-medium">
              Suggestions
            </p>
            <ul className="space-y-2 text-left" role="list">
              {suggestions.map((suggestion, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.08 }}
                  className="flex items-start gap-2.5 text-sm text-slate-300"
                >
                  <span className="mt-1 flex-shrink-0 w-1.5 h-1.5 rounded-full bg-indigo-500/60" />
                  {suggestion}
                </motion.li>
              ))}
            </ul>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-3 w-full">
          <button
            onClick={onGoBack}
            className="flex-1 px-5 py-2.5 rounded-full text-sm font-medium text-slate-300 bg-white/5 border border-white/10 hover:bg-white/10 transition-all focus:outline-none focus:ring-2 focus:ring-white/10"
            aria-label="Go back to previous step"
          >
            Go Back
          </button>
          <button
            onClick={onRetry}
            className="flex-1 px-5 py-2.5 rounded-full text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/20 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:ring-offset-2 focus:ring-offset-[#0a0e1a]"
            aria-label="Try again"
          >
            Try Again
          </button>
        </div>
      </div>
    </motion.div>
  );
}

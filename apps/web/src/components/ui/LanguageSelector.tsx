"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useI18n, LOCALE_NAMES, type Locale } from "@/lib/i18n";

export default function LanguageSelector() {
  const { locale, setLocale } = useI18n();
  const [open, setOpen] = useState(false);

  const locales = Object.entries(LOCALE_NAMES) as [Locale, string][];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={Boolean(open)}
        aria-label="Select language"
        className="flex items-center gap-2 px-3 py-1.5 rounded-full text-sm
                   text-slate-300 hover:text-white bg-white/5 hover:bg-white/10
                   border border-white/10 transition-all duration-200"
      >
        <span className="text-base">🌐</span>
        <span>{LOCALE_NAMES[locale]}</span>
        <svg className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            role="listbox"
            aria-label="Language options"
            onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } }}
            className="absolute top-full mt-2 end-0 z-50 w-48 py-2
                       glass-panel rounded-xl shadow-xl"
          >
            {locales.map(([code, name]) => (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={Boolean(locale === code)}
                onClick={() => { setLocale(code); setOpen(false); }}
                className={`
                  w-full text-start px-4 py-2 text-sm transition-colors
                  ${locale === code
                    ? "text-indigo-400 bg-indigo-500/10"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                  }
                `}
              >
                {name}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click outside to close */}
      {open && (
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      )}
    </div>
  );
}

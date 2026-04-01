'use client';

import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
}

export default function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="w-full max-w-md mx-auto">
      <div className="flex flex-col items-center text-center px-8 py-12 rounded-[28px] bg-white shadow-[0_10px_40px_rgba(0,0,0,0.04)]">
        {/* Icon area */}
        <div className="mb-6 flex items-center justify-center w-16 h-16 rounded-2xl bg-[#F5F5F7] border border-black/[0.08]">
          {icon ?? (
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#6E6E73"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          )}
        </div>

        {/* Title */}
        <h3 className="text-base font-semibold text-[#1D1D1F] mb-2">{title}</h3>

        {/* Description */}
        <p className="text-sm text-[#6E6E73] leading-relaxed mb-6 max-w-xs">
          {description}
        </p>

        {/* Action button */}
        {action && (
          <button
            onClick={action.onClick}
            className="px-6 py-2.5 rounded-full text-sm font-medium text-white bg-[#1D1D1F] hover:bg-[#333336] shadow-lg shadow-black/10 transition-all focus:outline-none focus:ring-2 focus:ring-[#1D1D1F]/40 focus:ring-offset-2 focus:ring-offset-[#F5F5F7]"
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}

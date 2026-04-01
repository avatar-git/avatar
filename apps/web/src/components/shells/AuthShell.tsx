"use client";

import { type ReactNode } from "react";

interface AuthShellProps {
  children: ReactNode;
}

export default function AuthShell({ children }: AuthShellProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] relative overflow-hidden">
      {/* Subtle gradient background */}
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
      >
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-black/[0.02] blur-[120px]" />
        <div className="absolute bottom-1/4 left-1/3 w-[400px] h-[400px] rounded-full bg-black/[0.01] blur-[100px]" />
      </div>

      <div className="relative z-10 w-full max-w-md px-4">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <a href="/" className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#1D1D1F] flex items-center justify-center">
              <span className="text-white text-lg font-bold font-[family-name:var(--font-manrope)]">M</span>
            </div>
            <span className="text-[#1D1D1F] text-xl font-semibold font-[family-name:var(--font-manrope)]">
              Morphaze
            </span>
          </a>
        </div>

        {/* Card — white surface */}
        <div className="bg-white rounded-[28px] border border-black/[0.08] p-8 shadow-[0_10px_40px_rgba(0,0,0,0.04)]">
          {children}
        </div>
      </div>
    </div>
  );
}

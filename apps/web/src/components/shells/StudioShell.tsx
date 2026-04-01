"use client";

import { type ReactNode } from "react";

const SIDEBAR_ITEMS = [
  { id: "mesh", label: "Mesh", icon: "M4 6h16M4 10h16M4 14h16M4 18h16" },
  { id: "texture", label: "Texture", icon: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" },
  { id: "hair", label: "Hair", icon: "M12 2c-4 0-7 3-7 7 0 3 2 7 7 13 5-6 7-10 7-13 0-4-3-7-7-7z" },
  { id: "clothing", label: "Clothing", icon: "M20.38 3.46L16 2 12 5 8 2 3.62 3.46 2 7h4v15h12V7h4l-1.62-3.54z" },
  { id: "animation", label: "Animation", icon: "M5 3l14 9-14 9V3z" },
  { id: "expression", label: "Expression", icon: "M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" },
  { id: "camera", label: "Camera", icon: "M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2zM12 17a4 4 0 100-8 4 4 0 000 8z" },
  { id: "identity", label: "Identity", icon: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z" },
  { id: "export", label: "Export", icon: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" },
  { id: "history", label: "History", icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" },
  { id: "diagnostics", label: "Diagnostics", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6m8 0V9a2 2 0 012-2h2a2 2 0 012 2v10m4 0v-4a2 2 0 00-2-2h-2a2 2 0 00-2 2v4" },
] as const;

interface StudioShellProps {
  children: ReactNode;
  avatarName?: string;
  onUndo?: () => void;
  onRedo?: () => void;
  onExport?: () => void;
  activePanel?: string;
  onPanelChange?: (panel: string) => void;
}

export default function StudioShell({
  children,
  avatarName,
  onUndo,
  onRedo,
  onExport,
  activePanel,
  onPanelChange,
}: StudioShellProps) {
  return (
    <div className="h-screen flex flex-col bg-[#F5F5F7] overflow-hidden">
      {/* Top bar — glass surface */}
      <header className="h-12 shrink-0 flex items-center justify-between px-4 border-b border-black/[0.08] bg-white/85 backdrop-blur-[30px]">
        <div className="flex items-center gap-3">
          {/* Logo */}
          <a href="/" className="flex items-center gap-2 shrink-0">
            <div className="w-6 h-6 rounded-md bg-[#1D1D1F] flex items-center justify-center">
              <span className="text-white text-xs font-bold font-[family-name:var(--font-manrope)]">M</span>
            </div>
          </a>
          <div className="w-px h-5 bg-black/[0.08]" />
          <span className="text-xs text-[#6E6E73] font-medium">Avatar Studio</span>
          {avatarName && (
            <>
              <div className="w-px h-5 bg-black/[0.08]" />
              <span className="text-xs text-[#1D1D1F] font-medium truncate max-w-[180px]">{avatarName}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Undo/Redo */}
          <button
            type="button"
            onClick={onUndo}
            className="p-1.5 rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] transition-colors disabled:opacity-30"
            aria-label="Undo"
            disabled={!onUndo}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10h10a5 5 0 015 5v2M3 10l5-5M3 10l5 5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onRedo}
            className="p-1.5 rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04] transition-colors disabled:opacity-30"
            aria-label="Redo"
            disabled={!onRedo}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 10H11a5 5 0 00-5 5v2M21 10l-5-5M21 10l-5 5" />
            </svg>
          </button>

          <div className="w-px h-5 bg-black/[0.08] mx-1" />

          {/* Export CTA */}
          <button
            type="button"
            onClick={onExport}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#1D1D1F] hover:bg-[#333336] transition-colors"
          >
            Export
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Left sidebar rail — white bg */}
        <aside className="w-16 shrink-0 border-r border-black/[0.08] bg-white flex flex-col items-center py-2 gap-0.5 overflow-y-auto">
          {SIDEBAR_ITEMS.map((item) => {
            const isActive = activePanel === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onPanelChange?.(item.id)}
                className={`w-12 h-12 flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
                  isActive
                    ? "bg-[#1D1D1F] text-white"
                    : "text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.04]"
                }`}
                title={item.label}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={item.icon} />
                </svg>
                <span className="text-[9px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main content area */}
        <main className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 min-h-0">{children}</div>

          {/* Bottom tray */}
          <div className="h-10 shrink-0 border-t border-black/[0.08] bg-white flex items-center px-4">
            <span className="text-[10px] text-[#6E6E73]">Timeline / Status</span>
          </div>
        </main>
      </div>
    </div>
  );
}

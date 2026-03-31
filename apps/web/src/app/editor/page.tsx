"use client";

/**
 * /editor — Standalone Character Studio
 *
 * Provides direct access to the EditorLayout game studio without
 * requiring the capture → processing flow. Useful for:
 *  - Browsing customization options before creating an avatar
 *  - SDK demo / integration testing
 *  - Returning users who already exported a GLB
 *
 * If the user arrives with ?glb=<url> query param, the viewport
 * loads that GLB directly. Otherwise shows the neutral preview pane.
 */

import { Suspense, lazy, useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";

const EditorLayout = lazy(() => import("@/components/editor/EditorLayout"));
const AvatarViewportGLB = lazy(() => import("@/components/viewport/AvatarViewport"));

function ViewportPlaceholder({ onCapture }: { onCapture: () => void }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#0b1325] gap-6 select-none">
      {/* Ambient grid */}
      <div
        className="absolute inset-0 opacity-10 pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(203,195,215,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(203,195,215,0.08) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Silhouette icon */}
      <svg
        width="96"
        height="96"
        viewBox="0 0 96 96"
        fill="none"
        className="opacity-20"
      >
        <circle cx="48" cy="32" r="20" fill="#d0bcff" />
        <path
          d="M8 88c0-22.1 17.9-40 40-40s40 17.9 40 40"
          stroke="#d0bcff"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>

      <div className="text-center z-10">
        <p className="font-[Manrope] text-[#dae2fc] text-sm font-bold mb-1">
          No avatar loaded
        </p>
        <p className="text-[11px] text-[#6b6880] max-w-[200px] text-center leading-relaxed">
          Explore all customization panels. Create an avatar to see it here.
        </p>
      </div>

      <button
        onClick={onCapture}
        className="z-10 px-6 py-2.5 rounded-lg text-sm font-[Manrope] font-bold text-[#3c0091] bg-gradient-to-br from-[#d0bcff] to-[#a078ff] hover:brightness-110 transition-all shadow-lg shadow-violet-500/30"
      >
        Create Avatar from Photo
      </button>

      <p className="z-10 text-[10px] text-[#3d384d]">
        or drag & drop a GLB file to load it
      </p>
    </div>
  );
}

function EditorPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const glbUrl = searchParams.get("glb");
  const [droppedGlb, setDroppedGlb] = useState<string | null>(null);

  const activeGlb = droppedGlb ?? glbUrl;

  const handleExport = useCallback(
    async (config: { format: string; quality: string; platform: string }) => {
      if (!activeGlb) {
        alert("No avatar loaded. Create an avatar first at the home page.");
        return;
      }
      // Re-fetch the GLB and trigger a download
      const response = await fetch(activeGlb);
      const blob = await response.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `morphaze-avatar.${config.format === "vrm" ? "vrm" : "glb"}`;
      a.click();
      URL.revokeObjectURL(a.href);
    },
    [activeGlb],
  );

  // Handle GLB drag-and-drop anywhere on the page
  useEffect(() => {
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file && file.name.endsWith(".glb")) {
        const url = URL.createObjectURL(file);
        setDroppedGlb(url);
      }
    };
    const onDragOver = (e: DragEvent) => e.preventDefault();
    window.addEventListener("drop", onDrop);
    window.addEventListener("dragover", onDragOver);
    return () => {
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("dragover", onDragOver);
    };
  }, []);

  const viewport = activeGlb ? (
    <Suspense
      fallback={
        <div className="w-full h-full flex items-center justify-center bg-[#0b1325]">
          <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AvatarViewportGLB glbUrl={activeGlb} />
    </Suspense>
  ) : (
    <ViewportPlaceholder onCapture={() => router.push("/")} />
  );

  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#060e20]" />}>
      <EditorLayout
        avatarName={activeGlb ? "Loaded Avatar" : "Demo Studio"}
        avatarSubtitle={activeGlb ? "GLB • Custom" : "Explore Mode"}
        onSave={() => {
          if (!activeGlb) {
            alert("Create an avatar first at the home page, then export GLB.");
          }
        }}
        onExport={handleExport}
        viewport={viewport}
      />
    </Suspense>
  );
}

export default function EditorPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#060e20]" />}>
      <EditorPageInner />
    </Suspense>
  );
}

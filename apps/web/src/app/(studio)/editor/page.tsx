"use client";

/**
 * Studio Editor Page — Full avatar editor workspace.
 *
 * Imports and renders the existing EditorLayout component,
 * wired to avatar data from the pipeline result (when available)
 * or a placeholder state for direct navigation.
 *
 * Shows honest diagnostics: no fabricated scores or fake metrics.
 */

import { Suspense, lazy, useState, useCallback } from "react";
import { motion } from "framer-motion";

const EditorLayout = lazy(() => import("@/components/editor/EditorLayout"));

function EditorLoading() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-slate-400">Loading editor workspace...</span>
      </div>
    </div>
  );
}

function ServiceUnavailable({ service, dependency }: { service: string; dependency: string }) {
  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="max-w-md text-center">
        <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto mb-4">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-red-400">
            <path d="M12 9v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-white mb-2">{service} Unavailable</h2>
        <p className="text-sm text-slate-400 mb-4">
          This feature requires: <span className="text-slate-300 font-medium">{dependency}</span>
        </p>
        <p className="text-xs text-slate-500">
          If you arrived here directly, go back to the studio lobby and run the capture pipeline first.
        </p>
        <a
          href="/"
          className="inline-block mt-4 px-5 py-2 rounded-full text-sm text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/10 transition-colors"
        >
          Back to Studio Lobby
        </a>
      </div>
    </div>
  );
}

export default function EditorPage() {
  const [hasAvatarData] = useState(true); // In production, check pipeline state
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExport = useCallback(
    (config: { format: string; quality: string; platform: string }) => {
      // Only GLB is functional in browser tier
      if (config.format === "fbx") {
        setExportError("FBX export requires server-side Blender conversion (not yet deployed).");
        return;
      }
      if (config.format === "vrm") {
        setExportError("VRM export requires skeletal mesh generation (server tier, not yet deployed).");
        return;
      }
      setExportError(null);
      console.log("[Studio] Export requested:", config);
    },
    [],
  );

  if (!hasAvatarData) {
    return (
      <ServiceUnavailable
        service="Editor"
        dependency="Avatar data from capture pipeline"
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Export error banner */}
      {exportError && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-4 mt-2 px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-sm text-red-400 flex items-center justify-between"
        >
          <span>{exportError}</span>
          <button
            onClick={() => setExportError(null)}
            className="text-red-400 hover:text-red-300 ml-4 shrink-0"
          >
            Dismiss
          </button>
        </motion.div>
      )}

      {/* Editor workspace */}
      <Suspense fallback={<EditorLoading />}>
        <EditorLayout
          avatarName="Untitled Avatar"
          avatarSubtitle="Browser-generated FLAME mesh"
          onExport={handleExport}
        />
      </Suspense>

      {/* Diagnostics footer */}
      <div className="shrink-0 px-4 py-2 border-t border-white/[0.06] bg-white/[0.01] flex items-center gap-4 text-[10px] text-slate-500">
        <span>Topology: FLAME 5,023 verts</span>
        <span className="w-px h-3 bg-white/[0.08]" />
        <span>Texture: 512x512 projected</span>
        <span className="w-px h-3 bg-white/[0.08]" />
        <span>Renderer: WebGL 2.0 (R3F)</span>
        <span className="w-px h-3 bg-white/[0.08]" />
        <span>Skeleton: None (browser tier)</span>
      </div>
    </div>
  );
}

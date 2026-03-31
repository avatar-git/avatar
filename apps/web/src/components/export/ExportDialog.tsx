'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface ExportFormat {
  id: string;
  label: string;
  description: string;
  size: string;
  recommended?: boolean;
  /** Whether this format is currently functional (false = coming soon / blocked) */
  available?: boolean;
}

interface QualityLevel {
  id: string;
  label: string;
}

interface TargetPlatform {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface ExportToggle {
  id: string;
  label: string;
  enabled: boolean;
}

interface ExportDialogProps {
  isOpen?: boolean;
  onClose?: () => void;
  onExport?: (config: { format: string; quality: string; platform: string }) => void;
  avatarImageUrl?: string;
  fileSize?: string;
  blendshapes?: number;
  joints?: number;
  polygons?: string;
  formats?: ExportFormat[];
  qualities?: QualityLevel[];
  platforms?: TargetPlatform[];
  toggles?: ExportToggle[];
}

const defaultFormats: ExportFormat[] = [
  { id: 'glb', label: 'GLB', description: 'Standard Web3D', size: 'Calculated on export', recommended: true, available: true },
  { id: 'vrm', label: 'VRM', description: 'VRM 1.0 (VTuber / VSeeFace)', size: 'Calculated on export', available: true },
  { id: 'fbx', label: 'FBX', description: 'Requires server-side Blender', size: '—', available: false },
];

const defaultQualities: QualityLevel[] = [
  { id: 'low', label: 'Low' },
  { id: 'standard', label: 'Standard' },
  { id: 'ultra', label: 'Ultra 4K' },
  { id: 'max', label: 'Max 8K' },
];

const defaultPlatforms: TargetPlatform[] = [
  { id: 'unity', label: 'Unity', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg> },
  { id: 'unreal', label: 'Unreal', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg> },
  { id: 'blender', label: 'Blender', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2l2 7h7l-5.5 4 2 7L12 16l-5.5 4 2-7L3 9h7z"/></svg> },
  { id: 'threejs', label: 'Three.js', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg> },
  { id: 'vseeface', label: 'VSeeFace', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg> },
  { id: 'generic', label: 'Generic', icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> },
];

const defaultToggles: ExportToggle[] = [
  { id: 'blendshapes', label: '52 ARKit Weights (metadata)', enabled: true },
  { id: 'idle-anim', label: 'Idle Animation', enabled: true },
  // Draco mesh compression (KHR_draco_mesh_compression) requires server-side
  // encoding via gltf-pipeline or glTF-Transform.  Three.js only ships a
  // DRACOLoader (decoder), not an encoder.  The server pipeline in
  // packages/server/src/api/deep-stack.ts already supports draco_level.
  { id: 'draco', label: 'Draco Compression (requires server-side processing)', enabled: false },
];

export default function ExportDialog({
  isOpen = true,
  onClose,
  onExport,
  avatarImageUrl,
  fileSize = 'Calculated on export',
  blendshapes = 52,
  joints = 0,
  polygons = '~10K',
  formats = defaultFormats,
  qualities = defaultQualities,
  platforms = defaultPlatforms,
  toggles: initialToggles = defaultToggles,
}: ExportDialogProps) {
  const [selectedFormat, setSelectedFormat] = useState('glb');
  const [selectedQuality, setSelectedQuality] = useState('ultra');
  const [selectedPlatform, setSelectedPlatform] = useState('threejs');
  const [toggles, setToggles] = useState(initialToggles);

  const toggleItem = (id: string) => {
    setToggles((prev) => prev.map((t) => t.id === id ? { ...t, enabled: !t.enabled } : t));
  };

  const selectedFormatData = formats.find((f) => f.id === selectedFormat);

  // Close dialog on Escape key
  const handleEscapeKey = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose?.();
    }
  }, [onClose]);

  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  // Capture the element that had focus when the dialog opens, so we can
  // return focus to it when the dialog closes.
  useEffect(() => {
    if (isOpen) {
      triggerRef.current = document.activeElement as HTMLElement | null;
    } else if (triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscapeKey);
      return () => document.removeEventListener('keydown', handleEscapeKey);
    }
  }, [isOpen, handleEscapeKey]);

  // Focus trap: focus first focusable element on open, trap Tab within dialog
  useEffect(() => {
    if (!isOpen || !dialogRef.current) return;

    const focusableSelector = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
    const getFocusableElements = () =>
      Array.from(dialogRef.current!.querySelectorAll<HTMLElement>(focusableSelector)).filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
      );

    // Focus first focusable element on mount
    const timer = requestAnimationFrame(() => {
      const elements = getFocusableElements();
      if (elements.length > 0) {
        elements[0].focus();
      }
    });

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const elements = getFocusableElements();
      if (elements.length === 0) return;

      const first = elements[0];
      const last = elements[elements.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleTab);
    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener('keydown', handleTab);
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div ref={dialogRef} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-labelledby="export-dialog-title" className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-[#060e20]/80 backdrop-blur-sm" onClick={onClose} />

          {/* Ambient glow */}
          <div className="absolute -top-[10%] -left-[10%] w-[50%] h-[50%] bg-[#8B5CF6]/10 blur-[120px] rounded-full pointer-events-none" />
          <div className="absolute -bottom-[10%] -right-[10%] w-[50%] h-[50%] bg-[#F59E0B]/5 blur-[120px] rounded-full pointer-events-none" />

          {/* Dialog */}
          <motion.div
            initial={{ scale: 0.95, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 20 }}
            className="relative z-10 bg-[#060e20]/40 backdrop-blur-[40px] w-full max-w-5xl rounded-[0.5rem] border border-[#494454]/20 shadow-2xl overflow-hidden flex flex-col md:flex-row min-h-[700px]"
          >
            {/* Left: Avatar Preview */}
            <div className="flex-1 bg-gradient-to-br from-[#222a3d]/40 to-transparent relative flex flex-col p-8 border-r border-[#494454]/10">
              <div className="mb-auto">
                <h1 id="export-dialog-title" className="text-2xl font-extrabold tracking-tight font-[Manrope] text-[#dae2fc] mb-1">Export Your Avatar</h1>
                <div className="h-1 w-24 bg-gradient-to-r from-[#8B5CF6] to-transparent rounded-full" />
              </div>

              <div className="relative flex-1 flex items-center justify-center">
                {avatarImageUrl ? (
                  <img src={avatarImageUrl} alt="Avatar" className="relative z-10 h-[450px] object-contain drop-shadow-[0_0_40px_rgba(208,188,255,0.2)]" />
                ) : (
                  <div className="w-48 h-72 bg-[#171f32] rounded-[0.25rem] flex items-center justify-center">
                    <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="#494454" strokeWidth="1"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  </div>
                )}

                {/* Technical Overlay */}
                <div className="absolute bottom-4 left-4 font-[Inter] text-[10px] tracking-[0.1em] text-[#A89DB4] flex flex-col gap-1">
                  <div className="flex items-center gap-2 bg-[#2d3448]/50 px-2 py-1 rounded-[0.125rem]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] animate-pulse" />
                    <span>LOD_0 ACTIVE</span>
                  </div>
                  <div className="flex items-center gap-2 bg-[#2d3448]/50 px-2 py-1 rounded-[0.125rem]">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z"/></svg>
                    <span>{polygons} POLYGONS</span>
                  </div>
                </div>
              </div>

              {/* Stats */}
              <div className="mt-8 grid grid-cols-3 gap-4">
                {[
                  { label: 'File Size', value: fileSize, color: '' },
                  { label: 'ARKit Weights', value: String(blendshapes), color: 'text-[#d0bcff]' },
                  { label: 'Skeleton', value: joints > 0 ? `${joints} joints` : 'None', color: 'text-[#A89DB4]' },
                ].map((stat) => (
                  <div key={stat.label} className="text-center">
                    <p className="font-[Inter] text-[10px] uppercase text-[#A89DB4] tracking-widest mb-1">{stat.label}</p>
                    <p className={`font-[Manrope] font-bold text-lg ${stat.color}`}>{stat.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Controls */}
            <div className="w-full md:w-[420px] p-8 flex flex-col gap-8 bg-[#131b2e]/20 overflow-y-auto">
              {/* Format Selection */}
              <section>
                <h3 className="font-[Manrope] text-xs font-bold uppercase tracking-widest text-[#A89DB4] mb-4">Format Selection</h3>
                <div className="flex flex-col gap-3">
                  {formats.map((fmt) => {
                    const isActive = selectedFormat === fmt.id;
                    const isUnavailable = fmt.available === false;
                    return (
                      <motion.button
                        key={fmt.id}
                        whileTap={isUnavailable ? undefined : { scale: 0.98 }}
                        onClick={() => !isUnavailable && setSelectedFormat(fmt.id)}
                        className={`p-4 rounded-[0.25rem] flex items-center justify-between transition-all ${
                          isUnavailable
                            ? 'border border-[#A89DB4]/10 opacity-50 cursor-not-allowed'
                            : isActive
                              ? 'border border-[#F59E0B]/50 bg-[#2d3448]/30 shadow-[0_0_15px_rgba(249,189,34,0.1)] cursor-pointer'
                              : 'border border-[#A89DB4]/20 hover:bg-[#222a3d]/50 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-[#F59E0B] shadow-[0_0_8px_rgba(249,189,34,0.6)]' : 'bg-[#A89DB4]/40'}`} />
                          <div className="text-left">
                            <p className="font-[Manrope] font-bold text-sm">
                              {fmt.label}
                              {fmt.recommended && <span className="text-[10px] font-normal text-[#F59E0B] ml-2 font-[Inter]">RECOMMENDED</span>}
                            </p>
                            <p className="text-[11px] text-[#A89DB4] font-[Inter]">{fmt.description}</p>
                          </div>
                        </div>
                        {isActive ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="#F59E0B"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>
                        ) : (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#A89DB4" strokeWidth="2"><circle cx="12" cy="12" r="10"/></svg>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </section>

              {/* Quality Level */}
              <section>
                <h3 className="font-[Manrope] text-xs font-bold uppercase tracking-widest text-[#A89DB4] mb-4">Quality Level</h3>
                <div className="flex flex-wrap gap-2">
                  {qualities.map((q) => {
                    const isActive = selectedQuality === q.id;
                    return (
                      <button
                        key={q.id}
                        onClick={() => setSelectedQuality(q.id)}
                        className={`px-3 py-1.5 rounded-full font-[Inter] text-[10px] uppercase transition-all ${
                          isActive
                            ? 'bg-[#F59E0B]/10 text-[#F59E0B] border border-[#F59E0B]/50 shadow-[0_0_10px_rgba(249,189,34,0.2)] font-bold'
                            : 'border border-[#A89DB4]/20 text-[#A89DB4] hover:bg-[#222a3d]'
                        }`}
                      >
                        {q.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Toggles */}
              <section>
                <h3 className="font-[Manrope] text-xs font-bold uppercase tracking-widest text-[#A89DB4] mb-4">Inclusion Toggles</h3>
                <div className="space-y-3">
                  {toggles.map((toggle) => {
                    const isComingSoon = toggle.id === 'draco';
                    return (
                      <div key={toggle.id} className={`flex items-center justify-between group ${isComingSoon ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
                        <span id={`toggle-label-${toggle.id}`} className={`font-[Inter] text-xs ${toggle.enabled ? 'text-[#cbc3d7]' : 'text-[#A89DB4] italic'}`}>{toggle.label}</span>
                        <motion.div
                          role="switch"
                          tabIndex={isComingSoon ? -1 : 0}
                          aria-checked={toggle.enabled}
                          aria-labelledby={`toggle-label-${toggle.id}`}
                          aria-disabled={isComingSoon || undefined}
                          whileTap={isComingSoon ? undefined : { scale: 0.9 }}
                          onClick={() => !isComingSoon && toggleItem(toggle.id)}
                          onKeyDown={(e: React.KeyboardEvent) => { if (!isComingSoon && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleItem(toggle.id); } }}
                          className={`w-10 h-5 rounded-full relative transition-colors border ${toggle.enabled ? 'bg-[#8B5CF6]/20 border-[#8B5CF6]/30' : 'bg-[#222a3d] border-[#494454]/30'}`}
                        >
                          <motion.div
                            animate={{ x: toggle.enabled ? 20 : 2 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                            className={`absolute top-1 w-3 h-3 rounded-full ${toggle.enabled ? 'bg-[#8B5CF6] shadow-[0_0_8px_rgba(208,188,255,0.8)]' : 'bg-[#A89DB4]/40'}`}
                          />
                        </motion.div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Target Platform */}
              <section>
                <h3 className="font-[Manrope] text-xs font-bold uppercase tracking-widest text-[#A89DB4] mb-4">Target Platform</h3>
                <div className="grid grid-cols-3 gap-2">
                  {platforms.map((p) => {
                    const isActive = selectedPlatform === p.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => setSelectedPlatform(p.id)}
                        className={`p-2 rounded-[0.25rem] flex flex-col items-center gap-1 transition-all ${
                          isActive
                            ? 'bg-[#8B5CF6]/10 border border-[#8B5CF6]/40 text-[#d0bcff]'
                            : 'border border-[#A89DB4]/20 hover:bg-[#222a3d] text-[#cbc3d7]'
                        }`}
                      >
                        {p.icon}
                        <span className="font-[Inter] text-[9px] uppercase">{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          </motion.div>

          {/* Footer */}
          <motion.footer
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="fixed bottom-0 left-0 w-full z-50 bg-slate-950/60 backdrop-blur-2xl flex justify-between items-center px-8 h-20 border-t border-[#494454]/10 shadow-[0_-10px_30px_rgba(0,0,0,0.5)]"
          >
            <div className="flex items-center gap-4">
              <button className="px-6 py-2.5 border border-[#494454]/40 text-[#dae2fc] font-[Manrope] font-bold text-sm rounded-[0.125rem] hover:bg-[#222a3d] transition-all flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                Copy URL
              </button>
              <div className="hidden lg:flex items-center gap-3 ml-4">
                {['GLB Export', 'Three.js Ready', 'Browser-Native'].map((badge) => (
                  <span key={badge} className="font-[Inter] text-[10px] text-slate-500 uppercase flex items-center gap-1">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="#8B5CF6"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>
                    {badge}
                  </span>
                ))}
              </div>
            </div>
            <motion.button
              whileHover={{ boxShadow: '0 0 30px rgba(208,188,255,0.6)' }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onExport?.({ format: selectedFormat, quality: selectedQuality, platform: selectedPlatform })}
              className="px-8 py-3 bg-gradient-to-r from-[#d0bcff] to-[#a078ff] text-[#340080] font-[Manrope] font-extrabold text-sm rounded-[0.125rem] shadow-[0_0_20px_rgba(208,188,255,0.4)] flex items-center gap-3"
            >
              Download {selectedFormatData?.label || 'GLB'}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </motion.button>
          </motion.footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

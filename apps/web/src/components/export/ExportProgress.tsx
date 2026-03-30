'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

type ExportState = 'idle' | 'preparing' | 'exporting' | 'optimizing' | 'complete' | 'error';

interface ExportProgressProps {
  state?: ExportState;
  progress?: number;
  fileName?: string;
  fileSize?: string;
  format?: string;
  downloadUrl?: string;
  onDownload?: () => void;
  onClose?: () => void;
  errorMessage?: string;
}

const stageLabels: Record<ExportState, string> = {
  idle: 'Ready to Export',
  preparing: 'Preparing Assets...',
  exporting: 'Exporting Model...',
  optimizing: 'Optimizing Geometry...',
  complete: 'Export Complete',
  error: 'Export Failed',
};

const stageColors: Record<ExportState, { primary: string; glow: string }> = {
  idle: { primary: '#8B5CF6', glow: 'rgba(139,92,246,0.3)' },
  preparing: { primary: '#06B6D4', glow: 'rgba(6,182,212,0.3)' },
  exporting: { primary: '#8B5CF6', glow: 'rgba(139,92,246,0.3)' },
  optimizing: { primary: '#F59E0B', glow: 'rgba(245,158,11,0.3)' },
  complete: { primary: '#10B981', glow: 'rgba(16,185,129,0.3)' },
  error: { primary: '#EF4444', glow: 'rgba(239,68,68,0.3)' },
};

export default function ExportProgress({
  state: controlledState,
  progress: controlledProgress,
  fileName = 'Avatar_082_Ultra.glb',
  fileSize = 'Calculating...',
  format = 'GLB',
  downloadUrl,
  onDownload,
  onClose,
  errorMessage,
}: ExportProgressProps) {
  const [internalState, setInternalState] = useState<ExportState>(controlledState ?? 'exporting');
  const [internalProgress, setInternalProgress] = useState(controlledProgress ?? 0);
  const state = controlledState ?? internalState;
  const progress = controlledProgress ?? internalProgress;

  // Demo: auto-increment progress if not controlled
  useEffect(() => {
    if (controlledProgress !== undefined || state === 'complete' || state === 'error' || state === 'idle') return;
    const interval = setInterval(() => {
      setInternalProgress((p) => {
        if (p >= 100) {
          setInternalState('complete');
          return 100;
        }
        if (p >= 75) setInternalState('optimizing');
        else if (p >= 25) setInternalState('exporting');
        else setInternalState('preparing');
        return p + 1;
      });
    }, 80);
    return () => clearInterval(interval);
  }, [controlledProgress, state]);

  const colors = stageColors[state];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-[#060e20]/90 backdrop-blur-[40px] border border-[#494454]/20 rounded-[0.5rem] p-8 w-[480px] shadow-2xl"
    >
      {/* Header */}
      <div className="flex justify-between items-start mb-8">
        <div aria-live="polite" role="status">
          <h2 className="font-[Manrope] text-lg font-extrabold tracking-tight text-[#dae2fc]">
            {stageLabels[state]}
          </h2>
          <p className="text-[10px] font-[Inter] uppercase tracking-widest text-[#958ea0] mt-1">
            {format} Format &middot; {fileSize}
          </p>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-[#494454] hover:text-[#cbc3d7] transition-colors mt-1">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        )}
      </div>

      {/* Progress Ring */}
      <div className="flex justify-center mb-8">
        <div className="relative w-32 h-32">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
            {/* Background circle */}
            <circle cx="60" cy="60" r="52" fill="none" stroke="#2d3448" strokeWidth="6" />
            {/* Progress circle */}
            <motion.circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke={colors.primary}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 52}`}
              animate={{ strokeDashoffset: 2 * Math.PI * 52 * (1 - progress / 100) }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              style={{ filter: `drop-shadow(0 0 8px ${colors.glow})` }}
            />
          </svg>
          {/* Center Text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <AnimatePresence mode="wait">
              {state === 'complete' ? (
                <motion.div key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-[#10B981]">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20,6 9,17 4,12"/></svg>
                </motion.div>
              ) : state === 'error' ? (
                <motion.div key="error" initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-[#EF4444]">
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                </motion.div>
              ) : (
                <motion.span key="pct" className="font-[Manrope] text-2xl font-extrabold" style={{ color: colors.primary }}>
                  {Math.round(progress)}%
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-6">
        <div className="h-1 w-full bg-[#2d3448] rounded-full overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{ backgroundColor: colors.primary, boxShadow: `0 0 12px ${colors.glow}` }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </div>
        <div className="flex justify-between mt-2">
          {['Preparing', 'Exporting', 'Optimizing', 'Done'].map((step, i) => {
            const stepProgress = i * 33;
            const isReached = progress >= stepProgress;
            return (
              <span key={step} className={`text-[8px] font-[Inter] uppercase tracking-widest ${isReached ? 'text-[#cbc3d7]' : 'text-[#494454]'}`}>{step}</span>
            );
          })}
        </div>
      </div>

      {/* File Info */}
      <div className="bg-[#131b2e]/50 border border-[#494454]/10 rounded-[0.25rem] p-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#222a3d] rounded-[0.25rem] flex items-center justify-center" style={{ color: colors.primary }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
          </div>
          <div>
            <p className="font-[Manrope] text-sm font-bold text-[#dae2fc]">{fileName}</p>
            <p className="text-[10px] font-[Inter] text-[#958ea0] uppercase tracking-widest">{fileSize} &middot; {format}</p>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {state === 'error' && errorMessage && (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/20 rounded-[0.25rem] p-3 mb-6">
          <p className="text-xs font-[Inter] text-[#EF4444]">{errorMessage}</p>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-3">
        {state === 'complete' ? (
          <>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onDownload}
              className="flex-1 py-3 bg-gradient-to-r from-[#10B981] to-[#059669] text-white font-[Manrope] font-bold text-sm uppercase tracking-widest rounded-[0.125rem] shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center justify-center gap-2"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7,10 12,15 17,10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Download Now
            </motion.button>
            <button onClick={onClose} className="px-6 py-3 border border-[#494454]/30 text-[#cbc3d7] font-[Manrope] font-bold text-sm rounded-[0.125rem] hover:bg-[#222a3d] transition-all">
              Close
            </button>
          </>
        ) : state === 'error' ? (
          <button
            onClick={() => { setInternalState('preparing'); setInternalProgress(0); }}
            className="flex-1 py-3 border border-[#EF4444]/30 text-[#EF4444] font-[Manrope] font-bold text-sm uppercase tracking-widest rounded-[0.125rem] hover:bg-[#EF4444]/10 transition-all"
          >
            Retry Export
          </button>
        ) : (
          <button
            onClick={onClose}
            className="flex-1 py-3 border border-[#494454]/30 text-[#cbc3d7] font-[Manrope] font-bold text-xs uppercase tracking-widest rounded-[0.125rem] hover:bg-[#222a3d] transition-all"
          >
            Cancel
          </button>
        )}
      </div>
    </motion.div>
  );
}

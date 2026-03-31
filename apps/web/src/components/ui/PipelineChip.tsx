'use client';

interface PipelineChipProps {
  stage: string;
  status: 'pending' | 'running' | 'complete' | 'failed';
  durationMs?: number;
}

function StatusIcon({ status }: { status: PipelineChipProps['status'] }) {
  switch (status) {
    case 'running':
      return (
        <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-500" />
        </span>
      );
    case 'complete':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case 'failed':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      );
    case 'pending':
    default:
      return (
        <span className="inline-flex h-2.5 w-2.5 rounded-full bg-slate-600 border border-slate-500" aria-hidden="true" />
      );
  }
}

const chipBorder = {
  pending: 'border-slate-700',
  running: 'border-indigo-500/40',
  complete: 'border-green-500/30',
  failed: 'border-red-500/30',
} as const;

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function PipelineChip({ stage, status, durationMs }: PipelineChipProps) {
  return (
    <span
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border bg-white/[0.03] backdrop-blur-sm text-sm ${chipBorder[status]}`}
      role="status"
      aria-label={`${stage}: ${status}${durationMs != null ? `, ${formatDuration(durationMs)}` : ''}`}
    >
      <StatusIcon status={status} />
      <span className="text-white font-medium">{stage}</span>
      {durationMs != null && (
        <span className="text-slate-500 text-xs">{formatDuration(durationMs)}</span>
      )}
    </span>
  );
}

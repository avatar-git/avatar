'use client';

interface MetricTileProps {
  title: string;
  value: string;
  subtitle?: string;
  status?: 'healthy' | 'warning' | 'critical';
}

const borderColorMap = {
  healthy: 'border-l-green-500',
  warning: 'border-l-amber-500',
  critical: 'border-l-red-500',
} as const;

export default function MetricTile({ title, value, subtitle, status }: MetricTileProps) {
  const borderClass = status ? `border-l-2 ${borderColorMap[status]}` : '';

  return (
    <div
      className={`bg-white/[0.03] backdrop-blur-sm border border-white/[0.08] rounded-xl px-4 py-3 ${borderClass}`}
    >
      <p className="text-sm text-slate-400 mb-0.5">{title}</p>
      <p className="text-lg font-bold text-white">{value}</p>
      {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
    </div>
  );
}

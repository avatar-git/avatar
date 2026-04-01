'use client';

interface MetricTileProps {
  title: string;
  value: string;
  subtitle?: string;
  status?: 'healthy' | 'warning' | 'critical';
  variant?: 'white' | 'charcoal' | 'diamond';
}

const borderColorMap = {
  healthy: 'border-l-green-500',
  warning: 'border-l-amber-500',
  critical: 'border-l-red-500',
} as const;

const variantStyles = {
  white: 'bg-white rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]',
  charcoal: 'bg-[#1D1D1F] rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]',
  diamond: 'bg-white/85 backdrop-blur-[30px] border border-black/[0.08] rounded-[28px]',
} as const;

export default function MetricTile({ title, value, subtitle, status, variant = 'white' }: MetricTileProps) {
  const borderClass = status ? `border-l-2 ${borderColorMap[status]}` : '';
  const isCharcoal = variant === 'charcoal';

  return (
    <div
      className={`${variantStyles[variant]} px-4 py-3 ${borderClass}`}
    >
      <p className={`text-sm mb-0.5 ${isCharcoal ? 'text-white/60' : 'text-[#6E6E73]'}`}>{title}</p>
      <p className={`text-lg font-bold ${isCharcoal ? 'text-white' : 'text-[#1D1D1F]'}`}>{value}</p>
      {subtitle && <p className={`text-xs mt-0.5 ${isCharcoal ? 'text-white/40' : 'text-[#6E6E73]'}`}>{subtitle}</p>}
    </div>
  );
}

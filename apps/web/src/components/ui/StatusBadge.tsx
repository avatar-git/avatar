'use client';

interface StatusBadgeProps {
  status: 'active' | 'inactive' | 'pending' | 'error' | 'unavailable';
  label?: string;
  size?: 'sm' | 'md';
}

const dotStyles = {
  active: 'bg-green-500',
  pending: 'bg-amber-500',
  error: 'bg-red-500',
  inactive: 'bg-slate-500',
  unavailable: 'bg-slate-600 border border-dashed border-slate-400',
} as const;

const textStyles = {
  active: 'text-green-400',
  pending: 'text-amber-400',
  error: 'text-red-400',
  inactive: 'text-slate-400',
  unavailable: 'text-slate-500',
} as const;

export default function StatusBadge({ status, label, size = 'md' }: StatusBadgeProps) {
  const dotSize = size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2';
  const textSize = size === 'sm' ? 'text-xs' : 'text-sm';

  return (
    <span className="inline-flex items-center gap-2" role="status">
      <span
        className={`${dotSize} rounded-full flex-shrink-0 ${dotStyles[status]}`}
        aria-hidden="true"
      />
      {label && (
        <span className={`${textSize} font-medium ${textStyles[status]}`}>
          {label}
        </span>
      )}
      {!label && <span className="sr-only">{status}</span>}
    </span>
  );
}

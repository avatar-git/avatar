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
  inactive: 'bg-[#6E6E73]',
  unavailable: 'bg-[#6E6E73] border border-dashed border-[#6E6E73]',
} as const;

const textStyles = {
  active: 'text-green-600',
  pending: 'text-amber-600',
  error: 'text-red-600',
  inactive: 'text-[#6E6E73]',
  unavailable: 'text-[#6E6E73]',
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

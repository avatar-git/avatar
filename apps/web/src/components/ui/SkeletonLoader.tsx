'use client';

interface SkeletonLoaderProps {
  variant: 'card' | 'table-row' | 'metric' | 'text-block';
  count?: number;
}

function SkeletonBar({ className = '' }: { className?: string }) {
  return (
    <div
      className={`skeleton ${className}`}
      aria-hidden="true"
    />
  );
}

function CardSkeleton() {
  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl p-6 space-y-4">
      <SkeletonBar className="h-4 w-1/3" />
      <SkeletonBar className="h-8 w-2/3" />
      <SkeletonBar className="h-3 w-full" />
      <SkeletonBar className="h-3 w-4/5" />
    </div>
  );
}

function TableRowSkeleton() {
  return (
    <div className="flex items-center gap-4 py-3 px-4">
      <SkeletonBar className="h-4 w-4 rounded-full" />
      <SkeletonBar className="h-4 flex-1" />
      <SkeletonBar className="h-4 w-20" />
      <SkeletonBar className="h-4 w-16" />
    </div>
  );
}

function MetricSkeleton() {
  return (
    <div className="bg-white/[0.03] border border-white/[0.08] rounded-xl px-4 py-3 space-y-2">
      <SkeletonBar className="h-3 w-16" />
      <SkeletonBar className="h-6 w-24" />
    </div>
  );
}

function TextBlockSkeleton() {
  return (
    <div className="space-y-2">
      <SkeletonBar className="h-3 w-full" />
      <SkeletonBar className="h-3 w-5/6" />
      <SkeletonBar className="h-3 w-4/6" />
    </div>
  );
}

const variantMap = {
  card: CardSkeleton,
  'table-row': TableRowSkeleton,
  metric: MetricSkeleton,
  'text-block': TextBlockSkeleton,
} as const;

export default function SkeletonLoader({ variant, count = 1 }: SkeletonLoaderProps) {
  const Component = variantMap[variant];
  const items = Array.from({ length: count }, (_, i) => i);

  return (
    <div role="status" aria-label="Loading">
      <span className="sr-only">Loading...</span>
      <div className="space-y-3">
        {items.map((i) => (
          <Component key={i} />
        ))}
      </div>
    </div>
  );
}

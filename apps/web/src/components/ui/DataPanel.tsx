'use client';

import type { ReactNode } from 'react';
import Card from './Card';

interface DataPanelProps {
  label: string;
  value: string | number;
  trend?: { direction: 'up' | 'down' | 'flat'; percentage: number };
  icon?: ReactNode;
}

function TrendIndicator({ direction, percentage }: { direction: 'up' | 'down' | 'flat'; percentage: number }) {
  if (direction === 'up') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-green-400">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="18 15 12 9 6 15" />
        </svg>
        {percentage}%
      </span>
    );
  }
  if (direction === 'down') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-400">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
        {percentage}%
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
      {percentage}%
    </span>
  );
}

export default function DataPanel({ label, value, trend, icon }: DataPanelProps) {
  return (
    <Card padding="md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-slate-500 text-xs uppercase tracking-wider mb-1">{label}</p>
          <p className="text-white text-2xl font-bold">{value}</p>
          {trend && (
            <div className="mt-2">
              <TrendIndicator direction={trend.direction} percentage={trend.percentage} />
            </div>
          )}
        </div>
        {icon && (
          <div className="text-slate-500 flex-shrink-0" aria-hidden="true">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}

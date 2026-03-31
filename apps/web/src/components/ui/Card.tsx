'use client';

import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  padding?: 'sm' | 'md' | 'lg';
  hover?: boolean;
}

const paddingMap = {
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
} as const;

export default function Card({
  children,
  className = '',
  padding = 'md',
  hover = false,
}: CardProps) {
  const base = 'bg-white/[0.03] backdrop-blur-sm border border-white/[0.08] rounded-xl';
  const hoverStyles = hover ? 'hover:bg-white/[0.06] transition-colors' : '';

  return (
    <div className={`${base} ${paddingMap[padding]} ${hoverStyles} ${className}`}>
      {children}
    </div>
  );
}

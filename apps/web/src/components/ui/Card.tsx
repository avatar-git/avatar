'use client';

import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  padding?: 'sm' | 'md' | 'lg';
  hover?: boolean;
  variant?: 'white' | 'charcoal' | 'diamond';
}

const paddingMap = {
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
} as const;

const variantStyles = {
  white: 'bg-white rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]',
  charcoal: 'bg-[#1D1D1F] text-white rounded-[28px] shadow-[0_10px_40px_rgba(0,0,0,0.04)]',
  diamond: 'bg-white/85 backdrop-blur-[30px] border border-black/[0.08] rounded-[28px]',
} as const;

export default function Card({
  children,
  className = '',
  padding = 'md',
  hover = false,
  variant = 'white',
}: CardProps) {
  const base = variantStyles[variant];
  const hoverStyles = hover
    ? variant === 'charcoal'
      ? 'hover:bg-[#2C2C2E] transition-colors'
      : 'hover:shadow-[0_10px_40px_rgba(0,0,0,0.08)] transition-shadow'
    : '';

  return (
    <div className={`${base} ${paddingMap[padding]} ${hoverStyles} ${className}`}>
      {children}
    </div>
  );
}

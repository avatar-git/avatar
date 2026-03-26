import React from 'react';
import { motion } from 'framer-motion';
import type { AvatarConfig } from '../types';
import { Avatar } from './Avatar';
import { useTheme } from '../hooks/useTheme';

export interface AvatarBadgeProps {
  avatar: AvatarConfig;
  badge: string | number;
  badgeColor?: string;
  onClick?: () => void;
  className?: string;
}

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  avatar,
  badge,
  badgeColor,
  onClick,
  className,
}) => {
  const theme = useTheme();

  return (
    <div className={className} style={{ position: 'relative', display: 'inline-flex' }}>
      <Avatar {...avatar} onClick={onClick} />
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        style={{
          position: 'absolute',
          top: '-4px',
          right: '-4px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: '18px',
          height: '18px',
          padding: '0 5px',
          borderRadius: '9999px',
          backgroundColor: badgeColor || theme.colors.primary,
          color: '#fff',
          fontSize: '10px',
          fontWeight: 700,
          fontFamily: theme.fonts.sans,
          border: `2px solid ${theme.colors.surface}`,
          lineHeight: 1,
        }}
      >
        {badge}
      </motion.span>
    </div>
  );
};

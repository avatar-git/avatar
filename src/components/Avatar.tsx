import React from 'react';
import { motion } from 'framer-motion';
import type { AvatarConfig } from '../types';
import { useAvatar } from '../hooks/useAvatar';
import { useTheme } from '../hooks/useTheme';

export interface AvatarProps extends AvatarConfig {
  onClick?: () => void;
  className?: string;
}

export const Avatar: React.FC<AvatarProps> = ({
  size = 'md',
  shape = 'circle',
  status,
  statusPosition = 'bottom-right',
  onClick,
  className,
  ...config
}) => {
  const theme = useTheme();
  const { initials, backgroundColor, handleImageError, showImage, showInitials } = useAvatar(config);

  const sizeConfig = theme.sizes[size];
  const borderRadius = theme.borderRadius[shape];

  return (
    <motion.div
      className={className}
      whileHover={{ scale: 1.05 }}
      whileTap={onClick ? { scale: 0.95 } : undefined}
      onClick={onClick}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: sizeConfig.width,
        height: sizeConfig.height,
        borderRadius,
        backgroundColor: showImage ? 'transparent' : backgroundColor,
        color: theme.colors.text,
        fontSize: sizeConfig.fontSize,
        fontFamily: theme.fonts.sans,
        fontWeight: 600,
        cursor: onClick ? 'pointer' : 'default',
        overflow: 'hidden',
        border: `2px solid ${theme.colors.border}`,
        boxShadow: theme.shadows.sm,
        transition: `all ${theme.transitions.normal}`,
        userSelect: 'none',
      }}
    >
      {showImage && (
        <img
          src={config.src}
          alt={config.alt || config.name || 'Avatar'}
          onError={handleImageError}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      )}

      {showInitials && <span>{initials}</span>}

      {!showImage && !showInitials && (
        <svg width="60%" height="60%" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
        </svg>
      )}

      {status && (
        <span
          style={{
            position: 'absolute',
            ...(statusPosition.includes('bottom') ? { bottom: '0' } : { top: '0' }),
            ...(statusPosition.includes('right') ? { right: '0' } : { left: '0' }),
            width: '25%',
            height: '25%',
            minWidth: '8px',
            minHeight: '8px',
            borderRadius: '50%',
            backgroundColor: theme.colors.status[status],
            border: `2px solid ${theme.colors.surface}`,
          }}
        />
      )}
    </motion.div>
  );
};

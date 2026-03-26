import React from 'react';
import { motion } from 'framer-motion';
import type { AvatarConfig, AvatarGroupConfig } from '../types';
import { Avatar } from './Avatar';
import { useAvatarGroup } from '../hooks/useAvatarGroup';
import { useTheme } from '../hooks/useTheme';

export interface AvatarGroupProps extends AvatarGroupConfig {
  avatars: AvatarConfig[];
  onAvatarClick?: (avatar: AvatarConfig, index: number) => void;
  className?: string;
}

export const AvatarGroup: React.FC<AvatarGroupProps> = ({
  avatars,
  onAvatarClick,
  className,
  ...groupConfig
}) => {
  const theme = useTheme();
  const { visible, overflow, spacingValue } = useAvatarGroup(avatars, groupConfig);
  const size = groupConfig.size || 'md';

  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        direction: groupConfig.direction || 'ltr',
      }}
    >
      {visible.map((avatar, index) => (
        <motion.div
          key={index}
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.05 }}
          style={{
            marginLeft: index === 0 ? 0 : spacingValue,
            zIndex: visible.length - index,
          }}
        >
          <Avatar
            {...avatar}
            size={size}
            onClick={onAvatarClick ? () => onAvatarClick(avatar, index) : undefined}
          />
        </motion.div>
      ))}

      {overflow > 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{
            marginLeft: spacingValue,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: theme.sizes[size].width,
            height: theme.sizes[size].height,
            borderRadius: '9999px',
            backgroundColor: theme.colors.surface,
            color: theme.colors.textSecondary,
            fontSize: theme.sizes[size].fontSize,
            fontFamily: theme.fonts.sans,
            fontWeight: 600,
            border: `2px solid ${theme.colors.border}`,
            zIndex: 0,
          }}
        >
          +{overflow}
        </motion.div>
      )}
    </div>
  );
};

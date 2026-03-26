import { useMemo } from 'react';
import type { AvatarConfig, AvatarGroupConfig } from '../types';

export function useAvatarGroup(avatars: AvatarConfig[], config: AvatarGroupConfig = {}) {
  const { max = 5, spacing = 'normal' } = config;

  const visible = useMemo(() => avatars.slice(0, max), [avatars, max]);
  const overflow = useMemo(() => Math.max(0, avatars.length - max), [avatars.length, max]);

  const spacingValue = useMemo(() => {
    switch (spacing) {
      case 'tight': return '-12px';
      case 'loose': return '-4px';
      default: return '-8px';
    }
  }, [spacing]);

  return { visible, overflow, spacingValue };
}

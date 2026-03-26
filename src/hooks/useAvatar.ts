import { useState, useCallback, useMemo } from 'react';
import type { AvatarConfig } from '../types';

export function useAvatar(config: AvatarConfig) {
  const [imageError, setImageError] = useState(false);

  const initials = useMemo(() => {
    if (!config.name) return '?';
    return config.name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }, [config.name]);

  const backgroundColor = useMemo(() => {
    if (!config.name) return '#64748b';
    let hash = 0;
    for (let i = 0; i < config.name.length; i++) {
      hash = config.name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 60%, 45%)`;
  }, [config.name]);

  const handleImageError = useCallback(() => {
    setImageError(true);
  }, []);

  const showImage = config.src && !imageError;
  const showInitials = !showImage && config.name;

  return {
    initials,
    backgroundColor,
    handleImageError,
    showImage,
    showInitials,
    imageError,
  };
}

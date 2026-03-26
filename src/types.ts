export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type AvatarShape = 'circle' | 'square' | 'rounded';
export type AvatarStatus = 'online' | 'offline' | 'busy' | 'away' | 'dnd';
export type AvatarVariant = 'image' | 'initials' | 'icon' | 'placeholder';

export interface AvatarConfig {
  name?: string;
  src?: string;
  alt?: string;
  size?: AvatarSize;
  shape?: AvatarShape;
  status?: AvatarStatus;
  variant?: AvatarVariant;
  fallback?: string;
  borderColor?: string;
  statusPosition?: 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
}

export interface AvatarGroupConfig {
  max?: number;
  size?: AvatarSize;
  spacing?: 'tight' | 'normal' | 'loose';
  direction?: 'ltr' | 'rtl';
}

export interface AvatarTheme {
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
    text: string;
    textSecondary: string;
    border: string;
    status: {
      online: string;
      offline: string;
      busy: string;
      away: string;
      dnd: string;
    };
  };
  borderRadius: Record<AvatarShape, string>;
  sizes: Record<AvatarSize, { width: string; height: string; fontSize: string }>;
  fonts: {
    sans: string;
    mono: string;
  };
  shadows: {
    sm: string;
    md: string;
    lg: string;
    glow: string;
  };
  transitions: {
    fast: string;
    normal: string;
    slow: string;
  };
}

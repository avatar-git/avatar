import { createContext, useContext } from 'react';
import type { AvatarTheme } from '../types';
import { defaultTheme } from '../theme';

export const ThemeContext = createContext<AvatarTheme>(defaultTheme);

export function useTheme(): AvatarTheme {
  return useContext(ThemeContext);
}

import React from 'react';
import type { AvatarTheme } from '../types';
import { ThemeContext } from '../hooks/useTheme';
import { defaultTheme } from '../theme';

export interface ThemeProviderProps {
  theme?: AvatarTheme;
  children: React.ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  theme = defaultTheme,
  children,
}) => {
  return (
    <ThemeContext.Provider value={theme}>
      {children}
    </ThemeContext.Provider>
  );
};

/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform, useColorScheme } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
export const FormMaxWidth = 480;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const BrandColors = {
  light: {
    accent: '#2563eb',
    accentTint: 'rgba(37, 99, 235, 0.12)',
    expense: '#e11d48',
    expenseTint: 'rgba(225, 29, 72, 0.12)',
    income: '#059669',
    incomeTint: 'rgba(5, 150, 105, 0.12)',
    onTint: '#ffffff',
    onAccent: '#ffffff',
  },
  dark: {
    accent: '#3b82f6',
    accentTint: 'rgba(59, 130, 246, 0.16)',
    expense: '#f43f5e',
    expenseTint: 'rgba(244, 63, 94, 0.16)',
    income: '#10b981',
    incomeTint: 'rgba(16, 185, 129, 0.16)',
    onTint: '#ffffff',
    onAccent: '#ffffff',
  },
} as const;

export function useAppTheme() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const brand = BrandColors[scheme];
  const isDark = scheme === 'dark';

  const semantic = {
    background: isDark ? '#0e0e0e' : '#f4f6fb',
    surface: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.78)',
    surfaceElevated: isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.94)',
    modalSurface: isDark ? '#141414' : '#ffffff',
    label: isDark ? '#ffffff' : '#0f172a',
    secondaryLabel: isDark ? '#adaaaa' : '#475569',
    border: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.10)',
    borderTopSheen: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.85)',
    glowPrimary: isDark ? 'rgba(132, 173, 255, 0.16)' : 'rgba(79, 125, 243, 0.12)',
    glowSecondary: isDark ? 'rgba(0, 253, 126, 0.09)' : 'rgba(5, 150, 105, 0.08)',
  };

  return { scheme, semantic, brand };
}

/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#11181C',
    background: '#F6F8F7',
    backgroundElement: '#EDF1EF',
    backgroundSelected: '#DCF5EA',
    surface: '#FFFFFF',
    border: '#DFE6E2',
    textSecondary: '#5A6660',
    primary: '#087F5B',
    primaryForeground: '#FFFFFF',
    positive: '#059669',
    warning: '#D97706',
    destructive: '#DC2626',
    info: '#2563EB',
    accent: '#7C3AED',
    heroBackground: '#0F3D2E',
    heroBorder: '#087F5B',
    heroText: '#FFFFFF',
    heroTextSecondary: '#B8DFCE',
  },
  dark: {
    text: '#F1F5F3',
    background: '#0A0E0C',
    backgroundElement: '#1A221F',
    backgroundSelected: '#163329',
    surface: '#121816',
    border: '#232E2A',
    textSecondary: '#8F9E97',
    primary: '#0F9D6E',
    primaryForeground: '#FFFFFF',
    positive: '#34D399',
    warning: '#F59E0B',
    destructive: '#F87171',
    info: '#60A5FA',
    accent: '#A78BFA',
    heroBackground: '#10261F',
    heroBorder: '#1E4739',
    heroText: '#F4FAF7',
    heroTextSecondary: '#9CC7B6',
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

export const Radii = {
  small: 8,
  medium: 14,
  large: 20,
  pill: 999,
} as const;

export const Typography = {
  body: { fontSize: 16, lineHeight: 24 },
  label: { fontSize: 13, lineHeight: 18 },
  amount: { fontSize: 32, lineHeight: 38, fontWeight: '700' as const },
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

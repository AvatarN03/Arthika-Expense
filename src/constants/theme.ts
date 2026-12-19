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
    primary: '#077352',
    primaryForeground: '#FFFFFF',
    positive: '#047857',
    warning: '#A35205',
    warningForeground: '#FFFFFF',
    destructive: '#C92020',
    destructiveForeground: '#FFFFFF',
    info: '#2563EB',
    accent: '#7C3AED',
    switchTrackOff: '#85948D',
    switchThumb: '#FFFFFF',
    scrim: 'rgba(0, 0, 0, 0.42)',
    shadow: '#000000',
    heroBackground: '#0F3D2E',
    heroBorder: '#077352',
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
    primary: '#18B57E',
    primaryForeground: '#062017',
    positive: '#34D399',
    warning: '#F59E0B',
    warningForeground: '#1A1200',
    destructive: '#F87171',
    destructiveForeground: '#1F0808',
    info: '#60A5FA',
    accent: '#A78BFA',
    switchTrackOff: '#586B62',
    switchThumb: '#F1F5F3',
    scrim: 'rgba(0, 0, 0, 0.6)',
    shadow: '#000000',
    heroBackground: '#10261F',
    heroBorder: '#1E4739',
    heroText: '#F4FAF7',
    heroTextSecondary: '#9CC7B6',
  },
} as const;

export const ChartSeriesColors = {
  light: ['#077352', '#179E75', '#2FBF8B', '#5CC49E', '#0D4F3B'],
  dark: ['#18B57E', '#34D399', '#6EE7B7', '#0E8A61', '#A7F3D0'],
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const FontFamilies = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: FontFamilies.regular,
    serif: 'ui-serif',
    rounded: FontFamilies.semibold,
    mono: 'ui-monospace',
  },
  default: {
    sans: FontFamilies.regular,
    serif: 'serif',
    rounded: FontFamilies.semibold,
    mono: 'monospace',
  },
  web: {
    sans: FontFamilies.regular,
    serif: 'var(--font-serif)',
    rounded: FontFamilies.semibold,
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
  medium: 12,
  large: 16,
  pill: 999,
} as const;

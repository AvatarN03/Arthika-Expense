import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { FontFamilies, Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?:
    | 'default'
    | 'title'
    | 'small'
    | 'smallBold'
    | 'subtitle'
    | 'heading'
    | 'label'
    | 'amount'
    | 'link'
    | 'linkPrimary'
    | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const resolvedColorKey = themeColor ?? (type === 'linkPrimary' ? 'primary' : 'text');

  return <Text style={[{ color: theme[resolvedColorKey] }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: {
    fontFamily: FontFamilies.medium,
    fontSize: 14,
    lineHeight: 20,
  },
  smallBold: {
    fontFamily: FontFamilies.bold,
    fontSize: 14,
    lineHeight: 20,
  },
  default: {
    fontFamily: FontFamilies.medium,
    fontSize: 16,
    lineHeight: 24,
  },
  title: {
    fontFamily: FontFamilies.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: FontFamilies.semibold,
    fontSize: 20,
    lineHeight: 26,
  },
  heading: {
    fontFamily: FontFamilies.bold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  label: {
    fontFamily: FontFamilies.semibold,
    fontSize: 13,
    lineHeight: 18,
  },
  amount: {
    fontFamily: FontFamilies.bold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  link: {
    fontFamily: FontFamilies.medium,
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    fontFamily: FontFamilies.semibold,
    lineHeight: 30,
    fontSize: 14,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});

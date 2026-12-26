import { StyleSheet, View } from 'react-native';

import { Radii, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';

export type StatusBadgeTone = 'neutral' | 'primary' | 'positive' | 'warning' | 'destructive';

type StatusBadgeProps = {
  label: string;
  tone?: StatusBadgeTone;
  compact?: boolean;
};

const TONE_COLOR_MAP: Record<StatusBadgeTone, ThemeColor> = {
  neutral: 'textSecondary',
  primary: 'primary',
  positive: 'positive',
  warning: 'warning',
  destructive: 'destructive',
};

/** Compact outlined pill badge used for statuses, categories, and alert severities. */
export function StatusBadge({ label, tone = 'neutral', compact = false }: StatusBadgeProps) {
  const theme = useTheme();
  const colorKey = TONE_COLOR_MAP[tone];

  return (
    <View
      style={[
        styles.badge,
        compact && styles.compactBadge,
        {
          borderColor: tone === 'neutral' ? theme.border : theme[colorKey],
          backgroundColor: theme.backgroundElement,
        },
      ]}>
      <ThemedText
        type="label"
        themeColor={colorKey}
        style={compact ? styles.compactText : undefined}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  compactBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  compactText: {
    fontSize: 10,
    lineHeight: 13,
  },
});

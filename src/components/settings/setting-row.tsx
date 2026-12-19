import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SettingRowProps = {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: AppIconName;
  separated?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  trailing?: ReactNode;
};

/**
 * Standard interactive or static row used across Settings cards.
 */
export function SettingRow({
  title,
  subtitle,
  value,
  icon,
  separated = false,
  disabled = false,
  onPress,
  trailing,
}: SettingRowProps) {
  const theme = useTheme();
  const isInteractive = Boolean(onPress) && !disabled;

  return (
    <Pressable
      onPress={onPress}
      disabled={!isInteractive}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { disabled } : undefined}
      style={({ pressed }) => [
        settingsSharedStyles.row,
        separated && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.border,
        },
        disabled && settingsSharedStyles.rowDisabled,
        pressed && isInteractive && settingsSharedStyles.pressed,
      ]}>
      {icon && <IconBadge name={icon} size={34} />}
      <View style={settingsSharedStyles.rowText}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {subtitle && (
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        )}
      </View>
      <View style={settingsSharedStyles.rowTrailing}>
        {value && (
          <ThemedText type="small" themeColor="textSecondary">
            {value}
          </ThemedText>
        )}
        {trailing}
        {onPress && !trailing && (
          <AppIcon name="chevron-right" size={16} colorKey="textSecondary" />
        )}
      </View>
    </Pressable>
  );
}

export const settingsSharedStyles = StyleSheet.create({
  section: { gap: Spacing.two },
  group: { padding: 0, gap: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    padding: Spacing.three,
    minHeight: 56,
  },
  rowText: { flex: 1, gap: Spacing.half },
  rowTrailing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  prefBlock: {
    padding: Spacing.three,
    gap: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  feedbackText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  caveatText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  rowDisabled: { opacity: 0.55 },
  pressed: { opacity: 0.72 },
});

import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useTheme } from '@/hooks/use-theme';

type HomeBudgetCardProps = {
  monthLabel: string;
  currencyCode: string;
  spentMinor: number;
  limitMinor: number;
};

/**
 * Compact monthly budget progress card rendered on Home when the user sets an
 * overall monthly spending limit in Settings.
 */
export function HomeBudgetCard({
  monthLabel,
  currencyCode,
  spentMinor,
  limitMinor,
}: HomeBudgetCardProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();

  const ratio = limitMinor > 0 ? spentMinor / limitMinor : 0;
  const fillPct = Math.min(100, Math.max(0, Math.round(ratio * 100)));
  const remainingMinor = limitMinor - spentMinor;
  const isOver = remainingMinor < 0;
  const isNear = !isOver && ratio >= 0.8;

  const barColor = isOver
    ? theme.destructive
    : isNear
      ? theme.warning
      : theme.primary;

  const statusColor = isOver
    ? 'destructive'
    : isNear
      ? 'warning'
      : 'positive';

  return (
    <Card style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleCol}>
          <ThemedText type="smallBold">Monthly budget</ThemedText>
          <ThemedText type="label" themeColor="textSecondary">
            {monthLabel}
          </ThemedText>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Edit monthly budget in Settings"
          hitSlop={6}
          style={({ pressed }) => [pressed && styles.pressed]}>
          <ThemedText type="label" themeColor="primary">
            Edit
          </ThemedText>
        </Pressable>
      </View>

      <View
        style={[
          styles.track,
          { backgroundColor: theme.backgroundElement },
        ]}>
        <View
          style={[
            styles.fill,
            {
              width: `${fillPct}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      <View style={styles.footerRow}>
        <ThemedText
          type="label"
          themeColor="textSecondary"
          style={styles.tabular}
          accessibilityLabel={isPrivacyEnabled ? 'Budget spending hidden' : undefined}>
          {`${formatAmount(spentMinor, currencyCode)} of ${formatAmount(limitMinor, currencyCode)}`}
        </ThemedText>
        <ThemedText
          type="label"
          themeColor={statusColor}
          style={styles.tabular}
          accessibilityLabel={isPrivacyEnabled ? 'Remaining budget hidden' : undefined}>
          {isOver
            ? `${formatAmount(Math.abs(remainingMinor), currencyCode)} over`
            : `${formatAmount(remainingMinor, currencyCode)} left`}
        </ThemedText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  titleCol: {
    gap: 1,
  },
  track: {
    height: 10,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  pressed: { opacity: 0.72 },
});

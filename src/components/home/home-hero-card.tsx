import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { DEFAULT_COMMITMENT_HORIZON_DAYS } from '@/domain/emi-commitments';
import { useTheme } from '@/hooks/use-theme';

type SecondaryTotal = {
  currencyCode: string;
  totalMinor: number;
};

type HomeHeroCardProps = {
  primaryCurrency: string;
  totalBalanceMinor: number;
  secondaryTotals: readonly SecondaryTotal[];
  committedMinor: number;
  monthSpentMinor: number;
  monthLabel: string;
};

/**
 * Primary Home hero card displaying total tracked balance, safe-to-spend balance
 * after upcoming 30-day EMI commitments, and compact monthly spending context.
 */
export function HomeHeroCard({
  primaryCurrency,
  totalBalanceMinor,
  secondaryTotals,
  committedMinor,
  monthSpentMinor,
  monthLabel,
}: HomeHeroCardProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount, formatCompactAmount } = usePrivacy();

  const safeToSpendMinor = totalBalanceMinor - committedMinor;
  const isShortfall = safeToSpendMinor < 0;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.heroBackground,
          borderColor: theme.heroBorder,
        },
      ]}>
      <View style={styles.topRow}>
        <View style={styles.balanceBlock}>
          <ThemedText
            type="label"
            style={[styles.heroLabel, { color: theme.heroTextSecondary }]}>
            Total balance
          </ThemedText>
          <ThemedText
            type="title"
            style={[styles.heroAmount, { color: theme.heroText }]}
            accessibilityLabel={isPrivacyEnabled ? 'Total balance hidden' : undefined}>
            {formatAmount(totalBalanceMinor, primaryCurrency)}
          </ThemedText>
          {secondaryTotals.length > 0 && (
            <ThemedText
              type="label"
              style={[styles.secondaryTotals, { color: theme.heroTextSecondary }]}
              numberOfLines={1}
              accessibilityLabel={
                isPrivacyEnabled ? 'Additional currency balances hidden' : undefined
              }>
              {secondaryTotals
                .map((item) => formatCompactAmount(item.totalMinor, item.currencyCode))
                .join(' · ')}
            </ThemedText>
          )}
        </View>

        <Pressable
          onPress={() => router.push('/sources')}
          accessibilityRole="button"
          accessibilityLabel="View all money sources"
          style={({ pressed }) => [
            styles.sourcesPill,
            { borderColor: theme.heroBorder },
            pressed && styles.pressed,
          ]}>
          <ThemedText type="label" style={{ color: theme.heroText }}>
            Sources
          </ThemedText>
          <AppIcon name="chevron-right" size={14} colorKey="heroTextSecondary" />
        </Pressable>
      </View>

      <View
        style={[
          styles.safeRow,
          { borderTopColor: theme.heroBorder },
        ]}>
        <View style={styles.statCol}>
          <ThemedText
            type="label"
            style={[styles.statLabel, { color: theme.heroTextSecondary }]}>
            {`Safe to spend (${DEFAULT_COMMITMENT_HORIZON_DAYS}d)`}
          </ThemedText>
          <ThemedText
            type="smallBold"
            style={[
              styles.statValue,
              { color: isShortfall ? theme.warning : theme.heroText },
            ]}
            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
            {formatAmount(safeToSpendMinor, primaryCurrency)}
          </ThemedText>
        </View>

        <View style={[styles.verticalDivider, { backgroundColor: theme.heroBorder }]} />

        <Pressable
          onPress={() => router.push('/activity')}
          accessibilityRole="button"
          accessibilityLabel={`Spent in ${monthLabel}: ${isPrivacyEnabled ? 'Amount hidden' : formatAmount(monthSpentMinor, primaryCurrency)}`}
          style={({ pressed }) => [styles.statColRight, pressed && styles.pressed]}>
          <ThemedText
            type="label"
            style={[styles.statLabel, { color: theme.heroTextSecondary }]}>
            Spent this month
          </ThemedText>
          <ThemedText
            type="smallBold"
            style={[styles.statValue, { color: theme.heroText }]}
            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
            {formatCompactAmount(monthSpentMinor, primaryCurrency)}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.large,
    borderWidth: 1,
    padding: Spacing.three + 4,
    gap: Spacing.three,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  balanceBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroLabel: {
    fontSize: 12,
    lineHeight: 16,
  },
  heroAmount: {
    fontSize: 30,
    lineHeight: 36,
    fontVariant: ['tabular-nums'],
  },
  secondaryTotals: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  sourcesPill: {
    minHeight: 32,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  safeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three,
  },
  statCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  statColRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  verticalDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  statLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  statValue: {
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  pressed: { opacity: 0.78 },
});

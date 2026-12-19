import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { IconBadge } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { MoneySource } from '@/database/repositories/money-sources';

export type HomeCashMetrics = {
  source: MoneySource;
  expectedMinor: number;
  spentMinor: number;
  transferredInMinor: number;
};

type HomeCashCardProps = {
  metrics: HomeCashMetrics;
  onReconcile: (sourceId: string) => void;
};

/**
 * Summarizes expected physical cash balance plus this month's cash outflows/inflows,
 * with a direct reconcile shortcut for that cash source.
 */
export function HomeCashCard({ metrics, onReconcile }: HomeCashCardProps) {
  const { isPrivacyEnabled, formatAmount } = usePrivacy();

  return (
    <Card style={styles.cashCard}>
      <View style={styles.cashHeader}>
        <View style={styles.cashTitleGroup}>
          <IconBadge name="cash" size={30} colorKey="positive" />
          <View style={styles.cashTitleText}>
            <ThemedText type="smallBold">Cash Tracking</ThemedText>
            <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
              {metrics.source.name}
            </ThemedText>
          </View>
        </View>
        <Pressable
          onPress={() => onReconcile(metrics.source.id)}
          accessibilityRole="button"
          accessibilityLabel={`Reconcile ${metrics.source.name}`}
          style={({ pressed }) => [styles.inlineLink, pressed && styles.pressed]}>
          <ThemedText type="smallBold" themeColor="positive">
            Reconcile
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.cashStatsRow}>
        <View style={styles.cashExpected}>
          <ThemedText type="label" themeColor="textSecondary">
            Expected Cash Balance
          </ThemedText>
          <ThemedText
            type="subtitle"
            style={styles.tabularAmount}
            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
            {formatAmount(metrics.expectedMinor, metrics.source.currencyCode)}
          </ThemedText>
        </View>
        <View style={styles.cashFlows}>
          <ThemedText
            type="label"
            themeColor="destructive"
            style={styles.tabularAmount}
            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
            {`Spent: ${formatAmount(metrics.spentMinor, metrics.source.currencyCode)}`}
          </ThemedText>
          <ThemedText
            type="label"
            themeColor="positive"
            style={styles.tabularAmount}
            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
            {`In: ${formatAmount(metrics.transferredInMinor, metrics.source.currencyCode)}`}
          </ThemedText>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  cashCard: {
    gap: Spacing.two,
    padding: Spacing.three,
  },
  cashHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cashTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  cashTitleText: {
    flex: 1,
    minWidth: 0,
  },
  inlineLink: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
  },
  cashStatsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cashExpected: {
    gap: 2,
  },
  cashFlows: {
    alignItems: 'flex-end',
    gap: 2,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.78 },
});

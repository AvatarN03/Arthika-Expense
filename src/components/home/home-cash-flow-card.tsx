import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import {
  computeCashFlowBarBreakdown,
  type CashFlowBar,
} from '@/domain/chart-data';
import { DEFAULT_COMMITMENT_HORIZON_DAYS } from '@/domain/emi-commitments';
import { useTheme } from '@/hooks/use-theme';

type HomeCashFlowCardProps = {
  timelineLabel: string;
  primaryCurrency: string;
  totalExpenseMinor: number;
  totalIncomeMinor: number;
  bars: readonly CashFlowBar[];
  snapshotCommittedMinor: number;
  totalUnpaidCount: number;
  upcomingReminderCount: number;
  upcomingPayReminderMinor: number;
  upcomingCollectReminderMinor: number;
  onOpenTimelineMenu: () => void;
};

function formatUpcomingDueSubtitle(
  emiCount: number,
  reminderCount: number,
): string {
  const parts: string[] = [];
  if (emiCount > 0) {
    parts.push(`${emiCount} ${emiCount === 1 ? 'EMI' : 'EMIs'}`);
  }
  if (reminderCount > 0) {
    parts.push(`${reminderCount} ${reminderCount === 1 ? 'reminder' : 'reminders'}`);
  }
  if (parts.length === 0) {
    return `Next ${DEFAULT_COMMITMENT_HORIZON_DAYS}d`;
  }
  return `${parts.join(' · ')} · ${DEFAULT_COMMITMENT_HORIZON_DAYS}d`;
}

/**
 * Cash Flow timeline card showing a single combined expense/income bar per period,
 * an interactive precision breakdown on tap, and the upcoming due summary footer.
 */
export function HomeCashFlowCard({
  timelineLabel,
  primaryCurrency,
  totalExpenseMinor,
  totalIncomeMinor,
  bars,
  snapshotCommittedMinor,
  totalUnpaidCount,
  upcomingReminderCount,
  upcomingPayReminderMinor,
  upcomingCollectReminderMinor,
  onOpenTimelineMenu,
}: HomeCashFlowCardProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount, formatCompactAmount } = usePrivacy();
  const [selectedBarId, setSelectedBarId] = useState<string | null>(null);

  const selectedBar = bars.find((bar) => bar.id === selectedBarId) ?? null;
  const selectedBreakdown = selectedBar ? computeCashFlowBarBreakdown(selectedBar) : null;

  const outgoingDueMinor = snapshotCommittedMinor + upcomingPayReminderMinor;
  const hasOutgoingDue = outgoingDueMinor > 0;
  const hasCollectDue = upcomingCollectReminderMinor > 0;
  const showZeroPlaceholder =
    !hasOutgoingDue && !hasCollectDue && upcomingReminderCount === 0;
  const dueSubtitle = formatUpcomingDueSubtitle(
    totalUnpaidCount,
    upcomingReminderCount,
  );
  const dueAccessibilityAmount = isPrivacyEnabled
    ? 'Amount hidden'
    : hasOutgoingDue && hasCollectDue
      ? `${formatAmount(outgoingDueMinor, primaryCurrency)} due, ${formatAmount(upcomingCollectReminderMinor, primaryCurrency)} to collect`
      : hasOutgoingDue
        ? formatAmount(outgoingDueMinor, primaryCurrency)
        : hasCollectDue
          ? `${formatAmount(upcomingCollectReminderMinor, primaryCurrency)} to collect`
          : dueSubtitle;

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Cash Flow"
        accessory={
          <Pressable
            onPress={onOpenTimelineMenu}
            accessibilityRole="button"
            accessibilityLabel={`Select cash flow timeline, currently ${timelineLabel}`}
            hitSlop={4}
            style={({ pressed }) => [
              styles.dropdownTrigger,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="label" themeColor="primary">
              {timelineLabel}
            </ThemedText>
            <AppIcon name="chevron-down" size={14} colorKey="primary" />
          </Pressable>
        }
      />

      <Card style={styles.snapshotGraphCard}>
        <View style={styles.snapshotTopRow}>
          <View style={styles.snapshotPeriodCol}>
            <ThemedText type="smallBold">{timelineLabel}</ThemedText>
            <ThemedText type="label" themeColor="textSecondary" style={styles.tapHint}>
              {selectedBar ? 'Tap bar again to close' : 'Tap any bar for details'}
            </ThemedText>
          </View>

          <View style={styles.snapshotStatsRight}>
            <Pressable
              onPress={() => router.push('/activity')}
              accessibilityRole="button"
              accessibilityLabel={`Expense in ${timelineLabel}: ${isPrivacyEnabled ? 'Amount hidden' : formatCompactAmount(totalExpenseMinor, primaryCurrency)}`}
              style={({ pressed }) => [styles.snapshotStatRow, pressed && styles.pressed]}>
              <View style={styles.snapshotStatLabelWrap}>
                <View style={[styles.snapshotSwatch, { backgroundColor: theme.destructive }]} />
                <ThemedText type="label" themeColor="textSecondary" style={styles.snapshotStatLabel}>
                  Expense
                </ThemedText>
              </View>
              <ThemedText
                type="smallBold"
                themeColor="destructive"
                style={styles.snapshotStatValue}
                accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                {formatCompactAmount(totalExpenseMinor, primaryCurrency)}
              </ThemedText>
            </Pressable>

            <Pressable
              onPress={() => router.push('/sources')}
              accessibilityRole="button"
              accessibilityLabel={`Income in ${timelineLabel}: ${isPrivacyEnabled ? 'Amount hidden' : formatCompactAmount(totalIncomeMinor, primaryCurrency)}`}
              style={({ pressed }) => [styles.snapshotStatRow, pressed && styles.pressed]}>
              <View style={styles.snapshotStatLabelWrap}>
                <View style={[styles.snapshotSwatch, { backgroundColor: theme.positive }]} />
                <ThemedText type="label" themeColor="textSecondary" style={styles.snapshotStatLabel}>
                  Income
                </ThemedText>
              </View>
              <ThemedText
                type="smallBold"
                themeColor="positive"
                style={styles.snapshotStatValue}
                accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                {formatCompactAmount(totalIncomeMinor, primaryCurrency)}
              </ThemedText>
            </Pressable>
          </View>
        </View>

        <View style={styles.horizontalBarList}>
          {bars.map((bar) => {
            const totalBarMinor = bar.expenseMinor + bar.incomeMinor;
            const fillWidthPct =
              totalBarMinor === 0 ? 0 : Math.max(8, Math.round(bar.combinedRatio * 100));
            const isSelected = selectedBar?.id === bar.id;
            const hasBoth = bar.expenseMinor > 0 && bar.incomeMinor > 0;
            const barOpacity = selectedBar
              ? isSelected
                ? 1
                : 0.55
              : bar.isCurrent
                ? 1
                : 0.85;
            const breakdown = computeCashFlowBarBreakdown(bar);

            return (
              <Pressable
                key={bar.id}
                onPress={() =>
                  setSelectedBarId((prev) => (prev === bar.id ? null : bar.id))
                }
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${bar.detailLabel}: Expense ${breakdown.expenseShareLabel} (${isPrivacyEnabled ? 'Amount hidden' : formatAmount(bar.expenseMinor, primaryCurrency)}), Income ${breakdown.incomeShareLabel} (${isPrivacyEnabled ? 'Amount hidden' : formatAmount(bar.incomeMinor, primaryCurrency)})`}
                style={({ pressed }) => [
                  styles.horizontalBarRow,
                  {
                    borderColor: isSelected ? theme.primary : 'transparent',
                    backgroundColor: isSelected ? theme.backgroundSelected : 'transparent',
                  },
                  pressed && !isSelected && { backgroundColor: theme.backgroundElement },
                ]}>
                <ThemedText
                  type="label"
                  themeColor={isSelected ? 'primary' : bar.isCurrent ? 'text' : 'textSecondary'}
                  numberOfLines={1}
                  style={styles.horizontalBarLabel}>
                  {bar.label}
                </ThemedText>

                <View
                  style={[
                    styles.horizontalTrack,
                    { backgroundColor: theme.backgroundElement },
                  ]}>
                  {fillWidthPct > 0 && (
                    <View
                      style={[
                        styles.horizontalCombinedFill,
                        {
                          width: `${fillWidthPct}%`,
                          opacity: barOpacity,
                          gap: hasBoth ? 1 : 0,
                        },
                      ]}>
                      {bar.expenseMinor > 0 && (
                        <View
                          style={[
                            styles.segmentFill,
                            {
                              flex: bar.expenseMinor,
                              backgroundColor: theme.destructive,
                            },
                          ]}
                        />
                      )}
                      {bar.incomeMinor > 0 && (
                        <View
                          style={[
                            styles.segmentFill,
                            {
                              flex: bar.incomeMinor,
                              backgroundColor: theme.positive,
                            },
                          ]}
                        />
                      )}
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {selectedBar && selectedBreakdown && (
          <View
            style={[
              styles.detailCard,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
              },
            ]}>
            <View style={styles.detailHeader}>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.detailTitle}>
                {selectedBar.detailLabel}
              </ThemedText>
              <View style={styles.detailHeaderRight}>
                <ThemedText
                  type="label"
                  themeColor="textSecondary"
                  style={styles.tabularAmount}
                  accessibilityLabel={isPrivacyEnabled ? 'Total hidden' : undefined}>
                  {`Total ${formatAmount(selectedBreakdown.totalMinor, primaryCurrency)}`}
                </ThemedText>
                <Pressable
                  onPress={() => setSelectedBarId(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Close bar breakdown"
                  hitSlop={8}
                  style={({ pressed }) => [styles.detailCloseBtn, pressed && styles.pressed]}>
                  <AppIcon name="close" size={14} colorKey="textSecondary" />
                </Pressable>
              </View>
            </View>

            <View style={styles.detailRows}>
              <View style={styles.detailRow}>
                <View style={styles.detailLabelGroup}>
                  <View style={[styles.snapshotSwatch, { backgroundColor: theme.destructive }]} />
                  <ThemedText type="label" themeColor="textSecondary">
                    Expense
                  </ThemedText>
                </View>
                <View style={styles.detailValueGroup}>
                  <ThemedText type="label" themeColor="destructive" style={styles.tabularAmount}>
                    {selectedBreakdown.expenseShareLabel}
                  </ThemedText>
                  <ThemedText type="label" themeColor="textSecondary">
                    ·
                  </ThemedText>
                  <ThemedText
                    type="smallBold"
                    themeColor="destructive"
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                    {formatAmount(selectedBar.expenseMinor, primaryCurrency)}
                  </ThemedText>
                </View>
              </View>

              <View style={styles.detailRow}>
                <View style={styles.detailLabelGroup}>
                  <View style={[styles.snapshotSwatch, { backgroundColor: theme.positive }]} />
                  <ThemedText type="label" themeColor="textSecondary">
                    Income
                  </ThemedText>
                </View>
                <View style={styles.detailValueGroup}>
                  <ThemedText type="label" themeColor="positive" style={styles.tabularAmount}>
                    {selectedBreakdown.incomeShareLabel}
                  </ThemedText>
                  <ThemedText type="label" themeColor="textSecondary">
                    ·
                  </ThemedText>
                  <ThemedText
                    type="smallBold"
                    themeColor="positive"
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                    {formatAmount(selectedBar.incomeMinor, primaryCurrency)}
                  </ThemedText>
                </View>
              </View>
            </View>
          </View>
        )}

        <View style={[styles.snapshotDivider, { backgroundColor: theme.border }]} />

        <Pressable
          onPress={() => router.push('/due')}
          accessibilityRole="button"
          accessibilityLabel={`Upcoming due: ${dueAccessibilityAmount}`}
          style={({ pressed }) => [styles.snapshotEmiRow, pressed && styles.pressed]}>
          <View style={styles.snapshotDueLeft}>
            <AppIcon name="calendar" size={16} colorKey="primary" />
            <View style={styles.snapshotDueText}>
              <ThemedText type="smallBold" numberOfLines={1}>
                Upcoming due
              </ThemedText>
              <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                {dueSubtitle}
              </ThemedText>
            </View>
          </View>
          <View style={styles.snapshotEmiRight}>
            {(hasOutgoingDue || hasCollectDue || showZeroPlaceholder) && (
              <View style={styles.snapshotDueAmounts}>
                {hasOutgoingDue ? (
                  <ThemedText
                    type="smallBold"
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                    {formatAmount(outgoingDueMinor, primaryCurrency)}
                  </ThemedText>
                ) : hasCollectDue ? (
                  <ThemedText
                    type="smallBold"
                    themeColor="positive"
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                    {`+${formatAmount(upcomingCollectReminderMinor, primaryCurrency)}`}
                  </ThemedText>
                ) : (
                  <ThemedText
                    type="smallBold"
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                    {formatAmount(0, primaryCurrency)}
                  </ThemedText>
                )}
                {hasCollectDue && (
                  <ThemedText
                    type="label"
                    themeColor="positive"
                    style={styles.tabularAmount}
                    numberOfLines={1}
                    accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                    {hasOutgoingDue
                      ? `+${formatAmount(upcomingCollectReminderMinor, primaryCurrency)} collect`
                      : 'to collect'}
                  </ThemedText>
                )}
              </View>
            )}
            <AppIcon name="chevron-right" size={15} colorKey="textSecondary" />
          </View>
        </Pressable>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  dropdownTrigger: {
    minHeight: 36,
    paddingHorizontal: Spacing.two + 4,
    paddingVertical: 6,
    borderRadius: Radii.small,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  snapshotGraphCard: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  snapshotTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  snapshotPeriodCol: {
    paddingTop: 2,
    gap: 2,
  },
  tapHint: {
    fontSize: 11,
    lineHeight: 14,
  },
  snapshotStatsRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  snapshotStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  snapshotStatLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  snapshotSwatch: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  snapshotStatLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  snapshotStatValue: {
    fontSize: 13,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  horizontalBarList: {
    flex: 1,
    justifyContent: 'space-evenly',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
  },
  horizontalBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 34,
    paddingHorizontal: Spacing.one + 2,
    paddingVertical: 5,
    borderRadius: Radii.small,
    borderWidth: 1,
  },
  horizontalBarLabel: {
    width: 44,
    fontSize: 11,
    lineHeight: 14,
  },
  horizontalTrack: {
    flex: 1,
    height: 12,
    borderRadius: 4,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  horizontalCombinedFill: {
    height: '100%',
    flexDirection: 'row',
    borderRadius: 4,
    overflow: 'hidden',
  },
  segmentFill: {
    height: '100%',
    minWidth: 4,
  },
  detailCard: {
    borderRadius: Radii.small,
    borderWidth: 1,
    padding: Spacing.two + 2,
    gap: Spacing.two,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  detailTitle: {
    flex: 1,
    minWidth: 0,
  },
  detailHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  detailCloseBtn: {
    width: 24,
    height: 24,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailRows: {
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  detailLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailValueGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  snapshotDivider: {
    height: StyleSheet.hairlineWidth,
  },
  snapshotEmiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 28,
  },
  snapshotDueLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  snapshotDueText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  snapshotDueAmounts: {
    alignItems: 'flex-end',
    gap: 1,
  },
  snapshotEmiRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    flexShrink: 0,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.78 },
});

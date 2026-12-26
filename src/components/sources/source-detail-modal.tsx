import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHeader } from '@/components/ui/section-header';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import type { MoneySource } from '@/database/repositories/money-sources';
import {
  createTransactionRepository,
  type Transaction,
} from '@/database/repositories/transactions';
import { localMonthBounds } from '@/domain/spending-summary';
import {
  getTransactionAccentColor,
  getTransactionAmountColor,
  getTransactionTitle,
  getTransactionTypeTag,
  SOURCE_TYPE_FULL_LABELS,
} from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import { formatIsoDateMedium } from '@/lib/date';

type ActivityPeriod = 'this-month' | 'last-month';

type SourceDetailModalProps = {
  visible: boolean;
  source: MoneySource;
  balanceMinor: number;
  canTransfer: boolean;
  onClose: () => void;
  onEdit: () => void;
  onUpdateBalance: () => void;
  onTransfer: () => void;
  onHistory: () => void;
};

/**
 * Per-source draggable bottom drawer showing tracked balance, an overflow
 * action menu, and activity scoped to the current or previous month.
 */
export function SourceDetailModal({
  visible,
  source,
  balanceMinor,
  canTransfer,
  onClose,
  onEdit,
  onUpdateBalance,
  onTransfer,
  onHistory,
}: SourceDetailModalProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);

  const [period, setPeriod] = useState<ActivityPeriod>('this-month');
  const [activity, setActivity] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const monthBounds = useMemo(() => {
    const now = new Date();
    const ref =
      period === 'this-month'
        ? now
        : new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return localMonthBounds(ref);
  }, [period]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    transactionRepository
      .listByDateRange({
        sourceId: source.id,
        fromIso: monthBounds.startUtcIso,
        toIso: monthBounds.endUtcIso,
      })
      .then((rows) => {
        if (!active) return;
        setActivity(rows);
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoadError(
          cause instanceof Error ? cause.message : 'Unable to load source activity.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, transactionRepository, source.id, monthBounds]);

  const menuActions: {
    key: string;
    icon: AppIconName;
    label: string;
    onPress: () => void;
  }[] = source.isArchived
    ? []
    : [
        {
          key: 'update-balance',
          icon: source.type === 'cash' ? 'cash' : 'adjustment',
          label: source.type === 'cash' ? 'Count cash' : 'Update balance',
          onPress: () => {
            setMenuOpen(false);
            onUpdateBalance();
          },
        },
        ...(canTransfer
          ? [
              {
                key: 'transfer',
                icon: 'transfer' as AppIconName,
                label: 'Transfer',
                onPress: () => {
                  setMenuOpen(false);
                  onTransfer();
                },
              },
            ]
          : []),
        {
          key: 'edit',
          icon: 'settings',
          label: 'Edit details',
          onPress: () => {
            setMenuOpen(false);
            onEdit();
          },
        },
        {
          key: 'history',
          icon: 'list',
          label: 'Reconciliations',
          onPress: () => {
            setMenuOpen(false);
            onHistory();
          },
        },
      ];

  function handleSelectPeriod(next: ActivityPeriod) {
    if (next === period) return;
    setIsLoading(true);
    setPeriod(next);
  }

  return (
    <>
      <BottomDrawerSheet
        visible={visible}
        title={source.name}
        subtitle={`${SOURCE_TYPE_FULL_LABELS[source.type]} · ${source.currencyCode}`}
        heightPct="68%"
        onClose={onClose}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <Card style={[styles.balanceCard, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.balanceHeaderRow}>
              <View style={styles.balanceIdentity}>
                <IconBadge name={source.type} size={38} />
                <View style={styles.balanceText}>
                  <View style={styles.labelRow}>
                    <ThemedText type="label" themeColor="textSecondary">
                      Tracked balance
                    </ThemedText>
                    {source.isArchived && <StatusBadge label="Archived" tone="neutral" compact />}
                  </View>
                  <ThemedText
                    type="amount"
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                    {formatAmount(balanceMinor, source.currencyCode)}
                  </ThemedText>
                </View>
              </View>

              {menuActions.length > 0 && (
                <Pressable
                  onPress={() => setMenuOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Actions for ${source.name}`}
                  hitSlop={6}
                  style={({ pressed }) => [
                    styles.menuButton,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <AppIcon name="more" size={18} colorKey="primary" />
                </Pressable>
              )}
            </View>
            <ThemedText type="label" themeColor="textSecondary">
              {`Opening balance: ${formatAmount(source.openingBalanceMinor, source.currencyCode)}`}
            </ThemedText>
          </Card>

          <View style={styles.section}>
            <SectionHeader
              title="Activity"
              subtitle={monthBounds.monthLabel}
              accessory={
                <Pressable
                  onPress={() => {
                    onClose();
                    router.navigate({
                      pathname: '/activity',
                      params: { source: source.id },
                    });
                  }}
                  accessibilityRole="button"
                  hitSlop={6}
                  style={({ pressed }) => [styles.seeAllBtn, pressed && styles.pressed]}>
                  <ThemedText type="label" themeColor="primary">
                    See all
                  </ThemedText>
                </Pressable>
              }
            />

            <View style={styles.periodRow}>
              {(['this-month', 'last-month'] as const).map((option) => {
                const selected = period === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => handleSelectPeriod(option)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.periodChip,
                      {
                        backgroundColor: selected ? theme.primary : theme.surface,
                        borderColor: selected ? theme.primary : theme.border,
                      },
                      pressed && styles.pressed,
                    ]}>
                    <ThemedText
                      type="label"
                      themeColor={selected ? 'primaryForeground' : 'textSecondary'}>
                      {option === 'this-month' ? 'This month' : 'Last month'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            {isLoading ? (
              <LoadingCard message="Loading activity…" />
            ) : loadError ? (
              <ErrorCard message={loadError} />
            ) : activity.length === 0 ? (
              <EmptyState
                title={
                  period === 'this-month'
                    ? 'No activity this month'
                    : 'No activity last month'
                }
                description="Expenses, transfers, and adjustments for this period will appear here."
              />
            ) : (
              <Card style={styles.listCard}>
                {activity.map((item, index) => {
                  const iconColor = getTransactionAccentColor(item);
                  const amountColor = getTransactionAmountColor(item);
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.activityRow,
                        index > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: theme.border,
                        },
                      ]}>
                      <IconBadge name={item.type} size={34} colorKey={iconColor} />
                      <View style={styles.rowDetails}>
                        <ThemedText type="smallBold" numberOfLines={1}>
                          {getTransactionTitle(item, { transferDirectionLabels: true })}
                        </ThemedText>
                        <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                          {`${getTransactionTypeTag(item)} · ${formatIsoDateMedium(item.occurredAt)}`}
                        </ThemedText>
                      </View>
                      <View style={styles.amountCol}>
                        <ThemedText
                          type="smallBold"
                          themeColor={amountColor}
                          style={styles.tabularAmount}
                          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                          {formatSignedAmount(
                            item.amountMinor,
                            source.currencyCode,
                            item.direction === 'debit' ? '−' : '+',
                          )}
                        </ThemedText>
                        {item.isVoided && <StatusBadge label="Voided" tone="destructive" compact />}
                      </View>
                    </View>
                  );
                })}
              </Card>
            )}
          </View>
        </ScrollView>
      </BottomDrawerSheet>

      <Modal
        visible={menuOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}>
        <Pressable
          style={[styles.menuBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setMenuOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.menuCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View
              style={[
                styles.menuHeader,
                {
                  backgroundColor: theme.backgroundElement,
                  borderBottomColor: theme.border,
                },
              ]}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {source.name}
              </ThemedText>
            </View>
            {menuActions.map((action, index) => (
              <Pressable
                key={action.key}
                onPress={action.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.menuOption,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                  },
                  pressed && { backgroundColor: theme.backgroundElement },
                ]}>
                <AppIcon name={action.icon} size={17} colorKey="primary" />
                <ThemedText type="smallBold">{action.label}</ThemedText>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
  },
  balanceCard: {
    gap: Spacing.two,
    borderWidth: 0,
  },
  balanceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  balanceIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    flex: 1,
    minWidth: 0,
  },
  balanceText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  menuButton: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: Spacing.two },
  seeAllBtn: {
    minHeight: 28,
    justifyContent: 'center',
  },
  periodRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  periodChip: {
    minHeight: 32,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCard: { padding: 0, gap: 0, overflow: 'hidden' },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    minHeight: 56,
  },
  rowDetails: { flex: 1, minWidth: 0, gap: 2 },
  amountCol: {
    alignItems: 'flex-end',
    gap: 3,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  menuBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  menuCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: Radii.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuHeader: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 48,
  },
  pressed: { opacity: 0.72 },
});

import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing, type ThemeColor } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import type { MoneySource, MoneySourceType } from '@/database/repositories/money-sources';
import {
  createTransactionRepository,
  type Transaction,
  type TransactionType,
} from '@/database/repositories/transactions';
import { useTheme } from '@/hooks/use-theme';

const TYPE_LABEL: Record<MoneySourceType, string> = {
  bank: 'Bank account',
  cash: 'Cash',
  wallet: 'Wallet',
};

function formatDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function transactionTitle(tx: Transaction): string {
  if (tx.isVoided) {
    return `${tx.description ?? tx.category ?? tx.type} · Voided`;
  }
  if (tx.description) return tx.description;
  if (tx.type === 'expense') return tx.category ?? 'Expense';
  if (tx.type === 'transfer') return tx.direction === 'debit' ? 'Transfer out' : 'Transfer in';
  return 'Balance adjustment';
}

type SourceDetailModalProps = {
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
 * Per-source detail and activity sheet showing tracked balance, quick source
 * actions, and recent ledger transactions for the selected source.
 */
export function SourceDetailModal({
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

  const [activity, setActivity] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    transactionRepository
      .list({ sourceId: source.id, limit: 25 })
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
  }, [transactionRepository, source.id]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <IconBadge name={source.type} size={42} />
            <View style={styles.headerText}>
              <View style={styles.titleRow}>
                <ThemedText type="heading" numberOfLines={1}>
                  {source.name}
                </ThemedText>
                {source.isArchived && <StatusBadge label="Archived" tone="neutral" />}
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {`${TYPE_LABEL[source.type]} · ${source.currencyCode}`}
              </ThemedText>
            </View>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => [
              styles.closeButton,
              { backgroundColor: theme.backgroundElement },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="heading" themeColor="textSecondary">
              ×
            </ThemedText>
          </Pressable>
        </View>

        <Card style={styles.balanceCard}>
          <ThemedText type="label" themeColor="textSecondary">
            Tracked balance
          </ThemedText>
          <ThemedText
            type="amount"
            style={styles.tabularAmount}
            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
            {formatAmount(balanceMinor, source.currencyCode)}
          </ThemedText>
          <ThemedText type="label" themeColor="textSecondary">
            {`Opening balance: ${formatAmount(source.openingBalanceMinor, source.currencyCode)}`}
          </ThemedText>
        </Card>

        {!source.isArchived && (
          <View style={styles.actionsGrid}>
            <Button
              label={source.type === 'cash' ? 'Count cash' : 'Update balance'}
              onPress={onUpdateBalance}
              style={styles.actionButton}
            />
            {canTransfer && (
              <Button
                label="Transfer"
                variant="secondary"
                onPress={onTransfer}
                style={styles.actionButton}
              />
            )}
            <Button
              label="Edit details"
              variant="secondary"
              onPress={onEdit}
              style={styles.actionButton}
            />
            <Button
              label="Reconciliations"
              variant="secondary"
              onPress={onHistory}
              style={styles.actionButton}
            />
          </View>
        )}

        <View style={styles.section}>
          <SectionHeader
            title="Source activity"
            subtitle={activity.length > 0 ? `Latest ${activity.length}` : undefined}
          />

          {isLoading ? (
            <Card style={styles.messageCard}>
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.primary} />
                <ThemedText type="small" themeColor="textSecondary">
                  Loading activity…
                </ThemedText>
              </View>
            </Card>
          ) : loadError ? (
            <Card style={styles.messageCard}>
              <ThemedText themeColor="destructive" accessibilityRole="alert">
                {loadError}
              </ThemedText>
            </Card>
          ) : activity.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Expenses, transfers, and balance adjustments for this source will appear here."
            />
          ) : (
            <Card style={styles.listCard}>
              {activity.map((item, index) => {
                const iconColor: ThemeColor =
                  item.type === 'expense'
                    ? 'destructive'
                    : item.type === 'transfer'
                      ? 'info'
                      : 'warning';
                const amountColor: ThemeColor =
                  item.direction === 'credit'
                    ? 'positive'
                    : item.type === 'expense'
                      ? 'destructive'
                      : 'text';
                const typeTag: Record<TransactionType, string> = {
                  expense: item.category ?? 'Expense',
                  transfer: 'Transfer',
                  adjustment: 'Adjustment',
                };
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
                    <View style={[styles.rowIconBox, { backgroundColor: theme.backgroundElement }]}>
                      <AppIcon name={item.type} size={15} colorKey={iconColor} />
                    </View>
                    <View style={styles.rowDetails}>
                      <ThemedText type="smallBold" numberOfLines={1}>
                        {transactionTitle(item)}
                      </ThemedText>
                      <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                        {`${typeTag[item.type]} · ${formatDate(item.occurredAt)}`}
                      </ThemedText>
                    </View>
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
                  </View>
                );
              })}
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    flex: 1,
    minWidth: 0,
  },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  closeButton: {
    minWidth: 42,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.small,
  },
  pressed: { opacity: 0.72 },
  balanceCard: {
    borderRadius: Radii.small,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  actionButton: {
    flexGrow: 1,
    minWidth: 140,
  },
  section: { gap: Spacing.two },
  messageCard: { borderRadius: Radii.small, gap: Spacing.two },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  listCard: { borderRadius: Radii.small, padding: 0, gap: 0 },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    minHeight: 56,
  },
  rowIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowDetails: { flex: 1, minWidth: 0, gap: 2 },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { IconBadge } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ModalFormScaffold } from '@/components/ui/modal-sheet';
import { SectionHeader } from '@/components/ui/section-header';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { StatusBadge } from '@/components/ui/status-badge';
import { Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import type { MoneySource } from '@/database/repositories/money-sources';
import {
  createTransactionRepository,
  type Transaction,
} from '@/database/repositories/transactions';
import {
  getTransactionAccentColor,
  getTransactionAmountColor,
  getTransactionTitle,
  getTransactionTypeTag,
  SOURCE_TYPE_FULL_LABELS,
} from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import { formatIsoDateMedium } from '@/lib/date';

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
    <ModalFormScaffold
      title={source.name}
      subtitle={`${SOURCE_TYPE_FULL_LABELS[source.type]} · ${source.currencyCode}`}
      leading={<IconBadge name={source.type} size={42} />}
      keyboardAvoiding={false}
      onClose={onClose}>
      {source.isArchived && <StatusBadge label="Archived" tone="neutral" />}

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
          <LoadingCard message="Loading activity…" />
        ) : loadError ? (
          <ErrorCard message={loadError} />
        ) : activity.length === 0 ? (
          <EmptyState
            title="No activity yet"
            description="Expenses, transfers, and balance adjustments for this source will appear here."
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
    </ModalFormScaffold>
  );
}

const styles = StyleSheet.create({
  balanceCard: {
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
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

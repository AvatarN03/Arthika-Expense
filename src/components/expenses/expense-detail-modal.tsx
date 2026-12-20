import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { StatusBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import { Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createMoneySourceRepository, type MoneySource } from '@/database/repositories/money-sources';
import {
  createTransactionRepository,
  type Transaction,
  type TransactionType,
} from '@/database/repositories/transactions';
import { TRANSACTION_TYPE_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import { formatIsoDateTime } from '@/lib/date';

import { ThemedText } from '../themed-text';

type ExpenseDetailModalProps = {
  transactionId: string | null;
  onClose: () => void;
  onVoided: () => void;
};

const DETAIL_TITLES: Record<TransactionType, string> = {
  expense: 'Expense detail',
  income: 'Income detail',
  transfer: 'Transfer detail',
  adjustment: 'Adjustment detail',
};

function isReversalEntry(transaction: Transaction): boolean {
  if (transaction.type !== 'adjustment') return false;
  const desc = transaction.description ?? '';
  return desc.startsWith('Voided: ') || desc.startsWith('Reversal: ');
}

export function ExpenseDetailModal({ transactionId, onClose, onVoided }: ExpenseDetailModalProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const { defaultCurrency } = useAppPreferences();
  const { isPrivacyEnabled, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const repository = useMemo(() => createTransactionRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);

  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [source, setSource] = useState<MoneySource | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVoiding, setIsVoiding] = useState(false);
  const [confirmVoidOpen, setConfirmVoidOpen] = useState(false);

  useEffect(() => {
    if (!transactionId) return;
    let active = true;
    repository.getById(transactionId)
      .then(async (found) => {
        if (!active) return;
        setTransaction(found);
        if (found) {
          const foundSource = await sourceRepository.getById(found.sourceId).catch(() => null);
          if (!active) return;
          setSource(foundSource);
        } else {
          setSource(null);
        }
        setError(null);
        setIsLoading(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : 'Unable to load this entry.');
        setIsLoading(false);
      });
    return () => { active = false; };
  }, [repository, sourceRepository, transactionId]);

  async function handleConfirmVoid() {
    if (!transaction || isVoiding) return;
    setIsVoiding(true);
    setError(null);
    try {
      await repository.voidTransaction(transaction.id, 'Voided from detail');
      setConfirmVoidOpen(false);
      showToast('Entry voided and reversed.', 'info');
      onVoided();
      onClose();
    } catch (cause) {
      setConfirmVoidOpen(false);
      setError(cause instanceof Error ? cause.message : 'Unable to void this entry.');
    } finally {
      setIsVoiding(false);
    }
  }

  const currency = source?.currencyCode ?? defaultCurrency;
  const amountLabel = transaction
    ? formatSignedAmount(
        transaction.amountMinor,
        currency,
        transaction.direction === 'debit' ? '− ' : '+ ',
      )
    : '—';

  const typeLabel = transaction ? TRANSACTION_TYPE_LABELS[transaction.type] : 'Entry';
  const sheetTitle = transaction ? DETAIL_TITLES[transaction.type] : 'Activity detail';
  const isReversal = transaction ? isReversalEntry(transaction) : false;

  return (
    <>
      <BottomDrawerSheet
        visible={transactionId !== null}
        title={sheetTitle}
        heightPct="66.67%"
        closeDisabled={isVoiding}
        onClose={onClose}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          {isLoading ? (
            <LoadingCard message="Loading…" />
          ) : error ? (
            <ErrorCard message={error} actionLabel="Close" onAction={onClose} />
          ) : !transaction ? (
            <Card style={styles.messageCard}>
              <ThemedText type="small" themeColor="textSecondary">Entry not found.</ThemedText>
              <Button label="Close" variant="secondary" onPress={onClose} />
            </Card>
          ) : (
            <>
              <Card style={[styles.heroCard, { backgroundColor: theme.backgroundElement }]}>
                <View style={styles.heroTopRow}>
                  <ThemedText type="label" themeColor="textSecondary">Amount</ThemedText>
                  <StatusBadge
                    label={transaction.isVoided ? 'Voided' : isReversal ? 'Reversal' : 'Active'}
                    tone={
                      transaction.isVoided
                        ? 'destructive'
                        : isReversal
                          ? 'neutral'
                          : 'positive'
                    }
                  />
                </View>
                <ThemedText
                  type="title"
                  style={styles.tabularAmount}
                  accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                  {amountLabel}
                </ThemedText>
                {transaction.description?.trim() ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {transaction.description}
                  </ThemedText>
                ) : null}
              </Card>

              {transaction.isVoided && (
                <View
                  style={[
                    styles.infoBox,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: theme.border,
                    },
                  ]}>
                  <ThemedText type="label" themeColor="destructive">
                    What does voided mean?
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    This entry was canceled and offset by an opposite reversal entry. It stays here for your audit history, but no longer counts toward your balance or spending.
                  </ThemedText>
                </View>
              )}

              {!transaction.isVoided && isReversal && (
                <View
                  style={[
                    styles.infoBox,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: theme.border,
                    },
                  ]}>
                  <ThemedText type="label" themeColor="primary">
                    What is a reversal?
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    This entry was added automatically to cancel out a voided transaction (such as an EMI marked unpaid) so your tracked balance stays accurate.
                  </ThemedText>
                </View>
              )}

              <Card style={styles.detailCard}>
                <View style={styles.detailRow}>
                  <ThemedText type="small" themeColor="textSecondary">Type</ThemedText>
                  <ThemedText type="smallBold">{typeLabel}</ThemedText>
                </View>
                {(transaction.category || transaction.type === 'expense') && (
                  <View style={styles.detailRow}>
                    <ThemedText type="small" themeColor="textSecondary">Category</ThemedText>
                    <ThemedText type="smallBold">
                      {transaction.category ??
                        ((transaction.description ?? '').startsWith('EMI: ')
                          ? 'EMI'
                          : 'Uncategorized')}
                    </ThemedText>
                  </View>
                )}
                {source && (
                  <View style={styles.detailRow}>
                    <ThemedText type="small" themeColor="textSecondary">Source</ThemedText>
                    <ThemedText type="smallBold">{source.name}</ThemedText>
                  </View>
                )}
                <View style={styles.detailRow}>
                  <ThemedText type="small" themeColor="textSecondary">Occurred at</ThemedText>
                  <ThemedText type="smallBold">
                    {formatIsoDateTime(transaction.occurredAt)}
                  </ThemedText>
                </View>
                {transaction.paymentMethod && (
                  <View style={styles.detailRow}>
                    <ThemedText type="small" themeColor="textSecondary">Payment method</ThemedText>
                    <ThemedText type="smallBold">{transaction.paymentMethod}</ThemedText>
                  </View>
                )}
              </Card>

              {!transaction.isVoided && !isReversal && (
                <View style={styles.voidSection}>
                  <Button
                    label={isVoiding ? 'Voiding…' : `Void ${typeLabel.toLowerCase()}`}
                    variant="destructive"
                    onPress={() => setConfirmVoidOpen(true)}
                    disabled={isVoiding}
                    style={styles.voidButton}
                  />
                  <ThemedText type="label" themeColor="textSecondary" style={styles.voidHint}>
                    Cancels this entry and restores your balance with a reversal.
                  </ThemedText>
                </View>
              )}
            </>
          )}
        </ScrollView>
      </BottomDrawerSheet>

      <ConfirmDialog
        visible={confirmVoidOpen}
        title={`Void ${typeLabel.toLowerCase()}?`}
        message={
          transaction
            ? `Cancel "${transaction.description ?? typeLabel}" (${amountLabel})?\n\nA reversing entry will be created to restore your balance. Both records remain in your history.`
            : ''
        }
        confirmLabel={isVoiding ? 'Voiding…' : 'Void'}
        busy={isVoiding}
        onCancel={() => setConfirmVoidOpen(false)}
        onConfirm={() => {
          void handleConfirmVoid();
        }}
      />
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
  messageCard: { gap: Spacing.three, alignItems: 'flex-start' },
  heroCard: {
    gap: Spacing.one + 2,
    borderWidth: 0,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  infoBox: {
    gap: 4,
    padding: Spacing.three,
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  detailCard: { gap: Spacing.two },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
    alignItems: 'center',
  },
  voidSection: {
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingTop: Spacing.one,
  },
  voidButton: {
    minWidth: 180,
    paddingHorizontal: Spacing.five,
  },
  voidHint: {
    textAlign: 'center',
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});
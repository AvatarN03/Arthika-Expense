import { useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ModalFormScaffold } from '@/components/ui/modal-sheet';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createMoneySourceRepository, type MoneySource } from '@/database/repositories/money-sources';
import { createTransactionRepository, type Transaction } from '@/database/repositories/transactions';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { formatIsoDateTime } from '@/lib/date';

import { ThemedText } from '../themed-text';

type ExpenseDetailModalProps = {
  transactionId: string | null;
  onClose: () => void;
  onVoided: () => void;
};

export function ExpenseDetailModal({ transactionId, onClose, onVoided }: ExpenseDetailModalProps) {
  const reducedMotion = useReducedMotion();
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
        setError(cause instanceof Error ? cause.message : 'Unable to load this expense.');
        setIsLoading(false);
      });
    return () => { active = false; };
  }, [repository, sourceRepository, transactionId]);

  async function handleVoid() {
    if (!transaction || isVoiding) return;
    setIsVoiding(true);
    setError(null);
    try {
      await repository.voidTransaction(transaction.id, 'Voided from detail');
      onVoided();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to void this expense.');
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

  return (
    <Modal
      visible={transactionId !== null}
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      {transactionId !== null && (
        <ModalFormScaffold
          title="Expense detail"
          subtitle={transaction?.isVoided ? 'Voided' : 'Active'}
          keyboardAvoiding={false}
          onClose={onClose}
          closeDisabled={isVoiding}>
          {isLoading ? (
            <LoadingCard message="Loading…" />
          ) : error ? (
            <ErrorCard message={error} actionLabel="Close" onAction={onClose} />
          ) : !transaction ? (
            <Card style={styles.messageCard}>
              <ThemedText type="small" themeColor="textSecondary">Expense not found.</ThemedText>
              <Button label="Close" variant="secondary" onPress={onClose} />
            </Card>
          ) : (
            <>
              <Card style={styles.detailCard}>
                <ThemedText type="label" themeColor="textSecondary">Amount</ThemedText>
                <ThemedText
                  type="title"
                  style={styles.tabularAmount}
                  accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                  {amountLabel}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {transaction.description ?? 'No description'}
                </ThemedText>
              </Card>

              <Card style={styles.detailCard}>
                <View style={styles.detailRow}>
                  <ThemedText type="small" themeColor="textSecondary">Type</ThemedText>
                  <ThemedText type="smallBold">{transaction.type}</ThemedText>
                </View>
                {(transaction.category || transaction.type === 'expense') && (
                  <View style={styles.detailRow}>
                    <ThemedText type="small" themeColor="textSecondary">Category</ThemedText>
                    <ThemedText type="smallBold">
                      {transaction.category ?? 'Uncategorized'}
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
                  <ThemedText type="small" themeColor="textSecondary">Direction</ThemedText>
                  <ThemedText type="smallBold">{transaction.direction}</ThemedText>
                </View>
                <View style={styles.detailRow}>
                  <ThemedText type="small" themeColor="textSecondary">Occurred at</ThemedText>
                  <ThemedText type="smallBold">
                    {formatIsoDateTime(transaction.occurredAt)}
                  </ThemedText>
                </View>
                <View style={styles.detailRow}>
                  <ThemedText type="small" themeColor="textSecondary">Status</ThemedText>
                  <ThemedText type="smallBold" themeColor={transaction.isVoided ? 'destructive' : 'positive'}>
                    {transaction.isVoided ? 'Voided' : 'Active'}
                  </ThemedText>
                </View>
                {transaction.paymentMethod && (
                  <View style={styles.detailRow}>
                    <ThemedText type="small" themeColor="textSecondary">Payment method</ThemedText>
                    <ThemedText type="smallBold">{transaction.paymentMethod}</ThemedText>
                  </View>
                )}
              </Card>

              {!transaction.isVoided && (
                <Button
                  label={isVoiding ? 'Voiding…' : 'Void expense'}
                  variant="secondary"
                  onPress={handleVoid}
                  disabled={isVoiding}
                />
              )}
            </>
          )}
        </ModalFormScaffold>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  messageCard: { gap: Spacing.three, alignItems: 'flex-start' },
  detailCard: { gap: Spacing.two },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, alignItems: 'center' },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});
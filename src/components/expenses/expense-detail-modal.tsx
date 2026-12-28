import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { StatusBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import { Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createCategoryPreferencesRepository,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/database/repositories/category-preferences';
import {
  createIncomeCategoryPreferencesRepository,
  DEFAULT_INCOME_CATEGORIES,
} from '@/database/repositories/income-category-preferences';
import { createMoneySourceRepository, type MoneySource } from '@/database/repositories/money-sources';
import {
  createPaymentMethodPreferencesRepository,
  DEFAULT_PAYMENT_METHODS,
} from '@/database/repositories/payment-method-preferences';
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
  onUpdated?: () => void;
  onVoided: () => void;
};

const DETAIL_TITLES: Record<TransactionType, string> = {
  expense: 'Expense detail',
  income: 'Income detail',
  transfer: 'Transfer detail',
  adjustment: 'Adjustment detail',
};

const EDIT_TITLES: Record<TransactionType, string> = {
  expense: 'Edit expense',
  income: 'Edit income',
  transfer: 'Edit transfer',
  adjustment: 'Edit adjustment',
};

const NONE_OPTION_VALUE = '__none__';

function isReversalEntry(transaction: Transaction): boolean {
  if (transaction.type !== 'adjustment') return false;
  const desc = transaction.description ?? '';
  return desc.startsWith('Voided: ') || desc.startsWith('Reversal: ');
}

function mergeCurrentOption(values: readonly string[], current: string | null): string[] {
  const result = [...values];
  if (
    current &&
    !result.some((item) => item.toLowerCase() === current.toLowerCase())
  ) {
    result.unshift(current);
  }
  return result;
}

export function ExpenseDetailModal({
  transactionId,
  onClose,
  onUpdated,
  onVoided,
}: ExpenseDetailModalProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const { defaultCurrency, notifyDataChanged } = useAppPreferences();
  const { isPrivacyEnabled, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const repository = useMemo(() => createTransactionRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const expenseCategoryRepository = useMemo(
    () => createCategoryPreferencesRepository(client),
    [client],
  );
  const incomeCategoryRepository = useMemo(
    () => createIncomeCategoryPreferencesRepository(client),
    [client],
  );
  const paymentMethodRepository = useMemo(
    () => createPaymentMethodPreferencesRepository(client),
    [client],
  );

  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [source, setSource] = useState<MoneySource | null>(null);
  const [expenseCategories, setExpenseCategories] = useState<string[]>([
    ...DEFAULT_EXPENSE_CATEGORIES,
  ]);
  const [incomeCategories, setIncomeCategories] = useState<string[]>([
    ...DEFAULT_INCOME_CATEGORIES,
  ]);
  const [paymentMethods, setPaymentMethods] = useState<string[]>([
    ...DEFAULT_PAYMENT_METHODS,
  ]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [isVoiding, setIsVoiding] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<string | null>(null);
  const [paymentMethodInput, setPaymentMethodInput] = useState<string | null>(null);
  const [confirmVoidOpen, setConfirmVoidOpen] = useState(false);

  useEffect(() => {
    if (!transactionId) return;
    let active = true;
    Promise.all([
      repository.getById(transactionId),
      expenseCategoryRepository.listAll().catch(() => [...DEFAULT_EXPENSE_CATEGORIES]),
      incomeCategoryRepository.listAll().catch(() => [...DEFAULT_INCOME_CATEGORIES]),
      paymentMethodRepository.listAll().catch(() => [...DEFAULT_PAYMENT_METHODS]),
    ])
      .then(async ([found, loadedExpCats, loadedIncCats, loadedMethods]) => {
        if (!active) return;
        setTransaction(found);
        setExpenseCategories(loadedExpCats);
        setIncomeCategories(loadedIncCats);
        setPaymentMethods(loadedMethods);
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
  }, [
    repository,
    sourceRepository,
    expenseCategoryRepository,
    incomeCategoryRepository,
    paymentMethodRepository,
    transactionId,
  ]);

  function startEditing() {
    if (!transaction) return;
    setNoteInput(transaction.description ?? '');
    setCategoryInput(transaction.category);
    setPaymentMethodInput(transaction.paymentMethod);
    setEditError(null);
    setIsEditing(true);
  }

  function cancelEditing() {
    if (isSaving) return;
    setEditError(null);
    setIsEditing(false);
  }

  async function handleSaveEdit() {
    if (!transaction || isSaving) return;
    const trimmedNote = noteInput.trim();
    if (transaction.type === 'adjustment' && !trimmedNote) {
      setEditError('Adjustment note cannot be blank.');
      return;
    }
    setIsSaving(true);
    setEditError(null);
    try {
      const updated = await repository.updateMetadata(transaction.id, {
        description: trimmedNote || null,
        ...(transaction.type === 'expense' || transaction.type === 'income'
          ? {
              category: categoryInput,
              paymentMethod: paymentMethodInput,
            }
          : {}),
      });
      setTransaction(updated);
      setIsEditing(false);
      showToast('Entry updated.', 'positive');
      notifyDataChanged();
      onUpdated?.();
    } catch (cause) {
      setEditError(
        cause instanceof Error ? cause.message : 'Unable to update this entry.',
      );
    } finally {
      setIsSaving(false);
    }
  }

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
  const sheetTitle = transaction
    ? isEditing
      ? EDIT_TITLES[transaction.type]
      : DETAIL_TITLES[transaction.type]
    : 'Activity detail';
  const isReversal = transaction ? isReversalEntry(transaction) : false;
  const supportsCategoryAndMethod =
    transaction?.type === 'expense' || transaction?.type === 'income';
  const canEdit = Boolean(transaction && !transaction.isVoided && !isReversal);

  const categoryOptions = useMemo<SelectOption[]>(() => {
    if (!transaction || !supportsCategoryAndMethod) return [];
    const base =
      transaction.type === 'income' ? incomeCategories : expenseCategories;
    const merged = mergeCurrentOption(base, transaction.category);
    return [
      { value: NONE_OPTION_VALUE, label: 'Uncategorized' },
      ...merged.map((cat) => ({ value: cat, label: cat })),
    ];
  }, [transaction, supportsCategoryAndMethod, expenseCategories, incomeCategories]);

  const paymentMethodOptions = useMemo<SelectOption[]>(() => {
    if (!transaction || !supportsCategoryAndMethod) return [];
    const merged = mergeCurrentOption(paymentMethods, transaction.paymentMethod);
    return [
      { value: NONE_OPTION_VALUE, label: 'None' },
      ...merged.map((method) => ({ value: method, label: method })),
    ];
  }, [transaction, supportsCategoryAndMethod, paymentMethods]);

  const hasUnsavedChanges = useMemo(() => {
    if (!transaction || !isEditing) return false;
    const nextNote = noteInput.trim() || null;
    if (nextNote !== transaction.description) return true;
    if (supportsCategoryAndMethod) {
      if (categoryInput !== transaction.category) return true;
      if (paymentMethodInput !== transaction.paymentMethod) return true;
    }
    return false;
  }, [
    transaction,
    isEditing,
    noteInput,
    supportsCategoryAndMethod,
    categoryInput,
    paymentMethodInput,
  ]);

  return (
    <>
      <BottomDrawerSheet
        visible={transactionId !== null}
        title={sheetTitle}
        heightPct={isEditing ? '78%' : '66.67%'}
        closeDisabled={isVoiding || isSaving}
        onClose={() => {
          if (isEditing) {
            cancelEditing();
            return;
          }
          onClose();
        }}>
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

              {isEditing ? (
                <>
                  <View
                    style={[
                      styles.infoBox,
                      {
                        backgroundColor: theme.backgroundElement,
                        borderColor: theme.border,
                      },
                    ]}>
                    <ThemedText type="label" themeColor="textSecondary">
                      Amount, source, and date stay locked ({typeLabel}
                      {source ? ` · ${source.name}` : ''} · {formatIsoDateTime(transaction.occurredAt)}).
                      To change them, void this entry and record a new one.
                    </ThemedText>
                  </View>

                  <View style={styles.fieldGroup}>
                    <ThemedText type="label">
                      {transaction.type === 'adjustment' ? 'Note' : 'Note (optional)'}
                    </ThemedText>
                    <Input
                      value={noteInput}
                      onChangeText={(text) => {
                        setNoteInput(text);
                        if (editError) setEditError(null);
                      }}
                      placeholder={
                        transaction.type === 'transfer'
                          ? 'Applies to both transfer entries'
                          : 'Add a short note'
                      }
                      editable={!isSaving}
                      accessibilityLabel="Edit note"
                    />
                    {transaction.type === 'transfer' && (
                      <ThemedText type="label" themeColor="textSecondary">
                        Updating the note applies to both sides of this transfer.
                      </ThemedText>
                    )}
                  </View>

                  {supportsCategoryAndMethod && (
                    <>
                      <SelectDropdown
                        label="Category"
                        valueLabel={categoryInput ?? 'Uncategorized'}
                        placeholder="Uncategorized"
                        options={categoryOptions}
                        selectedValue={categoryInput ?? NONE_OPTION_VALUE}
                        disabled={isSaving}
                        onSelect={(value) =>
                          setCategoryInput(value === NONE_OPTION_VALUE ? null : value)
                        }
                      />

                      <SelectDropdown
                        label="Payment method"
                        valueLabel={paymentMethodInput ?? 'None'}
                        placeholder="None"
                        options={paymentMethodOptions}
                        selectedValue={paymentMethodInput ?? NONE_OPTION_VALUE}
                        disabled={isSaving}
                        onSelect={(value) =>
                          setPaymentMethodInput(value === NONE_OPTION_VALUE ? null : value)
                        }
                      />
                    </>
                  )}

                  {editError && (
                    <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
                      {editError}
                    </ThemedText>
                  )}

                  <View style={styles.editActions}>
                    <Button
                      label="Cancel"
                      variant="secondary"
                      onPress={cancelEditing}
                      disabled={isSaving}
                      style={styles.actionButton}
                    />
                    <Button
                      label={isSaving ? 'Saving…' : 'Save changes'}
                      onPress={() => {
                        void handleSaveEdit();
                      }}
                      disabled={isSaving || !hasUnsavedChanges}
                      style={styles.actionButton}
                    />
                  </View>
                </>
              ) : (
                <>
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

                  {canEdit && (
                    <View style={styles.voidSection}>
                      <View style={styles.actionRow}>
                        <Button
                          label="Edit"
                          variant="secondary"
                          onPress={startEditing}
                          disabled={isVoiding}
                          style={styles.actionButton}
                        />
                        <Button
                          label={isVoiding ? 'Voiding…' : `Void ${typeLabel.toLowerCase()}`}
                          variant="destructive"
                          onPress={() => setConfirmVoidOpen(true)}
                          disabled={isVoiding}
                          style={styles.actionButton}
                        />
                      </View>
                      <ThemedText type="label" themeColor="textSecondary" style={styles.voidHint}>
                        Edit updates note/category details. Void cancels and reverses your balance.
                      </ThemedText>
                    </View>
                  )}
                </>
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
            ? transaction.type === 'transfer'
              ? `Cancel "${transaction.description ?? typeLabel}" (${amountLabel})?\n\nBoth sides of this transfer will be voided and reversed to restore both source balances. History stays preserved.`
              : `Cancel "${transaction.description ?? typeLabel}" (${amountLabel})?\n\nA reversing entry will be created to restore your balance. Both records remain in your history.`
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
  fieldGroup: {
    gap: Spacing.one + 2,
  },
  actionRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    width: '100%',
  },
  editActions: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
  actionButton: {
    flex: 1,
  },
  voidSection: {
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingTop: Spacing.one,
  },
  voidHint: {
    textAlign: 'center',
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});
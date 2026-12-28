import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ExpenseDatePickerModal } from '@/components/expenses/expense-date-picker-modal';
import { AppIcon } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LowBalanceBanner } from '@/components/ui/low-balance-banner';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { useToast } from '@/components/ui/toast';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createCategoryPreferencesRepository,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/database/repositories/category-preferences';
import {
  createMoneySourceRepository,
  type MoneySource,
  type MoneySourceType,
} from '@/database/repositories/money-sources';
import { createSourceVisibilityRepository } from '@/database/repositories/source-visibility';
import {
  createPaymentMethodPreferencesRepository,
  DEFAULT_PAYMENT_METHODS,
} from '@/database/repositories/payment-method-preferences';
import {
  createTransactionRepository,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import { calculateBalancesForSources } from '@/domain/balance';
import { buildExpenseOccurredAt, validateExpense } from '@/domain/expense';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import {
  formatYyyyMmDdCompact,
  localTodayYyyyMmDd,
  shiftLocalDateYyyyMmDd,
} from '@/lib/date';
import {
  formatLiveAmountInput,
  getCurrencySymbol,
  parseMajorToMinor,
} from '@/lib/money';

import { ThemedText } from '../themed-text';

const DEFAULT_PAYMENT_METHOD_BY_SOURCE: Record<MoneySourceType, string> = {
  cash: 'Cash',
  wallet: 'UPI',
  bank: 'UPI',
  card: 'Card',
};

type AddExpenseFormProps = {
  onClose: () => void;
  onSaved?: () => void;
};

export function AddExpenseForm({ onClose, onSaved }: AddExpenseFormProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const { defaultCurrency, defaultSourceId, defaultPaymentMethod } = useAppPreferences();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const client = useDatabase();
  const categoryRepository = useMemo(() => createCategoryPreferencesRepository(client), [client]);
  const paymentMethodRepository = useMemo(
    () => createPaymentMethodPreferencesRepository(client),
    [client],
  );
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const sourceVisibilityRepository = useMemo(
    () => createSourceVisibilityRepository(client),
    [client],
  );
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([...DEFAULT_EXPENSE_CATEGORIES]);
  const [paymentMethods, setPaymentMethods] = useState<string[]>([...DEFAULT_PAYMENT_METHODS]);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(DEFAULT_EXPENSE_CATEGORIES[0]);
  const [dateInput, setDateInput] = useState(() => localTodayYyyyMmDd());
  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<string>('');
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const hasManualPaymentMethodRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      sourceRepository.list(),
      sourceVisibilityRepository.listHiddenIds(),
      transactionRepository.listLedgerEntries(),
      categoryRepository.listAll(),
      paymentMethodRepository.listAll(),
    ])
      .then(([rawList, hiddenIds, entries, loadedCategories, loadedMethods]) => {
        if (!active) return;
        const hiddenSet = new Set(hiddenIds);
        const list = rawList.filter((item) => !hiddenSet.has(item.id));
        setSources(list);
        setLedgerEntries(entries);
        setCategories(loadedCategories);
        setPaymentMethods(loadedMethods);
        setSourcesError(null);
        if (list.length > 0) {
          setSourceId((current) => {
            const preferredSource =
              defaultSourceId && list.some((s) => s.id === defaultSourceId)
                ? defaultSourceId
                : list[0].id;
            const nextId = current ?? preferredSource;
            const initialSource = list.find((s) => s.id === nextId) ?? list[0];
            if (!hasManualPaymentMethodRef.current && initialSource) {
              const preferredMethod =
                defaultPaymentMethod &&
                loadedMethods.some(
                  (m) => m.toLowerCase() === defaultPaymentMethod.toLowerCase(),
                )
                  ? loadedMethods.find(
                      (m) => m.toLowerCase() === defaultPaymentMethod.toLowerCase(),
                    )
                  : undefined;
              setPaymentMethod(
                preferredMethod ?? DEFAULT_PAYMENT_METHOD_BY_SOURCE[initialSource.type],
              );
            }
            return nextId;
          });
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setSourcesError(cause instanceof Error ? cause.message : 'Unable to load money sources.');
      });
    return () => { active = false; };
  }, [
    sourceRepository,
    sourceVisibilityRepository,
    transactionRepository,
    categoryRepository,
    paymentMethodRepository,
    defaultSourceId,
    defaultPaymentMethod,
  ]);

  const balanceById = useMemo(() => {
    const tracked = calculateBalancesForSources(sources, ledgerEntries);
    return new Map(tracked.sources.map((item) => [item.sourceId, item.balanceMinor]));
  }, [sources, ledgerEntries]);

  function resetDirtyState() {
    setError(null);
  }

  function handleSelectSource(nextSourceId: string) {
    setSourceId(nextSourceId);
    const chosen = sources.find((s) => s.id === nextSourceId);
    if (chosen) {
      if (amount) {
        setAmount(formatLiveAmountInput(amount, chosen.currencyCode));
      }
      if (!hasManualPaymentMethodRef.current && !defaultPaymentMethod) {
        setPaymentMethod(DEFAULT_PAYMENT_METHOD_BY_SOURCE[chosen.type]);
      }
    }
    resetDirtyState();
  }

  async function handleSave() {
    if (savingRef.current) return;

    if (!sourceId) {
      setError('Select a money source for this expense.');
      return;
    }

    if (!paymentMethod.trim()) {
      setError('Select a payment method for this expense.');
      return;
    }

    const cleanedAmount = amount.replace(/,/g, '');
    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(cleanedAmount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid expense amount.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Enter a positive expense amount.');
      return;
    }

    let occurredAt: string;
    try {
      occurredAt = buildExpenseOccurredAt(dateInput);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid expense date.');
      return;
    }

    const trimmedTitle = titleInput.trim();
    const trimmedNotes = descriptionInput.trim();
    const combinedDescription =
      trimmedTitle && trimmedNotes
        ? `${trimmedTitle} — ${trimmedNotes}`
        : trimmedTitle || trimmedNotes || null;

    savingRef.current = true;
    setIsSaving(true);
    setError(null);
    try {
      const expense = validateExpense({
        amountMinor,
        sourceId,
        occurredAt,
        category,
        description: combinedDescription,
        paymentMethod: paymentMethod.trim(),
      });
      await transactionRepository.createExpense(expense);
      showToast('Expense saved.', 'positive');
      onSaved?.();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this expense.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  const selectedSource = sources.find((s) => s.id === sourceId) ?? sources[0];
  const activeCurrency = selectedSource?.currencyCode ?? defaultCurrency;
  const currencySymbol = getCurrencySymbol(activeCurrency);
  const selectedBalanceMinor = selectedSource
    ? (balanceById.get(selectedSource.id) ?? selectedSource.openingBalanceMinor)
    : 0;
  const parsedAmountMinor = useMemo(() => {
    const cleaned = amount.replace(/,/g, '');
    if (!cleaned.trim()) return null;
    try {
      const value = parseMajorToMinor(cleaned);
      return value > 0 ? value : null;
    } catch {
      return null;
    }
  }, [amount]);
  const hasLowBalanceWarning =
    Boolean(selectedSource) &&
    parsedAmountMinor !== null &&
    parsedAmountMinor > selectedBalanceMinor;

  const todayDate = shiftLocalDateYyyyMmDd(0);
  const yesterdayDate = shiftLocalDateYyyyMmDd(-1);
  const isCustomDate = dateInput !== todayDate && dateInput !== yesterdayDate;

  const sourceOptions: SelectOption[] = useMemo(
    () =>
      sources.map((item) => {
        const bal = balanceById.get(item.id) ?? item.openingBalanceMinor;
        return {
          value: item.id,
          label: item.name,
          subtitle: SOURCE_TYPE_LABELS[item.type],
          trailing: isPrivacyEnabled ? '••••' : formatAmount(bal, item.currencyCode),
          icon: item.type,
        };
      }),
    [sources, balanceById, formatAmount, isPrivacyEnabled],
  );

  const categoryOptions: SelectOption[] = useMemo(
    () => categories.map((item) => ({ value: item, label: item })),
    [categories],
  );

  const paymentOptions: SelectOption[] = useMemo(
    () => paymentMethods.map((item) => ({ value: item, label: item })),
    [paymentMethods],
  );

  const dateOptions: SelectOption[] = useMemo(
    () => [
      { value: 'today', label: 'Today', subtitle: formatYyyyMmDdCompact(todayDate) },
      {
        value: 'yesterday',
        label: 'Yesterday',
        subtitle: formatYyyyMmDdCompact(yesterdayDate),
      },
      {
        value: 'custom',
        label: isCustomDate ? formatYyyyMmDdCompact(dateInput) : 'Custom date…',
        icon: 'calendar',
      },
    ],
    [todayDate, yesterdayDate, isCustomDate, dateInput],
  );

  const selectedDateKey =
    dateInput === todayDate
      ? 'today'
      : dateInput === yesterdayDate
        ? 'yesterday'
        : 'custom';
  const dateDisplayLabel =
    selectedDateKey === 'today'
      ? 'Today'
      : selectedDateKey === 'yesterday'
        ? 'Yesterday'
        : formatYyyyMmDdCompact(dateInput);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card style={styles.amountCard}>
            <ThemedText type="label" themeColor="textSecondary">
              Amount
            </ThemedText>
            <View style={styles.amountRow}>
              <ThemedText type="amount" style={styles.currencyPrefix}>
                {currencySymbol}
              </ThemedText>
              <TextInput
                value={amount}
                onChangeText={(value) => {
                  setAmount(formatLiveAmountInput(value, activeCurrency));
                  resetDirtyState();
                }}
                editable={!isSaving}
                keyboardType="decimal-pad"
                autoFocus
                placeholder="0"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Expense amount"
                style={[styles.amountInput, { color: theme.text }]}
              />
            </View>

            {selectedSource && (
              <ThemedText
                type="label"
                themeColor={hasLowBalanceWarning ? 'warning' : 'textSecondary'}
                style={[styles.sourceCornerBalance, styles.tabularAmount]}
                numberOfLines={1}
                accessibilityLabel={isPrivacyEnabled ? 'Source balance hidden' : undefined}>
                {`${selectedSource.name}: ${formatAmount(selectedBalanceMinor, selectedSource.currencyCode)}`}
              </ThemedText>
            )}

            {hasLowBalanceWarning && selectedSource && parsedAmountMinor !== null && (
              <LowBalanceBanner
                message={`Exceeds ${selectedSource.name}'s balance (${formatAmount(selectedBalanceMinor, selectedSource.currencyCode)}).`}
              />
            )}
          </Card>

          {sourcesError && (
            <ThemedText themeColor="destructive" accessibilityRole="alert">
              {sourcesError}
            </ThemedText>
          )}

          <View style={styles.twoColRow}>
            <View style={styles.col}>
              <SelectDropdown
                label="Money source"
                valueLabel={selectedSource?.name ?? null}
                placeholder={sources.length === 0 ? 'Add source' : 'Select source'}
                icon={selectedSource?.type ?? 'bank'}
                options={sourceOptions}
                selectedValue={sourceId}
                disabled={isSaving || Boolean(sourcesError)}
                onSelect={handleSelectSource}
              />
            </View>
            <View style={styles.col}>
              <SelectDropdown
                label="Category"
                valueLabel={category}
                placeholder="Category"
                icon="category"
                options={categoryOptions}
                selectedValue={category}
                disabled={isSaving}
                onSelect={(value) => {
                  setCategory(value);
                  resetDirtyState();
                }}
              />
            </View>
          </View>

          <View style={styles.twoColRow}>
            <View style={styles.col}>
              <SelectDropdown
                label="Payment method"
                valueLabel={paymentMethod || null}
                placeholder="Method"
                icon="wallet"
                options={paymentOptions}
                selectedValue={paymentMethod || null}
                disabled={isSaving}
                onSelect={(value) => {
                  hasManualPaymentMethodRef.current = true;
                  setPaymentMethod(value);
                  resetDirtyState();
                }}
              />
            </View>
            <View style={styles.col}>
              <SelectDropdown
                label="Date"
                valueLabel={dateDisplayLabel}
                placeholder="Date"
                icon="calendar"
                options={dateOptions}
                selectedValue={selectedDateKey}
                disabled={isSaving}
                onSelect={(value) => {
                  if (value === 'today') {
                    setDateInput(todayDate);
                    resetDirtyState();
                  } else if (value === 'yesterday') {
                    setDateInput(yesterdayDate);
                    resetDirtyState();
                  } else {
                    setDatePickerVisible(true);
                  }
                }}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Pressable
              onPress={() => setShowAdvanced((value) => !value)}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityState={{ expanded: showAdvanced }}
              style={({ pressed }) => [
                styles.advancedToggle,
                { borderColor: theme.border, backgroundColor: theme.surface },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" themeColor="primary">
                Advanced (optional)
              </ThemedText>
              <AppIcon name={showAdvanced ? 'chevron-up' : 'chevron-down'} size={16} colorKey="primary" />
            </Pressable>

            {showAdvanced && (
              <Card style={styles.advancedBox}>
                <View style={styles.fieldGroup}>
                  <ThemedText type="label">Title</ThemedText>
                  <Input
                    value={titleInput}
                    onChangeText={(value) => {
                      setTitleInput(value);
                      resetDirtyState();
                    }}
                    editable={!isSaving}
                    placeholder="e.g. Weekly groceries"
                    accessibilityLabel="Expense title"
                  />
                </View>
                <View style={styles.fieldGroup}>
                  <ThemedText type="label">Description</ThemedText>
                  <Input
                    value={descriptionInput}
                    onChangeText={(value) => {
                      setDescriptionInput(value);
                      resetDirtyState();
                    }}
                    editable={!isSaving}
                    placeholder="Optional notes"
                    multiline
                    numberOfLines={2}
                    accessibilityLabel="Expense description"
                    style={styles.descriptionInput}
                  />
                </View>
              </Card>
            )}
          </View>

          {error && (
            <ThemedText themeColor="destructive" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}

          <Button
            label={isSaving ? 'Saving…' : 'Save expense'}
            onPress={handleSave}
            disabled={isSaving}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <ExpenseDatePickerModal
        key={isDatePickerVisible ? dateInput : 'closed'}
        visible={isDatePickerVisible}
        selectedDate={dateInput}
        todayDate={todayDate}
        onSelectDate={(cellDate) => {
          setDateInput(cellDate);
          resetDirtyState();
        }}
        onClose={() => setDatePickerVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  keyboardView: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.five,
  },
  pressed: { opacity: 0.72 },
  amountCard: {
    gap: Spacing.one + 2,
  },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  currencyPrefix: { fontFamily: FontFamilies.bold },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FontFamilies.bold,
    fontSize: 32,
    lineHeight: 38,
    padding: 0,
    fontVariant: ['tabular-nums'],
  },
  sourceCornerBalance: {
    alignSelf: 'flex-end',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
  fieldGroup: { gap: Spacing.one + 2 },
  advancedToggle: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  advancedBox: {
    gap: Spacing.two,
  },
  descriptionInput: { minHeight: 60, textAlignVertical: 'top' },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

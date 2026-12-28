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
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { useToast } from '@/components/ui/toast';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { useDatabase } from '@/database/database-provider';
import {
  createIncomeCategoryPreferencesRepository,
  DEFAULT_INCOME_CATEGORIES,
} from '@/database/repositories/income-category-preferences';
import {
  createMoneySourceRepository,
  type MoneySource,
} from '@/database/repositories/money-sources';
import { createTransactionRepository } from '@/database/repositories/transactions';
import { buildExpenseOccurredAt, validateExpense } from '@/domain/expense';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import {
  formatYyyyMmDdCompact,
  localTodayYyyyMmDd,
  shiftLocalDateYyyyMmDd,
} from '@/lib/date';
import { formatLiveAmountInput, getCurrencySymbol, parseMajorToMinor } from '@/lib/money';

type AddIncomeFormProps = {
  visible?: boolean;
  onClose: () => void;
  onSaved?: () => void;
};

export function AddIncomeForm({
  visible = true,
  onClose,
  onSaved,
}: AddIncomeFormProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const { defaultCurrency, defaultSourceId } = useAppPreferences();
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const incomeCategoryRepository = useMemo(
    () => createIncomeCategoryPreferencesRepository(client),
    [client],
  );
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<string[]>([
    ...DEFAULT_INCOME_CATEGORIES,
  ]);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(DEFAULT_INCOME_CATEGORIES[0]);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [dateInput, setDateInput] = useState(() => localTodayYyyyMmDd());
  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [descriptionInput, setDescriptionInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([sourceRepository.list(), incomeCategoryRepository.listAll()])
      .then(([list, loadedCategories]) => {
        if (!active) return;
        setSources(list);
        setSourcesError(null);
        setSourceId((current) => {
          if (current) return current;
          if (defaultSourceId && list.some((s) => s.id === defaultSourceId)) {
            return defaultSourceId;
          }
          return list[0]?.id ?? null;
        });
        if (loadedCategories.length > 0) {
          setIncomeCategories(loadedCategories);
          setCategory((current) =>
            loadedCategories.includes(current) ? current : loadedCategories[0],
          );
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setSourcesError(
          cause instanceof Error ? cause.message : 'Unable to load money sources.',
        );
      });
    return () => {
      active = false;
    };
  }, [sourceRepository, incomeCategoryRepository, defaultSourceId]);

  const selectedSource = sources.find((s) => s.id === sourceId) ?? null;
  const activeCurrency = selectedSource?.currencyCode ?? defaultCurrency;
  const currencySymbol = getCurrencySymbol(activeCurrency);
  const today = localTodayYyyyMmDd();
  const yesterday = shiftLocalDateYyyyMmDd(-1);
  const dateDisplay =
    dateInput === today
      ? `Today · ${formatYyyyMmDdCompact(dateInput)}`
      : dateInput === yesterday
        ? `Yesterday · ${formatYyyyMmDdCompact(dateInput)}`
        : formatYyyyMmDdCompact(dateInput);

  const sourceOptions = useMemo<SelectOption[]>(
    () =>
      sources.map((source) => ({
        value: source.id,
        label: source.name,
        subtitle: `${SOURCE_TYPE_LABELS[source.type]} · ${source.currencyCode}`,
      })),
    [sources],
  );

  const categoryOptions = useMemo<SelectOption[]>(
    () => incomeCategories.map((item) => ({ value: item, label: item })),
    [incomeCategories],
  );

  async function handleSave() {
    if (savingRef.current) return;
    setError(null);

    if (!sourceId) {
      setError('Add or select a money source first.');
      return;
    }

    const cleanedAmount = amount.replace(/,/g, '');
    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(cleanedAmount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid amount.');
      return;
    }

    let occurredAt: string;
    try {
      occurredAt = buildExpenseOccurredAt(dateInput);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid date.');
      return;
    }

    try {
      validateExpense({
        amountMinor,
        sourceId,
        occurredAt,
        category,
        description: descriptionInput.trim() || null,
        paymentMethod: null,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your income details.');
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    try {
      await transactionRepository.createIncome({
        amountMinor,
        sourceId,
        occurredAt,
        category,
        description: descriptionInput.trim() || null,
      });
      showToast('Income recorded.', 'positive');
      onSaved?.();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save income.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <>
      <BottomDrawerSheet
        visible={visible}
        title="Add income"
        heightPct="76%"
        closeDisabled={isSaving}
        onClose={onClose}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}>
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <View
              style={[
                styles.amountCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}>
              <ThemedText type="label" themeColor="textSecondary">
                Amount received
              </ThemedText>
              <View style={styles.amountRow}>
                <ThemedText
                  type="title"
                  themeColor="positive"
                  style={styles.currencySymbol}>
                  {currencySymbol}
                </ThemedText>
                <TextInput
                  value={amount}
                  onChangeText={(value) => {
                    setAmount(formatLiveAmountInput(value, activeCurrency));
                    setError(null);
                  }}
                  placeholder="0"
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="decimal-pad"
                  autoFocus
                  selectionColor={theme.positive}
                  accessibilityLabel="Income amount"
                  style={[styles.amountInput, { color: theme.text }]}
                />
              </View>
            </View>

            <SelectDropdown
              label="Category"
              valueLabel={category}
              selectedValue={category}
              options={categoryOptions}
              onSelect={(value) => {
                setCategory(value);
                setError(null);
              }}
              placeholder="Select category"
            />

            {sourcesError ? (
              <Card>
                <ThemedText type="small" themeColor="destructive">
                  {sourcesError}
                </ThemedText>
              </Card>
            ) : sources.length === 0 ? (
              <Card>
                <ThemedText type="small" themeColor="textSecondary">
                  Add a money source first before recording income.
                </ThemedText>
              </Card>
            ) : (
              <SelectDropdown
                label="Received into"
                valueLabel={selectedSource?.name ?? null}
                selectedValue={sourceId}
                options={sourceOptions}
                onSelect={(value) => {
                  setSourceId(value);
                  const nextSource = sources.find((s) => s.id === value);
                  if (nextSource && amount) {
                    setAmount(formatLiveAmountInput(amount, nextSource.currencyCode));
                  }
                  setError(null);
                }}
                placeholder="Select money source"
              />
            )}

            <View style={styles.section}>
              <ThemedText type="label" themeColor="textSecondary">
                Date
              </ThemedText>
              <Pressable
                onPress={() => setDatePickerVisible(true)}
                accessibilityRole="button"
                accessibilityLabel={`Date: ${dateDisplay}`}
                style={({ pressed }) => [
                  styles.dateButton,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                  pressed && styles.pressed,
                ]}>
                <AppIcon name="calendar" size={16} colorKey="primary" />
                <ThemedText type="smallBold" style={styles.dateText}>
                  {dateDisplay}
                </ThemedText>
                <AppIcon name="chevron-down" size={14} colorKey="textSecondary" />
              </Pressable>
            </View>

            <View style={styles.section}>
              <ThemedText type="label" themeColor="textSecondary">
                Note (optional)
              </ThemedText>
              <Input
                value={descriptionInput}
                onChangeText={setDescriptionInput}
                placeholder="e.g. Monthly salary, client invoice…"
                returnKeyType="done"
              />
            </View>

            {error && (
              <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
                {error}
              </ThemedText>
            )}

            <View style={styles.footer}>
              <Button
                label={isSaving ? 'Saving…' : 'Save income'}
                onPress={() => {
                  void handleSave();
                }}
                disabled={isSaving || sources.length === 0}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </BottomDrawerSheet>

      <ExpenseDatePickerModal
        visible={isDatePickerVisible}
        selectedDate={dateInput}
        todayDate={today}
        onSelectDate={(value) => {
          setDateInput(value);
          setError(null);
        }}
        onClose={() => setDatePickerVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.five,
  },
  amountCard: {
    borderRadius: Radii.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  currencySymbol: {
    fontSize: 28,
    lineHeight: 34,
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FontFamilies.bold,
    fontSize: 32,
    lineHeight: 38,
    fontVariant: ['tabular-nums'],
    paddingVertical: 4,
  },
  section: {
    gap: Spacing.one + 2,
  },
  dateButton: {
    minHeight: 46,
    borderRadius: Radii.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  dateText: {
    flex: 1,
  },
  footer: {
    paddingTop: Spacing.one,
  },
  pressed: { opacity: 0.72 },
});

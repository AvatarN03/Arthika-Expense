import { useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing } from '@/constants/theme';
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
import { calculateTrackedBalances } from '@/domain/balance';
import { buildExpenseOccurredAt, localDateString, validateExpense } from '@/domain/expense';
import { useTheme } from '@/hooks/use-theme';
import { getCurrencySymbol, parseMajorToMinor } from '@/lib/money';

import { ThemedText } from '../themed-text';

const DEFAULT_PAYMENT_METHOD_BY_SOURCE: Record<MoneySourceType, string> = {
  cash: 'Cash',
  wallet: 'UPI',
  bank: 'UPI',
};

const WEEKDAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function shiftDateInput(daysOffset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  return localDateString(date);
}

function formatShortDate(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  if (!y || !m || !d) return yyyyMmDd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function buildCalendarGrid(year: number, monthIndex: number): (number | null)[] {
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

type SelectOption = {
  value: string;
  label: string;
  subtitle?: string;
  trailing?: string;
  icon?: AppIconName;
};

function SelectDropdown({
  label,
  valueLabel,
  placeholder,
  icon,
  options,
  selectedValue,
  disabled,
  onSelect,
}: {
  label: string;
  valueLabel: string | null;
  placeholder: string;
  icon?: AppIconName;
  options: SelectOption[];
  selectedValue: string | null;
  disabled?: boolean;
  onSelect: (value: string) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.fieldGroup}>
      <ThemedText type="label">{label}</ThemedText>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled || options.length === 0}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${valueLabel ?? placeholder}`}
        style={({ pressed }) => [
          styles.selectTrigger,
          {
            backgroundColor: theme.surface,
            borderColor: valueLabel ? theme.primary : theme.border,
          },
          pressed && styles.pressed,
          (disabled || options.length === 0) && styles.disabled,
        ]}>
        <View style={styles.selectTriggerLeft}>
          {icon && (
            <View style={[styles.selectIconBox, { backgroundColor: theme.backgroundSelected }]}>
              <AppIcon name={icon} size={15} colorKey="primary" />
            </View>
          )}
          <ThemedText
            type="smallBold"
            themeColor={valueLabel ? 'text' : 'textSecondary'}
            numberOfLines={1}>
            {valueLabel ?? placeholder}
          </ThemedText>
        </View>
        <ThemedText type="smallBold" themeColor="primary">
          ▾
        </ThemedText>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.dialogBackdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.dialogCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <ThemedText type="smallBold" style={styles.dialogTitle}>
              {label}
            </ThemedText>
            <ScrollView style={styles.dialogScroll} bounces={false}>
              {options.map((opt, index) => {
                const selected = selectedValue === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      onSelect(opt.value);
                      setOpen(false);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.dialogOption,
                      index > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: theme.border,
                      },
                      selected && { backgroundColor: theme.backgroundSelected },
                      pressed && styles.pressed,
                    ]}>
                    <View style={styles.dialogOptionLeft}>
                      {opt.icon && (
                        <AppIcon
                          name={opt.icon}
                          size={16}
                          colorKey={selected ? 'primary' : 'textSecondary'}
                        />
                      )}
                      <View style={styles.dialogOptionText}>
                        <ThemedText
                          type={selected ? 'smallBold' : 'small'}
                          themeColor={selected ? 'primary' : 'text'}
                          numberOfLines={1}>
                          {opt.label}
                        </ThemedText>
                        {opt.subtitle && (
                          <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                            {opt.subtitle}
                          </ThemedText>
                        )}
                      </View>
                    </View>
                    <View style={styles.dialogOptionRight}>
                      {opt.trailing && (
                        <ThemedText
                          type="smallBold"
                          themeColor={selected ? 'primary' : 'textSecondary'}
                          style={styles.tabularAmount}>
                          {opt.trailing}
                        </ThemedText>
                      )}
                      {selected && (
                        <View style={[styles.selectedDot, { backgroundColor: theme.primary }]} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

type AddExpenseFormProps = {
  onClose: () => void;
};

export function AddExpenseForm({ onClose }: AddExpenseFormProps) {
  const theme = useTheme();
  const { defaultCurrency } = useAppPreferences();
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
  const [dateInput, setDateInput] = useState(() => localDateString());
  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [paymentMethod, setPaymentMethod] = useState<string>('');
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [descriptionInput, setDescriptionInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const hasManualPaymentMethodRef = useRef(false);

  const dragResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !isSaving,
        onMoveShouldSetPanResponder: (_, gesture) =>
          !isSaving && gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_, gesture) => {
          if (!isSaving && (gesture.dy > 48 || gesture.vy > 0.55)) {
            onClose();
          }
        },
      }),
    [isSaving, onClose],
  );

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
            const nextId = current ?? list[0].id;
            const initialSource = list.find((s) => s.id === nextId) ?? list[0];
            if (!hasManualPaymentMethodRef.current && initialSource) {
              setPaymentMethod(DEFAULT_PAYMENT_METHOD_BY_SOURCE[initialSource.type]);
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
  }, [sourceRepository, sourceVisibilityRepository, transactionRepository, categoryRepository, paymentMethodRepository]);

  const balanceById = useMemo(() => {
    const activeIds = new Set(sources.map((s) => s.id));
    const tracked = calculateTrackedBalances(
      sources,
      ledgerEntries.filter((entry) => activeIds.has(entry.sourceId)),
    );
    return new Map(tracked.sources.map((item) => [item.sourceId, item.balanceMinor]));
  }, [sources, ledgerEntries]);

  function resetDirtyState() {
    setError(null);
    setSaved(false);
  }

  function handleSelectSource(nextSourceId: string) {
    setSourceId(nextSourceId);
    const chosen = sources.find((s) => s.id === nextSourceId);
    if (chosen && !hasManualPaymentMethodRef.current) {
      setPaymentMethod(DEFAULT_PAYMENT_METHOD_BY_SOURCE[chosen.type]);
    }
    resetDirtyState();
  }

  async function handleSave() {
    if (savingRef.current) return;

    if (!sourceId) {
      setError('Select a money source for this expense.');
      setSaved(false);
      return;
    }

    if (!paymentMethod.trim()) {
      setError('Select a payment method for this expense.');
      setSaved(false);
      return;
    }

    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(amount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid expense amount.');
      setSaved(false);
      return;
    }
    if (amountMinor <= 0) {
      setError('Enter a positive expense amount.');
      setSaved(false);
      return;
    }

    let occurredAt: string;
    try {
      occurredAt = buildExpenseOccurredAt(dateInput);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid expense date.');
      setSaved(false);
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
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this expense.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  const selectedSource = sources.find((s) => s.id === sourceId) ?? sources[0];
  const currencySymbol = getCurrencySymbol(selectedSource?.currencyCode ?? defaultCurrency);
  const selectedBalanceMinor = selectedSource
    ? (balanceById.get(selectedSource.id) ?? selectedSource.openingBalanceMinor)
    : 0;
  const parsedAmountMinor = useMemo(() => {
    if (!amount.trim()) return null;
    try {
      const value = parseMajorToMinor(amount);
      return value > 0 ? value : null;
    } catch {
      return null;
    }
  }, [amount]);
  const hasLowBalanceWarning =
    Boolean(selectedSource) &&
    parsedAmountMinor !== null &&
    parsedAmountMinor > selectedBalanceMinor;

  const todayDate = shiftDateInput(0);
  const yesterdayDate = shiftDateInput(-1);
  const isCustomDate = dateInput !== todayDate && dateInput !== yesterdayDate;

  const sourceOptions: SelectOption[] = useMemo(
    () =>
      sources.map((item) => {
        const bal = balanceById.get(item.id) ?? item.openingBalanceMinor;
        return {
          value: item.id,
          label: item.name,
          subtitle: item.type.charAt(0).toUpperCase() + item.type.slice(1),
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

  const calendarCells = useMemo(
    () => buildCalendarGrid(calendarMonth.year, calendarMonth.monthIndex),
    [calendarMonth],
  );
  const calendarHeaderLabel = new Date(
    calendarMonth.year,
    calendarMonth.monthIndex,
    1,
  ).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  function openDatePicker() {
    const [y, m] = dateInput.split('-').map(Number);
    if (y && m) {
      setCalendarMonth({ year: y, monthIndex: m - 1 });
    }
    setDatePickerVisible(true);
  }

  function shiftCalendarMonth(delta: number) {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: next.getFullYear(), monthIndex: next.getMonth() };
    });
  }

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.screen, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
        style={styles.keyboardView}>
        <View {...dragResponder.panHandlers} style={styles.handleWrap}>
          <Pressable
            onPress={onClose}
            disabled={isSaving}
            accessibilityRole="button"
            accessibilityLabel="Drag down or tap to close Add expense"
            style={styles.handleHitArea}>
            <View style={[styles.dragHandle, { backgroundColor: theme.border }]} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="heading">Add expense</ThemedText>

          <Card style={styles.amountCard}>
            <View style={styles.amountSplitRow}>
              <View style={styles.amountLeft}>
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
                      setAmount(value);
                      resetDirtyState();
                    }}
                    editable={!isSaving}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={theme.textSecondary}
                    accessibilityLabel="Expense amount"
                    style={[styles.amountInput, { color: theme.text }]}
                  />
                </View>
              </View>

              {selectedSource && (
                <View
                  style={[
                    styles.sourceSummaryChip,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: hasLowBalanceWarning ? theme.warning : theme.border,
                    },
                  ]}>
                  <View style={styles.sourceSummaryTop}>
                    <AppIcon name={selectedSource.type} size={13} colorKey="primary" />
                    <ThemedText type="label" numberOfLines={1} style={styles.sourceSummaryName}>
                      {selectedSource.name}
                    </ThemedText>
                  </View>
                  <ThemedText
                    type="label"
                    themeColor={hasLowBalanceWarning ? 'warning' : 'textSecondary'}
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Source balance hidden' : undefined}>
                    {formatAmount(selectedBalanceMinor, selectedSource.currencyCode)}
                  </ThemedText>
                </View>
              )}
            </View>

            {hasLowBalanceWarning && selectedSource && parsedAmountMinor !== null && (
              <View
                style={[
                  styles.warningBanner,
                  { backgroundColor: theme.backgroundElement, borderColor: theme.warning },
                ]}>
                <StatusBadge label="Low balance" tone="warning" />
                <ThemedText type="label" themeColor="warning" style={styles.warningText}>
                  {`Exceeds ${selectedSource.name}'s balance (${formatAmount(selectedBalanceMinor, selectedSource.currencyCode)}).`}
                </ThemedText>
              </View>
            )}
          </Card>

          {sourcesError ? (
            <ThemedText themeColor="destructive" accessibilityRole="alert">
              {sourcesError}
            </ThemedText>
          ) : (
            <SelectDropdown
              label="Money source"
              valueLabel={
                selectedSource
                  ? `${selectedSource.name} (${formatAmount(selectedBalanceMinor, selectedSource.currencyCode)})`
                  : null
              }
              placeholder={sources.length === 0 ? 'Add a money source first' : 'Select money source'}
              icon={selectedSource?.type ?? 'bank'}
              options={sourceOptions}
              selectedValue={sourceId}
              disabled={isSaving}
              onSelect={handleSelectSource}
            />
          )}

          <SelectDropdown
            label="Category"
            valueLabel={category}
            placeholder="Select category"
            icon="category"
            options={categoryOptions}
            selectedValue={category}
            disabled={isSaving}
            onSelect={(value) => {
              setCategory(value);
              resetDirtyState();
            }}
          />

          <SelectDropdown
            label="Payment method"
            valueLabel={paymentMethod || null}
            placeholder="Select payment method"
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

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Date</ThemedText>
            <View style={styles.datePresetRow}>
              {[
                { key: 'today', label: 'Today', active: dateInput === todayDate, onPress: () => { setDateInput(todayDate); resetDirtyState(); } },
                { key: 'yesterday', label: 'Yesterday', active: dateInput === yesterdayDate, onPress: () => { setDateInput(yesterdayDate); resetDirtyState(); } },
                {
                  key: 'custom',
                  label: isCustomDate ? formatShortDate(dateInput) : 'Custom',
                  active: isCustomDate,
                  onPress: openDatePicker,
                },
              ].map((item) => (
                <Pressable
                  key={item.key}
                  onPress={item.onPress}
                  disabled={isSaving}
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.active }}
                  style={({ pressed }) => [
                    styles.datePresetChip,
                    {
                      backgroundColor: item.active ? theme.primary : theme.surface,
                      borderColor: item.active ? theme.primary : theme.border,
                    },
                    pressed && styles.pressed,
                    isSaving && styles.disabled,
                  ]}>
                  <ThemedText
                    type="small"
                    themeColor={item.active ? 'primaryForeground' : 'text'}
                    numberOfLines={1}>
                    {item.label}
                  </ThemedText>
                </Pressable>
              ))}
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
              <ThemedText type="smallBold" themeColor="primary">
                {showAdvanced ? '▴' : '▾'}
              </ThemedText>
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
          {saved && (
            <ThemedText themeColor="positive" accessibilityRole="alert">
              Expense saved.
            </ThemedText>
          )}

          <Button
            label={isSaving ? 'Saving…' : saved ? 'Saved' : 'Save expense'}
            onPress={handleSave}
            disabled={isSaving || saved}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={isDatePickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDatePickerVisible(false)}>
        <Pressable style={styles.dialogBackdrop} onPress={() => setDatePickerVisible(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.calendarCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View style={styles.calendarHeader}>
              <Pressable
                onPress={() => shiftCalendarMonth(-1)}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                style={({ pressed }) => [
                  styles.calendarNavButton,
                  { borderColor: theme.border },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="smallBold">‹</ThemedText>
              </Pressable>
              <ThemedText type="smallBold">{calendarHeaderLabel}</ThemedText>
              <Pressable
                onPress={() => shiftCalendarMonth(1)}
                accessibilityRole="button"
                accessibilityLabel="Next month"
                style={({ pressed }) => [
                  styles.calendarNavButton,
                  { borderColor: theme.border },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="smallBold">›</ThemedText>
              </Pressable>
            </View>

            <View style={styles.calendarWeekRow}>
              {WEEKDAY_HEADERS.map((wd) => (
                <View key={wd} style={styles.calendarCell}>
                  <ThemedText type="label" themeColor="textSecondary">
                    {wd}
                  </ThemedText>
                </View>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((day, idx) => {
                if (day === null) {
                  return <View key={`empty-${idx}`} style={styles.calendarCell} />;
                }
                const cellDate = localDateString(
                  new Date(calendarMonth.year, calendarMonth.monthIndex, day),
                );
                const selected = cellDate === dateInput;
                const isToday = cellDate === todayDate;
                return (
                  <Pressable
                    key={cellDate}
                    onPress={() => {
                      setDateInput(cellDate);
                      setDatePickerVisible(false);
                      resetDirtyState();
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.calendarCell,
                      styles.calendarDayButton,
                      isToday && !selected && { borderWidth: 1, borderColor: theme.primary },
                      selected && { backgroundColor: theme.primary },
                      pressed && styles.pressed,
                    ]}>
                    <ThemedText
                      type={selected ? 'smallBold' : 'small'}
                      themeColor={selected ? 'primaryForeground' : 'text'}>
                      {String(day)}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  keyboardView: { flex: 1 },
  handleWrap: {
    alignItems: 'center',
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  handleHitArea: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.one,
    alignItems: 'center',
  },
  dragHandle: {
    width: 44,
    height: 4,
    borderRadius: 2,
  },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.five,
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  amountCard: {
    borderRadius: Radii.small,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  amountSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  amountLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  currencyPrefix: { fontWeight: '500' },
  amountInput: {
    flex: 1,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '500',
    padding: 0,
    fontVariant: ['tabular-nums'],
  },
  sourceSummaryChip: {
    maxWidth: 148,
    borderWidth: 1,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 2,
    alignItems: 'flex-end',
    gap: 2,
  },
  sourceSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sourceSummaryName: {
    flexShrink: 1,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 2,
  },
  warningText: { flex: 1 },
  fieldGroup: { gap: Spacing.one + 2 },
  selectTrigger: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  selectTriggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  selectIconBox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePresetRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  datePresetChip: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
  advancedToggle: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  advancedBox: {
    borderRadius: Radii.small,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  descriptionInput: { minHeight: 60, textAlignVertical: 'top' },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 340,
    maxHeight: '70%',
    borderRadius: Radii.small,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dialogTitle: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  dialogScroll: {
    maxHeight: 320,
  },
  dialogOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 48,
    gap: Spacing.two,
  },
  dialogOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  dialogOptionText: {
    flex: 1,
    minWidth: 0,
  },
  dialogOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  selectedDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  calendarCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: Radii.small,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calendarNavButton: {
    width: 34,
    height: 34,
    borderRadius: Radii.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarWeekRow: {
    flexDirection: 'row',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayButton: {
    borderRadius: Radii.small,
  },
});

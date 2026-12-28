import { useMemo, useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { useToast } from '@/components/ui/toast';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import type {
  CreateEmiSchedule,
  EmiFrequency,
} from '@/database/repositories/emi-schedules';
import type { MoneySource } from '@/database/repositories/money-sources';
import { EMI_FREQUENCY_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import {
  formatYyyyMmDdShort,
  localTodayYyyyMmDd,
  parseValidYyyyMmDd,
} from '@/lib/date';
import {
  formatLiveAmountInput,
  getCurrencySymbol,
  parseMajorToMinor,
} from '@/lib/money';

type AddEmiFormProps = {
  sources: MoneySource[];
  onClose: () => void;
  onSave: (input: CreateEmiSchedule) => Promise<void>;
};

const FREQUENCIES: EmiFrequency[] = ['monthly', 'weekly', 'quarterly'];

function RequiredLabel({ text }: { text: string }) {
  return (
    <View style={styles.labelRow}>
      <ThemedText type="label" themeColor="textSecondary">
        {text}
      </ThemedText>
      <ThemedText type="label" themeColor="destructive">
        *
      </ThemedText>
    </View>
  );
}

/**
 * Two-thirds bottom drawer to create a recurring EMI commitment schedule.
 */
export function AddEmiForm({ sources, onClose, onSave }: AddEmiFormProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const { defaultSourceId } = useAppPreferences();
  const today = localTodayYyyyMmDd();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [selectedSourceId, setSelectedSourceId] = useState<string>(() => {
    if (defaultSourceId && sources.some((s) => s.id === defaultSourceId)) {
      return defaultSourceId;
    }
    return sources[0]?.id ?? '';
  });
  const [startDate, setStartDate] = useState(today);
  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [frequency, setFrequency] = useState<EmiFrequency>('monthly');
  const [totalOccurrences, setTotalOccurrences] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const sourceOptions = useMemo<SelectOption[]>(
    () =>
      sources.map((s) => ({
        value: s.id,
        label: s.name,
        trailing: s.currencyCode,
        icon: s.type,
      })),
    [sources],
  );
  const selectedSource =
    sources.find((s) => s.id === selectedSourceId) ?? null;
  const activeCurrencyCode = selectedSource?.currencyCode ?? 'INR';
  const currencySymbol = selectedSource
    ? getCurrencySymbol(selectedSource.currencyCode)
    : '';
  const dateDisplay =
    startDate === today ? 'Today' : formatYyyyMmDdShort(startDate);

  async function handleSave() {
    if (isSaving) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('EMI name is required.');
      return;
    }
    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(amount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid amount.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }
    if (!selectedSourceId) {
      setError('Select a money source.');
      return;
    }
    if (!parseValidYyyyMmDd(startDate.trim())) {
      setError('Select a valid start date.');
      return;
    }
    let occurrences: number | null = null;
    const trimmedOccurrences = totalOccurrences.trim();
    if (trimmedOccurrences) {
      if (!/^\d+$/.test(trimmedOccurrences)) {
        setError(
          'Total instalments must be a positive whole number, or leave blank for indefinite.',
        );
        return;
      }
      const parsed = Number(trimmedOccurrences);
      if (!Number.isSafeInteger(parsed) || parsed < 1) {
        setError(
          'Total instalments must be a positive whole number, or leave blank for indefinite.',
        );
        return;
      }
      occurrences = parsed;
    }
    const source = sources.find((s) => s.id === selectedSourceId);
    if (!source) {
      setError('Selected source not found.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await onSave({
        name: trimmedName,
        amountMinor,
        currencyCode: source.currencyCode,
        sourceId: selectedSourceId,
        frequency,
        startDate: startDate.trim(),
        totalOccurrences: occurrences,
      });
      showToast('EMI added.', 'positive');
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this EMI.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <BottomDrawerSheet
      visible
      title="Add EMI"
      heightPct="76%"
      closeDisabled={isSaving}
      onClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.fieldGroup}>
            <RequiredLabel text="Name" />
            <Input
              value={name}
              onChangeText={(v) => {
                setName(v);
                setError(null);
              }}
              editable={!isSaving}
              autoFocus
              placeholder="e.g. Home loan EMI"
              accessibilityLabel="EMI name"
              returnKeyType="next"
            />
          </View>

          <View
            style={[
              styles.amountCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}>
            <RequiredLabel text="Instalment amount" />
            <View style={styles.amountRow}>
              {currencySymbol ? (
                <ThemedText
                  type="title"
                  themeColor="primary"
                  style={styles.currencySymbol}>
                  {currencySymbol}
                </ThemedText>
              ) : null}
              <TextInput
                value={amount}
                onChangeText={(v) => {
                  setAmount(formatLiveAmountInput(v, activeCurrencyCode));
                  setError(null);
                }}
                editable={!isSaving}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={theme.textSecondary}
                selectionColor={theme.primary}
                accessibilityLabel="Instalment amount"
                style={[styles.amountInput, { color: theme.text }]}
              />
            </View>
          </View>

          {sources.length > 0 ? (
            <View style={styles.fieldGroup}>
              <RequiredLabel text="Money source" />
              <SelectDropdown
                label=""
                valueLabel={
                  selectedSource
                    ? `${selectedSource.name} (${selectedSource.currencyCode})`
                    : null
                }
                placeholder="Select money source"
                icon={selectedSource?.type ?? 'bank'}
                options={sourceOptions}
                selectedValue={selectedSourceId || null}
                disabled={isSaving}
                onSelect={(id) => {
                  setSelectedSourceId(id);
                  const nextSource = sources.find((s) => s.id === id);
                  if (nextSource && amount) {
                    setAmount(formatLiveAmountInput(amount, nextSource.currencyCode));
                  }
                  setError(null);
                }}
              />
            </View>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              Add a money source first before creating an EMI schedule.
            </ThemedText>
          )}

          <View style={styles.rowPair}>
            <View style={styles.rowHalf}>
              <View style={styles.fieldGroup}>
                <RequiredLabel text="Start date" />
                <Pressable
                  onPress={() => setDatePickerVisible(true)}
                  disabled={isSaving}
                  accessibilityRole="button"
                  accessibilityLabel={`Start date: ${dateDisplay}`}
                  style={({ pressed }) => [
                    styles.dateButton,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                    pressed && styles.pressed,
                    isSaving && styles.disabled,
                  ]}>
                  <AppIcon name="calendar" size={16} colorKey="primary" />
                  <ThemedText type="smallBold" numberOfLines={1} style={styles.dateText}>
                    {dateDisplay}
                  </ThemedText>
                  <AppIcon name="chevron-down" size={13} colorKey="textSecondary" />
                </Pressable>
              </View>
            </View>

            <View style={styles.rowHalf}>
              <View style={styles.fieldGroup}>
                <RequiredLabel text="Frequency" />
                <SelectDropdown
                  label=""
                  valueLabel={EMI_FREQUENCY_LABELS[frequency]}
                  placeholder="Frequency"
                  selectedValue={frequency}
                  disabled={isSaving}
                  options={FREQUENCIES.map((f) => ({
                    value: f,
                    label: EMI_FREQUENCY_LABELS[f],
                  }))}
                  onSelect={(value) => {
                    setFrequency(value as EmiFrequency);
                    setError(null);
                  }}
                />
              </View>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label" themeColor="textSecondary">
              Total instalments (optional)
            </ThemedText>
            <Input
              value={totalOccurrences}
              onChangeText={(v) => {
                setTotalOccurrences(v);
                setError(null);
              }}
              editable={!isSaving}
              keyboardType="number-pad"
              placeholder="Leave blank for indefinite"
              accessibilityLabel="Total instalments"
            />
          </View>

          {error && (
            <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}

          <View style={styles.footer}>
            <Button
              label={isSaving ? 'Saving…' : 'Save EMI'}
              onPress={() => {
                void handleSave();
              }}
              disabled={isSaving || sources.length === 0}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ExpenseDatePickerModal
        visible={isDatePickerVisible}
        selectedDate={startDate}
        todayDate={today}
        onSelectDate={(value) => {
          setStartDate(value);
          setError(null);
        }}
        onClose={() => setDatePickerVisible(false)}
      />
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: {
    padding: Spacing.three,
    gap: Spacing.two + 4,
    paddingBottom: Spacing.four,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  fieldGroup: {
    gap: Spacing.one + 2,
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
    fontFamily: FontFamilies.bold,
    fontSize: 32,
    lineHeight: 38,
    fontVariant: ['tabular-nums'],
    paddingVertical: 4,
  },
  rowPair: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  rowHalf: {
    flex: 1,
    minWidth: 0,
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
  disabled: { opacity: 0.45 },
});

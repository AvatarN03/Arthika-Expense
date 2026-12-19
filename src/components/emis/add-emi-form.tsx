import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ModalFormScaffold } from '@/components/ui/modal-sheet';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { Radii, Spacing } from '@/constants/theme';
import type {
  CreateEmiSchedule,
  EmiFrequency,
} from '@/database/repositories/emi-schedules';
import type { MoneySource } from '@/database/repositories/money-sources';
import { EMI_FREQUENCY_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import { parseValidYyyyMmDd } from '@/lib/date';
import { parseMajorToMinor } from '@/lib/money';

type AddEmiFormProps = {
  sources: MoneySource[];
  onClose: () => void;
  onSave: (input: CreateEmiSchedule) => Promise<void>;
};

const FREQUENCIES: EmiFrequency[] = ['monthly', 'weekly', 'quarterly'];

/**
 * Modal form to create a recurring EMI commitment schedule.
 */
export function AddEmiForm({ sources, onClose, onSave }: AddEmiFormProps) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [frequency, setFrequency] = useState<EmiFrequency>('monthly');
  const [totalOccurrences, setTotalOccurrences] = useState('');
  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    sources[0]?.id ?? '',
  );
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
    if (!parseValidYyyyMmDd(startDate.trim())) {
      setError('Start date must be a valid YYYY-MM-DD calendar date, e.g. 2026-01-01.');
      return;
    }
    if (!selectedSourceId) {
      setError('Select a money source.');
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
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this EMI.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ModalFormScaffold
      title="Add EMI"
      subtitle="Track a recurring payment commitment."
      onClose={onClose}
      closeDisabled={isSaving}>
      <View style={styles.fieldGroup}>
        <ThemedText type="label">Name</ThemedText>
        <Input
          value={name}
          onChangeText={(v) => {
            setName(v);
            setError(null);
          }}
          editable={!isSaving}
          placeholder="e.g. Home loan EMI"
          accessibilityLabel="EMI name"
        />
      </View>

      <View style={styles.fieldGroup}>
        <ThemedText type="label">Instalment amount</ThemedText>
        <Input
          value={amount}
          onChangeText={(v) => {
            setAmount(v);
            setError(null);
          }}
          editable={!isSaving}
          keyboardType="decimal-pad"
          placeholder="0.00"
          accessibilityLabel="Instalment amount"
        />
      </View>

      <View style={styles.fieldGroup}>
        <ThemedText type="label">Start date</ThemedText>
        <Input
          value={startDate}
          onChangeText={(v) => {
            setStartDate(v);
            setError(null);
          }}
          editable={!isSaving}
          placeholder="YYYY-MM-DD"
          accessibilityLabel="Start date"
        />
        <ThemedText type="small" themeColor="textSecondary">
          The due date of the first instalment.
        </ThemedText>
      </View>

      <View style={styles.fieldGroup}>
        <ThemedText type="label">Frequency</ThemedText>
        <View style={styles.chipRow}>
          {FREQUENCIES.map((f) => {
            const selected = frequency === f;
            return (
              <Pressable
                key={f}
                disabled={isSaving}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled: isSaving }}
                onPress={() => {
                  setFrequency(f);
                  setError(null);
                }}
                style={({ pressed }) => [
                  styles.freqChip,
                  {
                    backgroundColor: selected ? theme.primary : theme.surface,
                    borderColor: selected ? theme.primary : theme.border,
                  },
                  pressed && !isSaving && styles.pressed,
                  isSaving && styles.disabled,
                ]}>
                <ThemedText
                  type="label"
                  themeColor={selected ? 'primaryForeground' : 'textSecondary'}>
                  {EMI_FREQUENCY_LABELS[f]}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <ThemedText type="label">Total instalments (optional)</ThemedText>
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
        <ThemedText type="small" themeColor="textSecondary">
          Leave blank if the commitment has no fixed end.
        </ThemedText>
      </View>

      {sources.length > 0 && (
        <SelectDropdown
          label="Money source"
          valueLabel={selectedSource ? `${selectedSource.name} (${selectedSource.currencyCode})` : null}
          placeholder="Select money source"
          icon={selectedSource?.type ?? 'bank'}
          options={sourceOptions}
          selectedValue={selectedSourceId || null}
          disabled={isSaving}
          onSelect={(id) => {
            setSelectedSourceId(id);
            setError(null);
          }}
        />
      )}

      {sources.length === 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          Add a money source first before creating an EMI schedule.
        </ThemedText>
      )}

      {error && (
        <ThemedText themeColor="destructive" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}

      <Button
        label={isSaving ? 'Saving...' : 'Save EMI'}
        onPress={handleSave}
        disabled={isSaving || sources.length === 0}
      />
    </ModalFormScaffold>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { gap: Spacing.two },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  freqChip: {
    minHeight: 38,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: Radii.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
});

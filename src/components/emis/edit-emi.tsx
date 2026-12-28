import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { useToast } from '@/components/ui/toast';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createEmiScheduleRepository,
  type EmiSchedule,
  type UpdateEmiSchedule,
} from '@/database/repositories/emi-schedules';
import type { MoneySource } from '@/database/repositories/money-sources';
import { EMI_FREQUENCY_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import { formatYyyyMmDdCompact } from '@/lib/date';
import {
  formatLiveAmountInput,
  getCurrencySymbol,
  parseMajorToMinor,
} from '@/lib/money';

import { ThemedText } from '../themed-text';

type EditEmiProps = {
  schedule: EmiSchedule;
  sources?: readonly MoneySource[];
  onClose: () => void;
  onSaved: (updated: EmiSchedule | null) => void;
};

/**
 * Interactive 78% bottom drawer for editing an EMI schedule's name, instalment
 * amount (auto-focused with live comma formatting), source, and optional total count.
 */
export function EditEmi({ schedule, sources = [], onClose, onSaved }: EditEmiProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const client = useDatabase();
  const repository = useMemo(() => createEmiScheduleRepository(client), [client]);

  const currencySymbol = getCurrencySymbol(schedule.currencyCode);
  const eligibleSources = useMemo(
    () =>
      sources.filter(
        (s) => !s.isArchived && s.currencyCode === schedule.currencyCode,
      ),
    [sources, schedule.currencyCode],
  );
  const sourceOptions = useMemo<SelectOption[]>(
    () =>
      eligibleSources.map((s) => ({
        value: s.id,
        label: s.name,
        trailing: s.currencyCode,
        icon: s.type,
      })),
    [eligibleSources],
  );
  const [name, setName] = useState(schedule.name);
  const [selectedSourceId, setSelectedSourceId] = useState(schedule.sourceId);
  const selectedSource =
    eligibleSources.find((s) => s.id === selectedSourceId) ?? null;
  const [amount, setAmount] = useState(() =>
    formatLiveAmountInput(
      String(schedule.amountMinor / 100),
      schedule.currencyCode,
    ),
  );
  const [totalOccurrences, setTotalOccurrences] = useState(
    schedule.totalOccurrences !== null ? String(schedule.totalOccurrences) : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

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
    let occurrences: number | null = null;
    const trimmedOccurrences = totalOccurrences.trim();
    if (trimmedOccurrences) {
      if (!/^\d+$/.test(trimmedOccurrences)) {
        setError(
          'Total instalments must be a positive whole number, or leave blank for ongoing.',
        );
        return;
      }
      const parsed = Number(trimmedOccurrences);
      if (!Number.isSafeInteger(parsed) || parsed < 1) {
        setError(
          'Total instalments must be a positive whole number, or leave blank for ongoing.',
        );
        return;
      }
      occurrences = parsed;
    }
    const update: UpdateEmiSchedule = {
      name: trimmedName,
      amountMinor,
      totalOccurrences: occurrences,
      notes: schedule.notes,
      ...(selectedSourceId !== schedule.sourceId
        ? { sourceId: selectedSourceId }
        : {}),
    };
    setIsSaving(true);
    setError(null);
    try {
      const updated = await repository.updateDetails(schedule.id, update);
      showToast('EMI updated.', 'positive');
      onSaved(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save changes.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <BottomDrawerSheet
      visible
      title="Edit EMI"
      subtitle={schedule.name}
      heightPct="78%"
      closeDisabled={isSaving}
      onClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View
            style={[
              styles.infoCard,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
              },
            ]}>
            <View style={styles.infoRow}>
              <ThemedText type="small" themeColor="textSecondary">
                Frequency
              </ThemedText>
              <ThemedText type="smallBold">
                {EMI_FREQUENCY_LABELS[schedule.frequency] ?? schedule.frequency}
              </ThemedText>
            </View>
            <View style={styles.infoRow}>
              <ThemedText type="small" themeColor="textSecondary">
                Start date
              </ThemedText>
              <ThemedText type="smallBold">
                {formatYyyyMmDdCompact(schedule.startDate)}
              </ThemedText>
            </View>
            <View style={styles.infoRow}>
              <ThemedText type="small" themeColor="textSecondary">
                Current amount
              </ThemedText>
              <ThemedText
                type="smallBold"
                style={styles.tabularAmount}
                accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                {formatAmount(schedule.amountMinor, schedule.currencyCode)}
              </ThemedText>
            </View>
            <ThemedText type="label" themeColor="textSecondary">
              Frequency and start date cannot be changed.
            </ThemedText>
          </View>

          <View
            style={[
              styles.amountCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
            ]}>
            <ThemedText type="label" themeColor="textSecondary">
              Instalment amount
            </ThemedText>
            <View style={styles.amountRow}>
              <ThemedText
                type="title"
                themeColor="primary"
                style={styles.currencySymbol}>
                {currencySymbol}
              </ThemedText>
              <TextInput
                value={amount}
                onChangeText={(v) => {
                  setAmount(formatLiveAmountInput(v, schedule.currencyCode));
                  setError(null);
                }}
                editable={!isSaving}
                autoFocus
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={theme.textSecondary}
                selectionColor={theme.primary}
                accessibilityLabel="Instalment amount"
                style={[styles.amountInput, { color: theme.text }]}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label" themeColor="textSecondary">
              Name
            </ThemedText>
            <Input
              value={name}
              onChangeText={(v) => {
                setName(v);
                setError(null);
              }}
              editable={!isSaving}
              placeholder="EMI name"
              accessibilityLabel="EMI name"
            />
          </View>

          {eligibleSources.length > 0 && (
            <View style={styles.fieldGroup}>
              <ThemedText type="label" themeColor="textSecondary">
                Money source
              </ThemedText>
              <SelectDropdown
                label=""
                valueLabel={
                  selectedSource
                    ? `${selectedSource.name} (${selectedSource.currencyCode})`
                    : 'Current source is archived'
                }
                placeholder="Select active source"
                icon={selectedSource?.type ?? 'bank'}
                options={sourceOptions}
                selectedValue={selectedSource ? selectedSource.id : null}
                disabled={isSaving}
                onSelect={(id) => {
                  setSelectedSourceId(id);
                  setError(null);
                }}
              />
            </View>
          )}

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
              placeholder="Leave blank for ongoing"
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
              label={isSaving ? 'Saving…' : 'Save changes'}
              onPress={() => {
                void handleSave();
              }}
              disabled={isSaving}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  infoCard: {
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.one + 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  fieldGroup: {
    gap: Spacing.one + 2,
  },
  footer: {
    paddingTop: Spacing.one,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

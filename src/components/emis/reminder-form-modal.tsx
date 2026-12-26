import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { ExpenseDatePickerModal } from '@/components/expenses/expense-date-picker-modal';
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectableChip } from '@/components/ui/selectable-chip';
import { Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import type {
  CreatePersonalReminder,
  PersonalReminder,
  PersonalReminderDirection,
} from '@/database/repositories/reminders';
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

type ReminderFormModalProps = {
  visible: boolean;
  editing?: PersonalReminder | null;
  onClose: () => void;
  onSave: (input: CreatePersonalReminder, editingId?: string) => Promise<void>;
};

export function ReminderFormModal({
  visible,
  editing = null,
  onClose,
  onSave,
}: ReminderFormModalProps) {
  const theme = useTheme();
  const { defaultCurrency } = useAppPreferences();
  const todayDate = localTodayYyyyMmDd();
  const tomorrowDate = shiftLocalDateYyyyMmDd(1);

  const activeCurrency = editing?.currencyCode ?? defaultCurrency;
  const currencySymbol = getCurrencySymbol(activeCurrency);

  const [direction, setDirection] = useState<PersonalReminderDirection>(
    editing?.direction ?? 'collect',
  );
  const [title, setTitle] = useState(editing?.title ?? '');
  const [amountInput, setAmountInput] = useState(() =>
    editing?.amountMinor ? String(editing.amountMinor / 100) : '',
  );
  const [dueDate, setDueDate] = useState(editing?.dueDate ?? todayDate);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [notifyEnabled, setNotifyEnabled] = useState(editing?.notifyEnabled ?? true);
  const [isDatePickerVisible, setDatePickerVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const dueDateLabel = useMemo(() => {
    if (dueDate === todayDate) return `Today · ${formatYyyyMmDdCompact(dueDate)}`;
    if (dueDate === tomorrowDate) return `Tomorrow · ${formatYyyyMmDdCompact(dueDate)}`;
    return formatYyyyMmDdCompact(dueDate);
  }, [dueDate, todayDate, tomorrowDate]);

  async function handleSubmit() {
    if (isSaving) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Enter a short title or person name.');
      return;
    }

    let amountMinor: number | null = null;
    const cleanedAmount = amountInput.replace(/,/g, '').trim();
    if (cleanedAmount) {
      try {
        const parsed = parseMajorToMinor(cleanedAmount);
        if (parsed <= 0) {
          setError('Amount must be greater than zero.');
          return;
        }
        amountMinor = parsed;
      } catch {
        setError('Enter a valid amount or leave it blank.');
        return;
      }
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSave(
        {
          title: trimmedTitle,
          direction,
          amountMinor,
          currencyCode: activeCurrency,
          dueDate,
          notes: notes.trim() || null,
          notifyEnabled,
        },
        editing?.id,
      );
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to save this reminder.',
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <BottomDrawerSheet
        visible={visible}
        title={editing ? 'Edit reminder' : 'Add reminder'}
        subtitle="Personal offline reminder — collect or pay back."
        heightPct="72%"
        closeDisabled={isSaving}
        onClose={onClose}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.fieldGroup}>
            <ThemedText type="label">Type</ThemedText>
            <View style={styles.chipRow}>
              <SelectableChip
                label="Collect from someone"
                selected={direction === 'collect'}
                disabled={isSaving}
                onPress={() => setDirection('collect')}
              />
              <SelectableChip
                label="Pay someone"
                selected={direction === 'pay'}
                disabled={isSaving}
                onPress={() => setDirection('pay')}
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">
              {direction === 'collect' ? 'Who / what to collect' : 'Who / what to pay'}
            </ThemedText>
            <Input
              value={title}
              onChangeText={(text) => {
                setTitle(text);
                if (error) setError(null);
              }}
              placeholder={
                direction === 'collect'
                  ? 'e.g. Rahul — Trip split'
                  : 'e.g. Return to Amit'
              }
              editable={!isSaving}
              autoFocus={!editing}
            />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">{`Amount (optional, ${currencySymbol})`}</ThemedText>
            <Input
              value={amountInput}
              onChangeText={(text) => {
                setAmountInput(formatLiveAmountInput(text, activeCurrency));
                if (error) setError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="0"
              editable={!isSaving}
            />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Due date</ThemedText>
            <Pressable
              onPress={() => setDatePickerVisible(true)}
              disabled={isSaving}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.dateTrigger,
                { backgroundColor: theme.surface, borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <View style={styles.dateLeft}>
                <AppIcon name="calendar" size={16} colorKey="primary" />
                <ThemedText type="smallBold">{dueDateLabel}</ThemedText>
              </View>
              <AppIcon name="chevron-down" size={15} colorKey="primary" />
            </Pressable>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Note (optional)</ThemedText>
            <Input
              value={notes}
              onChangeText={setNotes}
              placeholder="Extra details"
              editable={!isSaving}
            />
          </View>

          <View
            style={[
              styles.switchRow,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View style={styles.switchText}>
              <ThemedText type="smallBold">Notify on due date</ThemedText>
              <ThemedText type="label" themeColor="textSecondary">
                Sends a local reminder at your configured reminder hour.
              </ThemedText>
            </View>
            <Switch
              value={notifyEnabled}
              onValueChange={setNotifyEnabled}
              disabled={isSaving}
              trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
              thumbColor={theme.switchThumb}
            />
          </View>

          {error && (
            <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}

          <Button
            label={
              isSaving
                ? 'Saving…'
                : editing
                  ? 'Save changes'
                  : 'Save reminder'
            }
            onPress={() => {
              void handleSubmit();
            }}
            disabled={isSaving}
          />
        </ScrollView>
      </BottomDrawerSheet>

      <ExpenseDatePickerModal
        key={isDatePickerVisible ? dueDate : 'closed'}
        visible={isDatePickerVisible}
        selectedDate={dueDate}
        todayDate={todayDate}
        onSelectDate={setDueDate}
        onClose={() => setDatePickerVisible(false)}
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
  fieldGroup: { gap: Spacing.one + 2 },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  dateTrigger: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  switchText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  pressed: { opacity: 0.72 },
});

import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { MoneySource } from '@/database/repositories/money-sources';
import type { PersonalReminder } from '@/database/repositories/reminders';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';

type SettleReminderModalProps = {
  reminder: PersonalReminder | null;
  sources: readonly MoneySource[];
  isBusy: boolean;
  onClose: () => void;
  onConfirm: (reminder: PersonalReminder, recordSourceId: string | null) => Promise<void>;
};

export function SettleReminderModal({
  reminder,
  sources,
  isBusy,
  onClose,
  onConfirm,
}: SettleReminderModalProps) {
  const theme = useTheme();
  const { formatAmount } = usePrivacy();
  const matchingSources = useMemo(
    () =>
      reminder
        ? sources.filter((source) => source.currencyCode === reminder.currencyCode)
        : [],
    [sources, reminder],
  );
  const [logTransaction, setLogTransaction] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(
    () => matchingSources[0]?.id ?? null,
  );

  const canLogTransaction = Boolean(
    reminder && reminder.amountMinor !== null && matchingSources.length > 0,
  );
  const hasMismatchedSourcesOnly = Boolean(
    reminder &&
      reminder.amountMinor !== null &&
      sources.length > 0 &&
      matchingSources.length === 0,
  );

  const sourceOptions = useMemo<SelectOption[]>(
    () =>
      matchingSources.map((source) => ({
        value: source.id,
        label: source.name,
        subtitle: `${SOURCE_TYPE_LABELS[source.type]} · ${source.currencyCode}`,
        icon: source.type,
      })),
    [matchingSources],
  );

  const selectedSource = useMemo(
    () =>
      matchingSources.find((s) => s.id === selectedSourceId) ??
      matchingSources[0] ??
      null,
    [matchingSources, selectedSourceId],
  );

  const isCollect = reminder?.direction === 'collect';
  const actionLabel = isCollect ? 'Mark received' : 'Mark paid';

  return (
    <BottomDrawerSheet
      visible={reminder !== null}
      title={actionLabel}
      subtitle={reminder?.title}
      heightPct={canLogTransaction ? '56%' : '42%'}
      closeDisabled={isBusy}
      onClose={onClose}>
      {reminder && (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <Card style={[styles.summaryCard, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="smallBold">{reminder.title}</ThemedText>
            {reminder.amountMinor !== null && (
              <ThemedText type="title">
                {formatAmount(reminder.amountMinor, reminder.currencyCode)}
              </ThemedText>
            )}
            <ThemedText type="label" themeColor="textSecondary">
              {isCollect
                ? 'Marks this collection reminder as settled.'
                : 'Marks this payment reminder as settled.'}
            </ThemedText>
          </Card>

          {hasMismatchedSourcesOnly && reminder && (
            <ThemedText type="label" themeColor="textSecondary">
              {`No active ${reminder.currencyCode} money source found. Add a ${reminder.currencyCode} source to log this reminder as a transaction, or mark it settled without logging.`}
            </ThemedText>
          )}

          {canLogTransaction && (
            <View style={styles.logBlock}>
              <View
                style={[
                  styles.switchRow,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}>
                <View style={styles.switchText}>
                  <ThemedText type="smallBold">
                    {isCollect ? 'Also log as Income' : 'Also log as Expense'}
                  </ThemedText>
                  <ThemedText type="label" themeColor="textSecondary">
                    Records the transaction in Activity and updates the source balance.
                  </ThemedText>
                </View>
                <Switch
                  value={logTransaction}
                  onValueChange={setLogTransaction}
                  disabled={isBusy}
                  trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
                  thumbColor={theme.switchThumb}
                />
              </View>

              {logTransaction && (
                <SelectDropdown
                  label="Money source"
                  valueLabel={selectedSource?.name ?? null}
                  placeholder="Select source"
                  icon={selectedSource?.type ?? 'bank'}
                  options={sourceOptions}
                  selectedValue={selectedSource?.id ?? null}
                  disabled={isBusy}
                  onSelect={setSelectedSourceId}
                />
              )}
            </View>
          )}

          <View style={styles.actions}>
            <Button
              label={isBusy ? 'Saving…' : actionLabel}
              onPress={() => {
                void onConfirm(
                  reminder,
                  canLogTransaction && logTransaction ? (selectedSource?.id ?? null) : null,
                );
              }}
              disabled={isBusy}
            />
            <Button
              label="Cancel"
              variant="secondary"
              onPress={onClose}
              disabled={isBusy}
            />
          </View>
        </ScrollView>
      )}
    </BottomDrawerSheet>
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
  summaryCard: {
    gap: Spacing.one,
    borderWidth: 0,
  },
  logBlock: {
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
  actions: {
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
});

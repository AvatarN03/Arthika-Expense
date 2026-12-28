import type { BalanceLedgerEntry, BalanceSource } from '@/domain/balance';
import type { OccurrenceExclusionInput } from '@/domain/emi-commitments';
import type { ReminderSchedule } from '@/domain/emi-reminders';
import type { ReminderPreferences } from '@/database/repositories/reminder-preferences';
import type { PersonalReminder } from '@/database/repositories/reminders';

import { syncEmiReminders } from './emi-reminders';
import { syncPersonalReminders } from './personal-reminders';
import { syncShortfallAlertsFromData } from './shortfall-reminders';

export type SyncAllRemindersFromDataInput = {
  schedules: readonly ReminderSchedule[];
  sources: readonly (BalanceSource & { name: string })[];
  ledgerEntries: readonly BalanceLedgerEntry[];
  paidOccurrences?: OccurrenceExclusionInput;
  preferences: ReminderPreferences;
  redactAmounts: boolean;
  personalReminders?: readonly PersonalReminder[];
};

/**
 * Reconciles EMI, shortfall, and (when provided) personal local notifications
 * from loaded app data, redacting monetary amounts when Privacy Mode or App Lock
 * is active.
 */
export async function syncAllRemindersFromData(
  input: SyncAllRemindersFromDataInput,
): Promise<void> {
  const {
    schedules,
    sources,
    ledgerEntries,
    paidOccurrences,
    preferences,
    redactAmounts,
    personalReminders,
  } = input;
  const sourceNameById = new Map(sources.map((source) => [source.id, source.name]));

  const tasks: Promise<unknown>[] = [
    syncEmiReminders({
      schedules,
      sourceNameById,
      paidOccurrences,
      enabled: preferences.emiRemindersEnabled,
      leadDays: preferences.emiLeadDays,
      reminderHour: preferences.reminderHour,
      redactAmounts,
    }),
    syncShortfallAlertsFromData({
      sources,
      ledgerEntries,
      schedules,
      paidOccurrences,
      enabled: preferences.shortfallAlertsEnabled,
      reminderHour: preferences.reminderHour,
      redactAmounts,
    }),
  ];

  if (personalReminders !== undefined) {
    tasks.push(
      syncPersonalReminders({
        reminders: personalReminders,
        reminderHour: preferences.reminderHour,
        redactAmounts,
      }),
    );
  }

  await Promise.all(tasks);
}

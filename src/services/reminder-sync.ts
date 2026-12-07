import type { BalanceLedgerEntry, BalanceSource } from '@/domain/balance';
import type { OccurrenceExclusionInput } from '@/domain/emi-commitments';
import type { ReminderSchedule } from '@/domain/emi-reminders';
import type { ReminderPreferences } from '@/database/repositories/reminder-preferences';

import { syncEmiReminders } from './emi-reminders';
import { syncShortfallAlertsFromData } from './shortfall-reminders';

export type SyncAllRemindersFromDataInput = {
  schedules: readonly ReminderSchedule[];
  sources: readonly (BalanceSource & { name: string })[];
  ledgerEntries: readonly BalanceLedgerEntry[];
  paidOccurrences?: OccurrenceExclusionInput;
  preferences: ReminderPreferences;
  redactAmounts: boolean;
};

/**
 * Reconciles both EMI and shortfall local notifications from loaded app data,
 * redacting monetary amounts when Privacy Mode or App Lock is active.
 */
export async function syncAllRemindersFromData(
  input: SyncAllRemindersFromDataInput,
): Promise<void> {
  const { schedules, sources, ledgerEntries, paidOccurrences, preferences, redactAmounts } = input;
  const sourceNameById = new Map(sources.map((source) => [source.id, source.name]));

  await Promise.all([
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
  ]);
}

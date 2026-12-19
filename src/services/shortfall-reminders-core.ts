import {
  calculateBalancesForSources,
  type BalanceLedgerEntry,
  type BalanceSource,
} from '../domain/balance';
import {
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  addDaysToYyyyMmDd,
  calculateEmiCommitments,
  calculateSourceShortfalls,
  type CommitmentSchedule,
  type OccurrenceExclusionInput,
} from '../domain/emi-commitments';
import {
  SHORTFALL_REMINDER_PREFIX,
  planShortfallReminders,
  type PlanShortfallRemindersInput,
} from '../domain/shortfall-reminders';
import { localTodayYyyyMmDd } from '../lib/date';
import {
  reconcileNotificationsForPrefix,
  type NotificationService,
  type ReconcileNotificationsResult,
} from './notifications-core';

export type SyncShortfallRemindersInput = PlanShortfallRemindersInput & {
  enabled?: boolean;
  service: NotificationService;
};

export type SyncShortfallAlertsFromDataInput = {
  sources: readonly (BalanceSource & { name: string })[];
  ledgerEntries: readonly BalanceLedgerEntry[];
  schedules: readonly CommitmentSchedule[];
  paidOccurrences?: OccurrenceExclusionInput;
  enabled?: boolean;
  horizonDays?: number;
  reminderHour?: number;
  reminderMinute?: number;
  redactAmounts?: boolean;
  now?: Date;
  service: NotificationService;
};

export type SyncShortfallRemindersResult = ReconcileNotificationsResult;

/**
 * Pure coordination for scheduling or pruning `shortfall:` local alerts
 * against an injected `NotificationService`.
 */
export function syncShortfallRemindersWithService(
  input: SyncShortfallRemindersInput,
): Promise<SyncShortfallRemindersResult> {
  const enabled = input.enabled ?? false;
  const planned =
    enabled && input.service.isSupported() ? planShortfallReminders(input) : [];
  return reconcileNotificationsForPrefix({
    prefix: SHORTFALL_REMINDER_PREFIX,
    planned,
    service: input.service,
    now: input.now,
  });
}

/**
 * Computes current 30-day per-source shortfalls from sources, ledger entries,
 * and active EMI schedules, then reconciles OS shortfall notifications.
 */
export function syncShortfallAlertsFromDataWithService(
  input: SyncShortfallAlertsFromDataInput,
): Promise<SyncShortfallRemindersResult> {
  const enabled = input.enabled ?? false;
  if (!enabled || !input.service.isSupported()) {
    return reconcileNotificationsForPrefix({
      prefix: SHORTFALL_REMINDER_PREFIX,
      planned: [],
      service: input.service,
      now: input.now,
    });
  }

  const now = input.now ?? new Date();
  const horizonDays = input.horizonDays ?? DEFAULT_COMMITMENT_HORIZON_DAYS;
  const endDate = addDaysToYyyyMmDd(localTodayYyyyMmDd(now), horizonDays);

  const balances = calculateBalancesForSources(input.sources, input.ledgerEntries);
  const commitments = calculateEmiCommitments({
    schedules: input.schedules,
    paidOccurrences: input.paidOccurrences,
    endDate,
  });
  const shortfalls = calculateSourceShortfalls(balances.sources, commitments);

  return syncShortfallRemindersWithService({
    shortfalls,
    sourceNameById: new Map(input.sources.map((source) => [source.id, source.name])),
    enabled: true,
    horizonDays,
    reminderHour: input.reminderHour,
    reminderMinute: input.reminderMinute,
    redactAmounts: input.redactAmounts,
    now,
    service: input.service,
  });
}

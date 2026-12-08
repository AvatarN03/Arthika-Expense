/**
 * Pure in-app Notification Centre feed builder. No React, Expo, or SQLite imports.
 *
 * Combines source shortfall warnings, overdue/due-today/near-term unpaid EMIs,
 * and device reminder permission status into prioritized notification cards.
 */

import type { EmiSchedule } from '../database/repositories/emi-schedules';
import type { MoneySource } from '../database/repositories/money-sources';
import type { ReminderPreferences } from '../database/repositories/reminder-preferences';
import type { TransactionLedgerEntry } from '../database/repositories/transactions';
import type { NotificationPermissionState } from '../services/notifications-core';
import { calculateTrackedBalances } from './balance';
import {
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  addDaysToYyyyMmDd,
  calculateEmiCommitments,
  calculateSourceShortfalls,
  emiOccurrenceKey,
  type OccurrenceExclusionInput,
} from './emi-commitments';
import { generateOccurrences } from './emi-occurrences';
import { calculateOccurrenceStatus } from './emi-status';

export const NOTIFICATION_CENTRE_UPCOMING_DAYS = 7;

export type NotificationCentreCategory =
  | 'shortfall'
  | 'overdue'
  | 'due-today'
  | 'upcoming'
  | 'reminders';

export type NotificationCentreSeverity = 'destructive' | 'warning' | 'info';

export type NotificationCentreRoute = '/emis' | '/sources' | '/settings';

export type NotificationCentreItem = {
  id: string;
  category: NotificationCentreCategory;
  severity: NotificationCentreSeverity;
  title: string;
  badge: string;
  dueDate?: string;
  sourceName?: string;
  amountMinor?: number;
  currencyCode?: string;
  trackedMinor?: number;
  committedMinor?: number;
  horizonDays?: number;
  targetRoute: NotificationCentreRoute;
  actionLabel: string;
};

export type BuildNotificationCentreInput = {
  schedules: readonly EmiSchedule[];
  sources: readonly MoneySource[];
  ledgerEntries: readonly TransactionLedgerEntry[];
  paidOccurrences: OccurrenceExclusionInput;
  reminderPreferences?: ReminderPreferences;
  permissionStatus?: NotificationPermissionState | null;
  today: string;
  horizonDays?: number;
  upcomingDays?: number;
};

/**
 * Builds prioritized Notification Centre alerts from local ledger and schedule data.
 */
export function buildNotificationCentreItems(
  input: BuildNotificationCentreInput,
): NotificationCentreItem[] {
  const horizonDays = input.horizonDays ?? DEFAULT_COMMITMENT_HORIZON_DAYS;
  const upcomingDays = input.upcomingDays ?? NOTIFICATION_CENTRE_UPCOMING_DAYS;
  const horizonEndDate = addDaysToYyyyMmDd(input.today, horizonDays);
  const upcomingEndDate = addDaysToYyyyMmDd(input.today, upcomingDays);

  const paidKeys: ReadonlySet<string> = Array.isArray(input.paidOccurrences)
    ? new Set(
        input.paidOccurrences.map((item) =>
          emiOccurrenceKey(item.scheduleId, item.occurrenceNumber),
        ),
      )
    : (input.paidOccurrences as ReadonlySet<string>);

  const sourceById = new Map(input.sources.map((source) => [source.id, source]));
  const activeIds = new Set(input.sources.map((source) => source.id));

  const balances = calculateTrackedBalances(
    input.sources,
    input.ledgerEntries.filter((entry) => activeIds.has(entry.sourceId)),
  );
  const commitments = calculateEmiCommitments({
    schedules: input.schedules,
    paidOccurrences: paidKeys,
    endDate: horizonEndDate,
  });
  const shortfalls = calculateSourceShortfalls(balances.sources, commitments);

  const items: NotificationCentreItem[] = [];

  // 1. Source shortfalls first (highest financial risk in the 30-day window).
  for (const shortfall of shortfalls) {
    const sourceName = sourceById.get(shortfall.sourceId)?.name ?? 'Money source';
    items.push({
      id: `shortfall:${shortfall.sourceId}:${shortfall.currencyCode}`,
      category: 'shortfall',
      severity: 'destructive',
      title: `${sourceName} shortfall`,
      badge: 'Shortfall',
      sourceName,
      amountMinor: shortfall.shortfallMinor,
      currencyCode: shortfall.currencyCode,
      trackedMinor: shortfall.trackedMinor,
      committedMinor: shortfall.committedMinor,
      horizonDays,
      targetRoute: '/sources',
      actionLabel: 'Review sources',
    });
  }

  // 2. Active EMI occurrences due up to upcomingDays (including overdue & due today).
  const dueAlerts: NotificationCentreItem[] = [];
  for (const schedule of input.schedules) {
    if (schedule.status !== 'active') continue;
    const occurrences = generateOccurrences(
      {
        startDate: schedule.startDate,
        frequency: schedule.frequency,
        totalOccurrences: schedule.totalOccurrences,
      },
      upcomingEndDate,
    );
    for (const occ of occurrences) {
      const isPaid = paidKeys.has(emiOccurrenceKey(schedule.id, occ.occurrenceNumber));
      if (isPaid) continue;
      const status = calculateOccurrenceStatus({
        dueDate: occ.dueDate,
        isPaid: false,
        isSkipped: false,
        today: input.today,
      });
      if (status !== 'overdue' && status !== 'due-today' && status !== 'upcoming') continue;

      const sourceName = sourceById.get(schedule.sourceId)?.name ?? 'Money source';
      dueAlerts.push({
        id: `emi:${schedule.id}:${occ.occurrenceNumber}`,
        category: status,
        severity: status === 'overdue' ? 'destructive' : status === 'due-today' ? 'warning' : 'info',
        title: schedule.name,
        badge: status === 'overdue' ? 'Overdue' : status === 'due-today' ? 'Due today' : 'Upcoming',
        dueDate: occ.dueDate,
        sourceName,
        amountMinor: schedule.amountMinor,
        currencyCode: schedule.currencyCode,
        targetRoute: '/emis',
        actionLabel: 'Open EMIs',
      });
    }
  }

  const orderWeight: Record<'overdue' | 'due-today' | 'upcoming', number> = {
    overdue: 0,
    'due-today': 1,
    upcoming: 2,
  };
  dueAlerts.sort((a, b) => {
    const aCat = a.category as 'overdue' | 'due-today' | 'upcoming';
    const bCat = b.category as 'overdue' | 'due-today' | 'upcoming';
    const diff = orderWeight[aCat] - orderWeight[bCat];
    if (diff !== 0) return diff;
    return (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
  });
  items.push(...dueAlerts);

  // 3. Device reminder permission notice when mobile reminders are enabled but permission is missing.
  if (
    input.reminderPreferences &&
    (input.reminderPreferences.emiRemindersEnabled ||
      input.reminderPreferences.shortfallAlertsEnabled) &&
    (input.permissionStatus === 'denied' || input.permissionStatus === 'undetermined')
  ) {
    items.push({
      id: 'system:reminder-permission',
      category: 'reminders',
      severity: 'info',
      title: 'Device notifications are not allowed',
      badge: 'Reminders',
      targetRoute: '/settings',
      actionLabel: 'Notification settings',
    });
  }

  return items;
}

/**
 * Pure shortfall notification planning. No React, Expo, SQLite, or screen imports.
 *
 * Converts per-source EMI shortfalls into deterministic local reminders
 * scheduled for the next occurrence of the user's preferred reminder hour.
 */

import { formatMinor } from '../lib/money';
import {
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  type SourceShortfall,
} from './emi-commitments';
import {
  DEFAULT_EMI_REMINDER_HOUR,
  DEFAULT_EMI_REMINDER_MINUTE,
} from './emi-reminders';

export const SHORTFALL_REMINDER_PREFIX = 'shortfall:';

export type PlannedShortfallReminder = {
  identifier: string;
  sourceId: string;
  currencyCode: string;
  triggerAt: Date;
  title: string;
  body: string;
  data: {
    kind: 'shortfall-reminder';
    sourceId: string;
    currencyCode: string;
    shortfallMinor?: number;
    horizonDays: number;
  };
};

export type PlanShortfallRemindersInput = {
  shortfalls: readonly SourceShortfall[];
  sourceNameById?: ReadonlyMap<string, string> | Readonly<Record<string, string>>;
  now?: Date;
  horizonDays?: number;
  reminderHour?: number;
  reminderMinute?: number;
  redactAmounts?: boolean;
};

function assertNonEmptyText(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} is required.`);
  }
  return value.trim();
}

function assertCurrencyCode(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
    throw new Error('Currency code must be three uppercase letters.');
  }
  return value;
}

function lookupSourceName(
  sourceNameById: PlanShortfallRemindersInput['sourceNameById'],
  sourceId: string,
): string {
  if (!sourceNameById) return 'Money source';
  const raw =
    sourceNameById instanceof Map
      ? sourceNameById.get(sourceId)
      : (sourceNameById as Readonly<Record<string, string>>)[sourceId];
  return typeof raw === 'string' && raw.trim() ? raw.trim() : 'Money source';
}

/**
 * Deterministic notification identifier for a per-source shortfall alert.
 */
export function shortfallReminderIdentifier(sourceId: string, currencyCode: string): string {
  const normalizedSource = assertNonEmptyText(sourceId, 'Source ID');
  const normalizedCurrency = assertCurrencyCode(currencyCode);
  return `${SHORTFALL_REMINDER_PREFIX}${normalizedSource}:${normalizedCurrency}`;
}

/**
 * Computes the next local trigger Date at `(reminderHour, reminderMinute)` that
 * is strictly after `now`.
 */
export function nextShortfallTriggerAt(
  now: Date,
  reminderHour: number,
  reminderMinute = DEFAULT_EMI_REMINDER_MINUTE,
): Date {
  const trigger = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    reminderHour,
    reminderMinute,
    0,
    0,
  );
  if (trigger.getTime() <= now.getTime()) {
    trigger.setDate(trigger.getDate() + 1);
  }
  return trigger;
}

/**
 * Plans local shortfall alerts for sources whose tracked balance cannot cover
 * upcoming EMI commitments within the horizon.
 */
export function planShortfallReminders(
  input: PlanShortfallRemindersInput,
): PlannedShortfallReminder[] {
  if (!Array.isArray(input.shortfalls)) {
    throw new Error('shortfalls must be an array.');
  }

  const now = input.now ?? new Date();
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('now must be a valid Date.');
  }

  const horizonDays = input.horizonDays ?? DEFAULT_COMMITMENT_HORIZON_DAYS;
  if (typeof horizonDays !== 'number' || !Number.isSafeInteger(horizonDays) || horizonDays < 1) {
    throw new Error('horizonDays must be a positive safe integer.');
  }

  const reminderHour = input.reminderHour ?? DEFAULT_EMI_REMINDER_HOUR;
  if (!Number.isSafeInteger(reminderHour) || reminderHour < 0 || reminderHour > 23) {
    throw new Error('reminderHour must be an integer from 0 to 23.');
  }

  const reminderMinute = input.reminderMinute ?? DEFAULT_EMI_REMINDER_MINUTE;
  if (!Number.isSafeInteger(reminderMinute) || reminderMinute < 0 || reminderMinute > 59) {
    throw new Error('reminderMinute must be an integer from 0 to 59.');
  }

  const triggerAt = nextShortfallTriggerAt(now, reminderHour, reminderMinute);
  const seenKeys = new Set<string>();
  const planned: PlannedShortfallReminder[] = [];

  for (const item of input.shortfalls) {
    const identifier = shortfallReminderIdentifier(item.sourceId, item.currencyCode);
    if (seenKeys.has(identifier)) {
      throw new Error(`Duplicate shortfall entry: ${identifier}`);
    }
    seenKeys.add(identifier);

    if (!Number.isSafeInteger(item.shortfallMinor) || item.shortfallMinor <= 0) {
      throw new Error('shortfallMinor must be a positive safe integer.');
    }

    const sourceName = lookupSourceName(input.sourceNameById, item.sourceId);
    const redactAmounts = Boolean(input.redactAmounts);
    const body = redactAmounts
      ? `Tracked balance may not cover upcoming EMIs (${horizonDays}-day horizon). Open ARTHIKA to view amounts.`
      : `Tracked ${formatMinor(item.trackedMinor, item.currencyCode)} is ${formatMinor(item.shortfallMinor, item.currencyCode)} short of ${formatMinor(item.committedMinor, item.currencyCode)} in EMIs (${horizonDays}-day horizon).`;

    planned.push({
      identifier,
      sourceId: item.sourceId,
      currencyCode: item.currencyCode,
      triggerAt,
      title: `Potential shortfall: ${sourceName}`,
      body,
      data: {
        kind: 'shortfall-reminder',
        sourceId: item.sourceId,
        currencyCode: item.currencyCode,
        ...(redactAmounts ? {} : { shortfallMinor: item.shortfallMinor }),
        horizonDays,
      },
    });
  }

  return planned.sort((a, b) =>
    a.identifier < b.identifier ? -1 : a.identifier > b.identifier ? 1 : 0,
  );
}

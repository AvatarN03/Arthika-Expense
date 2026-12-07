/**
 * Pure EMI reminder planning. No React, Expo, SQLite, or screen imports.
 *
 * Computes upcoming local reminder notifications for active EMI schedules at
 * configurable lead offsets (default: 3 days before, 1 day before, and on the
 * due date at 09:00 local time). Paid, skipped, paused, completed, and past
 * triggers are excluded, and every reminder gets a deterministic identifier so
 * repeated syncs never create duplicate OS notifications.
 */

import { formatMinor } from '../lib/money';
import {
  addDaysToYyyyMmDd,
  emiOccurrenceKey,
  type CommitmentSchedule,
  type OccurrenceExclusionInput,
  type OccurrenceRef,
} from './emi-commitments';
import { generateOccurrences } from './emi-occurrences';

export const EMI_REMINDER_PREFIX = 'emi:';
export const DEFAULT_EMI_REMINDER_OFFSETS_DAYS = [3, 1, 0] as const;
export const DEFAULT_EMI_REMINDER_HORIZON_DAYS = 60;
export const DEFAULT_EMI_REMINDER_HOUR = 9;
export const DEFAULT_EMI_REMINDER_MINUTE = 0;

export type ReminderSchedule = CommitmentSchedule & {
  name: string;
};

export type PlannedEmiReminder = {
  identifier: string;
  scheduleId: string;
  occurrenceNumber: number;
  offsetDays: number;
  dueDate: string;
  reminderDate: string;
  triggerAt: Date;
  title: string;
  body: string;
  data: {
    kind: 'emi-reminder';
    scheduleId: string;
    occurrenceNumber: number;
    offsetDays: number;
    dueDate: string;
  };
};

export type PlanEmiRemindersInput = {
  schedules: readonly ReminderSchedule[];
  sourceNameById?: ReadonlyMap<string, string> | Readonly<Record<string, string>>;
  paidOccurrences?: OccurrenceExclusionInput;
  skippedOccurrences?: OccurrenceExclusionInput;
  now?: Date;
  horizonDays?: number;
  leadDays?: readonly number[];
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

function toLocalYyyyMmDd(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function subtractDaysFromYyyyMmDd(yyyyMmDd: string, days: number): string {
  const year = parseInt(yyyyMmDd.slice(0, 4), 10);
  const month = parseInt(yyyyMmDd.slice(5, 7), 10);
  const day = parseInt(yyyyMmDd.slice(8, 10), 10);
  const d = new Date(Date.UTC(year, month - 1, day) - days * 24 * 60 * 60 * 1000);
  return [
    String(d.getUTCFullYear()).padStart(4, '0'),
    String(d.getUTCMonth() + 1).padStart(2, '0'),
    String(d.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

function buildLocalTriggerDate(yyyyMmDd: string, hour: number, minute: number): Date {
  const year = parseInt(yyyyMmDd.slice(0, 4), 10);
  const month = parseInt(yyyyMmDd.slice(5, 7), 10);
  const day = parseInt(yyyyMmDd.slice(8, 10), 10);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function buildExcludedKeySet(
  input: OccurrenceExclusionInput | undefined,
  label: string,
): Set<string> {
  const keys = new Set<string>();
  if (input === undefined) return keys;

  if (input instanceof Set) {
    for (const key of input) {
      keys.add(assertNonEmptyText(key, `${label} key`));
    }
    return keys;
  }

  if (!Array.isArray(input)) {
    throw new Error(`${label} must be a Set or array.`);
  }

  for (const ref of input as readonly OccurrenceRef[]) {
    if (!ref || typeof ref !== 'object') {
      throw new Error(`${label} entry must be an object.`);
    }
    keys.add(emiOccurrenceKey(ref.scheduleId, ref.occurrenceNumber));
  }
  return keys;
}

function lookupSourceName(
  sourceNameById: PlanEmiRemindersInput['sourceNameById'],
  sourceId: string,
): string | undefined {
  if (!sourceNameById) return undefined;
  const raw =
    sourceNameById instanceof Map
      ? sourceNameById.get(sourceId)
      : (sourceNameById as Readonly<Record<string, string>>)[sourceId];
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
}

function normalizeLeadDays(leadDays: readonly number[] | undefined): number[] {
  const source = leadDays ?? DEFAULT_EMI_REMINDER_OFFSETS_DAYS;
  if (!Array.isArray(source)) {
    throw new Error('leadDays must be an array.');
  }
  const unique = new Set<number>();
  for (const days of source) {
    if (typeof days !== 'number' || !Number.isSafeInteger(days) || days < 0) {
      throw new Error('Reminder lead days must be non-negative safe integers.');
    }
    unique.add(days);
  }
  return [...unique].sort((a, b) => b - a);
}

/**
 * Notification identifier prefix for all reminders belonging to one EMI schedule.
 */
export function emiSchedulePrefix(scheduleId: string): string {
  const normalizedId = assertNonEmptyText(scheduleId, 'Schedule ID');
  return `${EMI_REMINDER_PREFIX}${normalizedId}:`;
}

/**
 * Notification identifier prefix for all reminders belonging to one EMI occurrence.
 */
export function emiOccurrencePrefix(scheduleId: string, occurrenceNumber: number): string {
  if (!Number.isSafeInteger(occurrenceNumber) || occurrenceNumber < 1) {
    throw new Error('Occurrence number must be a positive integer.');
  }
  return `${emiSchedulePrefix(scheduleId)}${occurrenceNumber}:`;
}

/**
 * Deterministic notification identifier for an EMI occurrence reminder.
 */
export function emiReminderIdentifier(
  scheduleId: string,
  occurrenceNumber: number,
  offsetDays: number,
): string {
  if (!Number.isSafeInteger(offsetDays) || offsetDays < 0) {
    throw new Error('Reminder offset days must be a non-negative integer.');
  }
  return `${emiOccurrencePrefix(scheduleId, occurrenceNumber)}d${offsetDays}`;
}

function buildReminderCopy(
  schedule: ReminderSchedule,
  dueDate: string,
  offsetDays: number,
  sourceName: string | undefined,
  redactAmounts = false,
): { title: string; body: string } {
  const name = assertNonEmptyText(schedule.name, 'Schedule name');
  if (redactAmounts) {
    if (offsetDays === 0) {
      return {
        title: `EMI due today: ${name}`,
        body: 'Due today. Open ARTHIKA to view amount.',
      };
    }
    if (offsetDays === 1) {
      return {
        title: `EMI due tomorrow: ${name}`,
        body: `Due tomorrow (${dueDate}). Open ARTHIKA to view amount.`,
      };
    }
    return {
      title: `EMI due in ${offsetDays} days: ${name}`,
      body: `Due on ${dueDate}. Open ARTHIKA to view amount.`,
    };
  }

  const amount = formatMinor(schedule.amountMinor, schedule.currencyCode);
  const sourceSuffix = sourceName ? ` from ${sourceName}` : '';

  if (offsetDays === 0) {
    return {
      title: `EMI due today: ${name}`,
      body: `${amount} due today${sourceSuffix}.`,
    };
  }

  if (offsetDays === 1) {
    return {
      title: `EMI due tomorrow: ${name}`,
      body: `${amount} due tomorrow (${dueDate})${sourceSuffix}.`,
    };
  }

  return {
    title: `EMI due in ${offsetDays} days: ${name}`,
    body: `${amount} due on ${dueDate}${sourceSuffix}.`,
  };
}

/**
 * Plans upcoming local reminder notifications for unpaid active EMI
 * occurrences within the rolling horizon.
 */
export function planEmiReminders(input: PlanEmiRemindersInput): PlannedEmiReminder[] {
  if (!Array.isArray(input.schedules)) {
    throw new Error('schedules must be an array.');
  }

  const now = input.now ?? new Date();
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('now must be a valid Date.');
  }

  const horizonDays = input.horizonDays ?? DEFAULT_EMI_REMINDER_HORIZON_DAYS;
  if (typeof horizonDays !== 'number' || !Number.isSafeInteger(horizonDays) || horizonDays < 0) {
    throw new Error('horizonDays must be a non-negative safe integer.');
  }

  const reminderHour = input.reminderHour ?? DEFAULT_EMI_REMINDER_HOUR;
  if (!Number.isSafeInteger(reminderHour) || reminderHour < 0 || reminderHour > 23) {
    throw new Error('reminderHour must be an integer from 0 to 23.');
  }

  const reminderMinute = input.reminderMinute ?? DEFAULT_EMI_REMINDER_MINUTE;
  if (!Number.isSafeInteger(reminderMinute) || reminderMinute < 0 || reminderMinute > 59) {
    throw new Error('reminderMinute must be an integer from 0 to 59.');
  }

  const leadDays = normalizeLeadDays(input.leadDays);
  if (leadDays.length === 0) {
    return [];
  }

  const paidKeys = buildExcludedKeySet(input.paidOccurrences, 'paidOccurrences');
  const skippedKeys = buildExcludedKeySet(input.skippedOccurrences, 'skippedOccurrences');
  const today = toLocalYyyyMmDd(now);
  const horizonEndDate = addDaysToYyyyMmDd(today, horizonDays);

  const seenScheduleIds = new Set<string>();
  const planned: PlannedEmiReminder[] = [];

  for (const schedule of input.schedules) {
    const scheduleId = assertNonEmptyText(schedule.id, 'Schedule ID');
    if (seenScheduleIds.has(scheduleId)) {
      throw new Error(`Duplicate schedule ID: ${scheduleId}`);
    }
    seenScheduleIds.add(scheduleId);
    assertNonEmptyText(schedule.name, 'Schedule name');

    if (schedule.status !== 'active') {
      continue;
    }

    const sourceName = lookupSourceName(input.sourceNameById, schedule.sourceId);
    const occurrences = generateOccurrences(
      {
        startDate: schedule.startDate,
        frequency: schedule.frequency,
        totalOccurrences: schedule.totalOccurrences,
      },
      horizonEndDate,
    );

    for (const occ of occurrences) {
      const occKey = emiOccurrenceKey(scheduleId, occ.occurrenceNumber);
      if (paidKeys.has(occKey) || skippedKeys.has(occKey)) {
        continue;
      }

      for (const offsetDays of leadDays) {
        const reminderDate = subtractDaysFromYyyyMmDd(occ.dueDate, offsetDays);
        const triggerAt = buildLocalTriggerDate(reminderDate, reminderHour, reminderMinute);
        if (triggerAt.getTime() <= now.getTime()) {
          continue;
        }

        const { title, body } = buildReminderCopy(
          schedule,
          occ.dueDate,
          offsetDays,
          sourceName,
          Boolean(input.redactAmounts),
        );
        planned.push({
          identifier: emiReminderIdentifier(scheduleId, occ.occurrenceNumber, offsetDays),
          scheduleId,
          occurrenceNumber: occ.occurrenceNumber,
          offsetDays,
          dueDate: occ.dueDate,
          reminderDate,
          triggerAt,
          title,
          body,
          data: {
            kind: 'emi-reminder',
            scheduleId,
            occurrenceNumber: occ.occurrenceNumber,
            offsetDays,
            dueDate: occ.dueDate,
          },
        });
      }
    }
  }

  return planned.sort(
    (left, right) =>
      left.triggerAt.getTime() - right.triggerAt.getTime() ||
      (left.identifier < right.identifier ? -1 : left.identifier > right.identifier ? 1 : 0),
  );
}

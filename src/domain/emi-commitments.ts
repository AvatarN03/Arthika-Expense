/**
 * Pure EMI commitment calculations. No React, Expo, SQLite, or screen imports.
 *
 * Computes unpaid EMI commitments up to a caller-supplied horizon date,
 * grouped per money source and per currency. Reuses `generateOccurrences` so
 * due-date generation, month-end clamping, and `totalOccurrences` caps stay
 * consistent across the app.
 *
 * Rules:
 * - Only `active` schedules contribute to upcoming commitments (`paused` and
 *   `completed` schedules generate no new commitments).
 * - Unpaid occurrences with `dueDate <= endDate` (including overdue unpaid
 *   instalments) are summed; `paid` and `skipped` occurrences are excluded.
 * - Currencies are never converted or added together.
 * - All money arithmetic uses safe integers in minor units.
 */

import type { EmiFrequency, EmiStatus } from '../database/repositories/emi-schedules';
import type { CurrencyTotal, SourceBalance } from './balance';
import { generateOccurrences } from './emi-occurrences';

/**
 * Approved default horizon (days from today) for Home's "Upcoming
 * commitments" and "Available after commitments" summary metrics.
 */
export const DEFAULT_COMMITMENT_HORIZON_DAYS = 30;

export type CommitmentSchedule = {
  id: string;
  sourceId: string;
  amountMinor: number;
  currencyCode: string;
  frequency: EmiFrequency;
  /** Due date of the first instalment (YYYY-MM-DD). */
  startDate: string;
  /** null = indefinite; positive integer caps the total instalments. */
  totalOccurrences: number | null;
  status: EmiStatus;
};

export type OccurrenceRef = {
  scheduleId: string;
  occurrenceNumber: number;
};

export type OccurrenceExclusionInput = ReadonlySet<string> | readonly OccurrenceRef[];

export type CalculateEmiCommitmentsInput = {
  schedules: readonly CommitmentSchedule[];
  /** Paid occurrences to exclude from commitment totals. */
  paidOccurrences?: OccurrenceExclusionInput;
  /** Explicitly skipped occurrences to exclude from commitment totals. */
  skippedOccurrences?: OccurrenceExclusionInput;
  /** Inclusive horizon end date (YYYY-MM-DD). */
  endDate: string;
};

export type SourceCommitment = {
  sourceId: string;
  currencyCode: string;
  committedMinor: number;
  unpaidOccurrenceCount: number;
};

export type CurrencyCommitmentTotal = {
  currencyCode: string;
  committedMinor: number;
  unpaidOccurrenceCount: number;
};

export type EmiCommitmentsResult = {
  bySource: SourceCommitment[];
  totals: CurrencyCommitmentTotal[];
};

export type CurrencyAvailability = {
  currencyCode: string;
  trackedMinor: number;
  committedMinor: number;
  availableMinor: number;
  unpaidOccurrenceCount: number;
};

export type SourceShortfall = {
  sourceId: string;
  currencyCode: string;
  trackedMinor: number;
  committedMinor: number;
  shortfallMinor: number;
  unpaidOccurrenceCount: number;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

const VALID_STATUSES: ReadonlySet<string> = new Set(['active', 'paused', 'completed']);
const VALID_FREQUENCIES: ReadonlySet<string> = new Set(['monthly', 'weekly', 'quarterly']);

function assertNonEmptyText(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} is required.`);
  }
}

function assertSafeInteger(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer in minor units.`);
  }
}

function assertCurrencyCode(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
    throw new Error('Currency code must be three uppercase letters.');
  }
}

function assertValidYyyyMmDd(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} must be a YYYY-MM-DD date string, got: "${String(value)}"`);
  }
  const year = parseInt(value.slice(0, 4), 10);
  const month = parseInt(value.slice(5, 7), 10);
  const day = parseInt(value.slice(8, 10), 10);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    throw new Error(`${label} "${value}" is not a valid calendar date.`);
  }
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Canonical key for identifying a specific occurrence within a schedule.
 */
export function emiOccurrenceKey(scheduleId: string, occurrenceNumber: number): string {
  assertNonEmptyText(scheduleId, 'Schedule ID');
  if (!Number.isSafeInteger(occurrenceNumber) || occurrenceNumber < 1) {
    throw new Error('Occurrence number must be a positive integer.');
  }
  return `${scheduleId}:${occurrenceNumber}`;
}

function buildExcludedSet(input: OccurrenceExclusionInput | undefined, label: string): Set<string> {
  const keys = new Set<string>();
  if (input === undefined) return keys;

  if (input instanceof Set) {
    for (const key of input) {
      assertNonEmptyText(key, `${label} key`);
      keys.add(key);
    }
    return keys;
  }

  if (!Array.isArray(input)) {
    throw new Error(`${label} must be a Set or array.`);
  }

  for (const ref of input) {
    if (!ref || typeof ref !== 'object') {
      throw new Error(`${label} entry must be an object.`);
    }
    keys.add(emiOccurrenceKey(ref.scheduleId, ref.occurrenceNumber));
  }
  return keys;
}

function validateSchedule(schedule: CommitmentSchedule, seenIds: Set<string>): void {
  assertNonEmptyText(schedule.id, 'Schedule ID');
  if (seenIds.has(schedule.id)) {
    throw new Error(`Duplicate schedule ID: ${schedule.id}`);
  }
  seenIds.add(schedule.id);

  assertNonEmptyText(schedule.sourceId, 'Schedule source ID');
  assertCurrencyCode(schedule.currencyCode);
  assertSafeInteger(schedule.amountMinor, 'EMI amount');
  if (schedule.amountMinor <= 0) {
    throw new Error('EMI amount must be positive.');
  }
  if (!VALID_FREQUENCIES.has(schedule.frequency)) {
    throw new Error(`Unknown frequency: "${schedule.frequency}"`);
  }
  if (!VALID_STATUSES.has(schedule.status)) {
    throw new Error(`Unknown schedule status: "${schedule.status}"`);
  }
  assertValidYyyyMmDd(schedule.startDate, 'startDate');
  if (schedule.totalOccurrences !== null) {
    if (!Number.isSafeInteger(schedule.totalOccurrences) || schedule.totalOccurrences < 1) {
      throw new Error('totalOccurrences must be a positive integer or null.');
    }
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Calculates unpaid EMI commitments up to `endDate` (inclusive), grouped by
 * `(sourceId, currencyCode)` and totalled per `currencyCode`.
 */
export function calculateEmiCommitments(
  input: CalculateEmiCommitmentsInput,
): EmiCommitmentsResult {
  const { schedules, paidOccurrences, skippedOccurrences, endDate } = input;

  assertValidYyyyMmDd(endDate, 'endDate');
  if (!Array.isArray(schedules)) {
    throw new Error('schedules must be an array.');
  }

  const paidKeys = buildExcludedSet(paidOccurrences, 'paidOccurrences');
  const skippedKeys = buildExcludedSet(skippedOccurrences, 'skippedOccurrences');

  const seenScheduleIds = new Set<string>();
  const sourceAgg = new Map<string, SourceCommitment>();
  const currencyAgg = new Map<string, CurrencyCommitmentTotal>();

  for (const schedule of schedules) {
    validateSchedule(schedule, seenScheduleIds);

    if (schedule.status !== 'active') {
      continue;
    }

    const occurrences = generateOccurrences(
      {
        startDate: schedule.startDate,
        frequency: schedule.frequency,
        totalOccurrences: schedule.totalOccurrences,
      },
      endDate,
    );

    let scheduleUnpaidCount = 0;
    for (const occ of occurrences) {
      const key = `${schedule.id}:${occ.occurrenceNumber}`;
      if (paidKeys.has(key) || skippedKeys.has(key)) {
        continue;
      }
      scheduleUnpaidCount += 1;
    }

    if (scheduleUnpaidCount === 0) {
      continue;
    }

    const scheduleCommittedMinor = schedule.amountMinor * scheduleUnpaidCount;
    assertSafeInteger(scheduleCommittedMinor, 'Schedule commitment');

    const sourceCurrencyKey = `${schedule.sourceId}\0${schedule.currencyCode}`;
    const existingSource = sourceAgg.get(sourceCurrencyKey);
    if (existingSource) {
      const nextMinor = existingSource.committedMinor + scheduleCommittedMinor;
      assertSafeInteger(nextMinor, 'Calculated source commitment');
      existingSource.committedMinor = nextMinor;
      existingSource.unpaidOccurrenceCount += scheduleUnpaidCount;
    } else {
      sourceAgg.set(sourceCurrencyKey, {
        sourceId: schedule.sourceId,
        currencyCode: schedule.currencyCode,
        committedMinor: scheduleCommittedMinor,
        unpaidOccurrenceCount: scheduleUnpaidCount,
      });
    }

    const existingCurrency = currencyAgg.get(schedule.currencyCode);
    if (existingCurrency) {
      const nextTotal = existingCurrency.committedMinor + scheduleCommittedMinor;
      assertSafeInteger(nextTotal, 'Calculated currency commitment total');
      existingCurrency.committedMinor = nextTotal;
      existingCurrency.unpaidOccurrenceCount += scheduleUnpaidCount;
    } else {
      currencyAgg.set(schedule.currencyCode, {
        currencyCode: schedule.currencyCode,
        committedMinor: scheduleCommittedMinor,
        unpaidOccurrenceCount: scheduleUnpaidCount,
      });
    }
  }

  const bySource = [...sourceAgg.values()].sort(
    (left, right) =>
      compareStrings(left.sourceId, right.sourceId) ||
      compareStrings(left.currencyCode, right.currencyCode),
  );

  const totals = [...currencyAgg.values()].sort((left, right) =>
    compareStrings(left.currencyCode, right.currencyCode),
  );

  return { bySource, totals };
}

/**
 * Adds a non-negative whole number of calendar days to a YYYY-MM-DD date
 * using UTC date arithmetic so timezone offsets never shift the day.
 */
export function addDaysToYyyyMmDd(yyyyMmDd: string, days: number): string {
  assertValidYyyyMmDd(yyyyMmDd, 'date');
  if (typeof days !== 'number' || !Number.isSafeInteger(days) || days < 0) {
    throw new Error('Horizon days must be a non-negative safe integer.');
  }
  const year = parseInt(yyyyMmDd.slice(0, 4), 10);
  const month = parseInt(yyyyMmDd.slice(5, 7), 10);
  const day = parseInt(yyyyMmDd.slice(8, 10), 10);
  const d = new Date(Date.UTC(year, month - 1, day) + days * 24 * 60 * 60 * 1000);
  return [
    String(d.getUTCFullYear()).padStart(4, '0'),
    String(d.getUTCMonth() + 1).padStart(2, '0'),
    String(d.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Computes per-currency "available after commitments" = tracked balance minus
 * unpaid commitments within the horizon. Currencies are never mixed or
 * converted. A negative `availableMinor` indicates a potential shortfall.
 */
export function calculateAvailableAfterCommitments(
  balanceTotals: readonly CurrencyTotal[],
  commitments: EmiCommitmentsResult,
): CurrencyAvailability[] {
  const byCurrency = new Map<
    string,
    { trackedMinor: number; committedMinor: number; unpaidOccurrenceCount: number }
  >();

  for (const total of balanceTotals) {
    assertCurrencyCode(total.currencyCode);
    assertSafeInteger(total.totalMinor, 'Tracked currency total');
    byCurrency.set(total.currencyCode, {
      trackedMinor: total.totalMinor,
      committedMinor: 0,
      unpaidOccurrenceCount: 0,
    });
  }

  for (const commitment of commitments.totals) {
    assertCurrencyCode(commitment.currencyCode);
    assertSafeInteger(commitment.committedMinor, 'Committed currency total');
    const existing = byCurrency.get(commitment.currencyCode);
    if (existing) {
      existing.committedMinor = commitment.committedMinor;
      existing.unpaidOccurrenceCount = commitment.unpaidOccurrenceCount;
    } else {
      byCurrency.set(commitment.currencyCode, {
        trackedMinor: 0,
        committedMinor: commitment.committedMinor,
        unpaidOccurrenceCount: commitment.unpaidOccurrenceCount,
      });
    }
  }

  return [...byCurrency.entries()]
    .sort(([left], [right]) => compareStrings(left, right))
    .map(([currencyCode, entry]) => {
      const availableMinor = entry.trackedMinor - entry.committedMinor;
      assertSafeInteger(availableMinor, 'Available after commitments');
      return {
        currencyCode,
        trackedMinor: entry.trackedMinor,
        committedMinor: entry.committedMinor,
        availableMinor,
        unpaidOccurrenceCount: entry.unpaidOccurrenceCount,
      };
    });
}

/**
 * Computes per-source EMI shortfalls where a source's tracked balance is lower
 * than its upcoming unpaid EMI commitments within the horizon. Currencies are
 * never mixed or converted; sources without a shortfall are omitted.
 */
export function calculateSourceShortfalls(
  sourceBalances: readonly SourceBalance[],
  commitments: EmiCommitmentsResult,
): SourceShortfall[] {
  if (!Array.isArray(sourceBalances)) {
    throw new Error('sourceBalances must be an array.');
  }
  if (!commitments || typeof commitments !== 'object' || !Array.isArray(commitments.bySource)) {
    throw new Error('commitments.bySource must be an array.');
  }

  const balanceBySourceId = new Map<string, SourceBalance>();
  for (const source of sourceBalances) {
    assertNonEmptyText(source.sourceId, 'Source ID');
    assertCurrencyCode(source.currencyCode);
    assertSafeInteger(source.balanceMinor, 'Source tracked balance');
    if (balanceBySourceId.has(source.sourceId)) {
      throw new Error(`Duplicate source ID: ${source.sourceId}`);
    }
    balanceBySourceId.set(source.sourceId, source);
  }

  const shortfalls: SourceShortfall[] = [];
  for (const commitment of commitments.bySource) {
    assertNonEmptyText(commitment.sourceId, 'Commitment source ID');
    assertCurrencyCode(commitment.currencyCode);
    assertSafeInteger(commitment.committedMinor, 'Committed source amount');
    if (commitment.committedMinor < 0) {
      throw new Error('Committed source amount must be non-negative.');
    }
    assertSafeInteger(commitment.unpaidOccurrenceCount, 'Unpaid occurrence count');
    if (commitment.unpaidOccurrenceCount < 0) {
      throw new Error('Unpaid occurrence count must be non-negative.');
    }

    if (commitment.committedMinor === 0 || commitment.unpaidOccurrenceCount === 0) {
      continue;
    }

    const source = balanceBySourceId.get(commitment.sourceId);
    const trackedMinor =
      source && source.currencyCode === commitment.currencyCode ? source.balanceMinor : 0;

    const shortfallMinor = commitment.committedMinor - trackedMinor;
    assertSafeInteger(shortfallMinor, 'Source shortfall');

    if (shortfallMinor > 0) {
      shortfalls.push({
        sourceId: commitment.sourceId,
        currencyCode: commitment.currencyCode,
        trackedMinor,
        committedMinor: commitment.committedMinor,
        shortfallMinor,
        unpaidOccurrenceCount: commitment.unpaidOccurrenceCount,
      });
    }
  }

  return shortfalls.sort(
    (left, right) =>
      compareStrings(left.sourceId, right.sourceId) ||
      compareStrings(left.currencyCode, right.currencyCode),
  );
}

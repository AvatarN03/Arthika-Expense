/**
 * Pure EMI occurrence generation. No React, Expo, SQLite, or screen imports.
 *
 * An EMI schedule defines a start date, a frequency, and an optional total
 * occurrence count. This module derives the concrete due dates for a given
 * schedule up to a caller-supplied horizon date, without storing those dates.
 *
 * Key design choices:
 * - Due dates are always YYYY-MM-DD strings, never Date objects, so they
 *   survive serialisation and are timezone-safe (a "1st of the month" due date
 *   should stay the 1st regardless of the device timezone).
 * - Monthly arithmetic clamps to the last day of the month when the start day
 *   exceeds the month length (e.g. start Jan 31 → Feb 28/29, Mar 31).
 * - Weekly and quarterly advance by exact day counts (7 days, 91 days).
 *   Quarterly uses 91 days rather than calendar months to avoid ambiguity
 *   between "3 months" and "13 weeks"; this keeps quarters predictable.
 */

import type { EmiFrequency } from '../database/repositories/emi-schedules';

export type EmiOccurrence = {
  /** 1-based sequence number within the schedule (1 = first instalment). */
  occurrenceNumber: number;
  /** Due date as a YYYY-MM-DD string. */
  dueDate: string;
};

export type GenerateOccurrencesInput = {
  startDate: string;
  frequency: EmiFrequency;
  /** null = indefinite; a positive integer caps the sequence. */
  totalOccurrences: number | null;
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function parseDate(yyyyMmDd: string): { year: number; month: number; day: number } {
  if (typeof yyyyMmDd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) {
    throw new Error(`Date must be a YYYY-MM-DD string, got: "${yyyyMmDd}"`);
  }
  const year = parseInt(yyyyMmDd.slice(0, 4), 10);
  const month = parseInt(yyyyMmDd.slice(5, 7), 10);
  const day = parseInt(yyyyMmDd.slice(8, 10), 10);
  // Validate by round-tripping through Date (UTC)
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() + 1 !== month ||
    d.getUTCDate() !== day
  ) {
    throw new Error(`"${yyyyMmDd}" is not a valid calendar date.`);
  }
  return { year, month, day };
}

function toYyyyMmDd(year: number, month: number, day: number): string {
  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-');
}

function daysInMonth(year: number, month: number): number {
  // Day 0 of next month = last day of this month
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Advance a YYYY-MM-DD date by one period according to `frequency`.
 * The original `startDay` (day-of-month of the very first occurrence) is
 * passed so monthly/quarterly advances always try to land on that day,
 * clamping only when the target month is shorter.
 */
function advanceDate(current: string, frequency: EmiFrequency, startDay: number): string {
  const { year, month, day } = parseDate(current);

  if (frequency === 'weekly') {
    // Add exactly 7 days via UTC epoch arithmetic to avoid DST issues.
    const ms = Date.UTC(year, month - 1, day) + 7 * 24 * 60 * 60 * 1000;
    const d = new Date(ms);
    return toYyyyMmDd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  if (frequency === 'monthly') {
    let nextMonth = month + 1;
    let nextYear = year;
    if (nextMonth > 12) { nextMonth = 1; nextYear += 1; }
    const clampedDay = Math.min(startDay, daysInMonth(nextYear, nextMonth));
    return toYyyyMmDd(nextYear, nextMonth, clampedDay);
  }

  if (frequency === 'quarterly') {
    // 91 days = a stable, predictable quarter regardless of calendar month length.
    const ms = Date.UTC(year, month - 1, day) + 91 * 24 * 60 * 60 * 1000;
    const d = new Date(ms);
    return toYyyyMmDd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  // TypeScript exhaustiveness guard
  const _: never = frequency;
  throw new Error(`Unknown frequency: ${_}`);
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns all occurrences of an EMI schedule whose due date is on or before
 * `endDate` (YYYY-MM-DD), up to `totalOccurrences` if set.
 *
 * Returns an empty array when `startDate > endDate`.
 * Never returns more than `totalOccurrences` entries.
 *
 * The function is pure and deterministic: the same inputs always produce the
 * same output. It never reads or writes the database.
 */
export function generateOccurrences(
  input: GenerateOccurrencesInput,
  endDate: string,
): EmiOccurrence[] {
  const { startDate, frequency, totalOccurrences } = input;

  // Validate inputs
  parseDate(startDate);
  parseDate(endDate);
  if (!['monthly', 'weekly', 'quarterly'].includes(frequency)) {
    throw new Error(`Unknown frequency: "${frequency}"`);
  }
  if (totalOccurrences !== null) {
    if (!Number.isSafeInteger(totalOccurrences) || totalOccurrences < 1) {
      throw new Error('totalOccurrences must be a positive integer or null.');
    }
  }

  const startDay = parseDate(startDate).day;
  const occurrences: EmiOccurrence[] = [];
  let current = startDate;
  let occurrenceNumber = 1;

  while (true) {
    // Stop if we've passed the horizon
    if (current > endDate) break;
    // Stop if we've reached the total count
    if (totalOccurrences !== null && occurrenceNumber > totalOccurrences) break;
    // Safety cap: never produce more than 1200 occurrences in one call
    // (100 years of monthly payments)
    if (occurrenceNumber > 1200) break;

    occurrences.push({ occurrenceNumber, dueDate: current });
    current = advanceDate(current, frequency, startDay);
    occurrenceNumber += 1;
  }

  return occurrences;
}

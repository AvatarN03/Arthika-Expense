/**
 * Pure EMI occurrence status calculation. No React, Expo, SQLite, or screen imports.
 *
 * Given a due date and what is known about whether an occurrence has been paid
 * or skipped, this module derives the display status. "Today" is passed as a
 * parameter so the function remains pure and fully testable without time mocking.
 *
 * Status priority (highest to lowest):
 *   paid > skipped > due-today > overdue > upcoming
 *
 * All dates are YYYY-MM-DD strings. No timezone conversion is performed —
 * the caller is responsible for passing today's local calendar date.
 */

export type OccurrenceStatus = 'upcoming' | 'due-today' | 'overdue' | 'paid' | 'skipped';

export type OccurrenceStatusInput = {
  /** Due date of the occurrence — YYYY-MM-DD. */
  dueDate: string;
  /** True when a payment transaction has been linked to this occurrence. */
  isPaid: boolean;
  /** True when the user has explicitly marked this occurrence as skipped. */
  isSkipped: boolean;
  /** Today's local calendar date — YYYY-MM-DD. Injected so the function is pure. */
  today: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function assertYyyyMmDd(value: string, label: string): void {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} must be a YYYY-MM-DD date string, got: "${value}"`);
  }
  // Validate the calendar date by round-tripping through Date (UTC)
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() + 1 !== m ||
    date.getUTCDate() !== d
  ) {
    throw new Error(`${label} "${value}" is not a valid calendar date.`);
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns the display status of a single EMI occurrence.
 *
 * @param input - Due date, payment/skip state, and today's date.
 * @returns One of: 'paid' | 'skipped' | 'due-today' | 'overdue' | 'upcoming'
 */
export function calculateOccurrenceStatus(input: OccurrenceStatusInput): OccurrenceStatus {
  const { dueDate, isPaid, isSkipped, today } = input;

  assertYyyyMmDd(dueDate, 'dueDate');
  assertYyyyMmDd(today, 'today');

  if (typeof isPaid !== 'boolean') {
    throw new Error('isPaid must be a boolean.');
  }
  if (typeof isSkipped !== 'boolean') {
    throw new Error('isSkipped must be a boolean.');
  }

  // Paid takes priority over everything else — a past-due payment that was
  // eventually made should still show as paid, not overdue.
  if (isPaid) return 'paid';

  // Skipped takes priority over date-based statuses — the user made an
  // explicit decision to skip, so overdue/due-today are suppressed.
  if (isSkipped) return 'skipped';

  if (dueDate === today) return 'due-today';
  if (dueDate < today) return 'overdue';
  return 'upcoming';
}

/**
 * Convenience: returns a human-readable label for a status value.
 */
export const occurrenceStatusLabel: Record<OccurrenceStatus, string> = {
  upcoming: 'Upcoming',
  'due-today': 'Due today',
  overdue: 'Overdue',
  paid: 'Paid',
  skipped: 'Skipped',
};

/**
 * Convenience: returns the theme colour key for a status value.
 * Maps to the keys defined in src/constants/theme.ts Colors.
 */
export const occurrenceStatusColor: Record<
  OccurrenceStatus,
  'textSecondary' | 'warning' | 'destructive' | 'positive'
> = {
  upcoming: 'textSecondary',
  'due-today': 'warning',
  overdue: 'destructive',
  paid: 'positive',
  skipped: 'textSecondary',
};

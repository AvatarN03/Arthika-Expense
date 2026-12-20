/**
 * Pure calendar date and timestamp formatting/validation helpers.
 * Zero React, Expo, or SQLite dependencies so domain, repository, and UI layers share one path.
 */

export type CalendarDateParts = {
  year: number;
  month: number;
  day: number;
};

/** Parses and validates a `YYYY-MM-DD` calendar date string, or returns `null` if invalid. */
export function parseValidYyyyMmDd(value: unknown): CalendarDateParts | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(utc.getTime()) ||
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** Asserts that `value` is a valid `YYYY-MM-DD` calendar date string. */
export function assertValidYyyyMmDd(value: unknown, label = 'Date'): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} must be a YYYY-MM-DD date string, got: "${String(value)}"`);
  }
  if (!parseValidYyyyMmDd(value)) {
    throw new Error(`${label} "${value}" is not a valid calendar date.`);
  }
  return value;
}

/** Formats `(year, month, day)` (1-based month) into `YYYY-MM-DD`. */
export function toYyyyMmDd(year: number, month: number, day: number): string {
  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-');
}

/** Returns local calendar `YYYY-MM-DD` for `referenceDate` (default now). */
export function localTodayYyyyMmDd(referenceDate: Date = new Date()): string {
  return toYyyyMmDd(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    referenceDate.getDate(),
  );
}

/** Returns local calendar `YYYY-MM-DD` shifted by `daysOffset` days. */
export function shiftLocalDateYyyyMmDd(
  daysOffset: number,
  referenceDate: Date = new Date(),
): string {
  const shifted = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate() + daysOffset,
  );
  return localTodayYyyyMmDd(shifted);
}

/** Formats an ISO timestamp into a short local date like `"19 Dec"`. */
export function formatIsoDateShort(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Formats an ISO timestamp into a local date with year like `"19 Dec 2026"`. */
export function formatIsoDateMedium(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** Formats an ISO timestamp into a compact local 24-hour date and time string like `"20 Dec, '26 · 14:30"`. */
export function formatIsoDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const month = date.toLocaleString('en-US', { month: 'short' });
  const day = date.getDate();
  const shortYear = String(date.getFullYear()).slice(-2);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month}, '${shortYear} · ${hours}:${minutes}`;
}

/** Formats a `YYYY-MM-DD` calendar date as `"19 Dec"` without timezone day shifts. */
export function formatYyyyMmDdShort(yyyyMmDd: string): string {
  const parts = parseValidYyyyMmDd(yyyyMmDd);
  if (!parts) return yyyyMmDd;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/** Formats a `YYYY-MM-DD` calendar date as `"19 Dec 2026"` without timezone day shifts. */
export function formatYyyyMmDdMedium(yyyyMmDd: string): string {
  const parts = parseValidYyyyMmDd(yyyyMmDd);
  if (!parts) return yyyyMmDd;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Formats a `YYYY-MM-DD` calendar date as `"20 Dec, '26"` without timezone day shifts. */
export function formatYyyyMmDdCompact(yyyyMmDd: string): string {
  const parts = parseValidYyyyMmDd(yyyyMmDd);
  if (!parts) return yyyyMmDd;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const dayMonth = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  const shortYear = String(parts.year % 100).padStart(2, '0');
  return `${dayMonth}, '${shortYear}`;
}

/** Builds a 7-column Sun–Sat calendar grid (1-based days, `null` for padding). */
export function buildCalendarGrid(year: number, monthIndex: number): (number | null)[] {
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

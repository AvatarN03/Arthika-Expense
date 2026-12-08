/**
 * Pure Activity screen filtering, date-range resolution, and period summary
 * helpers. Zero React, Expo, or SQLite imports.
 */

import type { Transaction, TransactionType } from '../database/repositories/transactions';
import { localMonthBounds } from './spending-summary';

export const ACTIVITY_DATE_PRESETS = ['all', 'this-month', '7d', '30d', 'custom'] as const;
export type ActivityDateRangePreset = (typeof ACTIVITY_DATE_PRESETS)[number];

export const UNCATEGORIZED_FILTER_KEY = '__uncategorized__';

export type ActivityDateBoundsResult = {
  fromIso?: string;
  toIso?: string;
  error: string | null;
};

export type ActivityFilterCriteria = {
  query?: string;
  type?: 'all' | TransactionType;
  sourceId?: string | null;
  category?: string | null;
  fromIso?: string;
  toIso?: string;
  sourceNameById?: ReadonlyMap<string, string>;
};

export type ActivityCurrencyTotal = {
  currencyCode: string;
  spentMinor: number;
  expenseCount: number;
};

export type ActivityPeriodSummary = {
  spentByCurrency: ActivityCurrencyTotal[];
  expenseCount: number;
  transferCount: number;
  adjustmentCount: number;
  recordCount: number;
};

function parseValidYyyyMmDd(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Converts a date preset (or custom `YYYY-MM-DD` start/end dates) into
 * inclusive `fromIso` and exclusive `toIso` UTC timestamps.
 */
export function resolveActivityDateBounds(
  preset: ActivityDateRangePreset,
  customFrom = '',
  customTo = '',
  referenceDate: Date = new Date(),
): ActivityDateBoundsResult {
  if (preset === 'all') {
    return { error: null };
  }
  if (preset === 'this-month') {
    const bounds = localMonthBounds(referenceDate);
    return { fromIso: bounds.startUtcIso, toIso: bounds.endUtcIso, error: null };
  }
  if (preset === '7d' || preset === '30d') {
    const daysBack = preset === '7d' ? 6 : 29;
    const start = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - daysBack,
      0,
      0,
      0,
      0,
    );
    const end = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() + 1,
      0,
      0,
      0,
      0,
    );
    return { fromIso: start.toISOString(), toIso: end.toISOString(), error: null };
  }

  const trimmedFrom = customFrom.trim();
  const trimmedTo = customTo.trim();
  let parsedFrom: { year: number; month: number; day: number } | null = null;
  let parsedTo: { year: number; month: number; day: number } | null = null;

  if (trimmedFrom) {
    parsedFrom = parseValidYyyyMmDd(trimmedFrom);
    if (!parsedFrom) {
      return { error: 'Enter "From" date as a valid YYYY-MM-DD calendar date.' };
    }
  }
  if (trimmedTo) {
    parsedTo = parseValidYyyyMmDd(trimmedTo);
    if (!parsedTo) {
      return { error: 'Enter "To" date as a valid YYYY-MM-DD calendar date.' };
    }
  }
  if (parsedFrom && parsedTo && trimmedFrom > trimmedTo) {
    return { error: '"From" date must be on or before "To" date.' };
  }

  const fromIso = parsedFrom
    ? new Date(parsedFrom.year, parsedFrom.month - 1, parsedFrom.day, 0, 0, 0, 0).toISOString()
    : undefined;
  const toIso = parsedTo
    ? new Date(parsedTo.year, parsedTo.month - 1, parsedTo.day + 1, 0, 0, 0, 0).toISOString()
    : undefined;

  return { fromIso, toIso, error: null };
}

/**
 * Filters transactions cleanly by type, source, category, date range, and free-text query.
 */
export function filterActivityTransactions(
  transactions: readonly Transaction[],
  criteria: ActivityFilterCriteria,
): Transaction[] {
  const normalizedQuery = (criteria.query ?? '').trim().toLowerCase();
  const typeFilter = criteria.type ?? 'all';
  const sourceFilter = criteria.sourceId ?? null;
  const categoryFilter = criteria.category ?? null;

  return transactions.filter((tx) => {
    if (typeFilter !== 'all' && tx.type !== typeFilter) {
      return false;
    }
    if (sourceFilter && tx.sourceId !== sourceFilter) {
      return false;
    }
    if (categoryFilter) {
      if (categoryFilter === UNCATEGORIZED_FILTER_KEY) {
        if (tx.type !== 'expense' || tx.category !== null) return false;
      } else if ((tx.category ?? '').toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
    }
    if (criteria.fromIso && tx.occurredAt < criteria.fromIso) {
      return false;
    }
    if (criteria.toIso && tx.occurredAt >= criteria.toIso) {
      return false;
    }
    if (normalizedQuery) {
      const sourceName = criteria.sourceNameById?.get(tx.sourceId) ?? '';
      const amountDecimal = (tx.amountMinor / 100).toFixed(2);
      const amountCompact = String(tx.amountMinor / 100);
      const haystack = [
        tx.description ?? '',
        tx.category ?? '',
        tx.paymentMethod ?? '',
        tx.type,
        sourceName,
        amountDecimal,
        amountCompact,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Summarizes matching activity rows into per-currency expense totals (excluding
 * voided expenses, transfers, and adjustments) and logical activity counts.
 */
export function summarizeActivityTransactions(
  transactions: readonly Transaction[],
  sourceCurrencyById: ReadonlyMap<string, string>,
): ActivityPeriodSummary {
  const spentMap = new Map<string, ActivityCurrencyTotal>();
  const transferIds = new Set<string>();
  let unlinkedTransferRows = 0;
  let expenseCount = 0;
  let adjustmentCount = 0;

  for (const tx of transactions) {
    if (tx.type === 'expense') {
      if (tx.isVoided || tx.direction !== 'debit') continue;
      expenseCount += 1;
      const currencyCode = sourceCurrencyById.get(tx.sourceId);
      if (!currencyCode) continue;
      const prev = spentMap.get(currencyCode);
      const nextMinor = (prev?.spentMinor ?? 0) + tx.amountMinor;
      if (!Number.isSafeInteger(nextMinor)) {
        throw new Error('Activity expense summary exceeds the safe integer limit.');
      }
      spentMap.set(currencyCode, {
        currencyCode,
        spentMinor: nextMinor,
        expenseCount: (prev?.expenseCount ?? 0) + 1,
      });
    } else if (tx.type === 'transfer') {
      if (tx.transferId) {
        transferIds.add(tx.transferId);
      } else {
        unlinkedTransferRows += 1;
      }
    } else if (tx.type === 'adjustment') {
      adjustmentCount += 1;
    }
  }

  return {
    spentByCurrency: Array.from(spentMap.values()).sort((a, b) =>
      a.currencyCode.localeCompare(b.currencyCode),
    ),
    expenseCount,
    transferCount: transferIds.size + unlinkedTransferRows,
    adjustmentCount,
    recordCount: transactions.length,
  };
}

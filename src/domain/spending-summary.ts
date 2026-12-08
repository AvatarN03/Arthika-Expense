/**
 * Pure monthly spending and Home upcoming-EMI preview calculations.
 * Zero React, Expo, or SQLite dependencies.
 */

import type { EmiSchedule } from '../database/repositories/emi-schedules';
import type { Transaction } from '../database/repositories/transactions';
import {
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  addDaysToYyyyMmDd,
  emiOccurrenceKey,
  type OccurrenceExclusionInput,
} from './emi-commitments';
import { generateOccurrences } from './emi-occurrences';
import { calculateOccurrenceStatus, type OccurrenceStatus } from './emi-status';

export type CurrencySpendingTotal = {
  currencyCode: string;
  spentMinor: number;
  expenseCount: number;
};

export type MonthBounds = {
  year: number;
  monthIndex: number;
  monthLabel: string;
  startUtcIso: string;
  endUtcIso: string;
};

export type UpcomingEmiPreviewItem = {
  scheduleId: string;
  scheduleName: string;
  sourceId: string;
  occurrenceNumber: number;
  dueDate: string;
  amountMinor: number;
  currencyCode: string;
  status: Extract<OccurrenceStatus, 'overdue' | 'due-today' | 'upcoming'>;
};

export type UpcomingEmiPreviewResult = {
  items: UpcomingEmiPreviewItem[];
  totalCount: number;
};

/** Returns local calendar month bounds converted to canonical UTC ISO strings. */
export function localMonthBounds(referenceDate: Date = new Date()): MonthBounds {
  const year = referenceDate.getFullYear();
  const monthIndex = referenceDate.getMonth();
  const monthLabel = referenceDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  const startUtcIso = new Date(year, monthIndex, 1, 0, 0, 0, 0).toISOString();
  const endUtcIso = new Date(year, monthIndex + 1, 1, 0, 0, 0, 0).toISOString();
  return { year, monthIndex, monthLabel, startUtcIso, endUtcIso };
}

/**
 * Computes per-currency spending for a local calendar month.
 * Transfers, adjustments, and voided expenses are always excluded.
 */
export function calculateMonthlySpendingTotals(input: {
  transactions: readonly Transaction[];
  sourceCurrencyById: ReadonlyMap<string, string>;
  year: number;
  monthIndex: number;
}): CurrencySpendingTotal[] {
  const byCurrency = new Map<string, CurrencySpendingTotal>();

  for (const tx of input.transactions) {
    if (tx.type !== 'expense' || tx.direction !== 'debit' || tx.isVoided) {
      continue;
    }
    const occurred = new Date(tx.occurredAt);
    if (
      Number.isNaN(occurred.getTime()) ||
      occurred.getFullYear() !== input.year ||
      occurred.getMonth() !== input.monthIndex
    ) {
      continue;
    }

    const currencyCode = input.sourceCurrencyById.get(tx.sourceId);
    if (!currencyCode) continue;

    const current = byCurrency.get(currencyCode);
    const nextMinor = (current?.spentMinor ?? 0) + tx.amountMinor;
    if (!Number.isSafeInteger(nextMinor)) {
      throw new Error('Monthly spending total exceeds the safe integer limit.');
    }
    byCurrency.set(currencyCode, {
      currencyCode,
      spentMinor: nextMinor,
      expenseCount: (current?.expenseCount ?? 0) + 1,
    });
  }

  return Array.from(byCurrency.values()).sort((a, b) =>
    a.currencyCode.localeCompare(b.currencyCode),
  );
}

/**
 * Returns upcoming unpaid active EMI occurrences within `horizonDays` (default 30),
 * prioritized overdue -> due-today -> upcoming and sorted chronologically.
 */
export function listUpcomingEmiPreview(input: {
  schedules: readonly EmiSchedule[];
  paidOccurrences: OccurrenceExclusionInput;
  today: string;
  horizonDays?: number;
  limit?: number;
}): UpcomingEmiPreviewResult {
  const horizonDays = input.horizonDays ?? DEFAULT_COMMITMENT_HORIZON_DAYS;
  const horizonEndDate = addDaysToYyyyMmDd(input.today, horizonDays);
  const limit = input.limit ?? 4;

  const paidKeys: ReadonlySet<string> = Array.isArray(input.paidOccurrences)
    ? new Set(
        input.paidOccurrences.map((item) =>
          emiOccurrenceKey(item.scheduleId, item.occurrenceNumber),
        ),
      )
    : (input.paidOccurrences as ReadonlySet<string>);

  const upcoming: UpcomingEmiPreviewItem[] = [];

  for (const schedule of input.schedules) {
    if (schedule.status !== 'active') continue;
    const occurrences = generateOccurrences(
      {
        startDate: schedule.startDate,
        frequency: schedule.frequency,
        totalOccurrences: schedule.totalOccurrences,
      },
      horizonEndDate,
    );
    for (const occ of occurrences) {
      if (paidKeys.has(emiOccurrenceKey(schedule.id, occ.occurrenceNumber))) {
        continue;
      }
      const status = calculateOccurrenceStatus({
        dueDate: occ.dueDate,
        isPaid: false,
        isSkipped: false,
        today: input.today,
      });
      if (status !== 'overdue' && status !== 'due-today' && status !== 'upcoming') {
        continue;
      }
      upcoming.push({
        scheduleId: schedule.id,
        scheduleName: schedule.name,
        sourceId: schedule.sourceId,
        occurrenceNumber: occ.occurrenceNumber,
        dueDate: occ.dueDate,
        amountMinor: schedule.amountMinor,
        currencyCode: schedule.currencyCode,
        status,
      });
    }
  }

  const weight: Record<UpcomingEmiPreviewItem['status'], number> = {
    overdue: 0,
    'due-today': 1,
    upcoming: 2,
  };
  upcoming.sort((a, b) => {
    const diff = weight[a.status] - weight[b.status];
    return diff !== 0 ? diff : a.dueDate.localeCompare(b.dueDate);
  });

  return {
    items: upcoming.slice(0, Math.max(0, limit)),
    totalCount: upcoming.length,
  };
}

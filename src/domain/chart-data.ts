/**
 * Pure proportional chart segmentation helpers for spending and source allocation.
 * Zero React, Expo, or SQLite dependencies.
 */

import type { HomeSnapshotTimeline } from '../database/repositories/display-preferences';
import type { MoneySource } from '../database/repositories/money-sources';
import type { Transaction } from '../database/repositories/transactions';

export type BreakdownDatum = {
  id: string;
  label: string;
  valueMinor: number;
};

export type BreakdownSegment = {
  id: string;
  label: string;
  valueMinor: number;
  percentage: number;
  colorIndex: number;
};

export type BreakdownChartModel = {
  segments: BreakdownSegment[];
  totalMinor: number;
};

/**
 * Aggregates positive items into top `maxSegments - 1` slices plus an optional
 * `Other` bucket so compact visual charts remain uncluttered on mobile screens.
 */
export function buildBreakdownSegments(
  items: readonly BreakdownDatum[],
  options: { maxSegments?: number } = {},
): BreakdownChartModel {
  const maxSegments = Math.max(2, options.maxSegments ?? 5);
  const grouped = new Map<string, { label: string; valueMinor: number }>();

  for (const item of items) {
    if (!Number.isSafeInteger(item.valueMinor) || item.valueMinor <= 0) continue;
    const key = item.id;
    const prev = grouped.get(key);
    const nextMinor = (prev?.valueMinor ?? 0) + item.valueMinor;
    if (!Number.isSafeInteger(nextMinor)) {
      throw new Error('Breakdown total exceeds the safe integer limit.');
    }
    grouped.set(key, {
      label: prev?.label ?? item.label,
      valueMinor: nextMinor,
    });
  }

  const sorted = Array.from(grouped.entries())
    .map(([id, entry]) => ({ id, label: entry.label, valueMinor: entry.valueMinor }))
    .sort((a, b) => b.valueMinor - a.valueMinor || a.label.localeCompare(b.label));

  const totalMinor = sorted.reduce((sum, item) => sum + item.valueMinor, 0);
  if (totalMinor === 0) {
    return { segments: [], totalMinor: 0 };
  }

  let consolidated = sorted;
  if (sorted.length > maxSegments) {
    const head = sorted.slice(0, maxSegments - 1);
    const tailMinor = sorted
      .slice(maxSegments - 1)
      .reduce((sum, item) => sum + item.valueMinor, 0);
    consolidated = [...head, { id: '__other__', label: 'Other', valueMinor: tailMinor }];
  }

  const segments: BreakdownSegment[] = consolidated.map((entry, index) => ({
    id: entry.id,
    label: entry.label,
    valueMinor: entry.valueMinor,
    percentage: Math.max(1, Math.round((entry.valueMinor / totalMinor) * 100)),
    colorIndex: index,
  }));

  return { segments, totalMinor };
}

export type DailySpendingBar = {
  dateKey: string;
  dayLabel: string;
  amountMinor: number;
  ratio: number;
  isToday: boolean;
};

export type DailySpendingBarsModel = {
  bars: DailySpendingBar[];
  maxMinor: number;
  totalMinor: number;
};

/**
 * Aggregates non-voided debit expenses across the last `days` local calendar days
 * (default 7, ending on `referenceDate`) for a single currency's bar graph.
 */
export function buildDailySpendingBars(input: {
  transactions: readonly Transaction[];
  sourceCurrencyById: ReadonlyMap<string, string>;
  currencyCode: string;
  days?: number;
  referenceDate?: Date;
}): DailySpendingBarsModel {
  const days = Math.max(1, input.days ?? 7);
  const ref = input.referenceDate ?? new Date();
  const todayYear = ref.getFullYear();
  const todayMonth = ref.getMonth();
  const todayDate = ref.getDate();

  const buckets: { dateKey: string; dayLabel: string; amountMinor: number; isToday: boolean }[] = [];
  const indexByKey = new Map<string, number>();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(todayYear, todayMonth, todayDate - offset);
    const key = [
      String(d.getFullYear()).padStart(4, '0'),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
    const dayLabel = d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2);
    indexByKey.set(key, buckets.length);
    buckets.push({
      dateKey: key,
      dayLabel,
      amountMinor: 0,
      isToday: offset === 0,
    });
  }

  for (const tx of input.transactions) {
    if (tx.type !== 'expense' || tx.direction !== 'debit' || tx.isVoided) continue;
    if (input.sourceCurrencyById.get(tx.sourceId) !== input.currencyCode) continue;
    const occurred = new Date(tx.occurredAt);
    if (Number.isNaN(occurred.getTime())) continue;
    const key = [
      String(occurred.getFullYear()).padStart(4, '0'),
      String(occurred.getMonth() + 1).padStart(2, '0'),
      String(occurred.getDate()).padStart(2, '0'),
    ].join('-');
    const bucketIdx = indexByKey.get(key);
    if (bucketIdx === undefined) continue;
    const nextMinor = buckets[bucketIdx].amountMinor + tx.amountMinor;
    if (!Number.isSafeInteger(nextMinor)) {
      throw new Error('Daily spending total exceeds the safe integer limit.');
    }
    buckets[bucketIdx].amountMinor = nextMinor;
  }

  const maxMinor = buckets.reduce((max, item) => Math.max(max, item.amountMinor), 0);
  const totalMinor = buckets.reduce((sum, item) => sum + item.amountMinor, 0);

  return {
    bars: buckets.map((item) => ({
      ...item,
      ratio: maxMinor > 0 ? item.amountMinor / maxMinor : 0,
    })),
    maxMinor,
    totalMinor,
  };
}

export type CashFlowBar = {
  id: string;
  label: string;
  detailLabel: string;
  expenseMinor: number;
  incomeMinor: number;
  expenseRatio: number;
  incomeRatio: number;
  combinedRatio: number;
  isCurrent: boolean;
};

export type CashFlowBarBreakdown = {
  totalMinor: number;
  expenseSharePct: number;
  incomeSharePct: number;
  expenseShareLabel: string;
  incomeShareLabel: string;
};

function formatSharePercentage(pct: number): string {
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

/**
 * Computes exact expense vs income share percentages for a single Cash Flow bar.
 */
export function computeCashFlowBarBreakdown(
  bar: Pick<CashFlowBar, 'expenseMinor' | 'incomeMinor'>,
): CashFlowBarBreakdown {
  const totalMinor = bar.expenseMinor + bar.incomeMinor;
  if (totalMinor <= 0) {
    return {
      totalMinor: 0,
      expenseSharePct: 0,
      incomeSharePct: 0,
      expenseShareLabel: '0%',
      incomeShareLabel: '0%',
    };
  }
  if (bar.expenseMinor > 0 && bar.incomeMinor === 0) {
    return {
      totalMinor,
      expenseSharePct: 100,
      incomeSharePct: 0,
      expenseShareLabel: '100%',
      incomeShareLabel: '0%',
    };
  }
  if (bar.expenseMinor === 0 && bar.incomeMinor > 0) {
    return {
      totalMinor,
      expenseSharePct: 0,
      incomeSharePct: 100,
      expenseShareLabel: '0%',
      incomeShareLabel: '100%',
    };
  }

  let expenseSharePct = Math.round((bar.expenseMinor / totalMinor) * 1000) / 10;
  if (expenseSharePct <= 0) expenseSharePct = 0.1;
  if (expenseSharePct >= 100) expenseSharePct = 99.9;
  const incomeSharePct = Math.round((100 - expenseSharePct) * 10) / 10;

  return {
    totalMinor,
    expenseSharePct,
    incomeSharePct,
    expenseShareLabel: formatSharePercentage(expenseSharePct),
    incomeShareLabel: formatSharePercentage(incomeSharePct),
  };
}

export type CashFlowTimelineModel = {
  bars: CashFlowBar[];
  maxMinor: number;
  totalExpenseMinor: number;
  totalIncomeMinor: number;
};

export const HOME_SNAPSHOT_TIMELINE_LABELS: Record<HomeSnapshotTimeline, string> = {
  '7d': 'Last 7 days',
  month: 'Current month',
  last_month: 'Last month',
  '3m': 'Last 3 months',
  '6m': 'Last 6 months',
  '1y': 'Last 1 year',
  all: 'All',
};

/** Returns canonical UTC ISO bounds covering the requested home snapshot timeline. */
export function getSpendingTimelineBounds(
  timeline: HomeSnapshotTimeline,
  referenceDate: Date = new Date(),
): { fromIso?: string; toIso?: string } {
  const y = referenceDate.getFullYear();
  const m = referenceDate.getMonth();
  const d = referenceDate.getDate();
  const toIso = new Date(y, m, d + 1, 0, 0, 0, 0).toISOString();

  if (timeline === '7d') {
    return { fromIso: new Date(y, m, d - 6, 0, 0, 0, 0).toISOString(), toIso };
  }
  if (timeline === 'month') {
    return { fromIso: new Date(y, m, 1, 0, 0, 0, 0).toISOString(), toIso };
  }
  if (timeline === 'last_month') {
    return {
      fromIso: new Date(y, m - 1, 1, 0, 0, 0, 0).toISOString(),
      toIso: new Date(y, m, 1, 0, 0, 0, 0).toISOString(),
    };
  }
  if (timeline === 'all') {
    return {};
  }
  const monthCount = timeline === '3m' ? 3 : timeline === '6m' ? 6 : 12;
  return { fromIso: new Date(y, m - (monthCount - 1), 1, 0, 0, 0, 0).toISOString(), toIso };
}

function localDayStartMs(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0).getTime();
}

/**
 * Aggregates expenses (non-voided debit expenses) and inflows (credit adjustments
 * plus newly created source opening balances) across the selected Home timeline.
 */
export function buildCashFlowTimelineBars(input: {
  timeline: HomeSnapshotTimeline;
  transactions: readonly Transaction[];
  sources: readonly Pick<MoneySource, 'id' | 'currencyCode' | 'openingBalanceMinor' | 'createdAt'>[];
  currencyCode: string;
  referenceDate?: Date;
}): CashFlowTimelineModel {
  const ref = input.referenceDate ?? new Date();
  const y = ref.getFullYear();
  const m = ref.getMonth();
  const d = ref.getDate();

  const sourceCurrencyById = new Map(input.sources.map((s) => [s.id, s.currencyCode]));

  type Bucket = {
    id: string;
    label: string;
    detailLabel: string;
    startMs: number;
    endMs: number;
    expenseMinor: number;
    incomeMinor: number;
    isCurrent: boolean;
  };

  const buckets: Bucket[] = [];

  if (input.timeline === '7d') {
    for (let offset = 6; offset >= 0; offset -= 1) {
      const start = new Date(y, m, d - offset, 0, 0, 0, 0);
      const end = new Date(y, m, d - offset + 1, 0, 0, 0, 0);
      const dateText = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      buckets.push({
        id: start.toISOString(),
        label: String(start.getDate()),
        detailLabel: offset === 0 ? `${dateText} · Today` : dateText,
        startMs: start.getTime(),
        endMs: end.getTime(),
        expenseMinor: 0,
        incomeMinor: 0,
        isCurrent: offset === 0,
      });
    }
  } else if (input.timeline === 'month' || input.timeline === 'last_month') {
    const targetYear = input.timeline === 'last_month' ? new Date(y, m - 1, 1).getFullYear() : y;
    const targetMonth = input.timeline === 'last_month' ? new Date(y, m - 1, 1).getMonth() : m;
    const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
    const ranges = [
      [1, 7],
      [8, 14],
      [15, 21],
      [22, 28],
      ...(daysInMonth > 28 ? [[29, daysInMonth]] : []),
    ];
    for (const [startDay, endDay] of ranges) {
      const start = new Date(targetYear, targetMonth, startDay, 0, 0, 0, 0);
      const end = new Date(targetYear, targetMonth, endDay + 1, 0, 0, 0, 0);
      const monthText = start.toLocaleDateString(undefined, { month: 'short' });
      buckets.push({
        id: `d-${targetYear}-${targetMonth}-${startDay}-${endDay}`,
        label: `${startDay}-${endDay}`,
        detailLabel: `${monthText} ${startDay}–${endDay}`,
        startMs: start.getTime(),
        endMs: end.getTime(),
        expenseMinor: 0,
        incomeMinor: 0,
        isCurrent: input.timeline === 'month' && d >= startDay && d <= endDay,
      });
    }
  } else if (input.timeline === 'all') {
    let minYear = y;
    let minMonth = m;
    for (const tx of input.transactions) {
      if (tx.isVoided || sourceCurrencyById.get(tx.sourceId) !== input.currencyCode) continue;
      const dt = new Date(tx.occurredAt);
      if (Number.isNaN(dt.getTime())) continue;
      if (dt.getFullYear() < minYear || (dt.getFullYear() === minYear && dt.getMonth() < minMonth)) {
        minYear = dt.getFullYear();
        minMonth = dt.getMonth();
      }
    }
    for (const source of input.sources) {
      if (source.currencyCode !== input.currencyCode || source.openingBalanceMinor <= 0) continue;
      const dt = new Date(source.createdAt);
      if (Number.isNaN(dt.getTime())) continue;
      if (dt.getFullYear() < minYear || (dt.getFullYear() === minYear && dt.getMonth() < minMonth)) {
        minYear = dt.getFullYear();
        minMonth = dt.getMonth();
      }
    }
    const monthSpan = (y - minYear) * 12 + (m - minMonth) + 1;
    if (monthSpan > 12) {
      for (let yr = minYear; yr <= y; yr += 1) {
        const start = new Date(yr, 0, 1, 0, 0, 0, 0);
        const end = new Date(yr + 1, 0, 1, 0, 0, 0, 0);
        buckets.push({
          id: `y-${yr}`,
          label: String(yr),
          detailLabel: `Year ${yr}`,
          startMs: start.getTime(),
          endMs: end.getTime(),
          expenseMinor: 0,
          incomeMinor: 0,
          isCurrent: yr === y,
        });
      }
    } else {
      for (let offset = monthSpan - 1; offset >= 0; offset -= 1) {
        const start = new Date(y, m - offset, 1, 0, 0, 0, 0);
        const end = new Date(y, m - offset + 1, 1, 0, 0, 0, 0);
        buckets.push({
          id: `${start.getFullYear()}-${start.getMonth() + 1}`,
          label: start.toLocaleDateString(undefined, { month: 'short' }),
          detailLabel: start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
          startMs: start.getTime(),
          endMs: end.getTime(),
          expenseMinor: 0,
          incomeMinor: 0,
          isCurrent: offset === 0,
        });
      }
    }
  } else {
    const count = input.timeline === '3m' ? 3 : input.timeline === '6m' ? 6 : 12;
    for (let offset = count - 1; offset >= 0; offset -= 1) {
      const start = new Date(y, m - offset, 1, 0, 0, 0, 0);
      const end = new Date(y, m - offset + 1, 1, 0, 0, 0, 0);
      buckets.push({
        id: `${start.getFullYear()}-${start.getMonth() + 1}`,
        label: start.toLocaleDateString(undefined, { month: 'short' }),
        detailLabel: start.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        startMs: start.getTime(),
        endMs: end.getTime(),
        expenseMinor: 0,
        incomeMinor: 0,
        isCurrent: offset === 0,
      });
    }
  }

  function findBucket(timestampIso: string): Bucket | undefined {
    const parsed = new Date(timestampIso);
    if (Number.isNaN(parsed.getTime())) return undefined;
    const ms = localDayStartMs(parsed);
    return buckets.find((b) => ms >= b.startMs && ms < b.endMs);
  }

  for (const tx of input.transactions) {
    if (tx.isVoided) continue;
    if (sourceCurrencyById.get(tx.sourceId) !== input.currencyCode) continue;
    const bucket = findBucket(tx.occurredAt);
    if (!bucket) continue;

    if (tx.type === 'expense' && tx.direction === 'debit') {
      const next = bucket.expenseMinor + tx.amountMinor;
      if (!Number.isSafeInteger(next)) {
        throw new Error('Expense bucket total exceeds the safe integer limit.');
      }
      bucket.expenseMinor = next;
    } else if ((tx.type === 'income' || tx.type === 'adjustment') && tx.direction === 'credit') {
      const next = bucket.incomeMinor + tx.amountMinor;
      if (!Number.isSafeInteger(next)) {
        throw new Error('Income bucket total exceeds the safe integer limit.');
      }
      bucket.incomeMinor = next;
    }
  }

  for (const source of input.sources) {
    if (source.currencyCode !== input.currencyCode || source.openingBalanceMinor <= 0) continue;
    const bucket = findBucket(source.createdAt);
    if (!bucket) continue;
    const next = bucket.incomeMinor + source.openingBalanceMinor;
    if (!Number.isSafeInteger(next)) {
      throw new Error('Income bucket total exceeds the safe integer limit.');
    }
    bucket.incomeMinor = next;
  }

  const maxMinor = buckets.reduce(
    (max, item) => Math.max(max, item.expenseMinor, item.incomeMinor),
    0,
  );
  const maxCombinedMinor = buckets.reduce(
    (max, item) => Math.max(max, item.expenseMinor + item.incomeMinor),
    0,
  );
  const totalExpenseMinor = buckets.reduce((sum, item) => sum + item.expenseMinor, 0);
  const totalIncomeMinor = buckets.reduce((sum, item) => sum + item.incomeMinor, 0);

  return {
    bars: buckets.map((item) => ({
      id: item.id,
      label: item.label,
      detailLabel: item.detailLabel,
      expenseMinor: item.expenseMinor,
      incomeMinor: item.incomeMinor,
      expenseRatio: maxMinor > 0 ? item.expenseMinor / maxMinor : 0,
      incomeRatio: maxMinor > 0 ? item.incomeMinor / maxMinor : 0,
      combinedRatio:
        maxCombinedMinor > 0 ? (item.expenseMinor + item.incomeMinor) / maxCombinedMinor : 0,
      isCurrent: item.isCurrent,
    })),
    maxMinor,
    totalExpenseMinor,
    totalIncomeMinor,
  };
}

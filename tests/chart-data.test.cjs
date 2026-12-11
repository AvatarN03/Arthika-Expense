require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  buildBreakdownSegments,
  buildCashFlowTimelineBars,
  buildDailySpendingBars,
  getSpendingTimelineBounds,
} = require('../src/domain/chart-data.ts');

test('buildBreakdownSegments ignores non-positive entries, computes percentages, and groups overflow into Other', () => {
  const model = buildBreakdownSegments(
    [
      { id: 'Food', label: 'Food', valueMinor: 50000 },
      { id: 'Food', label: 'Food', valueMinor: 10000 },
      { id: 'Bills', label: 'Bills', valueMinor: 25000 },
      { id: 'Transport', label: 'Transport', valueMinor: 10000 },
      { id: 'Shopping', label: 'Shopping', valueMinor: 4000 },
      { id: 'Health', label: 'Health', valueMinor: 1000 },
      { id: 'Zero', label: 'Zero', valueMinor: 0 },
      { id: 'Negative', label: 'Negative', valueMinor: -500 },
    ],
    { maxSegments: 4 },
  );

  assert.equal(model.totalMinor, 100000);
  assert.deepEqual(
    model.segments.map((s) => ({ id: s.id, valueMinor: s.valueMinor, percentage: s.percentage })),
    [
      { id: 'Food', valueMinor: 60000, percentage: 60 },
      { id: 'Bills', valueMinor: 25000, percentage: 25 },
      { id: 'Transport', valueMinor: 10000, percentage: 10 },
      { id: '__other__', valueMinor: 5000, percentage: 5 },
    ],
  );
});

test('buildBreakdownSegments returns empty model when there are no positive values', () => {
  assert.deepEqual(buildBreakdownSegments([]), { segments: [], totalMinor: 0 });
  assert.deepEqual(buildBreakdownSegments([{ id: 'x', label: 'X', valueMinor: 0 }]), {
    segments: [],
    totalMinor: 0,
  });
});

test('buildDailySpendingBars buckets last 7 days for target currency and excludes voided or non-expense rows', () => {
  const ref = new Date(2026, 11, 11, 14, 0, 0, 0);
  const twoDaysAgo = new Date(2026, 11, 9, 10, 0, 0, 0).toISOString();
  const todayIso = new Date(2026, 11, 11, 9, 0, 0, 0).toISOString();
  const oldIso = new Date(2026, 11, 1, 9, 0, 0, 0).toISOString();

  const sourceCurrencyById = new Map([
    ['src-inr', 'INR'],
    ['src-usd', 'USD'],
  ]);

  const baseTx = {
    direction: 'debit',
    category: 'Food',
    description: null,
    paymentMethod: null,
    transferId: null,
    createdAt: todayIso,
    updatedAt: todayIso,
  };

  const result = buildDailySpendingBars({
    transactions: [
      { ...baseTx, id: '1', type: 'expense', sourceId: 'src-inr', amountMinor: 5000, occurredAt: twoDaysAgo, isVoided: false },
      { ...baseTx, id: '2', type: 'expense', sourceId: 'src-inr', amountMinor: 10000, occurredAt: todayIso, isVoided: false },
      { ...baseTx, id: '3', type: 'expense', sourceId: 'src-inr', amountMinor: 99999, occurredAt: todayIso, isVoided: true },
      { ...baseTx, id: '4', type: 'transfer', sourceId: 'src-inr', amountMinor: 88888, occurredAt: todayIso, isVoided: false },
      { ...baseTx, id: '5', type: 'expense', sourceId: 'src-usd', amountMinor: 77777, occurredAt: todayIso, isVoided: false },
      { ...baseTx, id: '6', type: 'expense', sourceId: 'src-inr', amountMinor: 12000, occurredAt: oldIso, isVoided: false },
    ],
    sourceCurrencyById,
    currencyCode: 'INR',
    days: 7,
    referenceDate: ref,
  });

  assert.equal(result.bars.length, 7);
  assert.equal(result.maxMinor, 10000);
  assert.equal(result.totalMinor, 15000);
  assert.equal(result.bars[4].amountMinor, 5000);
  assert.equal(result.bars[4].ratio, 0.5);
  assert.equal(result.bars[6].amountMinor, 10000);
  assert.equal(result.bars[6].isToday, true);
  assert.equal(result.bars[6].ratio, 1);
});

test('buildCashFlowTimelineBars aggregates expenses and income across timelines', () => {
  const ref = new Date(2026, 11, 11, 14, 0, 0, 0);
  const dec11Iso = new Date(2026, 11, 11, 10, 0, 0, 0).toISOString();
  const dec9Iso = new Date(2026, 11, 9, 10, 0, 0, 0).toISOString();
  const nov5Iso = new Date(2026, 10, 5, 10, 0, 0, 0).toISOString();

  const sources = [
    { id: 'src-inr', currencyCode: 'INR', openingBalanceMinor: 50000, createdAt: dec9Iso },
  ];

  const baseTx = {
    category: null,
    description: null,
    paymentMethod: null,
    transferId: null,
    createdAt: dec11Iso,
    updatedAt: dec11Iso,
  };

  const transactions = [
    { ...baseTx, id: 'e1', type: 'expense', direction: 'debit', sourceId: 'src-inr', amountMinor: 10000, occurredAt: dec11Iso, isVoided: false },
    { ...baseTx, id: 'a1', type: 'adjustment', direction: 'credit', sourceId: 'src-inr', amountMinor: 25000, occurredAt: dec11Iso, isVoided: false },
    { ...baseTx, id: 't1', type: 'transfer', direction: 'credit', sourceId: 'src-inr', amountMinor: 99999, occurredAt: dec11Iso, isVoided: false },
    { ...baseTx, id: 'e2', type: 'expense', direction: 'debit', sourceId: 'src-inr', amountMinor: 15000, occurredAt: nov5Iso, isVoided: false },
  ];

  const weekModel = buildCashFlowTimelineBars({
    timeline: '7d',
    transactions,
    sources,
    currencyCode: 'INR',
    referenceDate: ref,
  });
  assert.equal(weekModel.bars.length, 7);
  assert.equal(weekModel.bars[6].label, '11');
  assert.equal(weekModel.totalExpenseMinor, 10000);
  assert.equal(weekModel.totalIncomeMinor, 75000);

  const threeMonthBounds = getSpendingTimelineBounds('3m', ref);
  assert.ok(new Date(threeMonthBounds.fromIso).getMonth() === 9);
  const threeMonthModel = buildCashFlowTimelineBars({
    timeline: '3m',
    transactions,
    sources,
    currencyCode: 'INR',
    referenceDate: ref,
  });
  assert.equal(threeMonthModel.bars.length, 3);
  assert.equal(threeMonthModel.totalExpenseMinor, 25000);
  assert.equal(threeMonthModel.totalIncomeMinor, 75000);

  const lastMonthBounds = getSpendingTimelineBounds('last_month', ref);
  assert.equal(new Date(lastMonthBounds.fromIso).getMonth(), 10);
  const lastMonthModel = buildCashFlowTimelineBars({
    timeline: 'last_month',
    transactions,
    sources,
    currencyCode: 'INR',
    referenceDate: ref,
  });
  assert.equal(lastMonthModel.bars.length, 5);
  assert.equal(lastMonthModel.totalExpenseMinor, 15000);
  assert.equal(lastMonthModel.totalIncomeMinor, 0);

  const oneYearModel = buildCashFlowTimelineBars({
    timeline: '1y',
    transactions,
    sources,
    currencyCode: 'INR',
    referenceDate: ref,
  });
  assert.equal(oneYearModel.bars.length, 12);

  assert.deepEqual(getSpendingTimelineBounds('all', ref), {});
});

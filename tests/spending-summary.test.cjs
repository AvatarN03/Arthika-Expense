require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  calculateMonthlySpendingTotals,
  listUpcomingEmiPreview,
  localMonthBounds,
} = require('../src/domain/spending-summary.ts');

test('localMonthBounds produces ISO start and end bounds matching the local calendar month', () => {
  const sample = new Date(2026, 11, 8, 15, 30, 0, 0); // Dec 8, 2026 local
  const bounds = localMonthBounds(sample);
  assert.equal(bounds.year, 2026);
  assert.equal(bounds.monthIndex, 11);
  assert.equal(bounds.startUtcIso.length, 24);
  assert.equal(bounds.endUtcIso.length, 24);
  assert.ok(bounds.startUtcIso <= sample.toISOString());
  assert.ok(sample.toISOString() < bounds.endUtcIso);
});

test('calculateMonthlySpendingTotals sums active expenses only and groups by currency', () => {
  const ts = '2026-12-08T10:00:00.000Z';
  const dec5 = new Date(2026, 11, 5, 14, 0, 0, 0).toISOString();
  const dec9 = new Date(2026, 11, 9, 18, 0, 0, 0).toISOString();
  const nov30 = new Date(2026, 10, 29, 12, 0, 0, 0).toISOString();

  const sourceCurrencyById = new Map([
    ['s-inr', 'INR'],
    ['s-usd', 'USD'],
  ]);

  const transactions = [
    {
      id: 't1',
      type: 'expense',
      direction: 'debit',
      amountMinor: 15000,
      sourceId: 's-inr',
      category: 'Food',
      description: 'Lunch',
      paymentMethod: 'UPI',
      occurredAt: dec5,
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 't2',
      type: 'expense',
      direction: 'debit',
      amountMinor: 5000,
      sourceId: 's-inr',
      category: 'Transport',
      description: 'Cab',
      paymentMethod: null,
      occurredAt: dec9,
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 't-void',
      type: 'expense',
      direction: 'debit',
      amountMinor: 99900,
      sourceId: 's-inr',
      category: 'Shopping',
      description: 'Voided order',
      paymentMethod: null,
      occurredAt: dec9,
      isVoided: true,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 't-transfer',
      type: 'transfer',
      direction: 'debit',
      amountMinor: 40000,
      sourceId: 's-inr',
      category: null,
      description: 'ATM',
      paymentMethod: null,
      occurredAt: dec9,
      isVoided: false,
      transferId: 't-transfer',
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 't-adj',
      type: 'adjustment',
      direction: 'debit',
      amountMinor: 2500,
      sourceId: 's-inr',
      category: null,
      description: 'Reconciliation',
      paymentMethod: null,
      occurredAt: dec9,
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 't-prev-month',
      type: 'expense',
      direction: 'debit',
      amountMinor: 7500,
      sourceId: 's-inr',
      category: 'Bills',
      description: 'Last month',
      paymentMethod: null,
      occurredAt: nov30,
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 't-usd',
      type: 'expense',
      direction: 'debit',
      amountMinor: 1299,
      sourceId: 's-usd',
      category: 'Subscriptions',
      description: 'Hosting',
      paymentMethod: 'Card',
      occurredAt: dec5,
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
  ];

  const totals = calculateMonthlySpendingTotals({
    transactions,
    sourceCurrencyById,
    year: 2026,
    monthIndex: 11,
  });

  assert.deepEqual(totals, [
    { currencyCode: 'INR', spentMinor: 20000, expenseCount: 2 },
    { currencyCode: 'USD', spentMinor: 1299, expenseCount: 1 },
  ]);
});

test('listUpcomingEmiPreview orders overdue -> due-today -> upcoming, skips paid/paused, and caps preview count', () => {
  const ts = '2026-12-01T00:00:00.000Z';
  const schedules = [
    {
      id: 'emi-overdue',
      name: 'Broadband',
      amountMinor: 99900,
      currencyCode: 'INR',
      sourceId: 'bank-1',
      frequency: 'monthly',
      startDate: '2026-12-05',
      totalOccurrences: 12,
      status: 'active',
      notes: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'emi-today',
      name: 'Rent',
      amountMinor: 1500000,
      currencyCode: 'INR',
      sourceId: 'bank-1',
      frequency: 'monthly',
      startDate: '2026-12-08',
      totalOccurrences: 1,
      status: 'active',
      notes: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'emi-later',
      name: 'Phone',
      amountMinor: 250000,
      currencyCode: 'INR',
      sourceId: 'bank-1',
      frequency: 'monthly',
      startDate: '2026-12-15',
      totalOccurrences: 1,
      status: 'active',
      notes: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'emi-paid',
      name: 'Paid EMI',
      amountMinor: 100000,
      currencyCode: 'INR',
      sourceId: 'bank-1',
      frequency: 'monthly',
      startDate: '2026-12-08',
      totalOccurrences: 1,
      status: 'active',
      notes: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'emi-paused',
      name: 'Paused EMI',
      amountMinor: 100000,
      currencyCode: 'INR',
      sourceId: 'bank-1',
      frequency: 'monthly',
      startDate: '2026-12-08',
      totalOccurrences: 1,
      status: 'paused',
      notes: null,
      createdAt: ts,
      updatedAt: ts,
    },
  ];

  const preview = listUpcomingEmiPreview({
    schedules,
    paidOccurrences: [{ scheduleId: 'emi-paid', occurrenceNumber: 1 }],
    today: '2026-12-08',
    horizonDays: 30,
    limit: 2,
  });

  // emi-overdue generates Dec 5 + Jan 5 within 30 days through 2027-01-07 => 4 total active unpaid items.
  assert.equal(preview.totalCount, 4);
  assert.deepEqual(
    preview.items.map((item) => ({ name: item.scheduleName, status: item.status })),
    [
      { name: 'Broadband', status: 'overdue' },
      { name: 'Rent', status: 'due-today' },
    ],
  );
});

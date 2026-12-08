require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  filterActivityTransactions,
  resolveActivityDateBounds,
  summarizeActivityTransactions,
  UNCATEGORIZED_FILTER_KEY,
} = require('../src/domain/activity-filter.ts');

function sampleTransactions() {
  const ts = '2026-12-08T10:00:00.000Z';
  return [
    {
      id: 'exp-food',
      type: 'expense',
      direction: 'debit',
      amountMinor: 45000,
      sourceId: 's-bank',
      category: 'Food',
      description: 'Team lunch',
      paymentMethod: 'UPI',
      occurredAt: new Date(2026, 11, 8, 12, 0, 0, 0).toISOString(),
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'exp-voided',
      type: 'expense',
      direction: 'debit',
      amountMinor: 99000,
      sourceId: 's-bank',
      category: 'Shopping',
      description: 'Refunded order',
      paymentMethod: 'Card',
      occurredAt: new Date(2026, 11, 8, 14, 0, 0, 0).toISOString(),
      isVoided: true,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'exp-uncat-nov',
      type: 'expense',
      direction: 'debit',
      amountMinor: 12000,
      sourceId: 's-cash',
      category: null,
      description: 'Street snacks',
      paymentMethod: 'Cash',
      occurredAt: new Date(2026, 10, 20, 12, 0, 0, 0).toISOString(),
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'tr-debit',
      type: 'transfer',
      direction: 'debit',
      amountMinor: 50000,
      sourceId: 's-bank',
      category: null,
      description: 'ATM',
      paymentMethod: null,
      occurredAt: new Date(2026, 11, 7, 10, 0, 0, 0).toISOString(),
      isVoided: false,
      transferId: 'tr-1',
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'tr-credit',
      type: 'transfer',
      direction: 'credit',
      amountMinor: 50000,
      sourceId: 's-cash',
      category: null,
      description: 'ATM',
      paymentMethod: null,
      occurredAt: new Date(2026, 11, 7, 10, 0, 0, 0).toISOString(),
      isVoided: false,
      transferId: 'tr-1',
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'adj-1',
      type: 'adjustment',
      direction: 'credit',
      amountMinor: 500,
      sourceId: 's-usd',
      category: null,
      description: 'Found change',
      paymentMethod: null,
      occurredAt: new Date(2026, 11, 6, 10, 0, 0, 0).toISOString(),
      isVoided: false,
      transferId: null,
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}

test('resolveActivityDateBounds validates custom dates and computes presets cleanly', () => {
  const ref = new Date(2026, 11, 8, 16, 0, 0, 0);
  assert.deepEqual(resolveActivityDateBounds('all', '', '', ref), { error: null });

  const month = resolveActivityDateBounds('this-month', '', '', ref);
  assert.equal(month.error, null);
  assert.ok(month.fromIso && month.toIso && month.fromIso < month.toIso);

  const customOk = resolveActivityDateBounds('custom', '2026-12-01', '2026-12-08', ref);
  assert.equal(customOk.error, null);
  assert.ok(customOk.fromIso && customOk.toIso && customOk.fromIso < customOk.toIso);

  assert.match(resolveActivityDateBounds('custom', '2026-02-30', '', ref).error, /From/);
  assert.match(resolveActivityDateBounds('custom', '2026-12-10', '2026-12-05', ref).error, /before/);
});

test('filterActivityTransactions combines keyword search, category, source, type, and date bounds', () => {
  const items = sampleTransactions();
  const sourceNameById = new Map([
    ['s-bank', 'HDFC Savings'],
    ['s-cash', 'Wallet Cash'],
    ['s-usd', 'USD Travel'],
  ]);

  const byKeyword = filterActivityTransactions(items, {
    query: 'hdfc',
    sourceNameById,
  });
  assert.deepEqual(byKeyword.map((t) => t.id), ['exp-food', 'exp-voided', 'tr-debit']);

  const byUncat = filterActivityTransactions(items, {
    category: UNCATEGORIZED_FILTER_KEY,
  });
  assert.deepEqual(byUncat.map((t) => t.id), ['exp-uncat-nov']);

  const ref = new Date(2026, 11, 8, 16, 0, 0, 0);
  const { fromIso, toIso } = resolveActivityDateBounds('this-month', '', '', ref);
  const filtered = filterActivityTransactions(items, {
    type: 'expense',
    sourceId: 's-bank',
    category: 'food',
    fromIso,
    toIso,
    query: '450',
    sourceNameById,
  });
  assert.deepEqual(filtered.map((t) => t.id), ['exp-food']);
});

test('summarizeActivityTransactions totals active expenses per currency and excludes voided/transfers', () => {
  const items = sampleTransactions();
  const currencyById = new Map([
    ['s-bank', 'INR'],
    ['s-cash', 'INR'],
    ['s-usd', 'USD'],
  ]);

  const summary = summarizeActivityTransactions(items, currencyById);
  assert.deepEqual(summary, {
    spentByCurrency: [{ currencyCode: 'INR', spentMinor: 57000, expenseCount: 2 }],
    expenseCount: 2,
    transferCount: 1,
    adjustmentCount: 1,
    recordCount: 6,
  });
});

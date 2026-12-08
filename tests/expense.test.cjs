require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  buildExpenseOccurredAt,
  localDateString,
  validateExpense,
} = require('../src/domain/expense.ts');

const validInput = {
  amountMinor: 840,
  sourceId: 'abc',
  occurredAt: '2026-11-22T10:30:00+05:30',
  category: '  Food  ',
  description: '  Groceries  ',
  paymentMethod: '  UPI  ',
};

test('valid expense normalizes text and timestamp', () => {
  const result = validateExpense(validInput);
  assert.equal(result.amountMinor, 840);
  assert.equal(result.sourceId, 'abc');
  assert.equal(result.occurredAt, '2026-11-22T05:00:00.000Z');
  assert.equal(result.category, 'Food');
  assert.equal(result.description, 'Groceries');
  assert.equal(result.paymentMethod, 'UPI');
});

test('optional description and payment method may be omitted or blank', () => {
  const minimal = validateExpense({ amountMinor: 10, sourceId: 's', occurredAt: '2026-11-22T10:00:00Z' });
  assert.deepEqual({ description: minimal.description, paymentMethod: minimal.paymentMethod }, {
    description: null, paymentMethod: null,
  });
  const blank = validateExpense({
    amountMinor: 10, sourceId: 's', occurredAt: '2026-11-22T10:00:00Z',
    description: '   ', paymentMethod: '',
  });
  assert.deepEqual({ description: blank.description, paymentMethod: blank.paymentMethod }, {
    description: null, paymentMethod: null,
  });
});

test('expense amount must be a positive safe integer', () => {
  for (const amountMinor of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN]) {
    assert.throws(() => validateExpense({ ...validInput, amountMinor }), /amount/i);
  }
});

test('source ID must be non-empty text', () => {
  for (const sourceId of ['', '   ', '\0']) {
    assert.throws(() => validateExpense({ ...validInput, sourceId }));
  }
});

test('occurred-at must be a valid ISO timestamp with a timezone', () => {
  for (const occurredAt of ['', '2026-11-22T10:00:00', 'not-a-date', '2026-11-22T10:00:00+99:99']) {
    assert.throws(() => validateExpense({ ...validInput, occurredAt }));
  }
});

test('description and payment method reject null characters and non-strings', () => {
  for (const description of ['bad\0text', 100]) {
    assert.throws(() => validateExpense({ ...validInput, description }));
  }
  for (const paymentMethod of ['bad\0method', 100]) {
    assert.throws(() => validateExpense({ ...validInput, paymentMethod }));
  }
  assert.throws(() => validateExpense({ ...validInput, category: 'bad\0cat' }));
});

test('buildExpenseOccurredAt accepts valid dates, keeps same-day time, and rejects invalid dates', () => {
  const now = new Date('2026-12-08T09:15:30.000Z');
  const todayStr = localDateString(now);
  assert.equal(buildExpenseOccurredAt(todayStr, now), now.toISOString());

  const past = buildExpenseOccurredAt('2026-11-15', now);
  assert.equal(past.length, 24);
  assert.equal(past.endsWith('Z'), true);
  assert.equal(localDateString(new Date(past)), '2026-11-15');

  for (const bad of ['', '2026/12/08', '2026-02-30', '2026-13-01']) {
    assert.throws(() => buildExpenseOccurredAt(bad, now));
  }
});
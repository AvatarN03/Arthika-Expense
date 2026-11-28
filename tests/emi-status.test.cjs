require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  calculateOccurrenceStatus,
  occurrenceStatusLabel,
  occurrenceStatusColor,
} = require('../src/domain/emi-status.ts');

const TODAY = '2026-11-28';
const YESTERDAY = '2026-11-27';
const TOMORROW = '2026-11-29';
const PAST = '2026-10-01';
const FUTURE = '2027-03-15';

// ── Core status rules ─────────────────────────────────────────────────────────

test('upcoming when due date is in the future', () => {
  const status = calculateOccurrenceStatus({
    dueDate: FUTURE, isPaid: false, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'upcoming');
});

test('due-today when due date equals today', () => {
  const status = calculateOccurrenceStatus({
    dueDate: TODAY, isPaid: false, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'due-today');
});

test('overdue when due date is in the past and not paid or skipped', () => {
  const status = calculateOccurrenceStatus({
    dueDate: PAST, isPaid: false, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'overdue');
});

test('overdue when due date was yesterday', () => {
  const status = calculateOccurrenceStatus({
    dueDate: YESTERDAY, isPaid: false, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'overdue');
});

test('paid takes priority over due-today', () => {
  const status = calculateOccurrenceStatus({
    dueDate: TODAY, isPaid: true, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'paid');
});

test('paid takes priority over overdue', () => {
  const status = calculateOccurrenceStatus({
    dueDate: PAST, isPaid: true, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'paid');
});

test('paid takes priority over upcoming', () => {
  // Edge case: a prepaid future instalment
  const status = calculateOccurrenceStatus({
    dueDate: FUTURE, isPaid: true, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'paid');
});

test('skipped takes priority over due-today', () => {
  const status = calculateOccurrenceStatus({
    dueDate: TODAY, isPaid: false, isSkipped: true, today: TODAY,
  });
  assert.equal(status, 'skipped');
});

test('skipped takes priority over overdue', () => {
  const status = calculateOccurrenceStatus({
    dueDate: PAST, isPaid: false, isSkipped: true, today: TODAY,
  });
  assert.equal(status, 'skipped');
});

test('skipped takes priority over upcoming', () => {
  const status = calculateOccurrenceStatus({
    dueDate: FUTURE, isPaid: false, isSkipped: true, today: TODAY,
  });
  assert.equal(status, 'skipped');
});

test('paid takes priority over skipped when both are true', () => {
  // Should not happen in practice, but the rule is well-defined: paid wins.
  const status = calculateOccurrenceStatus({
    dueDate: TODAY, isPaid: true, isSkipped: true, today: TODAY,
  });
  assert.equal(status, 'paid');
});

// ── Boundary: tomorrow ────────────────────────────────────────────────────────

test('tomorrow is upcoming not due-today', () => {
  const status = calculateOccurrenceStatus({
    dueDate: TOMORROW, isPaid: false, isSkipped: false, today: TODAY,
  });
  assert.equal(status, 'upcoming');
});

// ── Boundary: year/month crossings ────────────────────────────────────────────

test('overdue across month boundary', () => {
  const status = calculateOccurrenceStatus({
    dueDate: '2026-10-31', isPaid: false, isSkipped: false, today: '2026-11-01',
  });
  assert.equal(status, 'overdue');
});

test('overdue across year boundary', () => {
  const status = calculateOccurrenceStatus({
    dueDate: '2025-12-31', isPaid: false, isSkipped: false, today: '2026-01-01',
  });
  assert.equal(status, 'overdue');
});

test('upcoming across year boundary', () => {
  const status = calculateOccurrenceStatus({
    dueDate: '2027-01-01', isPaid: false, isSkipped: false, today: '2026-12-31',
  });
  assert.equal(status, 'upcoming');
});

// ── Validation ────────────────────────────────────────────────────────────────

test('invalid dueDate format throws', () => {
  assert.throws(
    () => calculateOccurrenceStatus({ dueDate: '28-11-2026', isPaid: false, isSkipped: false, today: TODAY }),
    /YYYY-MM-DD/,
  );
});

test('invalid today format throws', () => {
  assert.throws(
    () => calculateOccurrenceStatus({ dueDate: TODAY, isPaid: false, isSkipped: false, today: '2026/11/28' }),
    /YYYY-MM-DD/,
  );
});

test('non-boolean isPaid throws', () => {
  assert.throws(
    () => calculateOccurrenceStatus({ dueDate: TODAY, isPaid: 'yes', isSkipped: false, today: TODAY }),
    /isPaid must be a boolean/,
  );
});

test('non-boolean isSkipped throws', () => {
  assert.throws(
    () => calculateOccurrenceStatus({ dueDate: TODAY, isPaid: false, isSkipped: 1, today: TODAY }),
    /isSkipped must be a boolean/,
  );
});

test('invalid calendar date throws', () => {
  assert.throws(
    () => calculateOccurrenceStatus({ dueDate: '2026-02-30', isPaid: false, isSkipped: false, today: TODAY }),
    /not a valid calendar date/,
  );
});

// ── Label and color maps ──────────────────────────────────────────────────────

test('occurrenceStatusLabel covers all five statuses', () => {
  const statuses = ['upcoming', 'due-today', 'overdue', 'paid', 'skipped'];
  for (const s of statuses) {
    assert.ok(occurrenceStatusLabel[s], `Missing label for status: ${s}`);
    assert.equal(typeof occurrenceStatusLabel[s], 'string');
  }
});

test('occurrenceStatusColor covers all five statuses', () => {
  const statuses = ['upcoming', 'due-today', 'overdue', 'paid', 'skipped'];
  const validColors = ['textSecondary', 'warning', 'destructive', 'positive'];
  for (const s of statuses) {
    assert.ok(validColors.includes(occurrenceStatusColor[s]), `Bad color for status: ${s}`);
  }
});

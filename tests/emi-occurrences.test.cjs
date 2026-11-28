require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { generateOccurrences } = require('../src/domain/emi-occurrences.ts');

// ── Monthly ───────────────────────────────────────────────────────────────────

test('monthly schedule produces correct due dates up to horizon', () => {
  const result = generateOccurrences(
    { startDate: '2026-01-15', frequency: 'monthly', totalOccurrences: null },
    '2026-04-30',
  );
  assert.deepEqual(result, [
    { occurrenceNumber: 1, dueDate: '2026-01-15' },
    { occurrenceNumber: 2, dueDate: '2026-02-15' },
    { occurrenceNumber: 3, dueDate: '2026-03-15' },
    { occurrenceNumber: 4, dueDate: '2026-04-15' },
  ]);
});

test('monthly schedule stops at totalOccurrences before horizon', () => {
  const result = generateOccurrences(
    { startDate: '2026-01-01', frequency: 'monthly', totalOccurrences: 3 },
    '2030-12-31',
  );
  assert.equal(result.length, 3);
  assert.equal(result[0].dueDate, '2026-01-01');
  assert.equal(result[2].dueDate, '2026-03-01');
});

test('monthly clamps to last day when start day exceeds month length', () => {
  const result = generateOccurrences(
    { startDate: '2026-01-31', frequency: 'monthly', totalOccurrences: 4 },
    '2030-12-31',
  );
  // Jan 31 → Feb 28 (2026 not a leap year) → Mar 31 → Apr 30
  assert.equal(result[0].dueDate, '2026-01-31');
  assert.equal(result[1].dueDate, '2026-02-28');
  assert.equal(result[2].dueDate, '2026-03-31');
  assert.equal(result[3].dueDate, '2026-04-30');
});

test('monthly clamps to Feb 29 in leap year', () => {
  const result = generateOccurrences(
    { startDate: '2024-01-31', frequency: 'monthly', totalOccurrences: 2 },
    '2030-12-31',
  );
  // Jan 31 2024 → Feb 29 2024 (leap year)
  assert.equal(result[0].dueDate, '2024-01-31');
  assert.equal(result[1].dueDate, '2024-02-29');
});

test('monthly schedule with start date after horizon returns empty', () => {
  const result = generateOccurrences(
    { startDate: '2027-01-01', frequency: 'monthly', totalOccurrences: null },
    '2026-12-31',
  );
  assert.equal(result.length, 0);
});

test('monthly schedule with horizon equal to start date returns one occurrence', () => {
  const result = generateOccurrences(
    { startDate: '2026-06-01', frequency: 'monthly', totalOccurrences: null },
    '2026-06-01',
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].dueDate, '2026-06-01');
  assert.equal(result[0].occurrenceNumber, 1);
});

// ── Weekly ────────────────────────────────────────────────────────────────────

test('weekly schedule advances by exactly 7 days each time', () => {
  const result = generateOccurrences(
    { startDate: '2026-11-01', frequency: 'weekly', totalOccurrences: 5 },
    '2030-12-31',
  );
  assert.equal(result.length, 5);
  assert.equal(result[0].dueDate, '2026-11-01');
  assert.equal(result[1].dueDate, '2026-11-08');
  assert.equal(result[2].dueDate, '2026-11-15');
  assert.equal(result[3].dueDate, '2026-11-22');
  assert.equal(result[4].dueDate, '2026-11-29');
});

test('weekly schedule crosses month boundary correctly', () => {
  const result = generateOccurrences(
    { startDate: '2026-10-29', frequency: 'weekly', totalOccurrences: 3 },
    '2030-12-31',
  );
  assert.equal(result[0].dueDate, '2026-10-29');
  assert.equal(result[1].dueDate, '2026-11-05');
  assert.equal(result[2].dueDate, '2026-11-12');
});

// ── Quarterly ─────────────────────────────────────────────────────────────────

test('quarterly schedule advances by 91 days each time', () => {
  const result = generateOccurrences(
    { startDate: '2026-01-01', frequency: 'quarterly', totalOccurrences: 4 },
    '2030-12-31',
  );
  assert.equal(result.length, 4);
  assert.equal(result[0].dueDate, '2026-01-01');
  // +91 days from Jan 1 = Apr 2
  assert.equal(result[1].dueDate, '2026-04-02');
  // +91 days from Apr 2 = Jul 2
  assert.equal(result[2].dueDate, '2026-07-02');
  // +91 days from Jul 2 = Oct 1
  assert.equal(result[3].dueDate, '2026-10-01');
});

// ── Sequence numbers ──────────────────────────────────────────────────────────

test('occurrence numbers are sequential starting from 1', () => {
  const result = generateOccurrences(
    { startDate: '2026-03-01', frequency: 'monthly', totalOccurrences: 6 },
    '2030-12-31',
  );
  result.forEach((occ, i) => {
    assert.equal(occ.occurrenceNumber, i + 1);
  });
});

// ── Horizon filtering ─────────────────────────────────────────────────────────

test('occurrences exactly on the horizon date are included', () => {
  const result = generateOccurrences(
    { startDate: '2026-01-01', frequency: 'monthly', totalOccurrences: null },
    '2026-03-01',
  );
  assert.equal(result.length, 3);
  assert.equal(result[2].dueDate, '2026-03-01');
});

test('occurrences one day after the horizon are excluded', () => {
  const result = generateOccurrences(
    { startDate: '2026-01-01', frequency: 'monthly', totalOccurrences: null },
    '2026-02-28',
  );
  // Feb 1 is included, Mar 1 is not
  assert.equal(result.length, 2);
  assert.equal(result[1].dueDate, '2026-02-01');
});

// ── Validation ────────────────────────────────────────────────────────────────

test('invalid startDate throws', () => {
  assert.throws(
    () => generateOccurrences({ startDate: '01-01-2026', frequency: 'monthly', totalOccurrences: null }, '2030-12-31'),
    /YYYY-MM-DD/,
  );
});

test('invalid endDate throws', () => {
  assert.throws(
    () => generateOccurrences({ startDate: '2026-01-01', frequency: 'monthly', totalOccurrences: null }, 'not-a-date'),
    /YYYY-MM-DD/,
  );
});

test('invalid frequency throws', () => {
  assert.throws(
    () => generateOccurrences({ startDate: '2026-01-01', frequency: 'biweekly', totalOccurrences: null }, '2030-12-31'),
    /frequency/i,
  );
});

test('zero totalOccurrences throws', () => {
  assert.throws(
    () => generateOccurrences({ startDate: '2026-01-01', frequency: 'monthly', totalOccurrences: 0 }, '2030-12-31'),
    /positive integer/,
  );
});

test('negative totalOccurrences throws', () => {
  assert.throws(
    () => generateOccurrences({ startDate: '2026-01-01', frequency: 'monthly', totalOccurrences: -1 }, '2030-12-31'),
    /positive integer/,
  );
});

// ── Safety cap ────────────────────────────────────────────────────────────────

test('indefinite schedule is capped at 1200 occurrences', () => {
  const result = generateOccurrences(
    { startDate: '1900-01-01', frequency: 'monthly', totalOccurrences: null },
    '9999-12-31',
  );
  assert.equal(result.length, 1200);
  assert.equal(result[0].occurrenceNumber, 1);
  assert.equal(result[1199].occurrenceNumber, 1200);
});

// ── Determinism ───────────────────────────────────────────────────────────────

test('same inputs always produce the same output', () => {
  const input = { startDate: '2026-05-10', frequency: 'monthly', totalOccurrences: 12 };
  const a = generateOccurrences(input, '2030-12-31');
  const b = generateOccurrences(input, '2030-12-31');
  assert.deepEqual(a, b);
});

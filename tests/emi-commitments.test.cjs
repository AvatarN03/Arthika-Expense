require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  addDaysToYyyyMmDd,
  calculateAvailableAfterCommitments,
  calculateEmiCommitments,
  calculateSourceShortfalls,
  emiOccurrenceKey,
} = require('../src/domain/emi-commitments.ts');

function makeSchedule(overrides = {}) {
  return {
    id: 'emi-1',
    sourceId: 'src-hdfc',
    amountMinor: 500000, // ₹5,000.00
    currencyCode: 'INR',
    frequency: 'monthly',
    startDate: '2026-11-01',
    totalOccurrences: null,
    status: 'active',
    ...overrides,
  };
}

// ── Single & multiple schedules ───────────────────────────────────────────────

test('sums unpaid occurrences for an active schedule up to endDate', () => {
  const result = calculateEmiCommitments({
    schedules: [makeSchedule({ startDate: '2026-11-01', amountMinor: 250000 })],
    endDate: '2027-01-15',
  });

  // Nov 1, Dec 1, Jan 1 = 3 occurrences
  assert.deepEqual(result.bySource, [
    {
      sourceId: 'src-hdfc',
      currencyCode: 'INR',
      committedMinor: 750000,
      unpaidOccurrenceCount: 3,
    },
  ]);
  assert.deepEqual(result.totals, [
    {
      currencyCode: 'INR',
      committedMinor: 750000,
      unpaidOccurrenceCount: 3,
    },
  ]);
});

test('combines multiple active schedules sharing the same source and currency', () => {
  const result = calculateEmiCommitments({
    schedules: [
      makeSchedule({
        id: 'emi-laptop',
        sourceId: 'src-hdfc',
        amountMinor: 300000,
        frequency: 'monthly',
        startDate: '2026-11-05',
      }),
      makeSchedule({
        id: 'emi-gym',
        sourceId: 'src-hdfc',
        amountMinor: 50000,
        frequency: 'weekly',
        startDate: '2026-11-01',
        totalOccurrences: 2,
      }),
    ],
    endDate: '2026-12-10',
  });

  // Laptop: Nov 5, Dec 5 = 2 * 300000 = 600000
  // Gym: Nov 1, Nov 8 (capped at 2) = 2 * 50000 = 100000
  assert.deepEqual(result.bySource, [
    {
      sourceId: 'src-hdfc',
      currencyCode: 'INR',
      committedMinor: 700000,
      unpaidOccurrenceCount: 4,
    },
  ]);
  assert.deepEqual(result.totals, [
    {
      currencyCode: 'INR',
      committedMinor: 700000,
      unpaidOccurrenceCount: 4,
    },
  ]);
});

// ── Per-source & per-currency grouping ────────────────────────────────────────

test('groups commitments separately per source and sums totals per currency', () => {
  const result = calculateEmiCommitments({
    schedules: [
      makeSchedule({ id: 'emi-b', sourceId: 'src-sbi', amountMinor: 200000, startDate: '2026-11-10', totalOccurrences: 1 }),
      makeSchedule({ id: 'emi-a', sourceId: 'src-axis', amountMinor: 150000, startDate: '2026-11-15', totalOccurrences: 2 }),
      makeSchedule({ id: 'emi-usd', sourceId: 'src-wise', currencyCode: 'USD', amountMinor: 1999, startDate: '2026-11-20', totalOccurrences: 1 }),
    ],
    endDate: '2026-12-31',
  });

  // Sorted deterministically by sourceId, currencyCode
  assert.deepEqual(result.bySource, [
    { sourceId: 'src-axis', currencyCode: 'INR', committedMinor: 300000, unpaidOccurrenceCount: 2 },
    { sourceId: 'src-sbi', currencyCode: 'INR', committedMinor: 200000, unpaidOccurrenceCount: 1 },
    { sourceId: 'src-wise', currencyCode: 'USD', committedMinor: 1999, unpaidOccurrenceCount: 1 },
  ]);
  assert.deepEqual(result.totals, [
    { currencyCode: 'INR', committedMinor: 500000, unpaidOccurrenceCount: 3 },
    { currencyCode: 'USD', committedMinor: 1999, unpaidOccurrenceCount: 1 },
  ]);
});

test('never mixes different currencies on the same sourceId', () => {
  const result = calculateEmiCommitments({
    schedules: [
      makeSchedule({ id: 'emi-inr', sourceId: 'src-multi', currencyCode: 'INR', amountMinor: 10000, totalOccurrences: 1 }),
      makeSchedule({ id: 'emi-usd', sourceId: 'src-multi', currencyCode: 'USD', amountMinor: 500, totalOccurrences: 1 }),
    ],
    endDate: '2026-12-31',
  });

  assert.deepEqual(result.bySource, [
    { sourceId: 'src-multi', currencyCode: 'INR', committedMinor: 10000, unpaidOccurrenceCount: 1 },
    { sourceId: 'src-multi', currencyCode: 'USD', committedMinor: 500, unpaidOccurrenceCount: 1 },
  ]);
  assert.deepEqual(result.totals, [
    { currencyCode: 'INR', committedMinor: 10000, unpaidOccurrenceCount: 1 },
    { currencyCode: 'USD', committedMinor: 500, unpaidOccurrenceCount: 1 },
  ]);
});

// ── Paid & skipped exclusions ─────────────────────────────────────────────────

test('excludes paid occurrences provided as OccurrenceRef array', () => {
  const result = calculateEmiCommitments({
    schedules: [makeSchedule({ id: 'emi-1', startDate: '2026-11-01', amountMinor: 100000 })],
    paidOccurrences: [
      { scheduleId: 'emi-1', occurrenceNumber: 1 },
      { scheduleId: 'emi-1', occurrenceNumber: 3 },
    ],
    endDate: '2027-01-31',
  });

  // Nov 1 (paid), Dec 1 (unpaid), Jan 1 (paid) -> only Dec 1 remains
  assert.deepEqual(result.bySource, [
    { sourceId: 'src-hdfc', currencyCode: 'INR', committedMinor: 100000, unpaidOccurrenceCount: 1 },
  ]);
});

test('excludes paid and skipped occurrences provided as key Sets', () => {
  const result = calculateEmiCommitments({
    schedules: [makeSchedule({ id: 'emi-1', startDate: '2026-11-01', amountMinor: 100000 })],
    paidOccurrences: new Set([emiOccurrenceKey('emi-1', 1)]),
    skippedOccurrences: new Set([emiOccurrenceKey('emi-1', 2)]),
    endDate: '2027-01-31',
  });

  // Nov 1 (paid), Dec 1 (skipped), Jan 1 (unpaid) -> 1 occurrence
  assert.deepEqual(result.bySource, [
    { sourceId: 'src-hdfc', currencyCode: 'INR', committedMinor: 100000, unpaidOccurrenceCount: 1 },
  ]);
});

test('omits source from result when all occurrences in horizon are paid', () => {
  const result = calculateEmiCommitments({
    schedules: [makeSchedule({ id: 'emi-1', startDate: '2026-11-01', totalOccurrences: 2 })],
    paidOccurrences: [
      { scheduleId: 'emi-1', occurrenceNumber: 1 },
      { scheduleId: 'emi-1', occurrenceNumber: 2 },
    ],
    endDate: '2027-06-01',
  });

  assert.deepEqual(result, { bySource: [], totals: [] });
});

// ── Schedule status & boundaries ──────────────────────────────────────────────

test('excludes paused and completed schedules from commitments', () => {
  const result = calculateEmiCommitments({
    schedules: [
      makeSchedule({ id: 'emi-active', sourceId: 'src-1', status: 'active', totalOccurrences: 1, amountMinor: 10000 }),
      makeSchedule({ id: 'emi-paused', sourceId: 'src-2', status: 'paused', totalOccurrences: 5, amountMinor: 20000 }),
      makeSchedule({ id: 'emi-done', sourceId: 'src-3', status: 'completed', totalOccurrences: 5, amountMinor: 30000 }),
    ],
    endDate: '2027-03-01',
  });

  assert.deepEqual(result.bySource, [
    { sourceId: 'src-1', currencyCode: 'INR', committedMinor: 10000, unpaidOccurrenceCount: 1 },
  ]);
  assert.deepEqual(result.totals, [
    { currencyCode: 'INR', committedMinor: 10000, unpaidOccurrenceCount: 1 },
  ]);
});

test('respects totalOccurrences cap and inclusive endDate boundary', () => {
  const result = calculateEmiCommitments({
    schedules: [
      makeSchedule({
        id: 'emi-capped',
        startDate: '2026-11-30',
        frequency: 'monthly',
        totalOccurrences: 2,
        amountMinor: 40000,
      }),
      makeSchedule({
        id: 'emi-future',
        sourceId: 'src-other',
        startDate: '2027-01-01',
        amountMinor: 50000,
      }),
    ],
    endDate: '2026-12-30',
  });

  // emi-capped: Nov 30 and Dec 30 (exact boundary) -> 2 * 40000 = 80000
  // emi-future: Jan 1 > Dec 30 -> 0 occurrences
  assert.deepEqual(result.bySource, [
    { sourceId: 'src-hdfc', currencyCode: 'INR', committedMinor: 80000, unpaidOccurrenceCount: 2 },
  ]);
});

test('returns empty arrays when schedules list is empty', () => {
  assert.deepEqual(
    calculateEmiCommitments({ schedules: [], endDate: '2026-12-31' }),
    { bySource: [], totals: [] },
  );
});

// ── Validation ────────────────────────────────────────────────────────────────

test('rejects invalid endDate even when schedules is empty', () => {
  assert.throws(
    () => calculateEmiCommitments({ schedules: [], endDate: '2026-02-30' }),
    /not a valid calendar date/,
  );
  assert.throws(
    () => calculateEmiCommitments({ schedules: [], endDate: 'bad-date' }),
    /YYYY-MM-DD/,
  );
});

test('rejects duplicate schedule IDs', () => {
  assert.throws(
    () =>
      calculateEmiCommitments({
        schedules: [makeSchedule({ id: 'dup' }), makeSchedule({ id: 'dup' })],
        endDate: '2026-12-31',
      }),
    /Duplicate schedule ID/,
  );
});

test('rejects invalid schedule fields and overflow', () => {
  assert.throws(
    () => calculateEmiCommitments({ schedules: [makeSchedule({ amountMinor: 0 })], endDate: '2026-12-31' }),
    /positive/,
  );
  assert.throws(
    () => calculateEmiCommitments({ schedules: [makeSchedule({ amountMinor: 12.5 })], endDate: '2026-12-31' }),
    /safe integer/,
  );
  assert.throws(
    () => calculateEmiCommitments({ schedules: [makeSchedule({ currencyCode: 'inr' })], endDate: '2026-12-31' }),
    /three uppercase letters/,
  );
  assert.throws(
    () => calculateEmiCommitments({ schedules: [makeSchedule({ sourceId: '   ' })], endDate: '2026-12-31' }),
    /source ID/i,
  );
  assert.throws(
    () => calculateEmiCommitments({ schedules: [makeSchedule({ status: 'archived' })], endDate: '2026-12-31' }),
    /status/i,
  );
  assert.throws(
    () =>
      calculateEmiCommitments({
        schedules: [makeSchedule({ amountMinor: Number.MAX_SAFE_INTEGER, totalOccurrences: 2 })],
        endDate: '2027-01-01',
      }),
    /safe integer/,
  );
});

// ── Horizon date & availability helpers ───────────────────────────────────────

test('default commitment horizon is 30 days', () => {
  assert.equal(DEFAULT_COMMITMENT_HORIZON_DAYS, 30);
});

test('addDaysToYyyyMmDd handles month, year, and leap-year boundaries', () => {
  assert.equal(addDaysToYyyyMmDd('2026-11-28', 30), '2026-12-28');
  assert.equal(addDaysToYyyyMmDd('2026-12-15', 30), '2027-01-14');
  assert.equal(addDaysToYyyyMmDd('2024-02-28', 1), '2024-02-29');
  assert.equal(addDaysToYyyyMmDd('2026-11-28', 0), '2026-11-28');
});

test('addDaysToYyyyMmDd rejects invalid dates and negative or non-integer days', () => {
  assert.throws(() => addDaysToYyyyMmDd('2026-02-30', 30), /not a valid calendar date/);
  assert.throws(() => addDaysToYyyyMmDd('2026-11-28', -1), /non-negative safe integer/);
  assert.throws(() => addDaysToYyyyMmDd('2026-11-28', 1.5), /non-negative safe integer/);
});

test('calculateAvailableAfterCommitments subtracts commitments per currency without mixing', () => {
  const commitments = calculateEmiCommitments({
    schedules: [
      makeSchedule({ id: 'emi-1', sourceId: 'src-1', currencyCode: 'INR', amountMinor: 250000, startDate: '2026-11-30', totalOccurrences: 1 }),
      makeSchedule({ id: 'emi-2', sourceId: 'src-2', currencyCode: 'USD', amountMinor: 10000, startDate: '2026-11-30', totalOccurrences: 1 }),
    ],
    endDate: '2026-12-28',
  });

  const availability = calculateAvailableAfterCommitments(
    [
      { currencyCode: 'INR', totalMinor: 600000 },
      { currencyCode: 'USD', totalMinor: 4000 },
      { currencyCode: 'EUR', totalMinor: 20000 },
    ],
    commitments,
  );

  assert.deepEqual(availability, [
    { currencyCode: 'EUR', trackedMinor: 20000, committedMinor: 0, availableMinor: 20000, unpaidOccurrenceCount: 0 },
    { currencyCode: 'INR', trackedMinor: 600000, committedMinor: 250000, availableMinor: 350000, unpaidOccurrenceCount: 1 },
    { currencyCode: 'USD', trackedMinor: 4000, committedMinor: 10000, availableMinor: -6000, unpaidOccurrenceCount: 1 },
  ]);
});

test('calculateAvailableAfterCommitments includes commitment-only currencies with zero tracked balance', () => {
  const commitments = calculateEmiCommitments({
    schedules: [
      makeSchedule({ id: 'emi-1', sourceId: 'src-1', currencyCode: 'INR', amountMinor: 15000, startDate: '2026-12-01', totalOccurrences: 1 }),
    ],
    endDate: '2026-12-28',
  });

  const availability = calculateAvailableAfterCommitments([], commitments);
  assert.deepEqual(availability, [
    { currencyCode: 'INR', trackedMinor: 0, committedMinor: 15000, availableMinor: -15000, unpaidOccurrenceCount: 1 },
  ]);
});

// ── Per-source shortfall warnings ─────────────────────────────────────────────

test('calculateSourceShortfalls flags sources whose tracked balance cannot cover upcoming commitments', () => {
  const commitments = calculateEmiCommitments({
    schedules: [
      // Tracked 1,500.00 vs committed 2,000.00 -> shortfall 500.00
      makeSchedule({ id: 'emi-short', sourceId: 'src-hdfc', amountMinor: 200000, startDate: '2026-12-05', totalOccurrences: 1 }),
      // Tracked 5,000.00 vs committed 5,000.00 -> covered (exact)
      makeSchedule({ id: 'emi-exact', sourceId: 'src-sbi', amountMinor: 500000, startDate: '2026-12-10', totalOccurrences: 1 }),
      // Tracked 3,000.00 vs combined 1,500 + 2,500 = 4,000.00 -> shortfall 1,000.00
      makeSchedule({ id: 'emi-combo-1', sourceId: 'src-axis', amountMinor: 150000, startDate: '2026-12-03', totalOccurrences: 1 }),
      makeSchedule({ id: 'emi-combo-2', sourceId: 'src-axis', amountMinor: 250000, startDate: '2026-12-15', totalOccurrences: 1 }),
    ],
    endDate: '2026-12-28',
  });

  const shortfalls = calculateSourceShortfalls(
    [
      { sourceId: 'src-hdfc', currencyCode: 'INR', balanceMinor: 150000 },
      { sourceId: 'src-sbi', currencyCode: 'INR', balanceMinor: 500000 },
      { sourceId: 'src-axis', currencyCode: 'INR', balanceMinor: 300000 },
      { sourceId: 'src-neg-no-emi', currencyCode: 'INR', balanceMinor: -50000 },
    ],
    commitments,
  );

  assert.deepEqual(shortfalls, [
    {
      sourceId: 'src-axis',
      currencyCode: 'INR',
      trackedMinor: 300000,
      committedMinor: 400000,
      shortfallMinor: 100000,
      unpaidOccurrenceCount: 2,
    },
    {
      sourceId: 'src-hdfc',
      currencyCode: 'INR',
      trackedMinor: 150000,
      committedMinor: 200000,
      shortfallMinor: 50000,
      unpaidOccurrenceCount: 1,
    },
  ]);
});

test('calculateSourceShortfalls increases shortfall for negative tracked balances and excludes paid EMIs', () => {
  const commitments = calculateEmiCommitments({
    schedules: [
      makeSchedule({ id: 'emi-neg', sourceId: 'src-neg', amountMinor: 50000, startDate: '2026-12-01', totalOccurrences: 1 }),
      makeSchedule({ id: 'emi-paid', sourceId: 'src-paid', amountMinor: 50000, startDate: '2026-12-01', totalOccurrences: 1 }),
    ],
    paidOccurrences: [{ scheduleId: 'emi-paid', occurrenceNumber: 1 }],
    endDate: '2026-12-28',
  });

  const shortfalls = calculateSourceShortfalls(
    [
      { sourceId: 'src-neg', currencyCode: 'INR', balanceMinor: -10000 },
      { sourceId: 'src-paid', currencyCode: 'INR', balanceMinor: 0 },
    ],
    commitments,
  );

  assert.deepEqual(shortfalls, [
    {
      sourceId: 'src-neg',
      currencyCode: 'INR',
      trackedMinor: -10000,
      committedMinor: 50000,
      shortfallMinor: 60000,
      unpaidOccurrenceCount: 1,
    },
  ]);
});

test('calculateSourceShortfalls does not mix currencies and treats missing source balance as zero', () => {
  const commitments = calculateEmiCommitments({
    schedules: [
      makeSchedule({ id: 'emi-usd', sourceId: 'src-inr-only', currencyCode: 'USD', amountMinor: 10000, startDate: '2026-12-05', totalOccurrences: 1 }),
      makeSchedule({ id: 'emi-missing', sourceId: 'src-archived', currencyCode: 'INR', amountMinor: 75000, startDate: '2026-12-05', totalOccurrences: 1 }),
    ],
    endDate: '2026-12-28',
  });

  const shortfalls = calculateSourceShortfalls(
    [{ sourceId: 'src-inr-only', currencyCode: 'INR', balanceMinor: 9999999 }],
    commitments,
  );

  assert.deepEqual(shortfalls, [
    {
      sourceId: 'src-archived',
      currencyCode: 'INR',
      trackedMinor: 0,
      committedMinor: 75000,
      shortfallMinor: 75000,
      unpaidOccurrenceCount: 1,
    },
    {
      sourceId: 'src-inr-only',
      currencyCode: 'USD',
      trackedMinor: 0,
      committedMinor: 10000,
      shortfallMinor: 10000,
      unpaidOccurrenceCount: 1,
    },
  ]);
});

test('calculateSourceShortfalls rejects duplicate sources and unsafe integer overflow', () => {
  const emptyCommitments = { bySource: [], totals: [] };
  assert.throws(
    () =>
      calculateSourceShortfalls(
        [
          { sourceId: 'src-1', currencyCode: 'INR', balanceMinor: 100 },
          { sourceId: 'src-1', currencyCode: 'INR', balanceMinor: 200 },
        ],
        emptyCommitments,
      ),
    /Duplicate source ID/,
  );
  assert.throws(
    () =>
      calculateSourceShortfalls(
        [{ sourceId: 'src-1', currencyCode: 'INR', balanceMinor: -10 }],
        {
          bySource: [
            { sourceId: 'src-1', currencyCode: 'INR', committedMinor: Number.MAX_SAFE_INTEGER, unpaidOccurrenceCount: 1 },
          ],
          totals: [],
        },
      ),
    /safe integer/,
  );
});

require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { buildBreakdownSegments } = require('../src/domain/chart-data.ts');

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

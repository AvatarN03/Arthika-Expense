/**
 * Pure proportional chart segmentation helpers for spending and source allocation.
 * Zero React, Expo, or SQLite dependencies.
 */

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

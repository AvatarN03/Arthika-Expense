import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ExpenseDatePickerModal } from '@/components/expenses/expense-date-picker-modal';
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  formatYyyyMmDdCompact,
  localTodayYyyyMmDd,
  parseValidYyyyMmDd,
  shiftLocalDateYyyyMmDd,
  toYyyyMmDd,
} from '@/lib/date';

export type ActivityDatePreset =
  | 'all'
  | 'today'
  | 'last-7d'
  | 'this-month'
  | 'last-month'
  | 'custom';

export type ActivityDateFilter = {
  preset: ActivityDatePreset;
  fromDate: string | null;
  toDate: string | null;
};

export const ALL_TIME_FILTER: ActivityDateFilter = {
  preset: 'all',
  fromDate: null,
  toDate: null,
};

function startOfLocalDayIso(yyyyMmDd: string): string | undefined {
  const parts = parseValidYyyyMmDd(yyyyMmDd);
  if (!parts) return undefined;
  return new Date(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0).toISOString();
}

function endExclusiveOfLocalDayIso(yyyyMmDd: string): string | undefined {
  const parts = parseValidYyyyMmDd(yyyyMmDd);
  if (!parts) return undefined;
  return new Date(parts.year, parts.month - 1, parts.day + 1, 0, 0, 0, 0).toISOString();
}

function monthBounds(year: number, monthIndex: number): { fromDate: string; toDate: string } {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return {
    fromDate: toYyyyMmDd(year, monthIndex + 1, 1),
    toDate: toYyyyMmDd(year, monthIndex + 1, lastDay),
  };
}

function monthLabel(year: number, monthIndex: number): string {
  const date = new Date(year, monthIndex, 1);
  const shortMonth = date.toLocaleString('en-US', { month: 'short' });
  const shortYear = String(date.getFullYear()).slice(-2);
  return `${shortMonth} '${shortYear}`;
}

export function resolveDateFilterBounds(filter: ActivityDateFilter): {
  fromIso?: string;
  toIso?: string;
} {
  if (filter.preset === 'all') return {};
  return {
    fromIso: filter.fromDate ? startOfLocalDayIso(filter.fromDate) : undefined,
    toIso: filter.toDate ? endExclusiveOfLocalDayIso(filter.toDate) : undefined,
  };
}

export function formatDateFilterLabel(filter: ActivityDateFilter): string {
  if (filter.preset === 'all') return 'All time';
  if (filter.preset === 'today') return 'Today';
  if (filter.preset === 'last-7d') return 'Last 7d';
  const now = new Date();
  if (filter.preset === 'this-month') return monthLabel(now.getFullYear(), now.getMonth());
  if (filter.preset === 'last-month') return monthLabel(now.getFullYear(), now.getMonth() - 1);
  if (filter.fromDate && filter.toDate) {
    if (filter.fromDate === filter.toDate) return formatYyyyMmDdCompact(filter.fromDate);
    return `${formatYyyyMmDdCompact(filter.fromDate)} – ${formatYyyyMmDdCompact(filter.toDate)}`;
  }
  return 'Custom';
}

type DateRangeFilterModalProps = {
  visible: boolean;
  value: ActivityDateFilter;
  onApply: (next: ActivityDateFilter) => void;
  onClose: () => void;
};

export function DateRangeFilterModal({
  visible,
  value,
  onApply,
  onClose,
}: DateRangeFilterModalProps) {
  const theme = useTheme();
  const today = localTodayYyyyMmDd();
  const now = new Date();
  const thisMonth = monthBounds(now.getFullYear(), now.getMonth());
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = monthBounds(lastMonthDate.getFullYear(), lastMonthDate.getMonth());

  const [customFrom, setCustomFrom] = useState(value.fromDate ?? thisMonth.fromDate);
  const [customTo, setCustomTo] = useState(value.toDate ?? today);
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);

  const presets: {
    key: ActivityDatePreset;
    label: string;
    subtitle?: string;
    filter: ActivityDateFilter;
  }[] = [
    { key: 'all', label: 'All time', filter: ALL_TIME_FILTER },
    {
      key: 'today',
      label: 'Today',
      subtitle: formatYyyyMmDdCompact(today),
      filter: { preset: 'today', fromDate: today, toDate: today },
    },
    {
      key: 'last-7d',
      label: 'Last 7 days',
      subtitle: `${formatYyyyMmDdCompact(shiftLocalDateYyyyMmDd(-6))} – ${formatYyyyMmDdCompact(today)}`,
      filter: { preset: 'last-7d', fromDate: shiftLocalDateYyyyMmDd(-6), toDate: today },
    },
    {
      key: 'this-month',
      label: 'This month',
      subtitle: monthLabel(now.getFullYear(), now.getMonth()),
      filter: { preset: 'this-month', ...thisMonth },
    },
    {
      key: 'last-month',
      label: 'Last month',
      subtitle: monthLabel(lastMonthDate.getFullYear(), lastMonthDate.getMonth()),
      filter: { preset: 'last-month', ...lastMonth },
    },
  ];

  function applyCustom() {
    const start = customFrom <= customTo ? customFrom : customTo;
    const end = customFrom <= customTo ? customTo : customFrom;
    onApply({ preset: 'custom', fromDate: start, toDate: end });
    onClose();
  }

  return (
    <>
      <BottomDrawerSheet
        visible={visible}
        title="Filter by date"
        heightPct="66.67%"
        onClose={onClose}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <View
            style={[
              styles.groupCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            {presets.map((item, index) => {
              const selected = value.preset === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    onApply(item.filter);
                    onClose();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.presetRow,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.border,
                    },
                    selected && { backgroundColor: theme.backgroundSelected },
                    pressed && !selected && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <View style={styles.presetText}>
                    <ThemedText
                      type={selected ? 'smallBold' : 'small'}
                      themeColor={selected ? 'primary' : 'text'}>
                      {item.label}
                    </ThemedText>
                    {item.subtitle && (
                      <ThemedText type="label" themeColor="textSecondary">
                        {item.subtitle}
                      </ThemedText>
                    )}
                  </View>
                  {selected && (
                    <View style={[styles.dot, { backgroundColor: theme.primary }]} />
                  )}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.customSection}>
            <ThemedText type="label" themeColor="textSecondary">
              Custom range
            </ThemedText>
            <View style={styles.customRow}>
              <Pressable
                onPress={() => setPickerTarget('from')}
                accessibilityRole="button"
                accessibilityLabel={`From date ${formatYyyyMmDdCompact(customFrom)}`}
                style={({ pressed }) => [
                  styles.dateField,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="label" themeColor="textSecondary">
                  From
                </ThemedText>
                <View style={styles.dateFieldValue}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {formatYyyyMmDdCompact(customFrom)}
                  </ThemedText>
                  <AppIcon name="calendar" size={14} colorKey="primary" />
                </View>
              </Pressable>

              <Pressable
                onPress={() => setPickerTarget('to')}
                accessibilityRole="button"
                accessibilityLabel={`To date ${formatYyyyMmDdCompact(customTo)}`}
                style={({ pressed }) => [
                  styles.dateField,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="label" themeColor="textSecondary">
                  To
                </ThemedText>
                <View style={styles.dateFieldValue}>
                  <ThemedText type="smallBold" numberOfLines={1}>
                    {formatYyyyMmDdCompact(customTo)}
                  </ThemedText>
                  <AppIcon name="calendar" size={14} colorKey="primary" />
                </View>
              </Pressable>
            </View>
            <Button label="Apply range" onPress={applyCustom} />
          </View>
        </ScrollView>
      </BottomDrawerSheet>

      <ExpenseDatePickerModal
        visible={pickerTarget !== null}
        selectedDate={pickerTarget === 'from' ? customFrom : customTo}
        todayDate={today}
        onSelectDate={(picked) => {
          if (pickerTarget === 'from') setCustomFrom(picked);
          if (pickerTarget === 'to') setCustomTo(picked);
          setPickerTarget(null);
        }}
        onClose={() => setPickerTarget(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    gap: Spacing.four,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
  },
  groupCard: {
    borderRadius: Radii.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  presetRow: {
    minHeight: 50,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  presetText: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  customSection: {
    gap: Spacing.two,
  },
  customRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  dateField: {
    flex: 1,
    minWidth: 0,
    borderRadius: Radii.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: 2,
  },
  dateFieldValue: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.one,
  },
  pressed: { opacity: 0.72 },
});

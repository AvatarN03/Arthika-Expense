import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { buildCalendarGrid, parseValidYyyyMmDd, toYyyyMmDd } from '@/lib/date';

const WEEKDAY_HEADERS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

type ExpenseDatePickerModalProps = {
  visible: boolean;
  selectedDate: string;
  todayDate: string;
  onSelectDate: (yyyyMmDd: string) => void;
  onClose: () => void;
};

/**
 * Monthly calendar modal for picking a custom expense date.
 */
export function ExpenseDatePickerModal({
  visible,
  selectedDate,
  todayDate,
  onSelectDate,
  onClose,
}: ExpenseDatePickerModalProps) {
  const theme = useTheme();
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const parsed = parseValidYyyyMmDd(selectedDate);
    if (parsed) return { year: parsed.year, monthIndex: parsed.month - 1 };
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });

  const calendarCells = useMemo(
    () => buildCalendarGrid(calendarMonth.year, calendarMonth.monthIndex),
    [calendarMonth],
  );
  const calendarHeaderLabel = new Date(
    calendarMonth.year,
    calendarMonth.monthIndex,
    1,
  ).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  function shiftCalendarMonth(delta: number) {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: next.getFullYear(), monthIndex: next.getMonth() };
    });
  }

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable
        style={[styles.dialogBackdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.calendarCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View style={styles.calendarHeader}>
            <Pressable
              onPress={() => shiftCalendarMonth(-1)}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              style={({ pressed }) => [
                styles.calendarNavButton,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <AppIcon name="chevron-left" size={16} colorKey="text" />
            </Pressable>
            <ThemedText type="smallBold">{calendarHeaderLabel}</ThemedText>
            <Pressable
              onPress={() => shiftCalendarMonth(1)}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              style={({ pressed }) => [
                styles.calendarNavButton,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <AppIcon name="chevron-right" size={16} colorKey="text" />
            </Pressable>
          </View>

          <View style={styles.calendarWeekRow}>
            {WEEKDAY_HEADERS.map((wd) => (
              <View key={wd} style={styles.calendarCell}>
                <ThemedText type="label" themeColor="textSecondary">
                  {wd}
                </ThemedText>
              </View>
            ))}
          </View>

          <View style={styles.calendarGrid}>
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <View key={`empty-${idx}`} style={styles.calendarCell} />;
              }
              const cellDate = toYyyyMmDd(
                calendarMonth.year,
                calendarMonth.monthIndex + 1,
                day,
              );
              const selected = cellDate === selectedDate;
              const isToday = cellDate === todayDate;
              return (
                <Pressable
                  key={cellDate}
                  onPress={() => {
                    onSelectDate(cellDate);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.calendarCell,
                    styles.calendarDayButton,
                    isToday && !selected && { borderWidth: 1, borderColor: theme.primary },
                    selected && { backgroundColor: theme.primary },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    type={selected ? 'smallBold' : 'small'}
                    themeColor={selected ? 'primaryForeground' : 'text'}>
                    {String(day)}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 },
  dialogBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  calendarCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: Radii.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calendarNavButton: {
    width: 38,
    height: 38,
    borderRadius: Radii.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarWeekRow: {
    flexDirection: 'row',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarDayButton: {
    borderRadius: Radii.small,
  },
});

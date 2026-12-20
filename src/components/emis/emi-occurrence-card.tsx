import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing, type ThemeColor } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { EmiSchedule } from '@/database/repositories/emi-schedules';
import type { EmiOccurrence } from '@/domain/emi-occurrences';
import {
  occurrenceStatusLabel,
  type OccurrenceStatus,
} from '@/domain/emi-status';
import { useTheme } from '@/hooks/use-theme';
import { formatYyyyMmDdCompact } from '@/lib/date';

export type EmiOccurrenceRow = {
  schedule: EmiSchedule;
  occurrence: EmiOccurrence;
  status: OccurrenceStatus;
};

type EmiOccurrenceCardProps = {
  row: EmiOccurrenceRow;
  sourceName: string;
  separated?: boolean;
  onMarkPaid: (row: EmiOccurrenceRow) => void;
  onMarkUnpaid?: (row: EmiOccurrenceRow) => void;
};

const STATUS_DOT_COLOR: Record<OccurrenceStatus, ThemeColor> = {
  overdue: 'destructive',
  'due-today': 'warning',
  upcoming: 'primary',
  paid: 'positive',
  skipped: 'textSecondary',
};

/**
 * Compact EMI occurrence row rendered inside a grouped Card with clear spacing
 * between the amount and the Mark paid / Mark unpaid action.
 */
export function EmiOccurrenceCard({
  row,
  sourceName,
  separated = false,
  onMarkPaid,
  onMarkUnpaid,
}: EmiOccurrenceCardProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const { schedule, occurrence, status } = row;
  const [isBusy, setIsBusy] = useState(false);

  const canMarkPaid =
    status === 'upcoming' || status === 'due-today' || status === 'overdue';
  const canMarkUnpaid = status === 'paid' && Boolean(onMarkUnpaid);
  const isUrgent = status === 'overdue' || status === 'due-today';
  const dotColorKey = STATUS_DOT_COLOR[status];

  const metaParts = [sourceName];
  if (status !== 'due-today') {
    metaParts.push(formatYyyyMmDdCompact(occurrence.dueDate));
  }

  return (
    <View
      style={[
        styles.row,
        separated && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.border,
        },
      ]}>
      <View style={styles.topLine}>
        <View style={styles.titleGroup}>
          <View
            style={[styles.statusDot, { backgroundColor: theme[dotColorKey] }]}
          />
          <ThemedText type="smallBold" numberOfLines={1} style={styles.nameText}>
            {schedule.name}
          </ThemedText>
          {status !== 'upcoming' && (
            <View
              style={[
                styles.statusTag,
                {
                  backgroundColor:
                    status === 'paid'
                      ? theme.backgroundSelected
                      : theme.backgroundElement,
                },
              ]}>
              <ThemedText
                type="label"
                themeColor={dotColorKey}
                style={styles.statusTagText}>
                {occurrenceStatusLabel[status]}
              </ThemedText>
            </View>
          )}
        </View>

        <ThemedText
          type="smallBold"
          style={styles.tabularAmount}
          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
          {formatAmount(schedule.amountMinor, schedule.currencyCode)}
        </ThemedText>
      </View>

      <View style={styles.bottomLine}>
        <ThemedText
          type="label"
          themeColor="textSecondary"
          numberOfLines={1}
          style={styles.metaText}>
          {metaParts.join(' · ')}
        </ThemedText>

        {canMarkPaid && (
          <Pressable
            onPress={() => {
              setIsBusy(false);
              onMarkPaid(row);
            }}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel={`Mark ${schedule.name} as paid`}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: isUrgent
                  ? theme.primary
                  : theme.backgroundSelected,
                borderColor: theme.primary,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              type="label"
              themeColor={isUrgent ? 'primaryForeground' : 'primary'}
              style={styles.actionText}>
              Mark paid
            </ThemedText>
          </Pressable>
        )}

        {canMarkUnpaid && (
          <Pressable
            onPress={() => onMarkUnpaid?.(row)}
            accessibilityRole="button"
            accessibilityLabel={`Mark ${schedule.name} as unpaid`}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            style={({ pressed }) => [
              styles.actionButton,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              type="label"
              themeColor="textSecondary"
              style={styles.actionText}>
              Mark unpaid
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.two + 2,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  nameText: {
    flexShrink: 1,
  },
  statusTag: {
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusTagText: {
    fontSize: 11,
    lineHeight: 14,
  },
  tabularAmount: {
    fontVariant: ['tabular-nums'],
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingLeft: 16,
  },
  metaText: {
    flex: 1,
    minWidth: 0,
  },
  actionButton: {
    minHeight: 32,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontSize: 12,
    lineHeight: 16,
  },
  pressed: { opacity: 0.72 },
});

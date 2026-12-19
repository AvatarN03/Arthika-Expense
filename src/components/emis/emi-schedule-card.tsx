import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { EmiSchedule } from '@/database/repositories/emi-schedules';
import { EMI_FREQUENCY_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';

type EmiScheduleCardProps = {
  schedule: EmiSchedule;
  sourceName: string;
  separated?: boolean;
  onEdit: () => void;
  onPause: () => void;
  onResume: () => void;
  onRequestComplete: () => void;
};

/**
 * Compact EMI schedule row rendered inside a grouped Card with inline Edit, Pause/Resume,
 * and Complete actions.
 */
export function EmiScheduleCard({
  schedule,
  sourceName,
  separated = false,
  onEdit,
  onPause,
  onResume,
  onRequestComplete,
}: EmiScheduleCardProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();

  const frequencyLabel =
    EMI_FREQUENCY_LABELS[schedule.frequency] ?? schedule.frequency;
  const countLabel =
    schedule.totalOccurrences !== null
      ? `${schedule.totalOccurrences} instalments`
      : 'Indefinite';

  const statusTagLabel =
    schedule.status === 'paused'
      ? 'Paused'
      : schedule.status === 'completed'
        ? 'Completed'
        : null;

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
          <ThemedText type="smallBold" numberOfLines={1} style={styles.nameText}>
            {schedule.name}
          </ThemedText>
          {statusTagLabel && (
            <View
              style={[
                styles.statusTag,
                {
                  backgroundColor:
                    schedule.status === 'completed'
                      ? theme.backgroundSelected
                      : theme.backgroundElement,
                },
              ]}>
              <ThemedText
                type="label"
                themeColor={
                  schedule.status === 'completed' ? 'positive' : 'warning'
                }
                style={styles.statusTagText}>
                {statusTagLabel}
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

      <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
        {`${sourceName} · ${frequencyLabel} · ${countLabel}`}
      </ThemedText>

      {schedule.notes ? (
        <ThemedText type="label" themeColor="textSecondary" numberOfLines={2}>
          {schedule.notes}
        </ThemedText>
      ) : null}

      {schedule.status !== 'completed' && (
        <View style={styles.actionsRow}>
          <Pressable
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${schedule.name}`}
            hitSlop={{ top: 6, bottom: 6 }}
            style={({ pressed }) => [
              styles.actionChip,
              {
                borderColor: theme.border,
                backgroundColor: theme.surface,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="label" themeColor="primary" style={styles.actionText}>
              Edit
            </ThemedText>
          </Pressable>

          {schedule.status === 'active' && (
            <Pressable
              onPress={onPause}
              accessibilityRole="button"
              accessibilityLabel={`Pause ${schedule.name}`}
              hitSlop={{ top: 6, bottom: 6 }}
              style={({ pressed }) => [
                styles.actionChip,
                {
                  borderColor: theme.border,
                  backgroundColor: theme.surface,
                },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="label" themeColor="text" style={styles.actionText}>
                Pause
              </ThemedText>
            </Pressable>
          )}

          {schedule.status === 'paused' && (
            <Pressable
              onPress={onResume}
              accessibilityRole="button"
              accessibilityLabel={`Resume ${schedule.name}`}
              hitSlop={{ top: 6, bottom: 6 }}
              style={({ pressed }) => [
                styles.actionChip,
                {
                  borderColor: theme.primary,
                  backgroundColor: theme.backgroundSelected,
                },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="label" themeColor="primary" style={styles.actionText}>
                Resume
              </ThemedText>
            </Pressable>
          )}

          <Pressable
            onPress={onRequestComplete}
            accessibilityRole="button"
            accessibilityLabel={`Mark ${schedule.name} as completed`}
            hitSlop={{ top: 6, bottom: 6 }}
            style={({ pressed }) => [styles.completeLink, pressed && styles.pressed]}>
            <ThemedText type="label" themeColor="textSecondary" style={styles.actionText}>
              Complete
            </ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 4,
    gap: Spacing.one + 2,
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
  nameText: {
    flexShrink: 1,
  },
  statusTag: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  statusTagText: {
    fontSize: 11,
    lineHeight: 14,
  },
  tabularAmount: {
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.one,
    flexWrap: 'wrap',
  },
  actionChip: {
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontSize: 12,
    lineHeight: 16,
  },
  completeLink: {
    minHeight: 30,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
});

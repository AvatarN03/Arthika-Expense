import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge } from '@/components/ui/app-icon';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { PersonalReminder } from '@/database/repositories/reminders';
import { useTheme } from '@/hooks/use-theme';
import { formatYyyyMmDdCompact, localTodayYyyyMmDd } from '@/lib/date';

type PersonalReminderCardProps = {
  reminder: PersonalReminder;
  separated?: boolean;
  onSettle: (reminder: PersonalReminder) => void;
  onReopen: (reminder: PersonalReminder) => void;
  onEdit: (reminder: PersonalReminder) => void;
  onDelete: (reminder: PersonalReminder) => void;
};

export function PersonalReminderCard({
  reminder,
  separated = false,
  onSettle,
  onReopen,
  onEdit,
  onDelete,
}: PersonalReminderCardProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const [menuOpen, setMenuOpen] = useState(false);

  const today = localTodayYyyyMmDd();
  const isSettled = reminder.status === 'settled';
  const isOverdue = !isSettled && reminder.dueDate < today;
  const isDueToday = !isSettled && reminder.dueDate === today;

  const isCollect = reminder.direction === 'collect';
  const iconName = isCollect ? 'income' : 'expense';
  const iconColor = isSettled ? 'textSecondary' : isCollect ? 'positive' : 'warning';

  const subtitleParts = [
    isCollect ? 'Collect' : 'Pay',
    formatYyyyMmDdCompact(reminder.dueDate),
    reminder.notes,
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));

  return (
    <>
      <View
        style={[
          styles.row,
          separated && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.border,
          },
        ]}>
        <IconBadge name={iconName} size={36} colorKey={iconColor} />

        <View style={styles.details}>
          <ThemedText
            type="smallBold"
            themeColor={isSettled ? 'textSecondary' : 'text'}
            numberOfLines={1}>
            {reminder.title}
          </ThemedText>
          <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
            {subtitleParts.join(' · ')}
          </ThemedText>
        </View>

        <View style={styles.rightCol}>
          {reminder.amountMinor !== null && (
            <ThemedText
              type="smallBold"
              themeColor={isSettled ? 'textSecondary' : isCollect ? 'positive' : 'text'}
              style={styles.tabularAmount}
              accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
              {formatAmount(reminder.amountMinor, reminder.currencyCode)}
            </ThemedText>
          )}
          <View style={styles.actionLine}>
            {isSettled ? (
              <StatusBadge label="Settled" tone="neutral" compact />
            ) : isOverdue ? (
              <StatusBadge label="Overdue" tone="destructive" compact />
            ) : isDueToday ? (
              <StatusBadge label="Today" tone="warning" compact />
            ) : null}

            <Pressable
              onPress={() => (isSettled ? onReopen(reminder) : onSettle(reminder))}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.settleBtn,
                {
                  backgroundColor: isSettled
                    ? theme.backgroundElement
                    : theme.backgroundSelected,
                },
                pressed && styles.pressed,
              ]}>
              <ThemedText
                type="label"
                themeColor={isSettled ? 'textSecondary' : 'primary'}>
                {isSettled ? 'Reopen' : isCollect ? 'Received' : 'Paid'}
              </ThemedText>
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={() => setMenuOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${reminder.title}`}
          hitSlop={6}
          style={({ pressed }) => [styles.moreBtn, pressed && styles.pressed]}>
          <AppIcon name="more" size={17} colorKey="textSecondary" />
        </Pressable>
      </View>

      <Modal
        visible={menuOpen}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}>
        <Pressable
          style={[styles.menuBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setMenuOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.menuCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View
              style={[
                styles.menuHeader,
                {
                  backgroundColor: theme.backgroundElement,
                  borderBottomColor: theme.border,
                },
              ]}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {reminder.title}
              </ThemedText>
            </View>
            <Pressable
              onPress={() => {
                setMenuOpen(false);
                onEdit(reminder);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.menuOption,
                pressed && { backgroundColor: theme.backgroundElement },
              ]}>
              <AppIcon name="settings" size={16} colorKey="primary" />
              <ThemedText type="smallBold">Edit reminder</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => {
                setMenuOpen(false);
                onDelete(reminder);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.menuOption,
                {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.border,
                },
                pressed && { backgroundColor: theme.backgroundElement },
              ]}>
              <AppIcon name="close" size={16} colorKey="destructive" />
              <ThemedText type="smallBold" themeColor="destructive">
                Delete
              </ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
    paddingVertical: Spacing.two + 2,
    minHeight: 62,
  },
  details: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  actionLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  settleBtn: {
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 3,
  },
  moreBtn: {
    width: 34,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  menuBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  menuCard: {
    width: '100%',
    maxWidth: 300,
    borderRadius: Radii.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuHeader: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
  },
  pressed: { opacity: 0.72 },
});

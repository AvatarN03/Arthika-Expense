import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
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
 * Compact EMI schedule row matching the Sources list pattern, with a clean
 * overflow menu for Edit, Pause/Resume, and Complete actions.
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
  const [menuOpen, setMenuOpen] = useState(false);

  const frequencyLabel =
    EMI_FREQUENCY_LABELS[schedule.frequency] ?? schedule.frequency;
  const countLabel =
    schedule.totalOccurrences !== null
      ? `${schedule.totalOccurrences} instalments`
      : 'Ongoing';

  const statusTagLabel =
    schedule.status === 'paused'
      ? 'Paused'
      : schedule.status === 'completed'
        ? 'Completed'
        : null;

  const actions: {
    key: string;
    icon: AppIconName;
    label: string;
    tone: 'text' | 'primary' | 'destructive';
    onPress: () => void;
  }[] =
    schedule.status === 'completed'
      ? [
          {
            key: 'reopen',
            icon: 'sync',
            label: 'Reopen',
            tone: 'primary',
            onPress: () => {
              setMenuOpen(false);
              onResume();
            },
          },
        ]
      : [
          {
            key: 'edit',
            icon: 'settings',
            label: 'Edit',
            tone: 'text',
            onPress: () => {
              setMenuOpen(false);
              onEdit();
            },
          },
          schedule.status === 'active'
            ? {
                key: 'pause',
                icon: 'adjustment',
                label: 'Pause',
                tone: 'text',
                onPress: () => {
                  setMenuOpen(false);
                  onPause();
                },
              }
            : {
                key: 'resume',
                icon: 'sync',
                label: 'Resume',
                tone: 'primary',
                onPress: () => {
                  setMenuOpen(false);
                  onResume();
                },
              },
          {
            key: 'complete',
            icon: 'calendar',
            label: 'Mark completed',
            tone: 'text',
            onPress: () => {
              setMenuOpen(false);
              onRequestComplete();
            },
          },
        ];

  return (
    <>
      <View
        style={[
          styles.rowWrap,
          separated && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.border,
          },
        ]}>
        <View style={styles.rowMain}>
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

          <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
            {`${sourceName} · ${frequencyLabel} · ${countLabel}`}
          </ThemedText>

          {schedule.notes ? (
            <ThemedText type="label" themeColor="textSecondary" numberOfLines={2}>
              {schedule.notes}
            </ThemedText>
          ) : null}
        </View>

        <ThemedText
          type="smallBold"
          style={styles.tabularAmount}
          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
          {formatAmount(schedule.amountMinor, schedule.currencyCode)}
        </ThemedText>

        <Pressable
          onPress={() => setMenuOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Actions for ${schedule.name}`}
          style={({ pressed }) => [
            styles.menuButton,
            pressed && { backgroundColor: theme.backgroundElement },
          ]}>
          <AppIcon name="more" size={18} colorKey="textSecondary" />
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
                  backgroundColor: theme.heroBackground,
                  borderBottomColor: theme.heroBorder,
                },
              ]}>
              <View
                style={[
                  styles.menuHeaderIcon,
                  { backgroundColor: 'rgba(255, 255, 255, 0.12)' },
                ]}>
                <AppIcon name="calendar" size={18} colorKey="heroText" />
              </View>
              <View style={styles.menuHeaderText}>
                <ThemedText
                  type="smallBold"
                  numberOfLines={1}
                  style={{ color: theme.heroText }}>
                  {schedule.name}
                </ThemedText>
                <ThemedText
                  type="label"
                  style={{ color: theme.heroTextSecondary }}>
                  {`${frequencyLabel} · ${countLabel}`}
                </ThemedText>
              </View>
            </View>

            {actions.map((action, index) => (
              <Pressable
                key={action.key}
                onPress={action.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.menuItem,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                  },
                  pressed && { backgroundColor: theme.backgroundElement },
                ]}>
                <AppIcon
                  name={action.icon}
                  size={17}
                  colorKey={action.tone === 'primary' ? 'primary' : 'textSecondary'}
                />
                <ThemedText type="small" themeColor={action.tone}>
                  {action.label}
                </ThemedText>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.one,
    paddingVertical: Spacing.two + 4,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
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
  menuButton: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  menuBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  menuCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: Radii.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuHeaderIcon: {
    width: 34,
    height: 34,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  menuHeaderText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
  },
});

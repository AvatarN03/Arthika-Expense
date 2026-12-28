import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Card } from '@/components/ui/card';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type {
  NotificationCentreItem,
  NotificationCentreRoute,
  NotificationCentreSeverity,
} from '@/domain/notification-centre';
import { useTheme } from '@/hooks/use-theme';
import { formatYyyyMmDdMedium } from '@/lib/date';

type NotificationCentreModalProps = {
  visible: boolean;
  items: readonly NotificationCentreItem[];
  onClose: () => void;
  onNavigate: (route: NotificationCentreRoute) => void;
  onDismissItem?: (id: string) => void;
};

function severityColorKey(
  severity: NotificationCentreSeverity,
): 'destructive' | 'warning' | 'primary' {
  if (severity === 'destructive') return 'destructive';
  if (severity === 'warning') return 'warning';
  return 'primary';
}

function categoryIcon(item: NotificationCentreItem): AppIconName {
  if (item.category === 'shortfall') return 'bank';
  if (item.category === 'reminders') return 'bell';
  if (item.kind === 'personal') {
    return item.direction === 'collect' ? 'income' : 'expense';
  }
  return 'calendar';
}

/**
 * Draggable bottom drawer summarizing local source shortfalls, upcoming/overdue
 * EMIs, personal reminders, and reminder permission state.
 */
export function NotificationCentreModal({
  visible,
  items,
  onClose,
  onNavigate,
  onDismissItem,
}: NotificationCentreModalProps) {
  const theme = useTheme();
  const { formatAmount } = usePrivacy();

  function describeItem(item: NotificationCentreItem): string {
    if (
      item.category === 'shortfall' &&
      item.amountMinor !== undefined &&
      item.currencyCode &&
      item.trackedMinor !== undefined &&
      item.committedMinor !== undefined
    ) {
      const horizon = item.horizonDays ?? 30;
      return `Short by ${formatAmount(item.amountMinor, item.currencyCode)} · Tracked ${formatAmount(item.trackedMinor, item.currencyCode)} vs ${formatAmount(item.committedMinor, item.currencyCode)} (${horizon}d)`;
    }
    if (item.category === 'reminders') {
      return 'Enable notification permission in Settings for scheduled reminders and shortfall alerts.';
    }
    if (item.kind === 'personal' && item.dueDate) {
      if (item.amountMinor !== undefined && item.currencyCode) {
        return `${formatAmount(item.amountMinor, item.currencyCode)} · Due ${formatYyyyMmDdMedium(item.dueDate)}`;
      }
      return `Due ${formatYyyyMmDdMedium(item.dueDate)}`;
    }
    if (item.dueDate && item.amountMinor !== undefined && item.currencyCode) {
      const sourceText = item.sourceName ? ` · ${item.sourceName}` : '';
      return `${formatAmount(item.amountMinor, item.currencyCode)} · Due ${formatYyyyMmDdMedium(item.dueDate)}${sourceText}`;
    }
    return '';
  }

  return (
    <BottomDrawerSheet
      visible={visible}
      title="Notifications"
      subtitle={
        items.length === 0
          ? 'All caught up'
          : `${items.length} alert${items.length === 1 ? '' : 's'}`
      }
      heightPct="66.67%"
      onClose={onClose}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {items.length === 0 ? (
          <View style={styles.emptyBox}>
            <IconBadge
              name="bell"
              size={44}
              colorKey="primary"
              backgroundKey="backgroundSelected"
            />
            <ThemedText type="smallBold">You&apos;re all caught up</ThemedText>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.emptyDescription}>
              No overdue EMIs, reminders, upcoming items, or source shortfalls right now.
            </ThemedText>
          </View>
        ) : (
          <>
            <Card style={styles.groupCard}>
              {items.map((item, index) => {
                const colorKey = severityColorKey(item.severity);
                const detailText = describeItem(item);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      onDismissItem?.(item.id);
                      onClose();
                      onNavigate(item.targetRoute);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}: ${item.badge}. ${item.actionLabel}`}
                    style={({ pressed }) => [
                      styles.itemRow,
                      index > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: theme.border,
                      },
                      pressed && { backgroundColor: theme.backgroundElement },
                    ]}>
                    <IconBadge
                      name={categoryIcon(item)}
                      colorKey={colorKey}
                      backgroundKey={
                        colorKey === 'primary'
                          ? 'backgroundSelected'
                          : 'backgroundElement'
                      }
                      size={34}
                    />

                    <View style={styles.itemBody}>
                      <View style={styles.itemTitleRow}>
                        <ThemedText
                          type="smallBold"
                          numberOfLines={1}
                          style={styles.itemTitle}>
                          {item.title}
                        </ThemedText>
                        <View
                          style={[
                            styles.itemTag,
                            {
                              backgroundColor:
                                colorKey === 'primary'
                                  ? theme.backgroundSelected
                                  : theme.backgroundElement,
                            },
                          ]}>
                          <ThemedText
                            type="label"
                            themeColor={colorKey}
                            style={styles.itemTagText}>
                            {item.badge}
                          </ThemedText>
                        </View>
                      </View>

                      {detailText ? (
                        <ThemedText
                          type="label"
                          themeColor="textSecondary"
                          numberOfLines={2}>
                          {detailText}
                        </ThemedText>
                      ) : null}

                      <ThemedText
                        type="label"
                        themeColor="primary"
                        style={styles.actionText}>
                        {item.actionLabel}
                      </ThemedText>
                    </View>

                    <AppIcon
                      name="chevron-right"
                      size={16}
                      colorKey="textSecondary"
                    />
                  </Pressable>
                );
              })}
            </Card>

            <ThemedText
              type="label"
              themeColor="textSecondary"
              style={styles.footerNote}>
              Based on local balances, EMIs, and reminders stored on this device.
            </ThemedText>
          </>
        )}
      </ScrollView>
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
    gap: Spacing.two + 4,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.six,
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  emptyDescription: {
    textAlign: 'center',
  },
  groupCard: {
    padding: 0,
    gap: 0,
    overflow: 'hidden',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  itemBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  itemTitle: {
    flex: 1,
    minWidth: 0,
  },
  itemTag: {
    borderRadius: Radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
    flexShrink: 0,
  },
  itemTagText: {
    fontSize: 10,
    lineHeight: 13,
  },
  actionText: {
    marginTop: 2,
  },
  footerNote: {
    textAlign: 'center',
    paddingHorizontal: Spacing.two,
  },
});

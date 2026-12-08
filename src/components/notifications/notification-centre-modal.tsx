import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge, type StatusBadgeTone } from '@/components/ui/status-badge';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type {
  NotificationCentreItem,
  NotificationCentreRoute,
  NotificationCentreSeverity,
} from '@/domain/notification-centre';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

type NotificationCentreModalProps = {
  visible: boolean;
  items: readonly NotificationCentreItem[];
  onClose: () => void;
  onNavigate: (route: NotificationCentreRoute) => void;
};

function formatDueDateLabel(yyyyMmDd: string): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function severityColorKey(
  severity: NotificationCentreSeverity,
): 'destructive' | 'warning' | 'primary' {
  if (severity === 'destructive') return 'destructive';
  if (severity === 'warning') return 'warning';
  return 'primary';
}

function categoryIcon(category: NotificationCentreItem['category']): AppIconName {
  if (category === 'shortfall') return 'bank';
  if (category === 'reminders') return 'bell';
  return 'calendar';
}

function severityBadgeTone(severity: NotificationCentreSeverity): StatusBadgeTone {
  return severity === 'destructive' ? 'destructive' : severity === 'warning' ? 'warning' : 'primary';
}

/**
 * In-app Notification Centre modal summarizing source shortfalls, upcoming/overdue
 * EMIs, and local reminder permission state.
 */
export function NotificationCentreModal({
  visible,
  items,
  onClose,
  onNavigate,
}: NotificationCentreModalProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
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
      return `Short by ${formatAmount(item.amountMinor, item.currencyCode)} · Tracked ${formatAmount(item.trackedMinor, item.currencyCode)} vs ${formatAmount(item.committedMinor, item.currencyCode)} due in ${horizon} days.`;
    }
    if (item.category === 'reminders') {
      return 'Allow notification permission in Settings to receive scheduled EMI and shortfall alerts on this device.';
    }
    if (item.dueDate && item.amountMinor !== undefined && item.currencyCode) {
      const sourceText = item.sourceName ? ` · ${item.sourceName}` : '';
      return `${formatAmount(item.amountMinor, item.currencyCode)} · Due ${formatDueDateLabel(item.dueDate)}${sourceText}`;
    }
    return '';
  }

  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <ThemedView style={styles.screen}>
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <ThemedText type="title">Notifications</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {items.length === 0
                    ? 'Nothing needs attention right now.'
                    : `${items.length} alert${items.length === 1 ? '' : 's'} from your local ledger`}
                </ThemedText>
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close notifications"
                style={({ pressed }) => [
                  styles.closeButton,
                  { backgroundColor: theme.backgroundElement },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="heading" themeColor="textSecondary">
                  ×
                </ThemedText>
              </Pressable>
            </View>

            {items.length === 0 ? (
              <EmptyState
                title="You're all caught up"
                description="No overdue EMIs, upcoming instalments in the next 7 days, or 30-day source shortfalls."
              />
            ) : (
              <View style={styles.list}>
                {items.map((item) => {
                  const colorKey = severityColorKey(item.severity);
                  return (
                    <Card key={item.id} style={styles.itemCard}>
                      <View style={styles.itemTop}>
                        <IconBadge name={categoryIcon(item.category)} colorKey={colorKey} size={32} />
                        <ThemedText type="smallBold" style={styles.itemTitle}>
                          {item.title}
                        </ThemedText>
                        <StatusBadge label={item.badge} tone={severityBadgeTone(item.severity)} />
                      </View>
                      <ThemedText type="small" themeColor="textSecondary">
                        {describeItem(item)}
                      </ThemedText>
                      <View style={styles.itemAction}>
                        <Button
                          label={item.actionLabel}
                          variant="secondary"
                          onPress={() => {
                            onClose();
                            onNavigate(item.targetRoute);
                          }}
                        />
                      </View>
                    </Card>
                  );
                })}
              </View>
            )}

            <ThemedText type="small" themeColor="textSecondary">
              Alerts reflect manually tracked balances and EMI schedules stored on this device.
              ARTHIKA cannot detect automatic bank charges until you record them.
            </ThemedText>

            <Button label="Close" onPress={onClose} />
          </ScrollView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: Spacing.four,
    gap: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerText: {
    flex: 1,
    gap: Spacing.one,
  },
  closeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.medium,
  },
  pressed: { opacity: 0.72 },
  list: { gap: Spacing.two },
  itemCard: { gap: Spacing.two },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  itemTitle: { flex: 1 },
  itemAction: {
    alignSelf: 'flex-start',
  },
});

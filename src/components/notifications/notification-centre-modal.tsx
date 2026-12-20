import { useMemo } from 'react';
import {
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type {
  NotificationCentreItem,
  NotificationCentreRoute,
  NotificationCentreSeverity,
} from '@/domain/notification-centre';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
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

function categoryIcon(category: NotificationCentreItem['category']): AppIconName {
  if (category === 'shortfall') return 'bank';
  if (category === 'reminders') return 'bell';
  return 'calendar';
}

/**
 * 2/3-height bottom drawer summarizing local source shortfalls, upcoming/overdue
 * EMIs, and reminder permission state.
 */
export function NotificationCentreModal({
  visible,
  items,
  onClose,
  onNavigate,
  onDismissItem,
}: NotificationCentreModalProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { formatAmount } = usePrivacy();

  const dragResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 44 || gesture.vy > 0.5) {
            onClose();
          }
        },
      }),
    [onClose],
  );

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
      return 'Enable notification permission in Settings for scheduled EMI and shortfall alerts.';
    }
    if (item.dueDate && item.amountMinor !== undefined && item.currencyCode) {
      const sourceText = item.sourceName ? ` · ${item.sourceName}` : '';
      return `${formatAmount(item.amountMinor, item.currencyCode)} · Due ${formatYyyyMmDdMedium(item.dueDate)}${sourceText}`;
    }
    return '';
  }

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType={reducedMotion ? 'none' : 'slide'}
      onRequestClose={onClose}>
      {visible && (
        <View style={[styles.backdrop, { backgroundColor: theme.scrim }]}>
          <Pressable
            style={styles.scrimArea}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close notifications"
          />

          <View
            style={[
              styles.sheet,
              {
                backgroundColor: theme.background,
                borderColor: theme.border,
              },
            ]}>
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.sheetInner}>
              <View {...dragResponder.panHandlers} style={styles.sheetTop}>
                <View style={styles.handleWrap}>
                  <View style={[styles.handleBar, { backgroundColor: theme.border }]} />
                </View>

                <View style={styles.headerRow}>
                  <View style={styles.headerText}>
                    <ThemedText type="heading">Notifications</ThemedText>
                    <ThemedText type="label" themeColor="textSecondary">
                      {items.length === 0
                        ? 'All caught up'
                        : `${items.length} alert${items.length === 1 ? '' : 's'}`}
                    </ThemedText>
                  </View>

                  <Pressable
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="Close notifications"
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.closeButton,
                      { backgroundColor: theme.backgroundElement },
                      pressed && styles.pressed,
                    ]}>
                    <AppIcon name="close" size={16} colorKey="textSecondary" />
                  </Pressable>
                </View>
              </View>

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
                      No overdue EMIs, upcoming instalments, or source shortfalls right now.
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
                              name={categoryIcon(item.category)}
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
                      Based on local balances and EMI schedules stored on this device.
                    </ThemedText>
                  </>
                )}
              </ScrollView>
            </SafeAreaView>
          </View>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrimArea: {
    flex: 1,
  },
  sheet: {
    height: '66.67%',
    width: '100%',
    borderTopLeftRadius: Radii.large,
    borderTopRightRadius: Radii.large,
    borderTopWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sheetInner: {
    flex: 1,
  },
  sheetTop: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    gap: Spacing.two,
  },
  handleWrap: {
    alignItems: 'center',
    paddingVertical: 2,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: Radii.pill,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  emptyDescription: {
    textAlign: 'center',
    maxWidth: 280,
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
    paddingVertical: Spacing.two + 4,
  },
  itemBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  itemTitle: {
    flexShrink: 1,
  },
  itemTag: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  itemTagText: {
    fontSize: 11,
    lineHeight: 14,
  },
  actionText: {
    fontSize: 12,
    lineHeight: 16,
    paddingTop: 2,
  },
  footerNote: {
    textAlign: 'center',
    paddingHorizontal: Spacing.two,
  },
  pressed: { opacity: 0.72 },
});

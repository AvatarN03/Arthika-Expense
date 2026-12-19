import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationCentreModal } from '@/components/notifications/notification-centre-modal';
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createEmiScheduleRepository,
  type EmiSchedule,
} from '@/database/repositories/emi-schedules';
import {
  createMoneySourceRepository,
  type MoneySource,
} from '@/database/repositories/money-sources';
import {
  createReminderPreferencesRepository,
  DEFAULT_REMINDER_PREFERENCES,
  type ReminderPreferences,
} from '@/database/repositories/reminder-preferences';
import {
  createTransactionRepository,
  type EmiPayment,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import { toPaidOccurrenceKeySet } from '@/domain/emi-commitments';
import { buildNotificationCentreItems } from '@/domain/notification-centre';
import { useTheme } from '@/hooks/use-theme';
import { localTodayYyyyMmDd } from '@/lib/date';
import { notificationService } from '@/services/notifications';
import type { NotificationPermissionState } from '@/services/notifications-core';

export function AppHeader() {
  const appRouter = useRouter();
  const client = useDatabase();
  const theme = useTheme();
  const { resolvedColorScheme: scheme, dataRevision } = useAppPreferences();
  const { isPrivacyEnabled, togglePrivacy } = usePrivacy();

  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const preferencesRepository = useMemo(() => createReminderPreferencesRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [activeSchedules, setActiveSchedules] = useState<EmiSchedule[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(DEFAULT_REMINDER_PREFERENCES);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermissionState | null>(null);
  const [isNotificationsVisible, setNotificationsVisible] = useState(false);

  const loadHeaderNotifications = useCallback(
    (isCancelled?: () => boolean) => {
      return Promise.all([
        sourceRepository.list(),
        transactionRepository.listLedgerEntries(),
        emiRepository.list({ status: 'active' }),
        transactionRepository.listAllEmiPayments(),
        preferencesRepository.get(),
        notificationService.getPermissionStatus().catch(() => 'unsupported' as const),
      ])
        .then(([sourceList, entries, schedules, payments, prefs, permission]) => {
          if (isCancelled?.()) return;
          setSources(sourceList);
          setLedgerEntries(entries);
          setActiveSchedules(schedules);
          setEmiPayments(payments);
          setReminderPrefs(prefs);
          setNotificationStatus(permission);
        })
        .catch(() => {
          // Keep existing badge state on transient errors.
        });
    },
    [sourceRepository, transactionRepository, emiRepository, preferencesRepository],
  );

  useEffect(() => {
    let active = true;
    void loadHeaderNotifications(() => !active);
    return () => {
      active = false;
    };
  }, [loadHeaderNotifications, dataRevision]);

  const paidKeys = useMemo(() => toPaidOccurrenceKeySet(emiPayments), [emiPayments]);

  const today = localTodayYyyyMmDd();
  const notificationItems = useMemo(
    () =>
      buildNotificationCentreItems({
        schedules: activeSchedules,
        sources,
        ledgerEntries,
        paidOccurrences: paidKeys,
        reminderPreferences: reminderPrefs,
        permissionStatus: notificationStatus,
        today,
      }),
    [activeSchedules, sources, ledgerEntries, paidKeys, reminderPrefs, notificationStatus, today],
  );

  return (
    <>
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <View style={styles.inner}>
          <View style={styles.headerRow}>
            <View style={styles.headerBrand}>
              <Image
                source={
                  scheme === 'dark'
                    ? require('@/assets/images/arthika-logo-horizontal-reversed.png')
                    : require('@/assets/images/arthika-logo-horizontal-color.png')
                }
                contentFit="contain"
                style={styles.logo}
                accessibilityLabel="ARTHIKA"
              />
            </View>

            <View style={styles.headerActions}>
              <View
                style={[
                  styles.headerButtonGroup,
                  { borderColor: theme.border },
                ]}>
                <Pressable
                  onPress={() => setNotificationsVisible(true)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    notificationItems.length > 0
                      ? `Notifications, ${notificationItems.length} item${notificationItems.length === 1 ? '' : 's'}`
                      : 'Notifications'
                  }
                  accessibilityHint="Opens the in-app notification centre"
                  style={({ pressed }) => [
                    styles.groupButton,
                    { borderRightWidth: 1, borderRightColor: theme.border },
                    pressed && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <AppIcon name="bell" size={18} colorKey="primary" />
                  {notificationItems.length > 0 && (
                    <View style={[styles.badgeCount, { backgroundColor: theme.primary }]}>
                      <ThemedText type="label" themeColor="primaryForeground" style={styles.badgeCountText}>
                        {notificationItems.length > 9 ? '9+' : notificationItems.length}
                      </ThemedText>
                    </View>
                  )}
                </Pressable>

                <Pressable
                  onPress={togglePrivacy}
                  accessibilityRole="button"
                  accessibilityLabel={isPrivacyEnabled ? 'Show amounts' : 'Hide amounts'}
                  accessibilityHint="Toggles masking for balances and transaction amounts"
                  accessibilityState={{ selected: isPrivacyEnabled }}
                  style={({ pressed }) => [
                    styles.groupButton,
                    pressed && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <AppIcon
                    name={isPrivacyEnabled ? 'eye-off' : 'eye'}
                    size={18}
                    colorKey="primary"
                  />
                </Pressable>
              </View>

              <Pressable
                onPress={() => appRouter.push('/settings')}
                collapsable={false}
                accessibilityRole="button"
                accessibilityLabel="Settings"
                accessibilityHint="Opens app preferences, currency, and security settings"
                style={({ pressed }) => [
                  styles.settingsButton,
                  pressed && styles.pressed,
                ]}>
                <View pointerEvents="none">
                  <AppIcon name="settings" size={20} colorKey="primary" />
                </View>
              </Pressable>
            </View>
          </View>
        </View>
      </SafeAreaView>

      <NotificationCentreModal
        visible={isNotificationsVisible}
        items={notificationItems}
        onClose={() => setNotificationsVisible(false)}
        onNavigate={(route) => {
          if (route === '/settings') {
            appRouter.push('/settings');
          } else {
            appRouter.navigate(route);
          }
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    width: '100%',
  },
  inner: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerBrand: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  logo: {
    width: 144,
    height: 36,
    maxWidth: '100%',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 0,
  },
  headerButtonGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radii.small,
    borderWidth: 1,
    overflow: 'hidden',
  },
  groupButton: {
    minWidth: 40,
    minHeight: 38,
    paddingHorizontal: Spacing.two + 2,
    flexDirection: 'row',
    gap: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: Radii.small,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCount: {
    minWidth: 18,
    height: 18,
    borderRadius: 4,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCountText: { fontSize: 11, lineHeight: 14 },
  pressed: { opacity: 0.72 },
});

import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { Radii, Spacing } from '@/constants/theme';
import { useDatabase } from '@/database/database-provider';
import { createEmiScheduleRepository } from '@/database/repositories/emi-schedules';
import { createMoneySourceRepository } from '@/database/repositories/money-sources';
import {
  ALLOWED_EMI_LEAD_DAYS,
  ALLOWED_REMINDER_HOURS,
  DEFAULT_REMINDER_PREFERENCES,
  createReminderPreferencesRepository,
  type ReminderPreferences,
} from '@/database/repositories/reminder-preferences';
import { createTransactionRepository } from '@/database/repositories/transactions';
import { useTheme } from '@/hooks/use-theme';
import { syncEmiReminders } from '@/services/emi-reminders';
import { syncShortfallAlertsFromData } from '@/services/shortfall-reminders';
import {
  notificationService,
  type NotificationPermissionState,
} from '@/services/notifications';

type SettingRowProps = {
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  trailing?: ReactNode;
};

function SettingRow({ title, subtitle, value, onPress, trailing }: SettingRowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, pressed && onPress && styles.pressed]}>
      <View style={styles.rowText}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {subtitle && (
          <ThemedText type="small" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        )}
      </View>
      <View style={styles.rowTrailing}>
        {value && (
          <ThemedText type="small" themeColor="textSecondary">
            {value}
          </ThemedText>
        )}
        {trailing}
        {onPress && !trailing && (
          <ThemedText type="small" themeColor="textSecondary">
            ›
          </ThemedText>
        )}
      </View>
    </Pressable>
  );
}

const permissionStatusLabel: Record<NotificationPermissionState, string> = {
  granted: 'Allowed',
  denied: 'Denied',
  undetermined: 'Not asked',
  unsupported: 'Mobile only',
};

const leadDayLabels: Record<number, string> = {
  3: '3 days before',
  1: '1 day before',
  0: 'Due day',
};

function formatReminderHour(hour: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:00 ${period}`;
}

export default function SettingsScreen() {
  const theme = useTheme();
  const client = useDatabase();
  const preferencesRepository = useMemo(() => createReminderPreferencesRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);

  const [privacyMode, setPrivacyMode] = useState(false);
  const [appLock, setAppLock] = useState(false);
  const [biometrics, setBiometrics] = useState(true);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(DEFAULT_REMINDER_PREFERENCES);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermissionState | null>(null);
  const [notificationFeedback, setNotificationFeedback] = useState<string | null>(null);
  const [isTestingNotification, setIsTestingNotification] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([
        notificationService.getPermissionStatus().catch(() => 'unsupported' as const),
        preferencesRepository.get(),
      ])
        .then(([status, prefs]) => {
          if (!active) return;
          setNotificationStatus(status);
          setReminderPrefs(prefs);
          setPrefsError(null);
        })
        .catch((cause: unknown) => {
          if (!active) return;
          setPrefsError(
            cause instanceof Error ? cause.message : 'Unable to load reminder preferences.',
          );
        });
      return () => { active = false; };
    }, [preferencesRepository]),
  );

  async function updateReminderPreferences(patch: Partial<ReminderPreferences>) {
    if (isSavingPrefs) return;
    setIsSavingPrefs(true);
    setPrefsError(null);
    try {
      const saved = await preferencesRepository.save(patch);
      setReminderPrefs(saved);

      const shouldSyncEmi =
        patch.emiRemindersEnabled !== undefined ||
        patch.emiLeadDays !== undefined ||
        patch.reminderHour !== undefined;
      const shouldSyncShortfall =
        patch.shortfallAlertsEnabled !== undefined ||
        patch.reminderHour !== undefined;

      if (shouldSyncEmi || shouldSyncShortfall) {
        const [schedules, sources, payments, ledgerEntries] = await Promise.all([
          emiRepository.list({ status: 'active' }),
          sourceRepository.list(),
          transactionRepository.listAllEmiPayments(),
          shouldSyncShortfall ? transactionRepository.listLedgerEntries() : Promise.resolve([]),
        ]);

        if (shouldSyncEmi) {
          await syncEmiReminders({
            schedules,
            sourceNameById: new Map(sources.map((source) => [source.id, source.name])),
            paidOccurrences: payments,
            enabled: saved.emiRemindersEnabled,
            leadDays: saved.emiLeadDays,
            reminderHour: saved.reminderHour,
          });
        }

        if (shouldSyncShortfall) {
          await syncShortfallAlertsFromData({
            sources,
            ledgerEntries,
            schedules,
            paidOccurrences: payments,
            enabled: saved.shortfallAlertsEnabled,
            reminderHour: saved.reminderHour,
          });
        }
      }
    } catch (cause: unknown) {
      setPrefsError(
        cause instanceof Error ? cause.message : 'Unable to save reminder preferences.',
      );
    } finally {
      setIsSavingPrefs(false);
    }
  }

  function handleToggleLeadDay(day: number) {
    if (!reminderPrefs.emiRemindersEnabled || isSavingPrefs) return;
    const exists = reminderPrefs.emiLeadDays.includes(day);
    const nextLeadDays = exists
      ? reminderPrefs.emiLeadDays.filter((item) => item !== day)
      : [...reminderPrefs.emiLeadDays, day];
    void updateReminderPreferences({ emiLeadDays: nextLeadDays });
  }

  async function handleTestNotification() {
    if (isTestingNotification) return;
    setIsTestingNotification(true);
    setNotificationFeedback(null);
    try {
      const result = await notificationService.sendTestNotification();
      setNotificationStatus(result.permissionStatus);
      setNotificationFeedback(result.message);
    } catch (cause: unknown) {
      setNotificationFeedback(
        cause instanceof Error ? cause.message : 'Unable to schedule a test notification.',
      );
    } finally {
      setIsTestingNotification(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <ThemedText type="title">Settings</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Privacy, security, notifications, and backup.
            </ThemedText>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Privacy" />
            <Card style={styles.group}>
              <SettingRow
                title="Privacy mode"
                subtitle="Mask amounts on screen"
                trailing={
                  <Switch
                    value={privacyMode}
                    onValueChange={setPrivacyMode}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="Privacy mode"
                  />
                }
              />
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Security" />
            <Card style={styles.group}>
              <SettingRow
                title="App lock"
                subtitle="Require authentication to open"
                trailing={
                  <Switch
                    value={appLock}
                    onValueChange={setAppLock}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="App lock"
                  />
                }
              />
              <SettingRow
                title="Biometrics"
                subtitle="Use fingerprint or face unlock"
                trailing={
                  <Switch
                    value={biometrics}
                    onValueChange={setBiometrics}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="Biometrics"
                    disabled={!appLock}
                  />
                }
              />
              <SettingRow
                title="Auto-lock"
                subtitle="Lock after inactivity"
                value="5 minutes"
                onPress={() => {}}
              />
              <SettingRow
                title="Change PIN"
                subtitle="Update your app PIN"
                onPress={() => {}}
              />
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Notifications" />
            <Card style={styles.group}>
              <SettingRow
                title="Payment reminders"
                subtitle="Remind before EMIs are due"
                trailing={
                  <Switch
                    value={reminderPrefs.emiRemindersEnabled}
                    onValueChange={(value) => {
                      void updateReminderPreferences({ emiRemindersEnabled: value });
                    }}
                    disabled={isSavingPrefs}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="Payment reminders"
                  />
                }
              />

              <View style={[styles.prefBlock, { borderTopColor: theme.border }]}>
                <ThemedText type="smallBold">Reminder timing</ThemedText>
                <View style={styles.chipRow}>
                  {ALLOWED_EMI_LEAD_DAYS.map((day) => {
                    const selected = reminderPrefs.emiLeadDays.includes(day);
                    return (
                      <Pressable
                        key={day}
                        onPress={() => handleToggleLeadDay(day)}
                        disabled={!reminderPrefs.emiRemindersEnabled || isSavingPrefs}
                        accessibilityRole="checkbox"
                        accessibilityState={{
                          checked: selected,
                          disabled: !reminderPrefs.emiRemindersEnabled || isSavingPrefs,
                        }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.primary : theme.backgroundElement,
                            borderColor: selected ? theme.primary : theme.border,
                            opacity: !reminderPrefs.emiRemindersEnabled ? 0.5 : 1,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? 'primaryForeground' : 'text'}
                        >
                          {leadDayLabels[day] ?? `${day}d before`}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={[styles.prefBlock, { borderTopColor: theme.border }]}>
                <ThemedText type="smallBold">Preferred time</ThemedText>
                <View style={styles.chipRow}>
                  {ALLOWED_REMINDER_HOURS.map((hour) => {
                    const selected = reminderPrefs.reminderHour === hour;
                    return (
                      <Pressable
                        key={hour}
                        onPress={() => {
                          void updateReminderPreferences({ reminderHour: hour });
                        }}
                        disabled={!reminderPrefs.emiRemindersEnabled || isSavingPrefs}
                        accessibilityRole="radio"
                        accessibilityState={{
                          selected,
                          disabled: !reminderPrefs.emiRemindersEnabled || isSavingPrefs,
                        }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.primary : theme.backgroundElement,
                            borderColor: selected ? theme.primary : theme.border,
                            opacity: !reminderPrefs.emiRemindersEnabled ? 0.5 : 1,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? 'primaryForeground' : 'text'}
                        >
                          {formatReminderHour(hour)}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <SettingRow
                title="Shortfall alerts"
                subtitle="Warn when tracked funds may not cover upcoming EMIs"
                trailing={
                  <Switch
                    value={reminderPrefs.shortfallAlertsEnabled}
                    onValueChange={(value) => {
                      void updateReminderPreferences({ shortfallAlertsEnabled: value });
                    }}
                    disabled={isSavingPrefs}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="Shortfall alerts"
                  />
                }
              />

              <SettingRow
                title="Test local notification"
                subtitle="Verify device permission and 2-second alert"
                value={
                  isTestingNotification
                    ? 'Sending…'
                    : notificationStatus
                      ? permissionStatusLabel[notificationStatus]
                      : undefined
                }
                onPress={isTestingNotification ? undefined : () => { void handleTestNotification(); }}
              />
              {prefsError && (
                <ThemedText
                  type="small"
                  themeColor="destructive"
                  style={styles.feedbackText}
                  accessibilityRole="alert"
                >
                  {prefsError}
                </ThemedText>
              )}
              {notificationFeedback && (
                <ThemedText
                  type="small"
                  themeColor={
                    notificationStatus === 'granted'
                      ? 'positive'
                      : notificationStatus === 'denied'
                        ? 'warning'
                        : 'textSecondary'
                  }
                  style={styles.feedbackText}
                  accessibilityRole="alert"
                >
                  {notificationFeedback}
                </ThemedText>
              )}
              <ThemedText type="small" themeColor="textSecondary" style={styles.caveatText}>
                Local reminders depend on device permission and OS scheduling, and cannot observe bank activity or unrecorded deductions.
              </ThemedText>
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Data" />
            <Card style={styles.group}>
              <SettingRow title="Backup" subtitle="Export your data" onPress={() => {}} />
              <SettingRow title="Restore" subtitle="Import from a backup" onPress={() => {}} />
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Appearance" />
            <Card style={styles.group}>
              <SettingRow title="Theme" subtitle="Follow system setting" value="System" />
              <SettingRow title="Currency" subtitle="Display currency" value="INR" />
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="About" />
            <Card style={styles.group}>
              <SettingRow title="Version" value="1.0.0" />
              <SettingRow title="Privacy policy" onPress={() => {}} />
              <SettingRow title="Terms of service" onPress={() => {}} />
            </Card>
          </View>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: Spacing.four, padding: Spacing.four, paddingBottom: Spacing.six },
  header: { gap: Spacing.one },
  section: { gap: Spacing.two },
  group: { padding: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three, padding: Spacing.three, minHeight: 56 },
  rowText: { flex: 1, gap: Spacing.half },
  rowTrailing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  prefBlock: { padding: Spacing.three, gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, borderRadius: Radii.pill, borderWidth: 1 },
  feedbackText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  caveatText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  pressed: { opacity: 0.72 },
});

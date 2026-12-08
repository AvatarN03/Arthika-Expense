import Constants from 'expo-constants';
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

import { PinSetupModal, type PinFlowMode } from '@/components/security/pin-setup-modal';
import { AboutLimitationsModal } from '@/components/settings/about-limitations-modal';
import { RestoreConfirmationModal } from '@/components/settings/restore-confirmation-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { Radii, Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { usePrivacy } from '@/contexts/privacy-context';
import {
  AUTO_LOCK_LABELS,
  AUTO_LOCK_POLICIES,
  type AutoLockPolicy,
} from '@/domain/app-lock';
import { useDatabase } from '@/database/database-provider';
import { createBackupRepository } from '@/database/repositories/backup';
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
import { backupExportService } from '@/services/backup-export';
import {
  backupImportService,
  type BackupImportSelection,
} from '@/services/backup-import';
import { syncAllRemindersFromData } from '@/services/reminder-sync';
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
  const backupRepository = useMemo(() => createBackupRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);

  const { isPrivacyEnabled, privacyError, setPrivacyEnabled, refreshPrivacy } = usePrivacy();
  const {
    isSupported: isAppLockSupported,
    hasPin,
    pinLength,
    biometricsEnabled,
    biometricStatus,
    autoLockPolicy,
    setupPin,
    verifyPin,
    changePin,
    disablePin,
    setBiometricsEnabled,
    setAutoLockPolicy,
    lockNow,
    refreshBiometricStatus,
  } = useAppLock();
  const [pinFlowMode, setPinFlowMode] = useState<PinFlowMode | null>(null);
  const [isAboutVisible, setIsAboutVisible] = useState(false);
  const [isUpdatingBiometrics, setIsUpdatingBiometrics] = useState(false);
  const [isUpdatingAutoLock, setIsUpdatingAutoLock] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState<string | null>(null);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(DEFAULT_REMINDER_PREFERENCES);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermissionState | null>(null);
  const [notificationFeedback, setNotificationFeedback] = useState<string | null>(null);
  const [isTestingNotification, setIsTestingNotification] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isPickingBackup, setIsPickingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<
    Extract<BackupImportSelection, { canceled: false }> | null
  >(null);
  const [restoreModalError, setRestoreModalError] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    tone: 'positive' | 'destructive';
    text: string;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void Promise.all([
        notificationService.getPermissionStatus().catch(() => 'unsupported' as const),
        preferencesRepository.get(),
        refreshBiometricStatus().catch(() => {}),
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
    }, [preferencesRepository, refreshBiometricStatus]),
  );

  const syncRemindersWithPrivacy = useCallback(
    async (prefs: ReminderPreferences, redactAmounts: boolean) => {
      const [schedules, sources, payments, ledgerEntries] = await Promise.all([
        emiRepository.list({ status: 'active' }),
        sourceRepository.list(),
        transactionRepository.listAllEmiPayments(),
        prefs.shortfallAlertsEnabled ? transactionRepository.listLedgerEntries() : Promise.resolve([]),
      ]);
      await syncAllRemindersFromData({
        schedules,
        sources,
        ledgerEntries,
        paidOccurrences: payments,
        preferences: prefs,
        redactAmounts,
      });
    },
    [emiRepository, sourceRepository, transactionRepository],
  );

  async function handleTogglePrivacyMode(nextValue: boolean) {
    setPrivacyEnabled(nextValue);
    void syncRemindersWithPrivacy(reminderPrefs, nextValue || hasPin).catch(() => {});
  }

  async function handleSelectAutoLock(policy: AutoLockPolicy) {
    if (!isAppLockSupported || !hasPin || isUpdatingAutoLock) return;
    setIsUpdatingAutoLock(true);
    setSecurityFeedback(null);
    try {
      await setAutoLockPolicy(policy);
    } catch (cause) {
      setSecurityFeedback(
        cause instanceof Error ? cause.message : 'Unable to save auto-lock timeout.',
      );
    } finally {
      setIsUpdatingAutoLock(false);
    }
  }

  async function handleToggleBiometrics(nextValue: boolean) {
    if (isUpdatingBiometrics) return;
    setIsUpdatingBiometrics(true);
    setSecurityFeedback(null);
    try {
      const result = await setBiometricsEnabled(nextValue);
      if (!result.ok && result.message) {
        setSecurityFeedback(result.message);
      }
    } catch (cause) {
      setSecurityFeedback(
        cause instanceof Error ? cause.message : 'Unable to update biometric unlock.',
      );
    } finally {
      setIsUpdatingBiometrics(false);
    }
  }

  async function updateReminderPreferences(patch: Partial<ReminderPreferences>) {
    if (isSavingPrefs) return;
    setIsSavingPrefs(true);
    setPrefsError(null);
    try {
      const saved = await preferencesRepository.save(patch);
      setReminderPrefs(saved);

      const shouldSync =
        patch.emiRemindersEnabled !== undefined ||
        patch.emiLeadDays !== undefined ||
        patch.shortfallAlertsEnabled !== undefined ||
        patch.reminderHour !== undefined;

      if (shouldSync) {
        await syncRemindersWithPrivacy(saved, isPrivacyEnabled || hasPin);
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

  async function handleExportBackup() {
    if (isExportingBackup || isPickingBackup || isRestoringBackup) return;
    setIsExportingBackup(true);
    setBackupFeedback(null);
    try {
      const doc = await backupRepository.exportDocument();
      const result = await backupExportService.exportBackup(doc);
      setBackupFeedback({ tone: 'positive', text: result.message });
    } catch (cause: unknown) {
      setBackupFeedback({
        tone: 'destructive',
        text: cause instanceof Error ? cause.message : 'Unable to export backup.',
      });
    } finally {
      setIsExportingBackup(false);
    }
  }

  async function handleStartRestore() {
    if (isExportingBackup || isPickingBackup || isRestoringBackup) return;
    setIsPickingBackup(true);
    setBackupFeedback(null);
    setRestoreModalError(null);
    try {
      const selection = await backupImportService.pickAndValidateBackup();
      if (selection.canceled) {
        return;
      }
      setPendingRestore(selection);
    } catch (cause: unknown) {
      setBackupFeedback({
        tone: 'destructive',
        text: cause instanceof Error ? cause.message : 'Unable to read this backup file.',
      });
    } finally {
      setIsPickingBackup(false);
    }
  }

  async function handleConfirmRestore() {
    if (!pendingRestore || isRestoringBackup) return;
    setIsRestoringBackup(true);
    setRestoreModalError(null);
    try {
      const summary = await backupRepository.restoreDocument(pendingRestore.document);
      const [restoredPrivacy, restoredPrefs] = await Promise.all([
        refreshPrivacy(),
        preferencesRepository.get(),
      ]);
      setReminderPrefs(restoredPrefs);
      void syncRemindersWithPrivacy(restoredPrefs, restoredPrivacy || hasPin).catch(() => {});

      const restoredFilename = pendingRestore.filename;
      setPendingRestore(null);
      setBackupFeedback({
        tone: 'positive',
        text: `Restored ${summary.sourceCount} source${summary.sourceCount === 1 ? '' : 's'}, ${summary.transactionCount} transaction${summary.transactionCount === 1 ? '' : 's'}, and ${summary.emiScheduleCount} EMI${summary.emiScheduleCount === 1 ? '' : 's'} from ${restoredFilename}.`,
      });
    } catch (cause: unknown) {
      setRestoreModalError(
        cause instanceof Error ? cause.message : 'Unable to restore this backup.',
      );
    } finally {
      setIsRestoringBackup(false);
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
                subtitle="Mask amounts on screen and in notifications"
                trailing={
                  <Switch
                    value={isPrivacyEnabled}
                    onValueChange={(value) => {
                      void handleTogglePrivacyMode(value);
                    }}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="Privacy mode"
                  />
                }
              />
              {privacyError && (
                <ThemedText
                  type="small"
                  themeColor="destructive"
                  style={styles.feedbackText}
                  accessibilityRole="alert"
                >
                  {privacyError}
                </ThemedText>
              )}
              <ThemedText type="small" themeColor="textSecondary" style={styles.caveatText}>
                Privacy mode hides amounts on screen (not encryption). Reminder notifications also hide amounts whenever Privacy mode or App lock is enabled.
              </ThemedText>
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Security" />
            <Card style={styles.group}>
              <SettingRow
                title="App lock"
                subtitle={
                  !isAppLockSupported
                    ? 'Requires mobile keystore (unavailable on web)'
                    : hasPin
                      ? `Protected with a ${pinLength}-digit PIN`
                      : 'Require a 4- or 6-digit PIN to open'
                }
                trailing={
                  <Switch
                    value={hasPin}
                    onValueChange={(nextValue) => {
                      if (!isAppLockSupported) return;
                      setPinFlowMode(nextValue ? 'setup' : 'disable');
                    }}
                    disabled={!isAppLockSupported}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="App lock"
                  />
                }
              />
              <SettingRow
                title="Biometrics"
                subtitle={
                  !isAppLockSupported
                    ? 'Requires mobile device'
                    : !hasPin
                      ? 'Enable app lock first'
                      : !biometricStatus.available
                        ? biometricStatus.label
                        : `${biometricStatus.label} with PIN fallback`
                }
                trailing={
                  <Switch
                    value={biometricsEnabled && biometricStatus.available}
                    onValueChange={(value) => {
                      void handleToggleBiometrics(value);
                    }}
                    trackColor={{ false: theme.border, true: theme.primary }}
                    thumbColor={theme.surface}
                    accessibilityLabel="Biometrics"
                    disabled={
                      !isAppLockSupported ||
                      !hasPin ||
                      !biometricStatus.available ||
                      isUpdatingBiometrics
                    }
                  />
                }
              />
              <View style={[styles.prefBlock, { borderTopColor: theme.border }]}>
                <ThemedText type="smallBold">Auto-lock</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {hasPin
                    ? `Locks ${AUTO_LOCK_LABELS[autoLockPolicy].toLowerCase()} when backgrounded`
                    : 'Enable app lock to choose a timeout'}
                </ThemedText>
                <View style={styles.chipRow}>
                  {AUTO_LOCK_POLICIES.map((policy) => {
                    const selected = hasPin && autoLockPolicy === policy;
                    const disabled = !isAppLockSupported || !hasPin || isUpdatingAutoLock;
                    return (
                      <Pressable
                        key={policy}
                        onPress={() => {
                          void handleSelectAutoLock(policy);
                        }}
                        disabled={disabled}
                        accessibilityRole="radio"
                        accessibilityState={{ selected, disabled }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.primary : theme.backgroundElement,
                            borderColor: selected ? theme.primary : theme.border,
                            opacity: disabled ? 0.5 : 1,
                          },
                          pressed && !disabled && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? 'primaryForeground' : 'text'}
                        >
                          {AUTO_LOCK_LABELS[policy]}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <SettingRow
                title="Change PIN"
                subtitle={hasPin ? 'Update your app PIN' : 'Enable app lock first'}
                onPress={isAppLockSupported && hasPin ? () => setPinFlowMode('change') : undefined}
              />
              {hasPin && (
                <SettingRow
                  title="Lock now"
                  subtitle="Require PIN or biometrics immediately"
                  onPress={lockNow}
                />
              )}
              {securityFeedback && (
                <ThemedText
                  type="small"
                  themeColor="warning"
                  style={styles.feedbackText}
                  accessibilityRole="alert"
                >
                  {securityFeedback}
                </ThemedText>
              )}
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
              <SettingRow
                title="Backup"
                subtitle="Export your local data as a JSON file"
                value={isExportingBackup ? 'Exporting…' : undefined}
                onPress={
                  isExportingBackup || isPickingBackup || isRestoringBackup
                    ? undefined
                    : () => { void handleExportBackup(); }
                }
              />
              <SettingRow
                title="Restore"
                subtitle="Replace local data from a backup file"
                value={isPickingBackup ? 'Reading…' : undefined}
                onPress={
                  isExportingBackup || isPickingBackup || isRestoringBackup
                    ? undefined
                    : () => { void handleStartRestore(); }
                }
              />
              {backupFeedback && (
                <ThemedText
                  type="small"
                  themeColor={backupFeedback.tone}
                  style={styles.feedbackText}
                  accessibilityRole="alert"
                >
                  {backupFeedback.text}
                </ThemedText>
              )}
              <ThemedText type="small" themeColor="textSecondary" style={styles.caveatText}>
                Backups are unencrypted JSON files stored or shared where you choose. PIN, biometric, and auto-lock settings are never exported.
              </ThemedText>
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
              <SettingRow title="Version" value={Constants.expoConfig?.version ?? '1.0.0'} />
              <SettingRow
                title="Local data & limitations"
                subtitle="Offline SQLite storage, backup scope, and MVP limits"
                onPress={() => setIsAboutVisible(true)}
              />
            </Card>
          </View>
        </ScrollView>
      </SafeAreaView>
      {pinFlowMode !== null && (
        <PinSetupModal
          key={pinFlowMode}
          visible
          mode={pinFlowMode}
          existingPinLength={pinLength}
          onClose={() => setPinFlowMode(null)}
          onSetupPin={async (pin) => {
            await setupPin(pin);
            void syncRemindersWithPrivacy(reminderPrefs, true).catch(() => {});
          }}
          onVerifyCurrentPin={verifyPin}
          onChangePin={changePin}
          onDisablePin={async (pin) => {
            await disablePin(pin);
            void syncRemindersWithPrivacy(reminderPrefs, isPrivacyEnabled).catch(() => {});
          }}
        />
      )}
      {pendingRestore && (
        <RestoreConfirmationModal
          filename={pendingRestore.filename}
          summary={pendingRestore.summary}
          isRestoring={isRestoringBackup}
          error={restoreModalError}
          onCancel={() => {
            if (!isRestoringBackup) {
              setPendingRestore(null);
              setRestoreModalError(null);
            }
          }}
          onConfirm={() => {
            void handleConfirmRestore();
          }}
        />
      )}
      {isAboutVisible && (
        <AboutLimitationsModal
          version={Constants.expoConfig?.version ?? '1.0.0'}
          onClose={() => setIsAboutVisible(false)}
        />
      )}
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
  chip: { minHeight: 44, justifyContent: 'center', paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, borderRadius: Radii.pill, borderWidth: 1 },
  feedbackText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  caveatText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  pressed: { opacity: 0.72 },
});

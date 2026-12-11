import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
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
import { AppIcon, IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SectionHeader } from '@/components/ui/section-header';
import { Radii, Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import {
  AUTO_LOCK_LABELS,
  AUTO_LOCK_POLICIES,
  type AutoLockPolicy,
} from '@/domain/app-lock';
import { useDatabase } from '@/database/database-provider';
import { createBackupRepository } from '@/database/repositories/backup';
import {
  COMMON_CURRENCIES,
  HOME_SNAPSHOT_TIMELINES,
  THEME_PREFERENCES,
  type HomeSnapshotTimeline,
  type ThemePreference,
} from '@/database/repositories/display-preferences';
import { HOME_SNAPSHOT_TIMELINE_LABELS } from '@/domain/chart-data';
import {
  createCategoryPreferencesRepository,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/database/repositories/category-preferences';
import { createEmiScheduleRepository } from '@/database/repositories/emi-schedules';
import { createMoneySourceRepository } from '@/database/repositories/money-sources';
import {
  createPaymentMethodPreferencesRepository,
  DEFAULT_PAYMENT_METHODS,
} from '@/database/repositories/payment-method-preferences';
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
  icon?: AppIconName;
  separated?: boolean;
  onPress?: () => void;
  trailing?: ReactNode;
};

function SettingRow({
  title,
  subtitle,
  value,
  icon,
  separated = false,
  onPress,
  trailing,
}: SettingRowProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [
        styles.row,
        separated && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
        pressed && onPress && styles.pressed,
      ]}>
      {icon && <IconBadge name={icon} size={34} />}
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
          <AppIcon name="chevron-right" size={16} colorKey="textSecondary" />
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

const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const THEME_SUBTITLES: Record<ThemePreference, string> = {
  system: 'Matches your device light or dark appearance',
  light: 'Always uses light appearance',
  dark: 'Always uses dark appearance',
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
  const categoryRepository = useMemo(() => createCategoryPreferencesRepository(client), [client]);
  const paymentMethodRepository = useMemo(
    () => createPaymentMethodPreferencesRepository(client),
    [client],
  );
  const backupRepository = useMemo(() => createBackupRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);

  const {
    themePreference,
    defaultCurrency,
    homeSnapshotTimeline,
    preferencesError,
    setThemePreference,
    setDefaultCurrency,
    setHomeSnapshotTimeline,
    refreshPreferences,
  } = useAppPreferences();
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
  const [isUpdatingTheme, setIsUpdatingTheme] = useState(false);
  const [isUpdatingCurrency, setIsUpdatingCurrency] = useState(false);
  const [isUpdatingTimeline, setIsUpdatingTimeline] = useState(false);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([...DEFAULT_EXPENSE_CATEGORIES]);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<string[]>([...DEFAULT_PAYMENT_METHODS]);
  const [newPaymentMethodInput, setNewPaymentMethodInput] = useState('');
  const [isSavingPaymentMethod, setIsSavingPaymentMethod] = useState(false);
  const [paymentMethodError, setPaymentMethodError] = useState<string | null>(null);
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
        categoryRepository.listAll(),
        paymentMethodRepository.listAll(),
        refreshBiometricStatus().catch(() => {}),
      ])
        .then(([status, prefs, loadedCategories, loadedMethods]) => {
          if (!active) return;
          setNotificationStatus(status);
          setReminderPrefs(prefs);
          setCategories(loadedCategories);
          setPaymentMethods(loadedMethods);
          setPrefsError(null);
        })
        .catch((cause: unknown) => {
          if (!active) return;
          setPrefsError(
            cause instanceof Error ? cause.message : 'Unable to load reminder preferences.',
          );
        });
      return () => { active = false; };
    }, [preferencesRepository, categoryRepository, paymentMethodRepository, refreshBiometricStatus]),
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

  async function handleSelectTheme(nextTheme: ThemePreference) {
    if (isUpdatingTheme || themePreference === nextTheme) return;
    setIsUpdatingTheme(true);
    setAppearanceError(null);
    try {
      await setThemePreference(nextTheme);
    } catch (cause: unknown) {
      setAppearanceError(
        cause instanceof Error ? cause.message : 'Unable to update theme preference.',
      );
    } finally {
      setIsUpdatingTheme(false);
    }
  }

  async function handleSelectCurrency(nextCurrency: string) {
    if (isUpdatingCurrency || defaultCurrency === nextCurrency) return;
    setIsUpdatingCurrency(true);
    setAppearanceError(null);
    try {
      await setDefaultCurrency(nextCurrency);
    } catch (cause: unknown) {
      setAppearanceError(
        cause instanceof Error ? cause.message : 'Unable to update default currency.',
      );
    } finally {
      setIsUpdatingCurrency(false);
    }
  }

  async function handleSelectHomeTimeline(nextTimeline: HomeSnapshotTimeline) {
    if (isUpdatingTimeline || homeSnapshotTimeline === nextTimeline) return;
    setIsUpdatingTimeline(true);
    setAppearanceError(null);
    try {
      await setHomeSnapshotTimeline(nextTimeline);
    } catch (cause: unknown) {
      setAppearanceError(
        cause instanceof Error ? cause.message : 'Unable to update home timeline.',
      );
    } finally {
      setIsUpdatingTimeline(false);
    }
  }

  async function handleAddCategory() {
    if (isSavingCategory || !newCategoryInput.trim()) return;
    setIsSavingCategory(true);
    setCategoryError(null);
    try {
      const updated = await categoryRepository.addCustom(newCategoryInput);
      setCategories(updated);
      setNewCategoryInput('');
    } catch (cause: unknown) {
      setCategoryError(cause instanceof Error ? cause.message : 'Unable to add category.');
    } finally {
      setIsSavingCategory(false);
    }
  }

  async function handleRemoveCategory(name: string) {
    if (isSavingCategory) return;
    setIsSavingCategory(true);
    setCategoryError(null);
    try {
      const updated = await categoryRepository.removeCustom(name);
      setCategories(updated);
    } catch (cause: unknown) {
      setCategoryError(cause instanceof Error ? cause.message : 'Unable to remove category.');
    } finally {
      setIsSavingCategory(false);
    }
  }

  async function handleAddPaymentMethod() {
    if (isSavingPaymentMethod || !newPaymentMethodInput.trim()) return;
    setIsSavingPaymentMethod(true);
    setPaymentMethodError(null);
    try {
      const updated = await paymentMethodRepository.addCustom(newPaymentMethodInput);
      setPaymentMethods(updated);
      setNewPaymentMethodInput('');
    } catch (cause: unknown) {
      setPaymentMethodError(
        cause instanceof Error ? cause.message : 'Unable to add payment method.',
      );
    } finally {
      setIsSavingPaymentMethod(false);
    }
  }

  async function handleRemovePaymentMethod(name: string) {
    if (isSavingPaymentMethod) return;
    setIsSavingPaymentMethod(true);
    setPaymentMethodError(null);
    try {
      const updated = await paymentMethodRepository.removeCustom(name);
      setPaymentMethods(updated);
    } catch (cause: unknown) {
      setPaymentMethodError(
        cause instanceof Error ? cause.message : 'Unable to remove payment method.',
      );
    } finally {
      setIsSavingPaymentMethod(false);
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
        refreshPreferences(),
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
            <Pressable
              onPress={() => {
                if (router.canGoBack()) {
                  router.back();
                } else {
                  router.replace('/');
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
              <AppIcon name="chevron-left" size={18} colorKey="primary" />
              <ThemedText type="smallBold" themeColor="primary">
                Back
              </ThemedText>
            </Pressable>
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
                icon="eye-off"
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
                icon="lock"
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
              <View style={[styles.prefBlock, { borderTopWidth: 0 }]}>
                <ThemedText type="smallBold">Theme</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {THEME_SUBTITLES[themePreference]}
                </ThemedText>
                <View style={styles.chipRow}>
                  {THEME_PREFERENCES.map((option) => {
                    const selected = themePreference === option;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => {
                          void handleSelectTheme(option);
                        }}
                        disabled={isUpdatingTheme}
                        accessibilityRole="radio"
                        accessibilityState={{ selected, disabled: isUpdatingTheme }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.primary : theme.backgroundElement,
                            borderColor: selected ? theme.primary : theme.border,
                            opacity: isUpdatingTheme ? 0.5 : 1,
                          },
                          pressed && !isUpdatingTheme && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? 'primaryForeground' : 'text'}
                        >
                          {THEME_LABELS[option]}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.prefBlock, { borderTopColor: theme.border }]}>
                <ThemedText type="smallBold">Default currency</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Used when adding sources or showing empty-state previews
                </ThemedText>
                <View style={styles.chipRow}>
                  {(COMMON_CURRENCIES.includes(defaultCurrency as (typeof COMMON_CURRENCIES)[number])
                    ? COMMON_CURRENCIES
                    : [defaultCurrency, ...COMMON_CURRENCIES]
                  ).map((code) => {
                    const selected = defaultCurrency === code;
                    return (
                      <Pressable
                        key={code}
                        onPress={() => {
                          void handleSelectCurrency(code);
                        }}
                        disabled={isUpdatingCurrency}
                        accessibilityRole="radio"
                        accessibilityState={{ selected, disabled: isUpdatingCurrency }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.primary : theme.backgroundElement,
                            borderColor: selected ? theme.primary : theme.border,
                            opacity: isUpdatingCurrency ? 0.5 : 1,
                          },
                          pressed && !isUpdatingCurrency && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? 'primaryForeground' : 'text'}
                        >
                          {code}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.prefBlock, { borderTopColor: theme.border }]}>
                <ThemedText type="smallBold">Home cash flow timeline</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Period shown in the Home Cash Flow graph
                </ThemedText>
                <View style={styles.chipRow}>
                  {HOME_SNAPSHOT_TIMELINES.map((option) => {
                    const selected = homeSnapshotTimeline === option;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => {
                          void handleSelectHomeTimeline(option);
                        }}
                        disabled={isUpdatingTimeline}
                        accessibilityRole="radio"
                        accessibilityState={{ selected, disabled: isUpdatingTimeline }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: selected ? theme.primary : theme.backgroundElement,
                            borderColor: selected ? theme.primary : theme.border,
                            opacity: isUpdatingTimeline ? 0.5 : 1,
                          },
                          pressed && !isUpdatingTimeline && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? 'primaryForeground' : 'text'}
                        >
                          {HOME_SNAPSHOT_TIMELINE_LABELS[option]}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              {(appearanceError ?? preferencesError) && (
                <ThemedText
                  type="small"
                  themeColor="destructive"
                  style={styles.feedbackText}
                  accessibilityRole="alert"
                >
                  {appearanceError ?? preferencesError}
                </ThemedText>
              )}
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Expenses" />
            <Card style={styles.group}>
              <View style={[styles.prefBlock, { borderTopWidth: 0 }]}>
                <ThemedText type="smallBold">Expense categories</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Available in the Add Expense category dropdown
                </ThemedText>
                <View style={styles.chipRow}>
                  {categories.map((item) => {
                    const isBuiltIn = (DEFAULT_EXPENSE_CATEGORIES as readonly string[]).includes(item);
                    return (
                      <Pressable
                        key={item}
                        disabled={isBuiltIn || isSavingCategory}
                        onPress={() => {
                          if (!isBuiltIn) void handleRemoveCategory(item);
                        }}
                        accessibilityRole={isBuiltIn ? undefined : 'button'}
                        accessibilityLabel={isBuiltIn ? item : `Remove custom category ${item}`}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: theme.backgroundElement,
                            borderColor: theme.border,
                          },
                          pressed && !isBuiltIn && styles.pressed,
                        ]}>
                        <ThemedText type="small">
                          {isBuiltIn ? item : `${item} ×`}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.inlineAddRow}>
                  <Input
                    value={newCategoryInput}
                    onChangeText={(value) => {
                      setNewCategoryInput(value);
                      setCategoryError(null);
                    }}
                    editable={!isSavingCategory}
                    placeholder="Add custom category"
                    accessibilityLabel="Add custom category"
                    style={styles.inlineAddInput}
                  />
                  <Button
                    label={isSavingCategory ? 'Adding…' : 'Add'}
                    variant="secondary"
                    onPress={() => {
                      void handleAddCategory();
                    }}
                    disabled={isSavingCategory || !newCategoryInput.trim()}
                  />
                </View>
                {categoryError && (
                  <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
                    {categoryError}
                  </ThemedText>
                )}
              </View>

              <View style={[styles.prefBlock, { borderTopColor: theme.border }]}>
                <ThemedText type="smallBold">Payment methods</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Available in the Add Expense payment method dropdown
                </ThemedText>
                <View style={styles.chipRow}>
                  {paymentMethods.map((item) => {
                    const isBuiltIn = (DEFAULT_PAYMENT_METHODS as readonly string[]).includes(item);
                    return (
                      <Pressable
                        key={item}
                        disabled={isBuiltIn || isSavingPaymentMethod}
                        onPress={() => {
                          if (!isBuiltIn) void handleRemovePaymentMethod(item);
                        }}
                        accessibilityRole={isBuiltIn ? undefined : 'button'}
                        accessibilityLabel={isBuiltIn ? item : `Remove custom payment method ${item}`}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            backgroundColor: theme.backgroundElement,
                            borderColor: theme.border,
                          },
                          pressed && !isBuiltIn && styles.pressed,
                        ]}>
                        <ThemedText type="small">
                          {isBuiltIn ? item : `${item} ×`}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.inlineAddRow}>
                  <Input
                    value={newPaymentMethodInput}
                    onChangeText={(value) => {
                      setNewPaymentMethodInput(value);
                      setPaymentMethodError(null);
                    }}
                    editable={!isSavingPaymentMethod}
                    placeholder="Add custom payment method"
                    accessibilityLabel="Add custom payment method"
                    style={styles.inlineAddInput}
                  />
                  <Button
                    label={isSavingPaymentMethod ? 'Adding…' : 'Add'}
                    variant="secondary"
                    onPress={() => {
                      void handleAddPaymentMethod();
                    }}
                    disabled={isSavingPaymentMethod || !newPaymentMethodInput.trim()}
                  />
                </View>
                {paymentMethodError && (
                  <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
                    {paymentMethodError}
                  </ThemedText>
                )}
              </View>
            </Card>
          </View>

          <View style={styles.section}>
            <SectionHeader title="About" />
            <Card style={styles.group}>
              <SettingRow title="Version" icon="chart" value={Constants.expoConfig?.version ?? '1.0.0'} />
              <SettingRow
                title="Local data & limitations"
                subtitle="Offline SQLite storage, backup scope, and MVP limits"
                icon="category"
                separated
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
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.half,
    minHeight: 40,
    paddingRight: Spacing.two,
  },
  section: { gap: Spacing.two },
  group: { padding: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three, padding: Spacing.three, minHeight: 56 },
  rowText: { flex: 1, gap: Spacing.half },
  rowTrailing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  prefBlock: { padding: Spacing.three, gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { minHeight: 44, justifyContent: 'center', paddingVertical: Spacing.one, paddingHorizontal: Spacing.three, borderRadius: Radii.pill, borderWidth: 1 },
  inlineAddRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inlineAddInput: { flex: 1 },
  feedbackText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  caveatText: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  pressed: { opacity: 0.72 },
});

import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PinSetupModal, type PinFlowMode } from '@/components/security/pin-setup-modal';
import { AboutLimitationsModal } from '@/components/settings/about-limitations-modal';
import { RestoreConfirmationModal } from '@/components/settings/restore-confirmation-modal';
import {
  SettingsAppearanceSection,
  SettingsDataSection,
} from '@/components/settings/settings-data-appearance-section';
import {
  SettingsAboutSection,
  SettingsExpensesSection,
} from '@/components/settings/settings-expenses-about-section';
import { SettingsNotificationsSection } from '@/components/settings/settings-notifications-section';
import { SettingsPrivacySecuritySection } from '@/components/settings/settings-privacy-security-section';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppIcon } from '@/components/ui/app-icon';
import { Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createBackupRepository } from '@/database/repositories/backup';
import {
  createCategoryPreferencesRepository,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/database/repositories/category-preferences';
import type {
  HomeSnapshotTimeline,
  ThemePreference,
} from '@/database/repositories/display-preferences';
import { createEmiScheduleRepository } from '@/database/repositories/emi-schedules';
import { createMoneySourceRepository } from '@/database/repositories/money-sources';
import {
  createPaymentMethodPreferencesRepository,
  DEFAULT_PAYMENT_METHODS,
} from '@/database/repositories/payment-method-preferences';
import {
  DEFAULT_REMINDER_PREFERENCES,
  createReminderPreferencesRepository,
  type ReminderPreferences,
} from '@/database/repositories/reminder-preferences';
import { createTransactionRepository } from '@/database/repositories/transactions';
import type { AutoLockPolicy } from '@/domain/app-lock';
import { backupExportService } from '@/services/backup-export';
import {
  backupImportService,
  type BackupImportSelection,
} from '@/services/backup-import';
import {
  notificationService,
  type NotificationPermissionState,
} from '@/services/notifications';
import { syncAllRemindersFromData } from '@/services/reminder-sync';

export default function SettingsScreen() {
  const client = useDatabase();
  const preferencesRepository = useMemo(
    () => createReminderPreferencesRepository(client),
    [client],
  );
  const categoryRepository = useMemo(
    () => createCategoryPreferencesRepository(client),
    [client],
  );
  const paymentMethodRepository = useMemo(
    () => createPaymentMethodPreferencesRepository(client),
    [client],
  );
  const backupRepository = useMemo(() => createBackupRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(
    () => createTransactionRepository(client),
    [client],
  );

  const {
    themePreference,
    defaultCurrency,
    homeSnapshotTimeline,
    preferencesError,
    setThemePreference,
    setDefaultCurrency,
    setHomeSnapshotTimeline,
    refreshPreferences,
    notifyDataChanged,
  } = useAppPreferences();
  const { isPrivacyEnabled, privacyError, setPrivacyEnabled, refreshPrivacy } =
    usePrivacy();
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
  const [categories, setCategories] = useState<string[]>([
    ...DEFAULT_EXPENSE_CATEGORIES,
  ]);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<string[]>([
    ...DEFAULT_PAYMENT_METHODS,
  ]);
  const [newPaymentMethodInput, setNewPaymentMethodInput] = useState('');
  const [isSavingPaymentMethod, setIsSavingPaymentMethod] = useState(false);
  const [paymentMethodError, setPaymentMethodError] = useState<string | null>(null);
  const [securityFeedback, setSecurityFeedback] = useState<string | null>(null);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(
    DEFAULT_REMINDER_PREFERENCES,
  );
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [notificationStatus, setNotificationStatus] =
    useState<NotificationPermissionState | null>(null);
  const [notificationFeedback, setNotificationFeedback] = useState<string | null>(
    null,
  );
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
            cause instanceof Error
              ? cause.message
              : 'Unable to load reminder preferences.',
          );
        });
      return () => {
        active = false;
      };
    }, [
      preferencesRepository,
      categoryRepository,
      paymentMethodRepository,
      refreshBiometricStatus,
    ]),
  );

  const syncRemindersWithPrivacy = useCallback(
    async (prefs: ReminderPreferences, redactAmounts: boolean) => {
      const [schedules, sources, payments, ledgerEntries] = await Promise.all([
        emiRepository.list({ status: 'active' }),
        sourceRepository.list(),
        transactionRepository.listAllEmiPayments(),
        prefs.shortfallAlertsEnabled
          ? transactionRepository.listLedgerEntries()
          : Promise.resolve([]),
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
        cause instanceof Error
          ? cause.message
          : 'Unable to save auto-lock timeout.',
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
        cause instanceof Error
          ? cause.message
          : 'Unable to update biometric unlock.',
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
        cause instanceof Error
          ? cause.message
          : 'Unable to save reminder preferences.',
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
        cause instanceof Error
          ? cause.message
          : 'Unable to schedule a test notification.',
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
        cause instanceof Error
          ? cause.message
          : 'Unable to update theme preference.',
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
        cause instanceof Error
          ? cause.message
          : 'Unable to update default currency.',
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
        cause instanceof Error
          ? cause.message
          : 'Unable to update home timeline.',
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
      notifyDataChanged();
    } catch (cause: unknown) {
      setCategoryError(
        cause instanceof Error ? cause.message : 'Unable to add category.',
      );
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
      notifyDataChanged();
    } catch (cause: unknown) {
      setCategoryError(
        cause instanceof Error ? cause.message : 'Unable to remove category.',
      );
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
        cause instanceof Error
          ? cause.message
          : 'Unable to remove payment method.',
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
        text:
          cause instanceof Error
            ? cause.message
            : 'Unable to read this backup file.',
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
      const summary = await backupRepository.restoreDocument(
        pendingRestore.document,
      );
      const [
        restoredPrivacy,
        restoredPrefs,
        restoredCategories,
        restoredPaymentMethods,
      ] = await Promise.all([
        refreshPrivacy(),
        preferencesRepository.get(),
        categoryRepository.listAll(),
        paymentMethodRepository.listAll(),
        refreshPreferences(),
      ]);
      setReminderPrefs(restoredPrefs);
      setCategories(restoredCategories);
      setPaymentMethods(restoredPaymentMethods);
      notifyDataChanged();
      void syncRemindersWithPrivacy(
        restoredPrefs,
        restoredPrivacy || hasPin,
      ).catch(() => {});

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

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        <KeyboardAvoidingView
          behavior={
            Platform.OS === 'ios'
              ? 'padding'
              : Platform.OS === 'android'
                ? 'height'
                : undefined
          }
          style={styles.screen}>
          <ScrollView
            style={styles.screen}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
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
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && styles.pressed,
                ]}>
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

            <SettingsPrivacySecuritySection
              isPrivacyEnabled={isPrivacyEnabled}
              privacyError={privacyError}
              onTogglePrivacy={(value) => {
                void handleTogglePrivacyMode(value);
              }}
              isAppLockSupported={isAppLockSupported}
              hasPin={hasPin}
              pinLength={pinLength}
              biometricsEnabled={biometricsEnabled}
              biometricStatus={biometricStatus}
              autoLockPolicy={autoLockPolicy}
              isUpdatingBiometrics={isUpdatingBiometrics}
              isUpdatingAutoLock={isUpdatingAutoLock}
              securityFeedback={securityFeedback}
              onOpenPinFlow={setPinFlowMode}
              onToggleBiometrics={(value) => {
                void handleToggleBiometrics(value);
              }}
              onSelectAutoLock={(policy) => {
                void handleSelectAutoLock(policy);
              }}
              onLockNow={lockNow}
            />

            <SettingsNotificationsSection
              reminderPrefs={reminderPrefs}
              isSavingPrefs={isSavingPrefs}
              prefsError={prefsError}
              notificationStatus={notificationStatus}
              notificationFeedback={notificationFeedback}
              isTestingNotification={isTestingNotification}
              onUpdatePrefs={(patch) => {
                void updateReminderPreferences(patch);
              }}
              onToggleLeadDay={handleToggleLeadDay}
              onTestNotification={() => {
                void handleTestNotification();
              }}
            />

            <SettingsDataSection
              isBusy={isExportingBackup || isPickingBackup || isRestoringBackup}
              isExporting={isExportingBackup}
              isPicking={isPickingBackup}
              feedback={backupFeedback}
              onExport={() => {
                void handleExportBackup();
              }}
              onRestore={() => {
                void handleStartRestore();
              }}
            />

            <SettingsAppearanceSection
              themePreference={themePreference}
              defaultCurrency={defaultCurrency}
              homeSnapshotTimeline={homeSnapshotTimeline}
              isUpdatingTheme={isUpdatingTheme}
              isUpdatingCurrency={isUpdatingCurrency}
              isUpdatingTimeline={isUpdatingTimeline}
              error={appearanceError ?? preferencesError}
              onSelectTheme={(option) => {
                void handleSelectTheme(option);
              }}
              onSelectCurrency={(code) => {
                void handleSelectCurrency(code);
              }}
              onSelectHomeTimeline={(option) => {
                void handleSelectHomeTimeline(option);
              }}
            />

            <SettingsExpensesSection
              categories={categories}
              newCategoryInput={newCategoryInput}
              isSavingCategory={isSavingCategory}
              categoryError={categoryError}
              onChangeNewCategory={(value) => {
                setNewCategoryInput(value);
                setCategoryError(null);
              }}
              onAddCategory={() => {
                void handleAddCategory();
              }}
              onRemoveCategory={(name) => {
                void handleRemoveCategory(name);
              }}
              paymentMethods={paymentMethods}
              newPaymentMethodInput={newPaymentMethodInput}
              isSavingPaymentMethod={isSavingPaymentMethod}
              paymentMethodError={paymentMethodError}
              onChangeNewPaymentMethod={(value) => {
                setNewPaymentMethodInput(value);
                setPaymentMethodError(null);
              }}
              onAddPaymentMethod={() => {
                void handleAddPaymentMethod();
              }}
              onRemovePaymentMethod={(name) => {
                void handleRemovePaymentMethod(name);
              }}
            />

            <SettingsAboutSection
              version={appVersion}
              onOpenAbout={() => setIsAboutVisible(true)}
            />
          </ScrollView>
        </KeyboardAvoidingView>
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
            void syncRemindersWithPrivacy(reminderPrefs, isPrivacyEnabled).catch(
              () => {},
            );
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
          version={appVersion}
          onClose={() => setIsAboutVisible(false)}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  header: { gap: Spacing.one },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.half,
    minHeight: 44,
    paddingRight: Spacing.two,
  },
  pressed: { opacity: 0.72 },
});

import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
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
import {
  AppUpdateModal,
  type AppUpdateFeedback,
} from '@/components/settings/app-update-modal';
import { RestoreConfirmationModal } from '@/components/settings/restore-confirmation-modal';
import { SettingRow } from '@/components/settings/setting-row';
import {
  SettingsAppearanceSection,
  SettingsDataSection,
} from '@/components/settings/settings-data-appearance-section';
import { SettingsBudgetSection } from '@/components/settings/settings-budget-section';
import {
  SettingsAboutSection,
  SettingsDefaultsSection,
  SettingsExpensesSection,
} from '@/components/settings/settings-expenses-about-section';
import { SettingsNotificationsSection } from '@/components/settings/settings-notifications-section';
import { SettingsPrivacySecuritySection } from '@/components/settings/settings-privacy-security-section';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { createAppUpdateStateRepository } from '@/database/repositories/app-update-state';
import { createBackupRepository } from '@/database/repositories/backup';
import { createBudgetPreferencesRepository } from '@/database/repositories/budget-preferences';
import {
  createCategoryPreferencesRepository,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/database/repositories/category-preferences';
import {
  createIncomeCategoryPreferencesRepository,
  DEFAULT_INCOME_CATEGORIES,
} from '@/database/repositories/income-category-preferences';
import type {
  HomeSnapshotTimeline,
  ThemePreference,
} from '@/database/repositories/display-preferences';
import { createEmiScheduleRepository } from '@/database/repositories/emi-schedules';
import {
  createMoneySourceRepository,
  type MoneySource,
} from '@/database/repositories/money-sources';
import {
  createPaymentMethodPreferencesRepository,
  DEFAULT_PAYMENT_METHODS,
} from '@/database/repositories/payment-method-preferences';
import {
  DEFAULT_REMINDER_PREFERENCES,
  createReminderPreferencesRepository,
  type ReminderPreferences,
} from '@/database/repositories/reminder-preferences';
import { createReminderRepository } from '@/database/repositories/reminders';
import { createTransactionRepository } from '@/database/repositories/transactions';
import type { AutoLockPolicy } from '@/domain/app-lock';
import { formatLiveAmountInput, parseMajorToMinor } from '@/lib/money';
import type { AppUpdateRelease } from '@/domain/app-update';
import {
  checkForAppUpdate,
  openAppUpdateDownload,
} from '@/services/app-update';
import { backupExportService } from '@/services/backup-export';
import { exportTransactionsCsv } from '@/services/csv-export';
import {
  backupImportService,
  type BackupImportSelection,
} from '@/services/backup-import';
import {
  notificationService,
  type NotificationPermissionState,
} from '@/services/notifications';
import { syncAllRemindersFromData } from '@/services/reminder-sync';

type SettingsSubpage =
  | 'privacy-security'
  | 'notifications'
  | 'data'
  | 'appearance'
  | 'budget-expenses'
  | 'about';

const SUBPAGE_META: Record<SettingsSubpage, { title: string; subtitle: string }> = {
  'privacy-security': {
    title: 'Privacy & Security',
    subtitle: 'Amount masking, app lock PIN, biometrics, and auto-lock.',
  },
  notifications: {
    title: 'Notifications',
    subtitle: 'Payment reminders, alerts, and notification testing.',
  },
  data: {
    title: 'Data',
    subtitle: 'Back up, export CSV, or restore local data.',
  },
  appearance: {
    title: 'Appearance',
    subtitle: 'Theme, default currency, and Home timeline.',
  },
  'budget-expenses': {
    title: 'Budget & Expenses',
    subtitle: 'Monthly spending limit, categories, and payment methods.',
  },
  about: {
    title: 'About',
    subtitle: 'Version info and local-only storage details.',
  },
};

export default function SettingsScreen() {
  const client = useDatabase();
  const { showToast } = useToast();
  const reducedMotion = useReducedMotion();
  const [activeSubpage, setActiveSubpage] = useState<SettingsSubpage | null>(null);
  const [transitionAnim] = useState(() => new Animated.Value(1));

  const navigateToSubpage = useCallback(
    (next: SettingsSubpage | null) => {
      setActiveSubpage(next);
      if (reducedMotion) {
        transitionAnim.setValue(1);
        return;
      }
      transitionAnim.setValue(0);
      Animated.timing(transitionAnim, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    },
    [reducedMotion, transitionAnim],
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeSubpage !== null) {
        navigateToSubpage(null);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [activeSubpage, navigateToSubpage]);
  const preferencesRepository = useMemo(
    () => createReminderPreferencesRepository(client),
    [client],
  );
  const categoryRepository = useMemo(
    () => createCategoryPreferencesRepository(client),
    [client],
  );
  const incomeCategoryRepository = useMemo(
    () => createIncomeCategoryPreferencesRepository(client),
    [client],
  );
  const paymentMethodRepository = useMemo(
    () => createPaymentMethodPreferencesRepository(client),
    [client],
  );
  const updateStateRepository = useMemo(
    () => createAppUpdateStateRepository(client),
    [client],
  );
  const backupRepository = useMemo(() => createBackupRepository(client), [client]);
  const budgetRepository = useMemo(() => createBudgetPreferencesRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const reminderRepository = useMemo(() => createReminderRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(
    () => createTransactionRepository(client),
    [client],
  );

  const {
    themePreference,
    defaultCurrency,
    homeSnapshotTimeline,
    showHiddenSources,
    defaultSourceId,
    defaultPaymentMethod,
    preferencesError,
    setThemePreference,
    setDefaultCurrency,
    setHomeSnapshotTimeline,
    setShowHiddenSources,
    setDefaultSourceId,
    setDefaultPaymentMethod,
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
    refreshBiometricStatus,
  } = useAppLock();

  const [pinFlowMode, setPinFlowMode] = useState<PinFlowMode | null>(null);
  const [isAboutVisible, setIsAboutVisible] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateRelease | null>(
    null,
  );
  const [updateFeedback, setUpdateFeedback] = useState<AppUpdateFeedback | null>(null);
  const [isUpdatingBiometrics, setIsUpdatingBiometrics] = useState(false);
  const [isUpdatingAutoLock, setIsUpdatingAutoLock] = useState(false);
  const [isUpdatingTheme, setIsUpdatingTheme] = useState(false);
  const [isUpdatingCurrency, setIsUpdatingCurrency] = useState(false);
  const [isUpdatingTimeline, setIsUpdatingTimeline] = useState(false);
  const [isUpdatingShowHidden, setIsUpdatingShowHidden] = useState(false);
  const [isUpdatingDefaults, setIsUpdatingDefaults] = useState(false);
  const [activeSources, setActiveSources] = useState<MoneySource[]>([]);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([
    ...DEFAULT_EXPENSE_CATEGORIES,
  ]);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [incomeCategories, setIncomeCategories] = useState<string[]>([
    ...DEFAULT_INCOME_CATEGORIES,
  ]);
  const [newIncomeCategoryInput, setNewIncomeCategoryInput] = useState('');
  const [isSavingIncomeCategory, setIsSavingIncomeCategory] = useState(false);
  const [incomeCategoryError, setIncomeCategoryError] = useState<string | null>(null);
  const [monthlyBudgetMinor, setMonthlyBudgetMinor] = useState<number | null>(null);
  const [budgetInput, setBudgetInput] = useState('');
  const [isSavingBudget, setIsSavingBudget] = useState(false);
  const [confirmRemoveBudgetOpen, setConfirmRemoveBudgetOpen] = useState(false);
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
  const [isExportingCsv, setIsExportingCsv] = useState(false);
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
        incomeCategoryRepository.listAll(),
        paymentMethodRepository.listAll(),
        budgetRepository.getMonthlyLimitMinor(),
        sourceRepository.list(),
        refreshBiometricStatus().catch(() => {}),
      ])
        .then(([status, prefs, loadedCategories, loadedIncomeCategories, loadedMethods, loadedBudget, loadedSources]) => {
          if (!active) return;
          setNotificationStatus(status);
          setReminderPrefs(prefs);
          setCategories(loadedCategories);
          setIncomeCategories(loadedIncomeCategories);
          setPaymentMethods(loadedMethods);
          setMonthlyBudgetMinor(loadedBudget);
          setBudgetInput(
            loadedBudget !== null
              ? formatLiveAmountInput((loadedBudget / 100).toString(), defaultCurrency)
              : '',
          );
          setActiveSources(loadedSources);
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
      incomeCategoryRepository,
      paymentMethodRepository,
      budgetRepository,
      sourceRepository,
      defaultCurrency,
      refreshBiometricStatus,
    ]),
  );

  const syncRemindersWithPrivacy = useCallback(
    async (prefs: ReminderPreferences, redactAmounts: boolean) => {
      const [schedules, sources, payments, ledgerEntries, personalReminders] =
        await Promise.all([
          emiRepository.list({ status: 'active' }),
          sourceRepository.list(),
          transactionRepository.listAllEmiPayments(),
          prefs.shortfallAlertsEnabled
            ? transactionRepository.listLedgerEntries()
            : Promise.resolve([]),
          reminderRepository.list({ status: 'open' }),
        ]);
      await syncAllRemindersFromData({
        schedules,
        sources,
        ledgerEntries,
        paidOccurrences: payments,
        preferences: prefs,
        redactAmounts,
        personalReminders,
      });
    },
    [emiRepository, reminderRepository, sourceRepository, transactionRepository],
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
      showToast('Auto-lock updated.', 'positive');
    } catch (cause) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to save auto-lock timeout.',
        'destructive',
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
    setNotificationFeedback(null);
    try {
      const enablingAlert =
        patch.emiRemindersEnabled === true || patch.shortfallAlertsEnabled === true;
      if (enablingAlert) {
        const status = await notificationService.requestPermissions().catch(() => 'unsupported' as const);
        setNotificationStatus(status);
        if (status === 'denied') {
          setNotificationFeedback(
            'Notification permission is denied. Enable it in device settings to receive alerts.',
          );
        }
      }

      const saved = await preferencesRepository.save(patch);
      setReminderPrefs(saved);
      showToast('Notification settings saved.', 'positive');

      const shouldSync =
        patch.emiRemindersEnabled !== undefined ||
        patch.emiLeadDays !== undefined ||
        patch.shortfallAlertsEnabled !== undefined ||
        patch.reminderHour !== undefined ||
        patch.reminderMinute !== undefined;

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
      showToast(`Theme set to ${nextTheme}.`, 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to update theme preference.',
        'destructive',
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
      showToast(`Default currency set to ${nextCurrency}.`, 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to update default currency.',
        'destructive',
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
      showToast('Home timeline updated.', 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to update home timeline.',
        'destructive',
      );
    } finally {
      setIsUpdatingTimeline(false);
    }
  }

  async function handleToggleShowHiddenSources(nextShow: boolean) {
    if (isUpdatingShowHidden) return;
    setIsUpdatingShowHidden(true);
    setAppearanceError(null);
    try {
      await setShowHiddenSources(nextShow);
      showToast(
        nextShow ? 'Hidden sources visible on Sources tab.' : 'Hidden sources hidden from Sources tab.',
        'info',
      );
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to update hidden source visibility.',
        'destructive',
      );
    } finally {
      setIsUpdatingShowHidden(false);
    }
  }

  async function handleSelectDefaultSource(nextSourceId: string | null) {
    if (isUpdatingDefaults) return;
    setIsUpdatingDefaults(true);
    try {
      await setDefaultSourceId(nextSourceId);
      showToast('Default money source updated.', 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to save default money source.',
        'destructive',
      );
    } finally {
      setIsUpdatingDefaults(false);
    }
  }

  async function handleSelectDefaultPaymentMethod(nextMethod: string | null) {
    if (isUpdatingDefaults) return;
    setIsUpdatingDefaults(true);
    try {
      await setDefaultPaymentMethod(nextMethod);
      showToast('Default payment method updated.', 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to save default payment method.',
        'destructive',
      );
    } finally {
      setIsUpdatingDefaults(false);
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
      showToast('Category added.', 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to add category.',
        'destructive',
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
      showToast(`Removed "${name}".`, 'info');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to remove category.',
        'destructive',
      );
    } finally {
      setIsSavingCategory(false);
    }
  }

  async function handleSaveBudget() {
    if (isSavingBudget) return;
    let parsedMinor: number;
    try {
      parsedMinor = parseMajorToMinor(budgetInput);
      if (parsedMinor <= 0) {
        throw new Error('Monthly budget must be greater than zero.');
      }
    } catch (cause) {
      showToast(
        cause instanceof Error ? cause.message : 'Enter a valid budget amount.',
        'destructive',
      );
      return;
    }
    setIsSavingBudget(true);
    try {
      const saved = await budgetRepository.setMonthlyLimitMinor(parsedMinor);
      setMonthlyBudgetMinor(saved);
      notifyDataChanged();
      showToast('Monthly budget saved.', 'positive');
    } catch (cause) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to save monthly budget.',
        'destructive',
      );
    } finally {
      setIsSavingBudget(false);
    }
  }

  async function handleConfirmRemoveBudget() {
    if (isSavingBudget) return;
    setIsSavingBudget(true);
    try {
      await budgetRepository.setMonthlyLimitMinor(null);
      setMonthlyBudgetMinor(null);
      setBudgetInput('');
      setConfirmRemoveBudgetOpen(false);
      notifyDataChanged();
      showToast('Monthly budget removed.', 'info');
    } catch (cause) {
      setConfirmRemoveBudgetOpen(false);
      showToast(
        cause instanceof Error ? cause.message : 'Unable to remove monthly budget.',
        'destructive',
      );
    } finally {
      setIsSavingBudget(false);
    }
  }

  async function handleAddIncomeCategory() {
    if (isSavingIncomeCategory || !newIncomeCategoryInput.trim()) return;
    setIsSavingIncomeCategory(true);
    setIncomeCategoryError(null);
    try {
      const updated = await incomeCategoryRepository.addCustom(newIncomeCategoryInput);
      setIncomeCategories(updated);
      setNewIncomeCategoryInput('');
      showToast('Income category added.', 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to add income category.',
        'destructive',
      );
    } finally {
      setIsSavingIncomeCategory(false);
    }
  }

  async function handleRemoveIncomeCategory(name: string) {
    if (isSavingIncomeCategory) return;
    setIsSavingIncomeCategory(true);
    setIncomeCategoryError(null);
    try {
      const updated = await incomeCategoryRepository.removeCustom(name);
      setIncomeCategories(updated);
      showToast(`Removed "${name}".`, 'info');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to remove income category.',
        'destructive',
      );
    } finally {
      setIsSavingIncomeCategory(false);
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
      showToast('Payment method added.', 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to add payment method.',
        'destructive',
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
      showToast(`Removed "${name}".`, 'info');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error
          ? cause.message
          : 'Unable to remove payment method.',
        'destructive',
      );
    } finally {
      setIsSavingPaymentMethod(false);
    }
  }

  async function handleCheckForUpdate() {
    if (isCheckingUpdate) return;
    setIsCheckingUpdate(true);
    try {
      const result = await checkForAppUpdate(appVersion);
      if (result.status === 'update-available') {
        await updateStateRepository
          .recordCheckResult({
            checkedAt: new Date().toISOString(),
            latestRelease: result.release,
          })
          .catch(() => {});
        setAvailableUpdate(result.release);
      } else if (result.status === 'up-to-date') {
        await updateStateRepository
          .recordCheckResult({
            checkedAt: new Date().toISOString(),
            latestRelease: null,
          })
          .catch(() => {});
        showToast(`You're up to date (v${result.currentVersion}).`, 'positive');
      } else if (result.status === 'unconfigured') {
        showToast('Set expo.extra.githubRepo in app.json to enable update checks.', 'info');
      } else {
        showToast(result.message, 'destructive');
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  }

  async function handleExportBackup() {
    if (isExportingBackup || isExportingCsv || isPickingBackup || isRestoringBackup) return;
    setIsExportingBackup(true);
    setBackupFeedback(null);
    try {
      const doc = await backupRepository.exportDocument();
      const result = await backupExportService.exportBackup(doc);
      showToast(result.message, 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to export backup.',
        'destructive',
      );
    } finally {
      setIsExportingBackup(false);
    }
  }

  async function handleExportCsv() {
    if (isExportingBackup || isExportingCsv || isPickingBackup || isRestoringBackup) return;
    setIsExportingCsv(true);
    setBackupFeedback(null);
    try {
      const [allTransactions, allSources] = await Promise.all([
        transactionRepository.listByDateRange({ includeVoided: true }),
        sourceRepository.list({ includeArchived: true }),
      ]);
      const result = await exportTransactionsCsv(allTransactions, allSources);
      showToast(result.message, 'positive');
    } catch (cause: unknown) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to export CSV.',
        'destructive',
      );
    } finally {
      setIsExportingCsv(false);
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
        restoredIncomeCategories,
        restoredPaymentMethods,
        restoredBudget,
        restoredSources,
      ] = await Promise.all([
        refreshPrivacy(),
        preferencesRepository.get(),
        categoryRepository.listAll(),
        incomeCategoryRepository.listAll(),
        paymentMethodRepository.listAll(),
        budgetRepository.getMonthlyLimitMinor(),
        sourceRepository.list(),
        refreshPreferences(),
      ]);
      setReminderPrefs(restoredPrefs);
      setCategories(restoredCategories);
      setIncomeCategories(restoredIncomeCategories);
      setPaymentMethods(restoredPaymentMethods);
      setMonthlyBudgetMinor(restoredBudget);
      setBudgetInput(
        restoredBudget !== null
          ? formatLiveAmountInput((restoredBudget / 100).toString(), defaultCurrency)
          : '',
      );
      setActiveSources(restoredSources);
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

  const menuItems: readonly {
    key: SettingsSubpage;
    icon: AppIconName;
    title: string;
  }[] = [
    { key: 'privacy-security', icon: 'lock', title: 'Privacy & Security' },
    { key: 'notifications', icon: 'bell', title: 'Notifications' },
    { key: 'data', icon: 'sync', title: 'Data' },
    { key: 'appearance', icon: 'settings', title: 'Appearance' },
    { key: 'budget-expenses', icon: 'chart', title: 'Budget & Expenses' },
    { key: 'about', icon: 'info', title: 'About' },
  ];

  const activeMeta = activeSubpage ? SUBPAGE_META[activeSubpage] : null;
  const animatedStyle = {
    opacity: transitionAnim,
    transform: [
      {
        translateX: transitionAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [activeSubpage ? 20 : -16, 0],
        }),
      },
    ],
  };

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
                  if (activeSubpage !== null) {
                    navigateToSubpage(null);
                  } else if (router.canGoBack()) {
                    router.back();
                  } else {
                    router.replace('/');
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={activeSubpage ? 'Back to Settings' : 'Back'}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && styles.pressed,
                ]}>
                <AppIcon name="chevron-left" size={18} colorKey="primary" />
                <ThemedText type="smallBold" themeColor="primary">
                  {activeSubpage ? 'Settings' : 'Back'}
                </ThemedText>
              </Pressable>
              <ThemedText type="title">
                {activeMeta ? activeMeta.title : 'Settings'}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {activeMeta
                  ? activeMeta.subtitle
                  : 'Choose a category to view and update preferences.'}
              </ThemedText>
            </View>

            <Animated.View style={[styles.bodyWrap, animatedStyle]}>
              {activeSubpage === null ? (
                <View style={styles.menuList}>
                  {menuItems.map((item) => (
                    <Card key={item.key} style={styles.menuItemCard}>
                      <SettingRow
                        icon={item.icon}
                        title={item.title}
                        trailing={
                          <AppIcon
                            name="chevron-right"
                            size={16}
                            colorKey="textSecondary"
                          />
                        }
                        onPress={() => navigateToSubpage(item.key)}
                      />
                    </Card>
                  ))}
                </View>
              ) : activeSubpage === 'privacy-security' ? (
                <SettingsPrivacySecuritySection
                  part="all"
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
                />
              ) : activeSubpage === 'notifications' ? (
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
                  onTestNotification={() => {
                    void handleTestNotification();
                  }}
                />
              ) : activeSubpage === 'data' ? (
                <SettingsDataSection
                  isBusy={
                    isExportingBackup ||
                    isExportingCsv ||
                    isPickingBackup ||
                    isRestoringBackup
                  }
                  isExporting={isExportingBackup}
                  isExportingCsv={isExportingCsv}
                  isPicking={isPickingBackup}
                  feedback={backupFeedback}
                  onExport={() => {
                    void handleExportBackup();
                  }}
                  onExportCsv={() => {
                    void handleExportCsv();
                  }}
                  onRestore={() => {
                    void handleStartRestore();
                  }}
                />
              ) : activeSubpage === 'appearance' ? (
                <SettingsAppearanceSection
                  themePreference={themePreference}
                  defaultCurrency={defaultCurrency}
                  homeSnapshotTimeline={homeSnapshotTimeline}
                  showHiddenSources={showHiddenSources}
                  isUpdatingTheme={isUpdatingTheme}
                  isUpdatingCurrency={isUpdatingCurrency}
                  isUpdatingTimeline={isUpdatingTimeline}
                  isUpdatingShowHidden={isUpdatingShowHidden}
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
                  onToggleShowHiddenSources={(next) => {
                    void handleToggleShowHiddenSources(next);
                  }}
                />
              ) : activeSubpage === 'budget-expenses' ? (
                <>
                  <SettingsBudgetSection
                    currencyCode={defaultCurrency}
                    inputValue={budgetInput}
                    savedBudgetMinor={monthlyBudgetMinor}
                    isSaving={isSavingBudget}
                    onChangeInput={setBudgetInput}
                    onSave={() => {
                      void handleSaveBudget();
                    }}
                    onRemove={() => setConfirmRemoveBudgetOpen(true)}
                  />
                  <SettingsDefaultsSection
                    sources={activeSources}
                    paymentMethods={paymentMethods}
                    defaultSourceId={defaultSourceId}
                    defaultPaymentMethod={defaultPaymentMethod}
                    isSaving={isUpdatingDefaults}
                    onSelectDefaultSource={(id) => {
                      void handleSelectDefaultSource(id);
                    }}
                    onSelectDefaultPaymentMethod={(method) => {
                      void handleSelectDefaultPaymentMethod(method);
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
                    incomeCategories={incomeCategories}
                    newIncomeCategoryInput={newIncomeCategoryInput}
                    isSavingIncomeCategory={isSavingIncomeCategory}
                    incomeCategoryError={incomeCategoryError}
                    onChangeNewIncomeCategory={(value) => {
                      setNewIncomeCategoryInput(value);
                      setIncomeCategoryError(null);
                    }}
                    onAddIncomeCategory={() => {
                      void handleAddIncomeCategory();
                    }}
                    onRemoveIncomeCategory={(name) => {
                      void handleRemoveIncomeCategory(name);
                    }}
                  />
                </>
              ) : (
                <SettingsAboutSection
                  version={appVersion}
                  isCheckingUpdate={isCheckingUpdate}
                  onCheckUpdate={() => {
                    void handleCheckForUpdate();
                  }}
                  onOpenAbout={() => setIsAboutVisible(true)}
                />
              )}
            </Animated.View>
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
      <AppUpdateModal
        visible={availableUpdate !== null}
        currentVersion={appVersion}
        release={availableUpdate}
        required
        onDownload={(release) => {
          setUpdateFeedback(null);
          void openAppUpdateDownload(release).catch(() => {
            setUpdateFeedback({
              tone: 'destructive',
              message: 'Unable to open the download link.',
            });
          });
        }}
        onExportBackup={() => {
          if (isExportingBackup || isExportingCsv || isPickingBackup || isRestoringBackup) {
            return;
          }
          setIsExportingBackup(true);
          setUpdateFeedback(null);
          void backupRepository
            .exportDocument()
            .then((doc) => backupExportService.exportBackup(doc))
            .then((result) => {
              setUpdateFeedback({ tone: 'positive', message: result.message });
            })
            .catch((cause: unknown) => {
              setUpdateFeedback({
                tone: 'destructive',
                message:
                  cause instanceof Error ? cause.message : 'Unable to export backup.',
              });
            })
            .finally(() => {
              setIsExportingBackup(false);
            });
        }}
        isExportingBackup={isExportingBackup}
        feedback={updateFeedback}
      />
      <ConfirmDialog
        visible={confirmRemoveBudgetOpen}
        title="Remove monthly budget?"
        message="This clears your monthly spending limit and hides the budget progress card on Home."
        confirmLabel={isSavingBudget ? 'Removing…' : 'Remove'}
        busy={isSavingBudget}
        onCancel={() => setConfirmRemoveBudgetOpen(false)}
        onConfirm={() => {
          void handleConfirmRemoveBudget();
        }}
      />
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
  bodyWrap: {
    gap: Spacing.four,
  },
  menuList: {
    gap: Spacing.two,
  },
  menuItemCard: {
    padding: 0,
    gap: 0,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.72 },
});

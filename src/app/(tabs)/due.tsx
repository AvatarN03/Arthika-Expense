import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddEmiForm } from '@/components/emis/add-emi-form';
import { EditEmi } from '@/components/emis/edit-emi';
import {
  EmiOccurrenceCard,
  type EmiOccurrenceRow,
} from '@/components/emis/emi-occurrence-card';
import { EmiScheduleCard } from '@/components/emis/emi-schedule-card';
import { PersonalReminderCard } from '@/components/emis/personal-reminder-card';
import { ReminderFormModal } from '@/components/emis/reminder-form-modal';
import { SettleReminderModal } from '@/components/emis/settle-reminder-modal';
import { ShortfallWarningsCard } from '@/components/emis/shortfall-warnings-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppIcon } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { SectionHeader } from '@/components/ui/section-header';
import { SelectableChip } from '@/components/ui/selectable-chip';
import { SortMenuModal, type SortMenuOption } from '@/components/ui/sort-menu-modal';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { useToast } from '@/components/ui/toast';
import { Radii, Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createEmiScheduleRepository,
  type CreateEmiSchedule,
  type EmiSchedule,
  type EmiStatus,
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
  createReminderRepository,
  type CreatePersonalReminder,
  type PersonalReminder,
} from '@/database/repositories/reminders';
import {
  createTransactionRepository,
  type EmiPayment,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import { calculateBalancesForSources } from '@/domain/balance';
import {
  addDaysToYyyyMmDd,
  calculateEmiCommitments,
  calculateSourceShortfalls,
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  emiOccurrenceKey,
  toPaidOccurrenceKeySet,
} from '@/domain/emi-commitments';
import { generateOccurrences } from '@/domain/emi-occurrences';
import {
  calculateOccurrenceStatus,
  type OccurrenceStatus,
} from '@/domain/emi-status';
import { useFocusAndRevisionReload } from '@/hooks/use-focus-and-revision-reload';
import { useTheme } from '@/hooks/use-theme';
import { localTodayYyyyMmDd } from '@/lib/date';
import {
  cancelEmiOccurrenceReminders,
  cancelEmiScheduleReminders,
  rescheduleEmiSchedule,
} from '@/services/emi-reminders';
import {
  notificationService,
  type NotificationPermissionDetails,
} from '@/services/notifications';
import { cancelPersonalReminderNotification } from '@/services/personal-reminders';
import { syncAllRemindersFromData } from '@/services/reminder-sync';

type DueFilter = 'all' | 'emis' | 'collect' | 'pay';

const DUE_FILTER_OPTIONS: readonly { value: DueFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'emis', label: 'EMIs' },
  { value: 'collect', label: 'Collect' },
  { value: 'pay', label: 'Pay' },
];

const ADD_MENU_OPTIONS: readonly SortMenuOption<'reminder' | 'emi'>[] = [
  { value: 'reminder', label: 'Add reminder (Collect / Pay)' },
  { value: 'emi', label: 'Add EMI (Recurring)' },
];

type EmiSortOrder = 'default' | 'name-asc' | 'amount-desc' | 'start-date';

const EMI_SORT_OPTIONS: readonly SortMenuOption<EmiSortOrder>[] = [
  { value: 'default', label: 'Default order' },
  { value: 'name-asc', label: 'Name (A → Z)' },
  { value: 'amount-desc', label: 'Amount (high → low)' },
  { value: 'start-date', label: 'Start date' },
];

const EMI_SORT_LABELS: Record<EmiSortOrder, string> = {
  default: 'Sort',
  'name-asc': 'A → Z',
  'amount-desc': 'Amount',
  'start-date': 'Date',
};

export default function DueScreen() {
  const theme = useTheme();
  const { showToast } = useToast();
  const { hasPin } = useAppLock();
  const { dataRevision, notifyDataChanged } = useAppPreferences();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const redactReminderAmounts = isPrivacyEnabled || hasPin;
  const client = useDatabase();
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);
  const preferencesRepository = useMemo(
    () => createReminderPreferencesRepository(client),
    [client],
  );
  const reminderRepository = useMemo(
    () => createReminderRepository(client),
    [client],
  );

  const [dueFilter, setDueFilter] = useState<DueFilter>('all');
  const [isAddMenuVisible, setAddMenuVisible] = useState(false);
  const [personalReminders, setPersonalReminders] = useState<PersonalReminder[]>([]);
  const [isReminderFormVisible, setReminderFormVisible] = useState(false);
  const [editingReminder, setEditingReminder] = useState<PersonalReminder | null>(null);
  const [settleTarget, setSettleTarget] = useState<PersonalReminder | null>(null);
  const [isSettlingReminder, setIsSettlingReminder] = useState(false);
  const [deleteReminderTarget, setDeleteReminderTarget] = useState<PersonalReminder | null>(null);
  const [isDeletingReminder, setIsDeletingReminder] = useState(false);
  const [reopenReminderTarget, setReopenReminderTarget] = useState<PersonalReminder | null>(null);
  const [isReopeningReminder, setIsReopeningReminder] = useState(false);
  const [showSettledReminders, setShowSettledReminders] = useState(false);

  const [schedules, setSchedules] = useState<EmiSchedule[]>([]);
  const [sources, setSources] = useState<MoneySource[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(
    DEFAULT_REMINDER_PREFERENCES,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isAddVisible, setAddVisible] = useState(false);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [confirmCompleteTarget, setConfirmCompleteTarget] =
    useState<EmiSchedule | null>(null);
  const [isCompleting, setIsCompleting] = useState(false);
  const [confirmPayTarget, setConfirmPayTarget] =
    useState<EmiOccurrenceRow | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [confirmUnpayTarget, setConfirmUnpayTarget] =
    useState<EmiOccurrenceRow | null>(null);
  const [isUnpaying, setIsUnpaying] = useState(false);
  const [confirmPauseTarget, setConfirmPauseTarget] =
    useState<EmiSchedule | null>(null);
  const [isPausing, setIsPausing] = useState(false);
  const [confirmResumeTarget, setConfirmResumeTarget] =
    useState<EmiSchedule | null>(null);
  const [isResuming, setIsResuming] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [scheduleSort, setScheduleSort] = useState<EmiSortOrder>('default');
  const [isSortMenuVisible, setSortMenuVisible] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionDetails | null>(null);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const hasAutoPromptedPermissionRef = useRef(false);

  const ensureNotificationPermission = useCallback(
    async (options?: {
      autoPromptOnlyOnce?: boolean;
      notifyIfDenied?: boolean;
      syncInput?: {
        schedules: EmiSchedule[];
        sources: MoneySource[];
        ledgerEntries: TransactionLedgerEntry[];
        paidOccurrences: EmiPayment[];
        preferences: ReminderPreferences;
        personalReminders: PersonalReminder[];
      };
    }) => {
      const details = await notificationService
        .getPermissionDetails()
        .catch((): NotificationPermissionDetails => ({
          status: 'unsupported',
          canAskAgain: false,
        }));
      setNotificationPermission(details);

      if (details.status === 'granted' || details.status === 'unsupported') {
        return details;
      }

      const canPrompt = details.status === 'undetermined' || details.canAskAgain;
      if (canPrompt && (!options?.autoPromptOnlyOnce || !hasAutoPromptedPermissionRef.current)) {
        if (options?.autoPromptOnlyOnce) {
          hasAutoPromptedPermissionRef.current = true;
        }
        await notificationService.requestPermissions().catch(() => 'unsupported' as const);
        const updated = await notificationService
          .getPermissionDetails()
          .catch((): NotificationPermissionDetails => ({
            status: 'unsupported',
            canAskAgain: false,
          }));
        setNotificationPermission(updated);
        if (updated.status === 'granted' && options?.syncInput) {
          void syncAllRemindersFromData({
            schedules: options.syncInput.schedules,
            sources: options.syncInput.sources.filter((item) => !item.isArchived),
            ledgerEntries: options.syncInput.ledgerEntries,
            paidOccurrences: options.syncInput.paidOccurrences,
            preferences: options.syncInput.preferences,
            redactAmounts: redactReminderAmounts,
            personalReminders: options.syncInput.personalReminders,
          }).catch(() => {});
        } else if (updated.status === 'denied' && options?.notifyIfDenied) {
          showToast(
            'Notifications are off. Tap "Open settings" on the Due tab to enable alerts.',
            'info',
          );
        }
        return updated;
      }

      if (options?.notifyIfDenied && details.status === 'denied') {
        showToast(
          'Notifications are off. Tap "Open settings" on the Due tab to enable alerts.',
          'info',
        );
      }
      return details;
    },
    [redactReminderAmounts, showToast],
  );

  const loadEmisData = useCallback(
    (isCancelled?: () => boolean) => {
      return Promise.all([
        emiRepository.list(),
        sourceRepository.list({ includeArchived: true }),
        transactionRepository.listAllEmiPayments(),
        transactionRepository.listLedgerEntries(),
        preferencesRepository.get(),
        reminderRepository.list(),
      ])
        .then(([emiList, sourceList, payments, entries, prefs, reminderList]) => {
          if (isCancelled?.()) return;
          setSchedules(emiList);
          setSources(sourceList);
          setEmiPayments(payments);
          setLedgerEntries(entries);
          setReminderPrefs(prefs);
          setPersonalReminders(reminderList);
          setLoadError(null);
          const activeSourceList = sourceList.filter((item) => !item.isArchived);
          const hasAlertsConfigured =
            (prefs.emiRemindersEnabled && emiList.some((item) => item.status === 'active')) ||
            reminderList.some((item) => item.status === 'open' && item.notifyEnabled) ||
            prefs.shortfallAlertsEnabled;

          if (hasAlertsConfigured) {
            void ensureNotificationPermission({
              autoPromptOnlyOnce: true,
              syncInput: {
                schedules: emiList,
                sources: sourceList,
                ledgerEntries: entries,
                paidOccurrences: payments,
                preferences: prefs,
                personalReminders: reminderList,
              },
            });
          } else {
            void notificationService
              .getPermissionDetails()
              .then((details) => {
                if (!isCancelled?.()) setNotificationPermission(details);
              })
              .catch(() => {});
          }

          void syncAllRemindersFromData({
            schedules: emiList,
            sources: activeSourceList,
            ledgerEntries: entries,
            paidOccurrences: payments,
            preferences: prefs,
            redactAmounts: redactReminderAmounts,
            personalReminders: reminderList,
          }).catch(() => {});
        })
        .catch((cause: unknown) => {
          if (isCancelled?.()) return;
          setLoadError(
            cause instanceof Error ? cause.message : 'Unable to load EMI schedules.',
          );
        })
        .finally(() => {
          if (!isCancelled?.()) setIsLoading(false);
        });
    },
    [
      emiRepository,
      sourceRepository,
      transactionRepository,
      preferencesRepository,
      reminderRepository,
      redactReminderAmounts,
      ensureNotificationPermission,
    ],
  );

  useFocusAndRevisionReload(loadEmisData, dataRevision);

  function refresh() {
    setIsLoading(true);
    setLoadError(null);
    return loadEmisData();
  }

  function handlePullRefresh() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setLoadError(null);
    void loadEmisData().finally(() => setIsRefreshing(false));
  }

  const activeSources = useMemo(
    () => sources.filter((s) => !s.isArchived),
    [sources],
  );
  const sourceById = useMemo(
    () => new Map(sources.map((s) => [s.id, s])),
    [sources],
  );
  const sourceNameById = useMemo(
    () =>
      new Map(
        sources.map((s) => [
          s.id,
          s.isArchived ? `${s.name} (Archived)` : s.name,
        ]),
      ),
    [sources],
  );

  const editTarget = useMemo(
    () => schedules.find((s) => s.id === editTargetId) ?? null,
    [schedules, editTargetId],
  );

  const paidKeys = useMemo(
    () => toPaidOccurrenceKeySet(emiPayments),
    [emiPayments],
  );

  const { activeRows, pastRows, commitmentTotals, totalUnpaidCount, shortfalls } =
    useMemo(() => {
      const today = localTodayYyyyMmDd();
      const horizon = addDaysToYyyyMmDd(today, DEFAULT_COMMITMENT_HORIZON_DAYS);
      const active: EmiOccurrenceRow[] = [];
      const past: EmiOccurrenceRow[] = [];

      for (const schedule of schedules) {
        const occurrences = generateOccurrences(
          {
            startDate: schedule.startDate,
            frequency: schedule.frequency,
            totalOccurrences: schedule.totalOccurrences,
          },
          horizon,
        );
        for (const occ of occurrences) {
          const status = calculateOccurrenceStatus({
            dueDate: occ.dueDate,
            isPaid: paidKeys.has(emiOccurrenceKey(schedule.id, occ.occurrenceNumber)),
            isSkipped: false,
            today,
          });
          const row: EmiOccurrenceRow = { schedule, occurrence: occ, status };
          if (status === 'paid' || status === 'skipped') {
            past.push(row);
          } else if (schedule.status === 'active') {
            active.push(row);
          }
        }
      }

      const statusOrder: Record<OccurrenceStatus, number> = {
        overdue: 0,
        'due-today': 1,
        upcoming: 2,
        paid: 3,
        skipped: 4,
      };
      active.sort((a, b) => {
        const diff = statusOrder[a.status] - statusOrder[b.status];
        return diff !== 0 ? diff : a.occurrence.dueDate.localeCompare(b.occurrence.dueDate);
      });

      const commitments = calculateEmiCommitments({
        schedules,
        paidOccurrences: paidKeys,
        endDate: horizon,
      });

      const balances = calculateBalancesForSources(activeSources, ledgerEntries);

      return {
        activeRows: active,
        pastRows: past,
        commitmentTotals: commitments.totals,
        totalUnpaidCount: commitments.totals.reduce(
          (sum, item) => sum + item.unpaidOccurrenceCount,
          0,
        ),
        shortfalls: calculateSourceShortfalls(balances.sources, commitments),
      };
    }, [schedules, paidKeys, activeSources, ledgerEntries]);

  const visibleSchedules = useMemo(() => {
    const base = schedules.filter((s) => showCompleted || s.status !== 'completed');
    if (scheduleSort === 'default') return base;
    const copy = [...base];
    copy.sort((a, b) => {
      if (scheduleSort === 'name-asc') return a.name.localeCompare(b.name);
      if (scheduleSort === 'amount-desc') return b.amountMinor - a.amountMinor;
      return a.startDate.localeCompare(b.startDate);
    });
    return copy;
  }, [schedules, showCompleted, scheduleSort]);

  const completedCount = useMemo(
    () => schedules.filter((s) => s.status === 'completed').length,
    [schedules],
  );

  async function handleSetStatus(id: string, status: EmiStatus) {
    setActionError(null);
    try {
      const updated = await emiRepository.setStatus(id, status);
      if (status === 'paused' || status === 'completed') {
        void cancelEmiScheduleReminders(id).catch(() => {});
      } else if (updated) {
        void rescheduleEmiSchedule({
          schedule: updated,
          sourceName: sourceNameById.get(updated.sourceId),
          paidOccurrences: paidKeys,
          enabled: reminderPrefs.emiRemindersEnabled,
          leadDays: reminderPrefs.emiLeadDays,
          reminderHour: reminderPrefs.reminderHour,
          redactAmounts: redactReminderAmounts,
        }).catch(() => {});
      }
      notifyDataChanged();
      refresh();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : 'Unable to update this EMI.',
      );
    }
  }

  async function handleConfirmPause() {
    if (!confirmPauseTarget || isPausing) return;
    setIsPausing(true);
    try {
      await handleSetStatus(confirmPauseTarget.id, 'paused');
      showToast(`"${confirmPauseTarget.name}" paused.`, 'info');
      setConfirmPauseTarget(null);
    } finally {
      setIsPausing(false);
    }
  }

  async function handleConfirmResume() {
    if (!confirmResumeTarget || isResuming) return;
    const target = confirmResumeTarget;
    const wasCompleted = target.status === 'completed';
    setIsResuming(true);
    try {
      await handleSetStatus(target.id, 'active');
      showToast(
        wasCompleted ? `"${target.name}" reopened.` : `"${target.name}" resumed.`,
        'positive',
      );
      setConfirmResumeTarget(null);
    } finally {
      setIsResuming(false);
    }
  }

  async function handleConfirmComplete() {
    if (!confirmCompleteTarget || isCompleting) return;
    setIsCompleting(true);
    try {
      await handleSetStatus(confirmCompleteTarget.id, 'completed');
      setConfirmCompleteTarget(null);
    } finally {
      setIsCompleting(false);
    }
  }

  async function handleCreate(input: CreateEmiSchedule) {
    const created = await emiRepository.create(input);
    if (reminderPrefs.emiRemindersEnabled) {
      await ensureNotificationPermission({ notifyIfDenied: true });
    }
    void rescheduleEmiSchedule({
      schedule: created,
      sourceName: sourceNameById.get(created.sourceId),
      enabled: reminderPrefs.emiRemindersEnabled,
      leadDays: reminderPrefs.emiLeadDays,
      reminderHour: reminderPrefs.reminderHour,
      redactAmounts: redactReminderAmounts,
    }).catch(() => {});
    notifyDataChanged();
    refresh();
  }

  async function handleConfirmPay(): Promise<void> {
    if (!confirmPayTarget || isPaying) return;
    const row = confirmPayTarget;
    setIsPaying(true);
    setActionError(null);
    try {
      await transactionRepository.createEmiPayment({
        scheduleId: row.schedule.id,
        occurrenceNumber: row.occurrence.occurrenceNumber,
        amountMinor: row.schedule.amountMinor,
        occurredAt: new Date().toISOString(),
        description: `EMI: ${row.schedule.name}`,
      });
      void cancelEmiOccurrenceReminders(
        row.schedule.id,
        row.occurrence.occurrenceNumber,
      ).catch(() => {});
      setConfirmPayTarget(null);
      showToast('EMI marked as paid.', 'positive');
      notifyDataChanged();
      await refresh();
    } catch (cause) {
      setConfirmPayTarget(null);
      setActionError(
        cause instanceof Error
          ? cause.message
          : 'Unable to mark this EMI instalment as paid.',
      );
    } finally {
      setIsPaying(false);
    }
  }

  async function handleConfirmUnpay(): Promise<void> {
    if (!confirmUnpayTarget || isUnpaying) return;
    const row = confirmUnpayTarget;
    setIsUnpaying(true);
    setActionError(null);
    try {
      await transactionRepository.undoEmiPayment({
        scheduleId: row.schedule.id,
        occurrenceNumber: row.occurrence.occurrenceNumber,
      });
      setConfirmUnpayTarget(null);
      showToast('Payment reversed — marked unpaid.', 'info');
      notifyDataChanged();
      await refresh();
    } catch (cause) {
      setConfirmUnpayTarget(null);
      setActionError(
        cause instanceof Error
          ? cause.message
          : 'Unable to mark this EMI instalment as unpaid.',
      );
    } finally {
      setIsUnpaying(false);
    }
  }

  async function handleSaveReminder(input: CreatePersonalReminder, editingId?: string) {
    if (editingId) {
      await reminderRepository.update(editingId, input);
      showToast('Reminder updated.', 'positive');
    } else {
      await reminderRepository.create(input);
      showToast('Reminder added.', 'positive');
    }
    if (input.notifyEnabled) {
      await ensureNotificationPermission({ notifyIfDenied: true });
    }
    notifyDataChanged();
    await refresh();
  }

  async function handleConfirmSettleReminder(
    reminder: PersonalReminder,
    recordSourceId: string | null,
  ) {
    if (isSettlingReminder) return;
    setIsSettlingReminder(true);
    setActionError(null);
    try {
      await reminderRepository.markSettled(reminder.id, { recordSourceId });
      void cancelPersonalReminderNotification(reminder.id).catch(() => {});
      setSettleTarget(null);
      showToast(
        recordSourceId
          ? reminder.direction === 'collect'
            ? 'Marked received & logged as income.'
            : 'Marked paid & logged as expense.'
          : reminder.direction === 'collect'
            ? 'Reminder marked received.'
            : 'Reminder marked paid.',
        'positive',
      );
      notifyDataChanged();
      await refresh();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : 'Unable to settle this reminder.',
      );
    } finally {
      setIsSettlingReminder(false);
    }
  }

  async function handleConfirmReopenReminder() {
    if (!reopenReminderTarget || isReopeningReminder) return;
    const hadTransaction = reopenReminderTarget.settledTransactionId !== null;
    setIsReopeningReminder(true);
    setActionError(null);
    try {
      await reminderRepository.reopen(reopenReminderTarget.id, {
        reverseLinkedTransaction: hadTransaction,
      });
      setReopenReminderTarget(null);
      showToast(
        hadTransaction
          ? 'Reminder reopened and transaction reversed.'
          : 'Reminder reopened.',
        'info',
      );
      notifyDataChanged();
      await refresh();
    } catch (cause) {
      setReopenReminderTarget(null);
      setActionError(
        cause instanceof Error ? cause.message : 'Unable to reopen this reminder.',
      );
    } finally {
      setIsReopeningReminder(false);
    }
  }

  async function handleConfirmDeleteReminder() {
    if (!deleteReminderTarget || isDeletingReminder) return;
    const id = deleteReminderTarget.id;
    setIsDeletingReminder(true);
    setActionError(null);
    try {
      await reminderRepository.remove(id);
      void cancelPersonalReminderNotification(id).catch(() => {});
      setDeleteReminderTarget(null);
      showToast('Reminder deleted.', 'info');
      notifyDataChanged();
      await refresh();
    } catch (cause) {
      setDeleteReminderTarget(null);
      setActionError(
        cause instanceof Error ? cause.message : 'Unable to delete this reminder.',
      );
    } finally {
      setIsDeletingReminder(false);
    }
  }

  const filteredReminders = useMemo(() => {
    if (dueFilter === 'emis') return [];
    if (dueFilter === 'collect' || dueFilter === 'pay') {
      return personalReminders.filter((item) => item.direction === dueFilter);
    }
    return personalReminders;
  }, [personalReminders, dueFilter]);

  const openReminders = useMemo(
    () => filteredReminders.filter((item) => item.status === 'open'),
    [filteredReminders],
  );
  const settledReminders = useMemo(
    () => filteredReminders.filter((item) => item.status === 'settled'),
    [filteredReminders],
  );

  const openReminderCount = useMemo(
    () => personalReminders.filter((item) => item.status === 'open').length,
    [personalReminders],
  );
  const showPersonalSection = dueFilter !== 'emis';
  const showEmiSection = dueFilter === 'all' || dueFilter === 'emis';

  const summaryParts: string[] = [];
  if (openReminderCount > 0) {
    summaryParts.push(`${openReminderCount} ${openReminderCount === 1 ? 'reminder' : 'reminders'}`);
  }
  if (totalUnpaidCount > 0 && commitmentTotals.length > 0) {
    summaryParts.push(
      `${totalUnpaidCount} ${totalUnpaidCount === 1 ? 'EMI' : 'EMIs'} due · ${commitmentTotals
        .map((item) => formatAmount(item.committedMinor, item.currencyCode))
        .join(' · ')}`,
    );
  }
  const commitmentSummaryText =
    summaryParts.length > 0
      ? summaryParts.join(' · ')
      : 'EMIs and personal reminders';

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['left', 'right']} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handlePullRefresh}
              tintColor={theme.primary}
              colors={[theme.primary]}
              progressBackgroundColor={theme.surface}
            />
          }>
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <ThemedText type="title">Due</ThemedText>
              <ThemedText
                type="label"
                themeColor="textSecondary"
                numberOfLines={1}
                accessibilityLabel={
                  isPrivacyEnabled && totalUnpaidCount > 0
                    ? `${totalUnpaidCount} unpaid EMIs, amount hidden`
                    : undefined
                }>
                {commitmentSummaryText}
              </ThemedText>
            </View>

            <Pressable
              onPress={() => setAddMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Add reminder or EMI"
              hitSlop={4}
              style={({ pressed }) => [
                styles.addButton,
                { backgroundColor: theme.primary },
                pressed && styles.pressed,
              ]}>
              <AppIcon name="add" size={16} colorKey="primaryForeground" />
              <ThemedText type="label" themeColor="primaryForeground">
                Add
              </ThemedText>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}>
            {DUE_FILTER_OPTIONS.map((opt) => (
              <SelectableChip
                key={opt.value}
                label={opt.label}
                selected={dueFilter === opt.value}
                accessibilityRole="radio"
                onPress={() => setDueFilter(opt.value)}
              />
            ))}
          </ScrollView>

          {notificationPermission !== null &&
            notificationPermission.status !== 'granted' &&
            notificationPermission.status !== 'unsupported' &&
            ((reminderPrefs.emiRemindersEnabled &&
              schedules.some((item) => item.status === 'active')) ||
              personalReminders.some(
                (item) => item.status === 'open' && item.notifyEnabled,
              ) ||
              reminderPrefs.shortfallAlertsEnabled) && (
              <Card
                style={[
                  styles.permissionBanner,
                  {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.warning,
                  },
                ]}>
                <View style={styles.permissionBannerRow}>
                  <AppIcon name="bell" size={18} colorKey="warning" />
                  <View style={styles.permissionBannerText}>
                    <ThemedText type="smallBold">Notifications are off</ThemedText>
                    <ThemedText type="label" themeColor="textSecondary">
                      Enable notifications to get alerts for your due EMIs and reminders.
                    </ThemedText>
                  </View>
                </View>
                <Button
                  label={
                    notificationPermission.status === 'undetermined' ||
                    notificationPermission.canAskAgain
                      ? isRequestingPermission
                        ? 'Requesting…'
                        : 'Turn on notifications'
                      : 'Open settings'
                  }
                  variant="secondary"
                  disabled={isRequestingPermission}
                  onPress={() => {
                    if (
                      notificationPermission.status === 'undetermined' ||
                      notificationPermission.canAskAgain
                    ) {
                      setIsRequestingPermission(true);
                      void ensureNotificationPermission({
                        notifyIfDenied: true,
                        syncInput: {
                          schedules,
                          sources,
                          ledgerEntries,
                          paidOccurrences: emiPayments,
                          preferences: reminderPrefs,
                          personalReminders,
                        },
                      })
                        .then((updated) => {
                          if (updated.status === 'granted') {
                            showToast('Notifications enabled.', 'positive');
                          }
                        })
                        .finally(() => setIsRequestingPermission(false));
                    } else {
                      void Linking.openSettings().catch(() => {
                        showToast('Unable to open device settings.', 'destructive');
                      });
                    }
                  }}
                />
              </Card>
            )}

          {showEmiSection && (
            <ShortfallWarningsCard
              shortfalls={shortfalls}
              sourceNameById={sourceNameById}
              horizonDays={DEFAULT_COMMITMENT_HORIZON_DAYS}
            />
          )}

          {actionError && (
            <ThemedText themeColor="destructive" accessibilityRole="alert">
              {actionError}
            </ThemedText>
          )}

          {isLoading && schedules.length === 0 && personalReminders.length === 0 ? (
            <LoadingCard message="Loading due items…" />
          ) : loadError ? (
            <ErrorCard message={loadError} onAction={refresh} />
          ) : (
            <>
              {showPersonalSection && (
                <View style={styles.section}>
                  <SectionHeader
                    title={
                      dueFilter === 'collect'
                        ? 'To collect'
                        : dueFilter === 'pay'
                          ? 'To pay'
                          : 'Reminders'
                    }
                    accessory={
                      <ThemedText type="label" themeColor="textSecondary">
                        {`${openReminders.length} open`}
                      </ThemedText>
                    }
                  />
                  {openReminders.length === 0 ? (
                    dueFilter !== 'all' || schedules.length === 0 ? (
                      <Card style={styles.emptyCard}>
                        <EmptyState
                          title={
                            dueFilter === 'collect'
                              ? 'Nothing to collect'
                              : dueFilter === 'pay'
                                ? 'Nothing to pay'
                                : 'No reminders yet'
                          }
                          description="Track money to collect from friends, trip splits, or one-time payments."
                        />
                        <Button
                          label="Add reminder"
                          onPress={() => {
                            setEditingReminder(null);
                            setReminderFormVisible(true);
                          }}
                        />
                      </Card>
                    ) : (
                      <Card style={styles.caughtUpCard}>
                        <ThemedText type="small" themeColor="textSecondary">
                          No open personal reminders. Tap + Add to track money to collect or pay.
                        </ThemedText>
                      </Card>
                    )
                  ) : (
                    <Card style={styles.groupCard}>
                      {openReminders.map((reminder, index) => (
                        <PersonalReminderCard
                          key={reminder.id}
                          reminder={reminder}
                          separated={index > 0}
                          onSettle={setSettleTarget}
                          onReopen={setReopenReminderTarget}
                          onEdit={(item) => {
                            setEditingReminder(item);
                            setReminderFormVisible(true);
                          }}
                          onDelete={setDeleteReminderTarget}
                        />
                      ))}
                    </Card>
                  )}

                  {settledReminders.length > 0 && (
                    <View style={styles.section}>
                      <Pressable
                        onPress={() => setShowSettledReminders((v) => !v)}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: showSettledReminders }}
                        style={({ pressed }) => [
                          styles.pastToggleRow,
                          pressed && styles.pressed,
                        ]}>
                        <ThemedText type="label" themeColor="textSecondary">
                          {`Settled reminders (${settledReminders.length})`}
                        </ThemedText>
                        <AppIcon
                          name={showSettledReminders ? 'chevron-up' : 'chevron-down'}
                          size={15}
                          colorKey="textSecondary"
                        />
                      </Pressable>
                      {showSettledReminders && (
                        <Card style={styles.groupCard}>
                          {settledReminders.map((reminder, index) => (
                            <PersonalReminderCard
                              key={reminder.id}
                              reminder={reminder}
                              separated={index > 0}
                              onSettle={setSettleTarget}
                              onReopen={setReopenReminderTarget}
                              onEdit={(item) => {
                                setEditingReminder(item);
                                setReminderFormVisible(true);
                              }}
                              onDelete={setDeleteReminderTarget}
                            />
                          ))}
                        </Card>
                      )}
                    </View>
                  )}
                </View>
              )}

              {showEmiSection && (
                schedules.length === 0 ? (
                  dueFilter === 'emis' ? (
                    <Card style={styles.emptyCard}>
                      <EmptyState
                        title="No EMI schedules yet"
                        description="Add a recurring loan or instalment to track upcoming due dates and reminders."
                      />
                      <Button label="Add EMI" onPress={() => setAddVisible(true)} />
                    </Card>
                  ) : null
                ) : (
                  <>
                    <View style={styles.section}>
                      <SectionHeader
                        title="Upcoming EMIs"
                  accessory={
                    <ThemedText type="label" themeColor="textSecondary">
                      {isLoading
                        ? 'Refreshing…'
                        : `${activeRows.length} due (${DEFAULT_COMMITMENT_HORIZON_DAYS}d)`}
                    </ThemedText>
                  }
                />
                {activeRows.length === 0 ? (
                  <Card style={styles.caughtUpCard}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {`No unpaid EMIs due in the next ${DEFAULT_COMMITMENT_HORIZON_DAYS} days.`}
                    </ThemedText>
                  </Card>
                ) : (
                  <Card style={styles.groupCard}>
                    {activeRows.map((row, index) => (
                      <EmiOccurrenceCard
                        key={`${row.schedule.id}-${row.occurrence.occurrenceNumber}`}
                        row={row}
                        sourceName={
                          sourceNameById.get(row.schedule.sourceId) ??
                          row.schedule.sourceId
                        }
                        separated={index > 0}
                        onMarkPaid={setConfirmPayTarget}
                      />
                    ))}
                  </Card>
                )}
              </View>

              <View style={styles.section}>
                <SectionHeader
                  title="Schedules"
                  accessory={
                    <View style={styles.sectionAccessory}>
                      {visibleSchedules.length > 1 && (
                        <Pressable
                          onPress={() => setSortMenuVisible(true)}
                          accessibilityRole="button"
                          accessibilityLabel={`Sort EMI schedules, currently ${EMI_SORT_LABELS[scheduleSort]}`}
                          hitSlop={6}
                          style={({ pressed }) => [
                            styles.sortTrigger,
                            pressed && styles.pressed,
                          ]}>
                          <AppIcon
                            name="filter"
                            size={12}
                            colorKey={scheduleSort !== 'default' ? 'primary' : 'textSecondary'}
                          />
                          <ThemedText
                            type="label"
                            themeColor={scheduleSort !== 'default' ? 'primary' : 'textSecondary'}>
                            {EMI_SORT_LABELS[scheduleSort]}
                          </ThemedText>
                        </Pressable>
                      )}
                      {completedCount > 0 ? (
                        <Pressable
                          onPress={() => setShowCompleted((v) => !v)}
                          accessibilityRole="button"
                          hitSlop={6}
                          style={({ pressed }) => [
                            styles.inlineAction,
                            pressed && styles.pressed,
                          ]}>
                          <ThemedText type="label" themeColor="primary">
                            {showCompleted
                              ? 'Hide completed'
                              : `Show completed (${completedCount})`}
                          </ThemedText>
                        </Pressable>
                      ) : visibleSchedules.length <= 1 ? (
                        <ThemedText type="label" themeColor="textSecondary">
                          {visibleSchedules.length}
                        </ThemedText>
                      ) : null}
                    </View>
                  }
                />
                {visibleSchedules.length === 0 ? (
                  <Card style={styles.caughtUpCard}>
                    <ThemedText type="small" themeColor="textSecondary">
                      All EMI schedules are completed.
                    </ThemedText>
                  </Card>
                ) : (
                  <Card style={styles.groupCard}>
                    {visibleSchedules.map((schedule, index) => (
                      <EmiScheduleCard
                        key={schedule.id}
                        schedule={schedule}
                        sourceName={
                          sourceNameById.get(schedule.sourceId) ?? schedule.sourceId
                        }
                        separated={index > 0}
                        onEdit={() => setEditTargetId(schedule.id)}
                        onPause={() => setConfirmPauseTarget(schedule)}
                        onResume={() => setConfirmResumeTarget(schedule)}
                        onRequestComplete={() => setConfirmCompleteTarget(schedule)}
                      />
                    ))}
                  </Card>
                )}
              </View>

              {pastRows.length > 0 && (
                <View style={styles.section}>
                  <Pressable
                    onPress={() => setShowPast((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: showPast }}
                    style={({ pressed }) => [
                      styles.pastToggleRow,
                      pressed && styles.pressed,
                    ]}>
                    <ThemedText type="label" themeColor="textSecondary">
                      {`Recent payments (${pastRows.length})`}
                    </ThemedText>
                    <AppIcon
                      name={showPast ? 'chevron-up' : 'chevron-down'}
                      size={15}
                      colorKey="textSecondary"
                    />
                  </Pressable>
                  {showPast && (
                    <Card style={styles.groupCard}>
                      {pastRows.map((row, index) => (
                        <EmiOccurrenceCard
                          key={`${row.schedule.id}-${row.occurrence.occurrenceNumber}`}
                          row={row}
                          sourceName={
                            sourceNameById.get(row.schedule.sourceId) ??
                            row.schedule.sourceId
                          }
                          separated={index > 0}
                          onMarkPaid={setConfirmPayTarget}
                          onMarkUnpaid={setConfirmUnpayTarget}
                        />
                      ))}
                    </Card>
                  )}
                </View>
              )}
                  </>
                )
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <ConfirmDialog
        visible={confirmPayTarget !== null}
        title={
          confirmPayTarget &&
          sourceById.get(confirmPayTarget.schedule.sourceId)?.isArchived
            ? 'Source is archived'
            : 'Mark EMI as paid?'
        }
        message={
          confirmPayTarget
            ? sourceById.get(confirmPayTarget.schedule.sourceId)?.isArchived
              ? `"${sourceById.get(confirmPayTarget.schedule.sourceId)?.name ?? 'This source'}" is archived. Reassign "${confirmPayTarget.schedule.name}" to an active source in Edit EMI before marking it paid.`
              : `Record ${formatAmount(confirmPayTarget.schedule.amountMinor, confirmPayTarget.schedule.currencyCode)} from ${sourceNameById.get(confirmPayTarget.schedule.sourceId) ?? 'your source'} for "${confirmPayTarget.schedule.name}"?`
            : ''
        }
        confirmLabel={
          confirmPayTarget &&
          sourceById.get(confirmPayTarget.schedule.sourceId)?.isArchived
            ? 'Edit EMI'
            : isPaying
              ? 'Marking…'
              : 'Mark paid'
        }
        confirmVariant="primary"
        busy={isPaying}
        onCancel={() => setConfirmPayTarget(null)}
        onConfirm={() => {
          if (
            confirmPayTarget &&
            sourceById.get(confirmPayTarget.schedule.sourceId)?.isArchived
          ) {
            const scheduleId = confirmPayTarget.schedule.id;
            setConfirmPayTarget(null);
            setEditTargetId(scheduleId);
            return;
          }
          void handleConfirmPay();
        }}
      />

      <ConfirmDialog
        visible={confirmUnpayTarget !== null}
        title="Mark EMI as unpaid?"
        message={
          confirmUnpayTarget
            ? `Reverse the ${formatAmount(confirmUnpayTarget.schedule.amountMinor, confirmUnpayTarget.schedule.currencyCode)} payment for "${confirmUnpayTarget.schedule.name}" and move it back to Upcoming?`
            : ''
        }
        confirmLabel={isUnpaying ? 'Reversing…' : 'Mark unpaid'}
        busy={isUnpaying}
        onCancel={() => setConfirmUnpayTarget(null)}
        onConfirm={() => {
          void handleConfirmUnpay();
        }}
      />

      <ConfirmDialog
        visible={confirmPauseTarget !== null}
        title="Pause EMI?"
        message={
          confirmPauseTarget
            ? `Pause "${confirmPauseTarget.name}"?\n\nThis pauses its reminder notifications and excludes it from upcoming EMI commitments and shortfall warnings until you resume it.`
            : ''
        }
        confirmLabel={isPausing ? 'Pausing…' : 'Pause'}
        confirmVariant="primary"
        busy={isPausing}
        onCancel={() => setConfirmPauseTarget(null)}
        onConfirm={() => {
          void handleConfirmPause();
        }}
      />

      <ConfirmDialog
        visible={confirmResumeTarget !== null}
        title={
          confirmResumeTarget?.status === 'completed'
            ? 'Reopen EMI?'
            : 'Resume EMI?'
        }
        message={
          confirmResumeTarget
            ? confirmResumeTarget.status === 'completed'
              ? `Reopen "${confirmResumeTarget.name}"?\n\nThis reactivates the schedule, resumes reminder notifications, and includes its unpaid instalments in Upcoming and shortfall warnings.`
              : `Resume "${confirmResumeTarget.name}"?\n\nThis resumes its reminder notifications and includes it in upcoming EMI commitments and shortfall warnings.`
            : ''
        }
        confirmLabel={
          confirmResumeTarget?.status === 'completed'
            ? isResuming
              ? 'Reopening…'
              : 'Reopen'
            : isResuming
              ? 'Resuming…'
              : 'Resume'
        }
        confirmVariant="primary"
        busy={isResuming}
        onCancel={() => setConfirmResumeTarget(null)}
        onConfirm={() => {
          void handleConfirmResume();
        }}
      />

      <ConfirmDialog
        visible={confirmCompleteTarget !== null}
        title="Mark EMI as completed?"
        message={
          confirmCompleteTarget
            ? `Mark "${confirmCompleteTarget.name}" as completed? Remaining reminders will be canceled, and past payments stay in Recent payments. You can reopen it anytime.`
            : ''
        }
        confirmLabel={isCompleting ? 'Completing…' : 'Mark completed'}
        confirmVariant="primary"
        busy={isCompleting}
        onCancel={() => setConfirmCompleteTarget(null)}
        onConfirm={() => {
          void handleConfirmComplete();
        }}
      />

      <SortMenuModal
        visible={isAddMenuVisible}
        title="Add to Due"
        options={ADD_MENU_OPTIONS}
        onSelect={(choice) => {
          if (choice === 'reminder') {
            setEditingReminder(null);
            setReminderFormVisible(true);
          } else {
            setAddVisible(true);
          }
        }}
        onClose={() => setAddMenuVisible(false)}
      />

      {isReminderFormVisible && (
        <ReminderFormModal
          key={editingReminder?.id ?? 'new'}
          visible={isReminderFormVisible}
          editing={editingReminder}
          onClose={() => {
            setReminderFormVisible(false);
            setEditingReminder(null);
          }}
          onSave={handleSaveReminder}
        />
      )}

      <SettleReminderModal
        key={settleTarget?.id ?? 'none'}
        reminder={settleTarget}
        sources={activeSources}
        isBusy={isSettlingReminder}
        onClose={() => setSettleTarget(null)}
        onConfirm={handleConfirmSettleReminder}
      />

      <ConfirmDialog
        visible={reopenReminderTarget !== null}
        title="Reopen reminder?"
        message={
          reopenReminderTarget
            ? reopenReminderTarget.settledTransactionId
              ? `Move "${reopenReminderTarget.title}" back to open reminders?\n\nThe transaction logged when you settled it will be voided and reversed in Activity so your balance stays accurate.`
              : `Move "${reopenReminderTarget.title}" back to open reminders?`
            : ''
        }
        confirmLabel={
          reopenReminderTarget?.settledTransactionId
            ? isReopeningReminder
              ? 'Reopening…'
              : 'Reopen & reverse'
            : isReopeningReminder
              ? 'Reopening…'
              : 'Reopen'
        }
        confirmVariant="primary"
        busy={isReopeningReminder}
        onCancel={() => setReopenReminderTarget(null)}
        onConfirm={() => {
          void handleConfirmReopenReminder();
        }}
      />

      <ConfirmDialog
        visible={deleteReminderTarget !== null}
        title="Delete reminder?"
        message={
          deleteReminderTarget
            ? `Remove "${deleteReminderTarget.title}"? Any transaction already logged in Activity will remain intact.`
            : ''
        }
        confirmLabel={isDeletingReminder ? 'Deleting…' : 'Delete'}
        busy={isDeletingReminder}
        onCancel={() => setDeleteReminderTarget(null)}
        onConfirm={() => {
          void handleConfirmDeleteReminder();
        }}
      />

      <SortMenuModal
        visible={isSortMenuVisible}
        title="Sort EMI schedules"
        options={EMI_SORT_OPTIONS}
        selectedValue={scheduleSort}
        onSelect={setScheduleSort}
        onClose={() => setSortMenuVisible(false)}
      />

      {isAddVisible && (
        <AddEmiForm
          sources={activeSources}
          onClose={() => setAddVisible(false)}
          onSave={handleCreate}
        />
      )}

      {editTarget && (
        <EditEmi
          schedule={editTarget}
          sources={activeSources}
          onClose={() => setEditTargetId(null)}
          onSaved={(updated) => {
            setEditTargetId(null);
            if (updated) {
              void rescheduleEmiSchedule({
                schedule: updated,
                sourceName: sourceNameById.get(updated.sourceId),
                paidOccurrences: paidKeys,
                enabled: reminderPrefs.emiRemindersEnabled,
                leadDays: reminderPrefs.emiLeadDays,
                reminderHour: reminderPrefs.reminderHour,
                redactAmounts: redactReminderAmounts,
              }).catch(() => {});
            }
            notifyDataChanged();
            refresh();
          }}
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
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.six,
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
  addButton: {
    minHeight: 36,
    paddingHorizontal: Spacing.two + 4,
    paddingVertical: 6,
    borderRadius: Radii.small,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    flexShrink: 0,
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingBottom: Spacing.one,
  },
  section: { gap: Spacing.two },
  groupCard: {
    padding: 0,
    gap: 0,
  },
  emptyCard: {
    gap: Spacing.three,
  },
  caughtUpCard: {
    paddingVertical: Spacing.three,
  },
  permissionBanner: {
    gap: Spacing.two + 2,
    borderWidth: 1,
  },
  permissionBannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two + 2,
  },
  permissionBannerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  inlineAction: {
    minHeight: 28,
    justifyContent: 'center',
  },
  sectionAccessory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
  },
  sortTrigger: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pastToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.one,
  },
  pressed: { opacity: 0.72 },
});

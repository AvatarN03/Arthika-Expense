import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useMemo, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AddExpenseForm } from '@/components/expenses/add-expense-form';
import { ExpenseDetailModal } from '@/components/expenses/expense-detail-modal';
import { ShortfallWarningsCard } from '@/components/emis/shortfall-warnings-card';
import { NotificationCentreModal } from '@/components/notifications/notification-centre-modal';
import { UpdateBalancePickerModal } from '@/components/sources/update-balance-picker-modal';
import { TransferForm } from '@/components/transfers/transfer-form';
import { AmountDisplay } from '@/components/ui/amount-display';
import { IconBadge, type AppIconName } from '@/components/ui/app-icon';
import { BreakdownBarChart } from '@/components/ui/breakdown-bar-chart';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createEmiScheduleRepository, type EmiSchedule } from '@/database/repositories/emi-schedules';
import { createMoneySourceRepository, type MoneySource } from '@/database/repositories/money-sources';
import {
  createReminderPreferencesRepository,
  DEFAULT_REMINDER_PREFERENCES,
  type ReminderPreferences,
} from '@/database/repositories/reminder-preferences';
import {
  createTransactionRepository,
  type EmiPayment,
  type Transaction,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import { calculateTrackedBalances } from '@/domain/balance';
import {
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  addDaysToYyyyMmDd,
  calculateAvailableAfterCommitments,
  calculateEmiCommitments,
  calculateSourceShortfalls,
  emiOccurrenceKey,
} from '@/domain/emi-commitments';
import { buildBreakdownSegments } from '@/domain/chart-data';
import { buildNotificationCentreItems } from '@/domain/notification-centre';
import {
  calculateMonthlySpendingTotals,
  listUpcomingEmiPreview,
  localMonthBounds,
} from '@/domain/spending-summary';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import { formatMinor } from '@/lib/money';
import { notificationService } from '@/services/notifications';
import type { NotificationPermissionState } from '@/services/notifications-core';
import { syncAllRemindersFromData } from '@/services/reminder-sync';

function formatActivityDate(occurredAt: string): string {
  const date = new Date(occurredAt);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function formatHorizonDate(yyyyMmDd: string): string {
  const [year, month, day] = yyyyMmDd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export default function HomeScreen() {
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const preferencesRepository = useMemo(() => createReminderPreferencesRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [monthExpenses, setMonthExpenses] = useState<Transaction[]>([]);
  const [activeSchedules, setActiveSchedules] = useState<EmiSchedule[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(DEFAULT_REMINDER_PREFERENCES);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermissionState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAddExpenseVisible, setAddExpenseVisible] = useState(false);
  const [isTransferVisible, setTransferVisible] = useState(false);
  const [isUpdatePickerVisible, setUpdatePickerVisible] = useState(false);
  const [isNotificationsVisible, setNotificationsVisible] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const { resolvedColorScheme: scheme, defaultCurrency: preferredCurrency } = useAppPreferences();
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { hasPin } = useAppLock();
  const { isPrivacyEnabled, togglePrivacy, formatAmount, formatSignedAmount } = usePrivacy();
  const redactReminderAmounts = isPrivacyEnabled || hasPin;
  const { width, fontScale } = useWindowDimensions();
  const stackSummaries = width < 360 || fontScale > 1.2;

  const loadHomeData = useCallback((isCancelled?: () => boolean) => {
    const monthBounds = localMonthBounds();
    return Promise.all([
      sourceRepository.list(),
      transactionRepository.listLedgerEntries(),
      transactionRepository.list({ limit: 5 }),
      transactionRepository.listByDateRange({
        fromIso: monthBounds.startUtcIso,
        toIso: monthBounds.endUtcIso,
        type: 'expense',
        includeVoided: false,
      }),
      emiRepository.list({ status: 'active' }),
      transactionRepository.listAllEmiPayments(),
      preferencesRepository.get(),
      notificationService.getPermissionStatus().catch(() => 'unsupported' as const),
    ]).then(([sourceList, entries, activity, monthList, schedules, payments, prefs, permission]) => {
      if (isCancelled?.()) return;
      setSources(sourceList);
      setLedgerEntries(entries);
      setRecent(activity);
      setMonthExpenses(monthList);
      setActiveSchedules(schedules);
      setEmiPayments(payments);
      setReminderPrefs(prefs);
      setNotificationStatus(permission);
      setLoadError(null);
      void syncAllRemindersFromData({
        schedules,
        sources: sourceList,
        ledgerEntries: entries,
        paidOccurrences: payments,
        preferences: prefs,
        redactAmounts: redactReminderAmounts,
      }).catch(() => {});
    }).catch((cause: unknown) => {
      if (isCancelled?.()) return;
      setLoadError(cause instanceof Error ? cause.message : 'Unable to load your money.');
    }).finally(() => {
      if (!isCancelled?.()) setIsLoading(false);
    });
  }, [sourceRepository, transactionRepository, emiRepository, preferencesRepository, redactReminderAmounts]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadHomeData(() => !active);
      return () => { active = false; };
    }, [loadHomeData]),
  );

  function refresh() {
    setIsLoading(true);
    setLoadError(null);
    void loadHomeData();
  }

  const activeBalances = useMemo(() => {
    const activeIds = new Set(sources.map((source) => source.id));
    return calculateTrackedBalances(
      sources,
      ledgerEntries.filter((entry) => activeIds.has(entry.sourceId)),
    );
  }, [sources, ledgerEntries]);
  const balanceById = useMemo(
    () => new Map(activeBalances.sources.map((balance) => [balance.sourceId, balance])),
    [activeBalances],
  );
  const sourceNameById = useMemo(
    () => new Map(sources.map((source) => [source.id, source.name])),
    [sources],
  );
  const sourceCurrencyById = useMemo(
    () => new Map(sources.map((source) => [source.id, source.currencyCode])),
    [sources],
  );
  const currentMonth = localMonthBounds();
  const monthlySpending = useMemo(
    () =>
      calculateMonthlySpendingTotals({
        transactions: monthExpenses,
        sourceCurrencyById,
        year: currentMonth.year,
        monthIndex: currentMonth.monthIndex,
      }),
    [monthExpenses, sourceCurrencyById, currentMonth.year, currentMonth.monthIndex],
  );
  const totalMonthExpenseCount = useMemo(
    () => monthlySpending.reduce((sum, item) => sum + item.expenseCount, 0),
    [monthlySpending],
  );

  const today = new Date().toLocaleDateString('en-CA');
  const horizonEndDate = addDaysToYyyyMmDd(today, DEFAULT_COMMITMENT_HORIZON_DAYS);
  const paidKeys = useMemo(
    () => new Set(emiPayments.map((payment) => emiOccurrenceKey(payment.scheduleId, payment.occurrenceNumber))),
    [emiPayments],
  );
  const commitments = useMemo(
    () =>
      calculateEmiCommitments({
        schedules: activeSchedules,
        paidOccurrences: paidKeys,
        endDate: horizonEndDate,
      }),
    [activeSchedules, paidKeys, horizonEndDate],
  );
  const availability = useMemo(
    () => calculateAvailableAfterCommitments(activeBalances.totals, commitments),
    [activeBalances.totals, commitments],
  );
  const shortfalls = useMemo(
    () => calculateSourceShortfalls(activeBalances.sources, commitments),
    [activeBalances.sources, commitments],
  );
  const shortfallBySourceId = useMemo(
    () => new Map(shortfalls.map((item) => [`${item.sourceId}\0${item.currencyCode}`, item])),
    [shortfalls],
  );
  const totalUnpaidCount = useMemo(
    () => commitments.totals.reduce((sum, item) => sum + item.unpaidOccurrenceCount, 0),
    [commitments],
  );
  const upcomingPreview = useMemo(
    () =>
      listUpcomingEmiPreview({
        schedules: activeSchedules,
        paidOccurrences: paidKeys,
        today,
        horizonDays: DEFAULT_COMMITMENT_HORIZON_DAYS,
        limit: 4,
      }),
    [activeSchedules, paidKeys, today],
  );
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
  const defaultCurrency = sources[0]?.currencyCode ?? preferredCurrency;
  const spendingChart = useMemo(
    () =>
      buildBreakdownSegments(
        monthExpenses
          .filter((tx) => (sourceCurrencyById.get(tx.sourceId) ?? defaultCurrency) === defaultCurrency)
          .map((tx) => {
            const label = tx.category ?? 'Uncategorized';
            return { id: label.toLowerCase(), label, valueMinor: tx.amountMinor };
          }),
        { maxSegments: 5 },
      ),
    [monthExpenses, sourceCurrencyById, defaultCurrency],
  );
  const sourceChart = useMemo(
    () =>
      buildBreakdownSegments(
        sources
          .filter((source) => source.currencyCode === defaultCurrency)
          .map((source) => ({
            id: source.id,
            label: source.name,
            valueMinor: balanceById.get(source.id)?.balanceMinor ?? source.openingBalanceMinor,
          })),
        { maxSegments: 5 },
      ),
    [sources, balanceById, defaultCurrency],
  );

  function handleSheetClose() {
    setAddExpenseVisible(false);
    refresh();
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.headerRow}>
            <View style={styles.header}>
              <Image
                source={scheme === 'dark'
                  ? require('@/assets/images/arthika-logo-horizontal-reversed.png')
                  : require('@/assets/images/arthika-logo-horizontal-color.png')}
                contentFit="contain"
                style={styles.logo}
                accessibilityLabel="ARTHIKA"
              />
              <ThemedText type="small" themeColor="textSecondary">
                {isLoading ? 'Refreshing…' : 'Overview'}
              </ThemedText>
            </View>
            <View style={styles.headerActions}>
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
                  styles.privacyButton,
                  {
                    backgroundColor: theme.surface,
                    borderColor: notificationItems.length > 0 ? theme.warning : theme.border,
                  },
                  pressed && styles.pressed,
                ]}>
                <SymbolView
                  name={{
                    ios: 'bell',
                    android: 'notifications',
                    web: 'notifications',
                  }}
                  size={20}
                  tintColor={notificationItems.length > 0 ? theme.warning : theme.textSecondary}
                  fallback={
                    <ThemedText type="smallBold" themeColor="textSecondary">
                      Alerts
                    </ThemedText>
                  }
                />
                {notificationItems.length > 0 && (
                  <View style={[styles.badgeCount, { backgroundColor: theme.warning }]}>
                    <ThemedText type="label" themeColor="primaryForeground">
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
                  styles.privacyButton,
                  {
                    backgroundColor: isPrivacyEnabled ? theme.backgroundSelected : theme.surface,
                    borderColor: isPrivacyEnabled ? theme.primary : theme.border,
                  },
                  pressed && styles.pressed,
                ]}>
                <SymbolView
                  name={{
                    ios: isPrivacyEnabled ? 'eye.slash' : 'eye',
                    android: isPrivacyEnabled ? 'visibility_off' : 'visibility',
                    web: isPrivacyEnabled ? 'visibility_off' : 'visibility',
                  }}
                  size={20}
                  tintColor={isPrivacyEnabled ? theme.primary : theme.textSecondary}
                  fallback={
                    <ThemedText type="smallBold" themeColor={isPrivacyEnabled ? 'primary' : 'textSecondary'}>
                      {isPrivacyEnabled ? 'Show' : 'Hide'}
                    </ThemedText>
                  }
                />
              </Pressable>
            </View>
          </View>

          <View style={styles.greeting}>
            <ThemedText type="title">Your money</ThemedText>
          </View>

          {isLoading && sources.length === 0 && recent.length === 0 ? (
            <Card style={styles.messageCard}>
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.primary} />
                <ThemedText type="small" themeColor="textSecondary">
                  Loading your money…
                </ThemedText>
              </View>
            </Card>
          ) : loadError ? (
            <Card style={styles.messageCard}>
              <ThemedText themeColor="destructive" accessibilityRole="alert">
                {loadError}
              </ThemedText>
              <Button label="Try again" variant="secondary" onPress={refresh} />
            </Card>
          ) : (
            <>
              <Card variant="hero" style={styles.balanceCard}>
                {activeBalances.totals.length === 0 ? (
                  <AmountDisplay label="Total tracked balance" amount="—" />
                ) : (
                  activeBalances.totals.map((total) => (
                    <AmountDisplay
                      key={total.currencyCode}
                      label={activeBalances.totals.length > 1
                        ? `Total tracked balance · ${total.currencyCode}`
                        : 'Total tracked balance'}
                      amount={formatMinor(total.totalMinor, total.currencyCode)}
                    />
                  ))
                )}
                <ThemedText type="small" themeColor="textSecondary">
                  {sources.length === 0
                    ? 'Add a money source to start tracking'
                    : `Across ${sources.length} active source${sources.length === 1 ? '' : 's'}`}
                </ThemedText>

                <View style={[styles.heroDivider, { backgroundColor: theme.border }]} />

                <View style={[styles.summaryRow, stackSummaries && styles.stacked]}>
                  <View style={styles.heroMetric}>
                    <ThemedText type="label" themeColor="textSecondary">
                      {`Available (${DEFAULT_COMMITMENT_HORIZON_DAYS}d)`}
                    </ThemedText>
                    {availability.length === 0 ? (
                      <ThemedText type="smallBold">—</ThemedText>
                    ) : (
                      availability.map((entry) => (
                        <ThemedText
                          key={entry.currencyCode}
                          type="heading"
                          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                          {formatAmount(entry.availableMinor, entry.currencyCode)}
                        </ThemedText>
                      ))
                    )}
                    <ThemedText type="label" themeColor="textSecondary">
                      {`After ${totalUnpaidCount} EMI${totalUnpaidCount === 1 ? '' : 's'} due by ${formatHorizonDate(horizonEndDate)}`}
                    </ThemedText>
                  </View>

                  <View style={styles.heroMetric}>
                    <ThemedText type="label" themeColor="textSecondary">
                      {`Spent in ${currentMonth.monthLabel}`}
                    </ThemedText>
                    {monthlySpending.length === 0 ? (
                      <ThemedText
                        type="heading"
                        accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                        {formatAmount(0, defaultCurrency)}
                      </ThemedText>
                    ) : (
                      monthlySpending.map((entry) => (
                        <ThemedText
                          key={entry.currencyCode}
                          type="heading"
                          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                          {formatAmount(entry.spentMinor, entry.currencyCode)}
                        </ThemedText>
                      ))
                    )}
                    <ThemedText type="label" themeColor="textSecondary">
                      {totalMonthExpenseCount === 0
                        ? 'Transfers excluded'
                        : `${totalMonthExpenseCount} expense${totalMonthExpenseCount === 1 ? '' : 's'} recorded`}
                    </ThemedText>
                  </View>
                </View>

                {commitments.totals.length > 0 && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {`Committed next ${DEFAULT_COMMITMENT_HORIZON_DAYS} days: ${commitments.totals
                      .map((total) => formatAmount(total.committedMinor, total.currencyCode))
                      .join(' · ')}`}
                  </ThemedText>
                )}
              </Card>

              <ShortfallWarningsCard
                shortfalls={shortfalls}
                sourceNameById={sourceNameById}
                horizonDays={DEFAULT_COMMITMENT_HORIZON_DAYS}
                horizonEndDateLabel={formatHorizonDate(horizonEndDate)}
              />

              <View style={styles.quickActionRow}>
                {[
                  {
                    key: 'expense',
                    label: 'Add expense',
                    icon: 'add' as AppIconName,
                    primary: true,
                    onPress: () => setAddExpenseVisible(true),
                  },
                  {
                    key: 'transfer',
                    label: 'Transfer',
                    icon: 'swap' as AppIconName,
                    primary: false,
                    onPress: () => setTransferVisible(true),
                  },
                  {
                    key: 'balance',
                    label: 'Update balance',
                    icon: 'sync' as AppIconName,
                    primary: false,
                    onPress: () => setUpdatePickerVisible(true),
                  },
                ].map((action) => (
                  <Pressable
                    key={action.key}
                    onPress={action.onPress}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.quickActionTile,
                      {
                        backgroundColor: action.primary ? theme.primary : theme.surface,
                        borderColor: action.primary ? theme.primary : theme.border,
                      },
                      pressed && styles.pressed,
                    ]}>
                    <IconBadge
                      name={action.icon}
                      colorKey={action.primary ? 'primary' : 'primary'}
                      backgroundKey={action.primary ? 'surface' : 'backgroundElement'}
                      size={32}
                    />
                    <ThemedText
                      type="label"
                      themeColor={action.primary ? 'primaryForeground' : 'text'}
                      style={styles.quickActionLabel}
                      numberOfLines={2}>
                      {action.label}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>

              <View style={styles.section}>
                <SectionHeader title="Insights" />
                <BreakdownBarChart
                  title={`Spending by category · ${currentMonth.monthLabel}`}
                  subtitle={defaultCurrency}
                  segments={spendingChart.segments}
                  currencyCode={defaultCurrency}
                  emptyMessage={`Record an expense in ${defaultCurrency} to see your category split.`}
                />
                {sources.length > 0 && (
                  <BreakdownBarChart
                    title="Money across sources"
                    subtitle={defaultCurrency}
                    segments={sourceChart.segments}
                    currencyCode={defaultCurrency}
                    emptyMessage="Sources with positive balances appear here."
                  />
                )}
              </View>

              <View style={styles.section}>
                <SectionHeader
                  title="Upcoming commitments"
                  accessory={
                    <Pressable
                      onPress={() => router.push('/emis')}
                      accessibilityRole="button"
                      accessibilityLabel="View all upcoming EMIs"
                      style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                      <ThemedText type="link">View all</ThemedText>
                    </Pressable>
                  }
                />
                {upcomingPreview.items.length === 0 ? (
                  <Card>
                    <ThemedText type="small" themeColor="textSecondary">
                      No upcoming EMI commitments in the next {DEFAULT_COMMITMENT_HORIZON_DAYS} days.
                    </ThemedText>
                  </Card>
                ) : (
                  <Card style={styles.groupCard}>
                    {upcomingPreview.items.map((item, index) => {
                      const statusText =
                        item.status === 'overdue'
                          ? 'Overdue'
                          : item.status === 'due-today'
                            ? 'Due today'
                            : `Due ${formatHorizonDate(item.dueDate)}`;
                      const sourceName = sourceNameById.get(item.sourceId);
                      return (
                        <Pressable
                          key={`${item.scheduleId}-${item.occurrenceNumber}`}
                          onPress={() => router.push('/emis')}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.listRow,
                            index < upcomingPreview.items.length - 1 && {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: theme.border,
                            },
                            pressed && styles.pressed,
                          ]}>
                          <IconBadge
                            name="calendar"
                            colorKey={item.status === 'overdue' ? 'destructive' : item.status === 'due-today' ? 'warning' : 'primary'}
                          />
                          <View style={styles.rowDetails}>
                            <View style={styles.rowTitleLine}>
                              <ThemedText type="smallBold">{item.scheduleName}</ThemedText>
                              {item.status !== 'upcoming' && (
                                <StatusBadge
                                  label={item.status === 'overdue' ? 'Overdue' : 'Due today'}
                                  tone={item.status === 'overdue' ? 'destructive' : 'warning'}
                                />
                              )}
                            </View>
                            <ThemedText type="small" themeColor="textSecondary">
                              {sourceName ? `${statusText} · ${sourceName}` : statusText}
                            </ThemedText>
                          </View>
                          <ThemedText
                            type="smallBold"
                            style={styles.tabularAmount}
                            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                            {formatAmount(item.amountMinor, item.currencyCode)}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                    {upcomingPreview.totalCount > upcomingPreview.items.length && (
                      <ThemedText type="small" themeColor="textSecondary" style={styles.moreFooter}>
                        {`+${upcomingPreview.totalCount - upcomingPreview.items.length} more in next ${DEFAULT_COMMITMENT_HORIZON_DAYS} days`}
                      </ThemedText>
                    )}
                  </Card>
                )}
              </View>

              <View style={styles.section}>
                <SectionHeader
                  title="Money sources"
                  accessory={
                    <Pressable
                      onPress={() => router.push('/sources')}
                      accessibilityRole="button"
                      accessibilityLabel="View all money sources"
                      style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                      <ThemedText type="link">View all</ThemedText>
                    </Pressable>
                  }
                />
                {sources.length === 0 ? (
                  <Card>
                    <ThemedText type="small" themeColor="textSecondary">
                      No money sources yet. Add one in Money sources.
                    </ThemedText>
                  </Card>
                ) : (
                  <Card style={styles.groupCard}>
                    {sources.map((source, index) => {
                      const balanceMinor = balanceById.get(source.id)?.balanceMinor
                        ?? source.openingBalanceMinor;
                      const sourceShortfall = shortfallBySourceId.get(`${source.id}\0${source.currencyCode}`);
                      return (
                        <View
                          key={source.id}
                          style={[
                            styles.listRow,
                            index < sources.length - 1 && {
                              borderBottomWidth: StyleSheet.hairlineWidth,
                              borderBottomColor: theme.border,
                            },
                          ]}>
                          <IconBadge name={source.type} />
                          <View style={styles.rowDetails}>
                            <View style={styles.rowTitleLine}>
                              <ThemedText type="smallBold">{source.name}</ThemedText>
                              {sourceShortfall && <StatusBadge label="Shortfall" tone="warning" />}
                            </View>
                            <ThemedText type="small" themeColor="textSecondary">
                              {sourceShortfall
                                ? `Short ${formatAmount(sourceShortfall.shortfallMinor, sourceShortfall.currencyCode)} · ${source.currencyCode}`
                                : source.currencyCode}
                            </ThemedText>
                          </View>
                          <ThemedText
                            type="smallBold"
                            style={styles.tabularAmount}
                            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                            {formatAmount(balanceMinor, source.currencyCode)}
                          </ThemedText>
                        </View>
                      );
                    })}
                  </Card>
                )}
              </View>

              <View style={styles.section}>
                <SectionHeader
                  title="Recent activity"
                  accessory={
                    <Pressable
                      onPress={() => router.push('/activity')}
                      accessibilityRole="button"
                      accessibilityLabel="View all activity"
                      style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                      <ThemedText type="link">View all</ThemedText>
                    </Pressable>
                  }
                />
                {recent.length === 0 ? (
                  <Card>
                    <ThemedText type="small" themeColor="textSecondary">
                      No activity yet. Add your first expense.
                    </ThemedText>
                  </Card>
                ) : (
                  <Card style={styles.groupCard}>
                    {recent.map((activity, index) => (
                      <Pressable
                        key={activity.id}
                        onPress={() => setDetailId(activity.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.listRow,
                          index < recent.length - 1 && {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: theme.border,
                          },
                          pressed && styles.pressed,
                        ]}>
                        <IconBadge
                          name={activity.type}
                          colorKey={activity.direction === 'credit' ? 'positive' : activity.type === 'expense' ? 'destructive' : 'primary'}
                        />
                        <View style={styles.rowDetails}>
                          <ThemedText type="smallBold">
                            {activity.description ??
                              (activity.type === 'expense'
                                ? (activity.category ?? 'Expense')
                                : activity.type === 'transfer'
                                  ? 'Transfer'
                                  : 'Adjustment')}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {`${formatActivityDate(activity.occurredAt)} · ${activity.category ?? activity.type}${activity.paymentMethod ? ` · ${activity.paymentMethod}` : ''}`}
                          </ThemedText>
                        </View>
                        <ThemedText
                          type="smallBold"
                          themeColor={activity.direction === 'credit' ? 'positive' : 'destructive'}
                          style={styles.tabularAmount}
                          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                          {formatSignedAmount(
                            activity.amountMinor,
                            sources.find((s) => s.id === activity.sourceId)?.currencyCode ?? preferredCurrency,
                            activity.direction === 'debit' ? '−' : '+',
                          )}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </Card>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
      <Modal
        visible={isAddExpenseVisible}
        animationType={reducedMotion ? 'none' : 'slide'}
        presentationStyle="pageSheet"
        onRequestClose={handleSheetClose}>
        {isAddExpenseVisible && <AddExpenseForm onClose={handleSheetClose} />}
      </Modal>
      <Modal
        visible={isTransferVisible}
        animationType={reducedMotion ? 'none' : 'slide'}
        presentationStyle="pageSheet"
        onRequestClose={() => { setTransferVisible(false); refresh(); }}>
        {isTransferVisible && (
          <TransferForm onClose={() => { setTransferVisible(false); refresh(); }} />
        )}
      </Modal>
      <ExpenseDetailModal
        key={detailId ?? 'none'}
        transactionId={detailId}
        onClose={() => setDetailId(null)}
        onVoided={refresh}
      />
      <NotificationCentreModal
        visible={isNotificationsVisible}
        items={notificationItems}
        onClose={() => setNotificationsVisible(false)}
        onNavigate={(route) => router.push(route)}
      />
      <UpdateBalancePickerModal
        key={isUpdatePickerVisible ? 'picker-open' : 'picker-closed'}
        visible={isUpdatePickerVisible}
        sources={sources}
        balanceById={balanceById}
        onClose={() => setUpdatePickerVisible(false)}
        onUpdated={refresh}
        onOpenSources={() => router.push('/sources')}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: Spacing.four, padding: Spacing.four, paddingBottom: Spacing.six },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  header: { alignItems: 'flex-start', gap: Spacing.two },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  privacyButton: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: Spacing.two,
    borderRadius: Radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCount: {
    minWidth: 20,
    height: 20,
    borderRadius: Radii.pill,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
  logo: { width: 156, height: 40 },
  greeting: { gap: Spacing.one },
  messageCard: { gap: Spacing.three, alignItems: 'flex-start' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  linkButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.one },
  balanceCard: { gap: Spacing.two },
  heroDivider: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.one },
  heroMetric: { flex: 1, minWidth: 0, gap: 2 },
  summaryRow: { flexDirection: 'row', gap: Spacing.three },
  stacked: { flexDirection: 'column' },
  quickActionRow: { flexDirection: 'row', gap: Spacing.two },
  quickActionTile: {
    flex: 1,
    minHeight: 76,
    borderRadius: Radii.large,
    borderWidth: 1,
    padding: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
  },
  quickActionLabel: { textAlign: 'center' },
  section: { gap: Spacing.two },
  groupCard: { padding: 0, gap: 0 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 56,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  rowDetails: { flex: 1, gap: 2 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  moreFooter: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
});
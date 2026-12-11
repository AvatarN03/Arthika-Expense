import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ShortfallWarningsCard } from '@/components/emis/shortfall-warnings-card';
import { ExpenseDetailModal } from '@/components/expenses/expense-detail-modal';
import { UpdateBalancePickerModal } from '@/components/sources/update-balance-picker-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AmountDisplay } from '@/components/ui/amount-display';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { BreakdownBarChart } from '@/components/ui/breakdown-bar-chart';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing, type ThemeColor } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  HOME_SNAPSHOT_TIMELINES,
} from '@/database/repositories/display-preferences';
import {
  createEmiScheduleRepository,
  type EmiSchedule,
} from '@/database/repositories/emi-schedules';
import {
  createMoneySourceRepository,
  type MoneySource,
} from '@/database/repositories/money-sources';
import { createSourceVisibilityRepository } from '@/database/repositories/source-visibility';
import {
  createReminderPreferencesRepository,
} from '@/database/repositories/reminder-preferences';
import {
  createTransactionRepository,
  type EmiPayment,
  type Transaction,
  type TransactionLedgerEntry,
  type TransactionType,
} from '@/database/repositories/transactions';
import { calculateTrackedBalances } from '@/domain/balance';
import {
  buildBreakdownSegments,
  buildCashFlowTimelineBars,
  getSpendingTimelineBounds,
  HOME_SNAPSHOT_TIMELINE_LABELS,
} from '@/domain/chart-data';
import {
  addDaysToYyyyMmDd,
  calculateEmiCommitments,
  calculateSourceShortfalls,
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  emiOccurrenceKey,
} from '@/domain/emi-commitments';
import {
  listUpcomingEmiPreview,
  localMonthBounds,
} from '@/domain/spending-summary';
import { useTheme } from '@/hooks/use-theme';
import { formatMinor } from '@/lib/money';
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

function activityAccentColor(activity: Transaction): ThemeColor {
  if (activity.type === 'expense') return 'destructive';
  if (activity.type === 'transfer') return 'info';
  return 'warning';
}

function activityTitle(activity: Transaction): string {
  if (activity.isVoided) {
    return `${activity.description ?? activity.category ?? activity.type} · Voided`;
  }
  if (activity.description) return activity.description;
  if (activity.type === 'expense') return activity.category ?? 'Expense';
  if (activity.type === 'transfer') return 'Transfer';
  return 'Balance adjustment';
}

export default function HomeScreen() {
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const sourceVisibilityRepository = useMemo(
    () => createSourceVisibilityRepository(client),
    [client],
  );
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const preferencesRepository = useMemo(() => createReminderPreferencesRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [allActiveSources, setAllActiveSources] = useState<MoneySource[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [monthTransactions, setMonthTransactions] = useState<Transaction[]>([]);
  const [timelineTransactions, setTimelineTransactions] = useState<Transaction[]>([]);
  const [activeSchedules, setActiveSchedules] = useState<EmiSchedule[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUpdatePickerVisible, setUpdatePickerVisible] = useState(false);
  const [isTimelineMenuVisible, setTimelineMenuVisible] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const {
    defaultCurrency: preferredCurrency,
    homeSnapshotTimeline,
    setHomeSnapshotTimeline,
    dataRevision,
  } = useAppPreferences();
  const theme = useTheme();
  const { hasPin } = useAppLock();
  const {
    isPrivacyEnabled,
    formatAmount,
    formatCompactAmount,
    formatSignedAmount,
  } = usePrivacy();
  const redactReminderAmounts = isPrivacyEnabled || hasPin;
  const { height: windowHeight } = useWindowDimensions();
  const snapshotCardMinHeight = Math.round(Math.min(Math.max(windowHeight * 0.44, 300), 440));
  const lastRevisionRef = useRef(dataRevision);

  const loadHomeData = useCallback((isCancelled?: () => boolean) => {
    const monthBounds = localMonthBounds();
    const timelineBounds = getSpendingTimelineBounds(homeSnapshotTimeline);
    return Promise.all([
      sourceRepository.list(),
      sourceVisibilityRepository.listHiddenIds(),
      transactionRepository.listLedgerEntries(),
      transactionRepository.list({ limit: 5 }),
      transactionRepository.listByDateRange({
        fromIso: monthBounds.startUtcIso,
        toIso: monthBounds.endUtcIso,
        includeVoided: false,
      }),
      transactionRepository.listByDateRange({
        fromIso: timelineBounds.fromIso,
        toIso: timelineBounds.toIso,
        includeVoided: false,
      }),
      emiRepository.list({ status: 'active' }),
      transactionRepository.listAllEmiPayments(),
      preferencesRepository.get(),
    ]).then(([sourceList, hiddenIds, entries, activity, monthList, timelineList, schedules, payments, prefs]) => {
      if (isCancelled?.()) return;
      const hiddenSet = new Set(hiddenIds);
      const visibleList = sourceList.filter((item) => !hiddenSet.has(item.id));
      setAllActiveSources(sourceList);
      setSources(visibleList);
      setLedgerEntries(entries);
      setRecent(activity);
      setMonthTransactions(monthList);
      setTimelineTransactions(timelineList);
      setActiveSchedules(schedules);
      setEmiPayments(payments);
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
      setLoadError(cause instanceof Error ? cause.message : 'Unable to load overview.');
    }).finally(() => {
      if (!isCancelled?.()) setIsLoading(false);
    });
  }, [sourceRepository, sourceVisibilityRepository, transactionRepository, emiRepository, preferencesRepository, redactReminderAmounts, homeSnapshotTimeline]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadHomeData(() => !active);
      return () => { active = false; };
    }, [loadHomeData]),
  );

  useEffect(() => {
    if (lastRevisionRef.current === dataRevision) return;
    lastRevisionRef.current = dataRevision;
    let active = true;
    void loadHomeData(() => !active);
    return () => { active = false; };
  }, [dataRevision, loadHomeData]);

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
    () => new Map(allActiveSources.map((source) => [source.id, source.name])),
    [allActiveSources],
  );
  const sourceCurrencyById = useMemo(
    () => new Map(allActiveSources.map((source) => [source.id, source.currencyCode])),
    [allActiveSources],
  );

  const monthExpenses = useMemo(
    () => monthTransactions.filter((tx) => tx.type === 'expense'),
    [monthTransactions],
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
  const shortfalls = useMemo(
    () => calculateSourceShortfalls(activeBalances.sources, commitments),
    [activeBalances.sources, commitments],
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

  const primaryCurrency = activeBalances.totals[0]?.currencyCode ?? preferredCurrency;
  const primaryTotal = activeBalances.totals.find((entry) => entry.currencyCode === primaryCurrency);
  const secondaryTotals = activeBalances.totals.filter((entry) => entry.currencyCode !== primaryCurrency);

  const snapshotCommitted = commitments.totals.find((entry) => entry.currencyCode === primaryCurrency)?.committedMinor ?? 0;
  const totalUnpaidCount = commitments.totals.reduce((sum, item) => sum + item.unpaidOccurrenceCount, 0);
  const cashFlowChart = useMemo(
    () =>
      buildCashFlowTimelineBars({
        timeline: homeSnapshotTimeline,
        transactions: timelineTransactions,
        sources,
        currencyCode: primaryCurrency,
      }),
    [homeSnapshotTimeline, timelineTransactions, sources, primaryCurrency],
  );
  const timelineLabel = HOME_SNAPSHOT_TIMELINE_LABELS[homeSnapshotTimeline];

  const primaryCashSource = useMemo(
    () => sources.find((source) => source.type === 'cash') ?? null,
    [sources],
  );
  const cashMetrics = useMemo(() => {
    if (!primaryCashSource) return null;
    const expectedMinor =
      balanceById.get(primaryCashSource.id)?.balanceMinor ?? primaryCashSource.openingBalanceMinor;
    let spentMinor = 0;
    let transferredInMinor = 0;
    for (const tx of monthTransactions) {
      if (tx.sourceId !== primaryCashSource.id) continue;
      if (tx.type === 'expense' && tx.direction === 'debit') spentMinor += tx.amountMinor;
      if (tx.type === 'transfer' && tx.direction === 'credit') transferredInMinor += tx.amountMinor;
    }
    return { source: primaryCashSource, expectedMinor, spentMinor, transferredInMinor };
  }, [primaryCashSource, balanceById, monthTransactions]);

  const spendingChart = useMemo(
    () =>
      buildBreakdownSegments(
        monthExpenses
          .filter((tx) => (sourceCurrencyById.get(tx.sourceId) ?? primaryCurrency) === primaryCurrency)
          .map((tx) => {
            const label = tx.category ?? 'Uncategorized';
            return { id: label.toLowerCase(), label, valueMinor: tx.amountMinor };
          }),
        { maxSegments: 5 },
      ),
    [monthExpenses, sourceCurrencyById, primaryCurrency],
  );
  const sourceChart = useMemo(
    () =>
      buildBreakdownSegments(
        sources
          .filter((source) => source.currencyCode === primaryCurrency)
          .map((source) => ({
            id: source.id,
            label: source.name,
            valueMinor: balanceById.get(source.id)?.balanceMinor ?? source.openingBalanceMinor,
          })),
        { maxSegments: 5 },
      ),
    [sources, balanceById, primaryCurrency],
  );

  const hasInsightsData = spendingChart.segments.length > 0 || sourceChart.segments.length > 0;

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['left', 'right']} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>

          {isLoading && sources.length === 0 && recent.length === 0 ? (
            <Card style={styles.messageCard}>
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.primary} />
                <ThemedText type="small" themeColor="textSecondary">
                  Loading overview…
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
              {/* Minimalist Editorial Balance Hero with Subtle Underline */}
              <View style={[styles.heroSection, { borderBottomColor: theme.border }]}>
                <View style={styles.heroMainRow}>
                  <View style={styles.heroAmountCol}>
                    <AmountDisplay
                      size="hero"
                      themeColor="text"
                      amount={
                        primaryTotal
                          ? formatMinor(primaryTotal.totalMinor, primaryTotal.currencyCode)
                          : formatMinor(0, primaryCurrency)
                      }
                    />

                    {secondaryTotals.length > 0 && (
                      <ThemedText
                        type="smallBold"
                        themeColor="textSecondary"
                        accessibilityLabel={isPrivacyEnabled ? 'Additional balances hidden' : undefined}>
                        {secondaryTotals
                          .map((item) => formatAmount(item.totalMinor, item.currencyCode))
                          .join(' · ')}
                      </ThemedText>
                    )}

                    {sources.length === 0 && (
                      <ThemedText type="small" themeColor="textSecondary">
                        No money sources added yet
                      </ThemedText>
                    )}
                  </View>

                  {sources.length > 0 && (
                    <Pressable
                      onPress={() => router.push('/sources')}
                      accessibilityRole="button"
                      accessibilityLabel={`Combined across ${sources.length} active money source${sources.length === 1 ? '' : 's'}`}
                      accessibilityHint="Opens your money sources"
                      style={({ pressed }) => [styles.heroSourcesRow, pressed && styles.pressed]}>
                      {sources.slice(0, 4).map((source, index) => {
                        const sourceColor: ThemeColor =
                          source.type === 'bank'
                            ? 'info'
                            : source.type === 'cash'
                              ? 'positive'
                              : 'accent';
                        return (
                          <View
                            key={source.id}
                            style={[
                              styles.heroSourceIcon,
                              {
                                backgroundColor: theme.surface,
                                borderColor: theme.border,
                                marginLeft: index > 0 ? -8 : 0,
                                zIndex: sources.length - index,
                              },
                            ]}>
                            <AppIcon name={source.type} size={14} colorKey={sourceColor} />
                          </View>
                        );
                      })}
                      {sources.length > 4 && (
                        <View
                          style={[
                            styles.heroSourceIcon,
                            styles.heroSourceOverflow,
                            {
                              backgroundColor: theme.surface,
                              borderColor: theme.border,
                              marginLeft: -8,
                            },
                          ]}>
                          <ThemedText type="label" themeColor="textSecondary" style={styles.heroSourceOverflowText}>
                            {`+${sources.length - 4}`}
                          </ThemedText>
                        </View>
                      )}
                    </Pressable>
                  )}
                </View>
              </View>

              {sources.length === 0 ? (
                <View style={styles.section}>
                  <SectionHeader
                    title="Quick setup"
                    subtitle="Add a source first, or jump straight to EMIs and settings."
                  />
                  <Card style={styles.groupCard}>
                    {[
                      {
                        key: 'sources',
                        icon: 'bank' as AppIconName,
                        color: 'positive' as ThemeColor,
                        title: 'Add a money source',
                        subtitle: 'Track a bank account, physical cash, or wallet',
                        onPress: () => router.push('/sources'),
                      },
                      {
                        key: 'emis',
                        icon: 'calendar' as AppIconName,
                        color: 'warning' as ThemeColor,
                        title: 'Manage EMIs',
                        subtitle: 'Set up recurring instalments and due reminders',
                        onPress: () => router.push('/emis'),
                      },
                      {
                        key: 'settings',
                        icon: 'settings' as AppIconName,
                        color: 'info' as ThemeColor,
                        title: 'Preferences & security',
                        subtitle: 'Currency, theme, notifications, and app lock',
                        onPress: () => router.push('/settings'),
                      },
                    ].map((item, index) => (
                      <Pressable
                        key={item.key}
                        onPress={item.onPress}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.setupRow,
                          index > 0 && {
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: theme.border,
                          },
                          pressed && styles.pressed,
                        ]}>
                        <View style={[styles.rowIconBox, { backgroundColor: theme.backgroundElement }]}>
                          <AppIcon name={item.icon} size={18} colorKey={item.color} />
                        </View>
                        <View style={styles.rowDetails}>
                          <ThemedText type="smallBold">{item.title}</ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {item.subtitle}
                          </ThemedText>
                        </View>
                        <AppIcon name="chevron-right" size={16} colorKey="textSecondary" />
                      </Pressable>
                    ))}
                  </Card>
                </View>
              ) : (
                <>
                  <ShortfallWarningsCard
                    shortfalls={shortfalls}
                    sourceNameById={sourceNameById}
                    horizonDays={DEFAULT_COMMITMENT_HORIZON_DAYS}
                    horizonEndDateLabel={formatHorizonDate(horizonEndDate)}
                  />

                  {cashMetrics && (
                    <Card style={styles.cashCard}>
                      <View style={styles.cashHeader}>
                        <View style={styles.cashTitleGroup}>
                          <View style={[styles.smallIconBox, { backgroundColor: theme.backgroundElement }]}>
                            <AppIcon name="cash" size={15} colorKey="positive" />
                          </View>
                          <View style={styles.cashTitleText}>
                            <ThemedText type="smallBold">Cash Tracking</ThemedText>
                            <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                              {cashMetrics.source.name}
                            </ThemedText>
                          </View>
                        </View>
                        <Pressable
                          onPress={() => setUpdatePickerVisible(true)}
                          accessibilityRole="button"
                          accessibilityLabel="Reconcile cash balance"
                          style={({ pressed }) => [styles.inlineLink, pressed && styles.pressed]}>
                          <ThemedText type="smallBold" themeColor="positive">
                            Reconcile
                          </ThemedText>
                        </Pressable>
                      </View>

                      <View style={styles.cashStatsRow}>
                        <View style={styles.cashExpected}>
                          <ThemedText type="label" themeColor="textSecondary">
                            Expected Cash Balance
                          </ThemedText>
                          <ThemedText
                            type="subtitle"
                            style={styles.tabularAmount}
                            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                            {formatAmount(cashMetrics.expectedMinor, cashMetrics.source.currencyCode)}
                          </ThemedText>
                        </View>
                        <View style={styles.cashFlows}>
                          <ThemedText
                            type="label"
                            themeColor="destructive"
                            style={styles.tabularAmount}
                            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                            {`Spent: ${formatAmount(cashMetrics.spentMinor, cashMetrics.source.currencyCode)}`}
                          </ThemedText>
                          <ThemedText
                            type="label"
                            themeColor="info"
                            style={styles.tabularAmount}
                            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                            {`In: ${formatAmount(cashMetrics.transferredInMinor, cashMetrics.source.currencyCode)}`}
                          </ThemedText>
                        </View>
                      </View>
                    </Card>
                  )}

                  {/* Cash Flow: timeline horizontal expense + income bars & upcoming EMIs */}
                  <View style={styles.section}>
                    <SectionHeader
                      title="Cash Flow"
                      accessory={
                        <Pressable
                          onPress={() => setTimelineMenuVisible(true)}
                          accessibilityRole="button"
                          accessibilityLabel={`Select cash flow timeline, currently ${timelineLabel}`}
                          style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                          <ThemedText type="linkPrimary">{`${timelineLabel} ▾`}</ThemedText>
                        </Pressable>
                      }
                    />
                    <Card style={[styles.snapshotGraphCard, { minHeight: snapshotCardMinHeight }]}>
                      <View style={styles.snapshotTopRow}>
                        <View style={styles.snapshotPeriodCol}>
                          <ThemedText type="smallBold">{timelineLabel}</ThemedText>
                        </View>

                        <View style={styles.snapshotStatsRight}>
                          <Pressable
                            onPress={() => router.push('/activity')}
                            accessibilityRole="button"
                            accessibilityLabel={`Expense in ${timelineLabel}: ${isPrivacyEnabled ? 'Amount hidden' : formatCompactAmount(cashFlowChart.totalExpenseMinor, primaryCurrency)}`}
                            style={({ pressed }) => [styles.snapshotStatRow, pressed && styles.pressed]}>
                            <View style={styles.snapshotStatLabelWrap}>
                              <View style={[styles.snapshotSwatch, { backgroundColor: theme.destructive }]} />
                              <ThemedText type="label" themeColor="textSecondary" style={styles.snapshotStatLabel}>
                                Expense
                              </ThemedText>
                            </View>
                            <ThemedText
                              type="smallBold"
                              themeColor="destructive"
                              style={styles.snapshotStatValue}
                              accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                              {formatCompactAmount(cashFlowChart.totalExpenseMinor, primaryCurrency)}
                            </ThemedText>
                          </Pressable>

                          <Pressable
                            onPress={() => router.push('/sources')}
                            accessibilityRole="button"
                            accessibilityLabel={`Income in ${timelineLabel}: ${isPrivacyEnabled ? 'Amount hidden' : formatCompactAmount(cashFlowChart.totalIncomeMinor, primaryCurrency)}`}
                            style={({ pressed }) => [styles.snapshotStatRow, pressed && styles.pressed]}>
                            <View style={styles.snapshotStatLabelWrap}>
                              <View style={[styles.snapshotSwatch, { backgroundColor: theme.positive }]} />
                              <ThemedText type="label" themeColor="textSecondary" style={styles.snapshotStatLabel}>
                                Income
                              </ThemedText>
                            </View>
                            <ThemedText
                              type="smallBold"
                              themeColor="positive"
                              style={styles.snapshotStatValue}
                              accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                              {formatCompactAmount(cashFlowChart.totalIncomeMinor, primaryCurrency)}
                            </ThemedText>
                          </Pressable>
                        </View>
                      </View>

                      <View style={styles.horizontalBarList}>
                        {cashFlowChart.bars.map((bar) => {
                          const expensePct =
                            bar.expenseMinor === 0
                              ? 0
                              : Math.max(6, Math.round(bar.expenseRatio * 100));
                          const incomePct =
                            bar.incomeMinor === 0
                              ? 0
                              : Math.max(6, Math.round(bar.incomeRatio * 100));
                          return (
                            <View key={bar.id} style={styles.horizontalBarRow}>
                              <ThemedText
                                type="label"
                                themeColor={bar.isCurrent ? 'text' : 'textSecondary'}
                                numberOfLines={1}
                                style={styles.horizontalBarLabel}>
                                {bar.label}
                              </ThemedText>
                              <View style={styles.horizontalTracksCol}>
                                <View
                                  style={[
                                    styles.horizontalTrack,
                                    { backgroundColor: theme.backgroundElement },
                                  ]}>
                                  {expensePct > 0 && (
                                    <View
                                      style={[
                                        styles.horizontalFill,
                                        {
                                          width: `${expensePct}%`,
                                          backgroundColor: theme.destructive,
                                          opacity: bar.isCurrent ? 1 : 0.65,
                                        },
                                      ]}
                                    />
                                  )}
                                </View>
                                <View
                                  style={[
                                    styles.horizontalTrack,
                                    { backgroundColor: theme.backgroundElement },
                                  ]}>
                                  {incomePct > 0 && (
                                    <View
                                      style={[
                                        styles.horizontalFill,
                                        {
                                          width: `${incomePct}%`,
                                          backgroundColor: theme.positive,
                                          opacity: bar.isCurrent ? 1 : 0.65,
                                        },
                                      ]}
                                    />
                                  )}
                                </View>
                              </View>
                            </View>
                          );
                        })}
                      </View>

                      <View style={[styles.snapshotDivider, { backgroundColor: theme.border }]} />

                      <Pressable
                        onPress={() => router.push('/emis')}
                        accessibilityRole="button"
                        accessibilityLabel={`Upcoming EMIs: ${isPrivacyEnabled ? 'Amount hidden' : formatAmount(snapshotCommitted, primaryCurrency)}`}
                        style={({ pressed }) => [styles.snapshotEmiRow, pressed && styles.pressed]}>
                        <View style={styles.snapshotTop}>
                          <AppIcon name="calendar" size={15} colorKey="warning" />
                          <ThemedText type="smallBold" numberOfLines={1}>
                            Upcoming EMIs
                          </ThemedText>
                          <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                            {totalUnpaidCount === 0
                              ? `· Next ${DEFAULT_COMMITMENT_HORIZON_DAYS}d`
                              : `· ${totalUnpaidCount} due (${DEFAULT_COMMITMENT_HORIZON_DAYS}d)`}
                          </ThemedText>
                        </View>
                        <View style={styles.snapshotEmiRight}>
                          <ThemedText
                            type="smallBold"
                            style={styles.tabularAmount}
                            accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                            {formatAmount(snapshotCommitted, primaryCurrency)}
                          </ThemedText>
                          <AppIcon name="chevron-right" size={15} colorKey="textSecondary" />
                        </View>
                      </Pressable>
                    </Card>
                  </View>

                  {/* Upcoming EMIs: shown only when upcoming items exist */}
                  {upcomingPreview.items.length > 0 && (
                    <View style={styles.section}>
                      <SectionHeader
                        title="Upcoming EMIs"
                        accessory={
                          <Pressable
                            onPress={() => router.push('/emis')}
                            accessibilityRole="button"
                            accessibilityLabel="View all upcoming EMIs"
                            style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                            <ThemedText type="linkPrimary">View all</ThemedText>
                          </Pressable>
                        }
                      />
                      <View style={styles.cardList}>
                        {upcomingPreview.items.map((item) => {
                          const statusText =
                            item.status === 'overdue'
                              ? 'Overdue'
                              : item.status === 'due-today'
                                ? 'Due today'
                                : `Due ${formatHorizonDate(item.dueDate)}`;
                          const sourceName = sourceNameById.get(item.sourceId);
                          const iconColor: ThemeColor =
                            item.status === 'overdue'
                              ? 'destructive'
                              : item.status === 'due-today'
                                ? 'warning'
                                : 'accent';
                          return (
                            <Pressable
                              key={`${item.scheduleId}-${item.occurrenceNumber}`}
                              onPress={() => router.push('/emis')}
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                styles.activityCard,
                                { backgroundColor: theme.surface, borderColor: theme.border },
                                pressed && styles.pressed,
                              ]}>
                              <View style={[styles.rowIconBox, { backgroundColor: theme.backgroundElement }]}>
                                <AppIcon name="calendar" size={16} colorKey={iconColor} />
                              </View>
                              <View style={styles.rowDetails}>
                                <View style={styles.rowTitleLine}>
                                  <ThemedText type="smallBold" numberOfLines={1}>
                                    {item.scheduleName}
                                  </ThemedText>
                                  {item.status !== 'upcoming' && (
                                    <StatusBadge
                                      label={item.status === 'overdue' ? 'Overdue' : 'Due today'}
                                      tone={item.status === 'overdue' ? 'destructive' : 'warning'}
                                    />
                                  )}
                                </View>
                                <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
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
                          <ThemedText type="label" themeColor="textSecondary">
                            {`+${upcomingPreview.totalCount - upcomingPreview.items.length} more due by ${formatHorizonDate(horizonEndDate)}`}
                          </ThemedText>
                        )}
                      </View>
                    </View>
                  )}

                  {/* Recent Activity: shown only when transactions exist */}
                  {recent.length > 0 && (
                    <View style={styles.section}>
                      <SectionHeader
                        title="Recent Activity"
                        accessory={
                          <Pressable
                            onPress={() => router.push('/activity')}
                            accessibilityRole="button"
                            accessibilityLabel="View all activity"
                            style={({ pressed }) => [styles.linkButton, pressed && styles.pressed]}>
                            <ThemedText type="linkPrimary">See all</ThemedText>
                          </Pressable>
                        }
                      />
                      <View style={styles.cardList}>
                        {recent.map((activity) => {
                          const iconColor = activityAccentColor(activity);
                          const amountColor: ThemeColor =
                            activity.direction === 'credit'
                              ? 'positive'
                              : activity.type === 'expense'
                                ? 'destructive'
                                : 'text';
                          const sourceName = sourceNameById.get(activity.sourceId);
                          const typeTag: Record<TransactionType, string> = {
                            expense: activity.category ?? 'Expense',
                            transfer: 'Transfer',
                            adjustment: 'Adjustment',
                          };
                          return (
                            <Pressable
                              key={activity.id}
                              onPress={() => setDetailId(activity.id)}
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                styles.activityCard,
                                { backgroundColor: theme.surface, borderColor: theme.border },
                                pressed && styles.pressed,
                              ]}>
                              <View style={[styles.rowIconBox, { backgroundColor: theme.backgroundElement }]}>
                                <AppIcon name={activity.type} size={16} colorKey={iconColor} />
                              </View>
                              <View style={styles.rowDetails}>
                                <ThemedText type="smallBold" numberOfLines={1}>
                                  {activityTitle(activity)}
                                </ThemedText>
                                <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                                  {`${sourceName ? `${sourceName} · ` : ''}${formatActivityDate(activity.occurredAt)}`}
                                </ThemedText>
                              </View>
                              <View style={styles.amountCol}>
                                <ThemedText
                                  type="smallBold"
                                  themeColor={amountColor}
                                  style={styles.tabularAmount}
                                  accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                                  {formatSignedAmount(
                                    activity.amountMinor,
                                    sourceCurrencyById.get(activity.sourceId) ?? preferredCurrency,
                                    activity.direction === 'debit' ? '−' : '+',
                                  )}
                                </ThemedText>
                                <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                                  {typeTag[activity.type]}
                                </ThemedText>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* Insights: shown only when chart data exists */}
                  {hasInsightsData && (
                    <View style={styles.section}>
                      <SectionHeader title="Insights" />
                      {spendingChart.segments.length > 0 && (
                        <BreakdownBarChart
                          title="Spending by category"
                          subtitle={secondaryTotals.length > 0 ? primaryCurrency : undefined}
                          segments={spendingChart.segments}
                          currencyCode={primaryCurrency}
                        />
                      )}
                      {sourceChart.segments.length > 0 && (
                        <BreakdownBarChart
                          title="Money across sources"
                          subtitle={secondaryTotals.length > 0 ? primaryCurrency : undefined}
                          segments={sourceChart.segments}
                          currencyCode={primaryCurrency}
                        />
                      )}
                    </View>
                  )}
                </>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <ExpenseDetailModal
        key={detailId ?? 'none'}
        transactionId={detailId}
        onClose={() => setDetailId(null)}
        onVoided={refresh}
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
      <Modal
        visible={isTimelineMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTimelineMenuVisible(false)}>
        <Pressable
          style={styles.dropdownBackdrop}
          onPress={() => setTimelineMenuVisible(false)}>
          <View
            style={[
              styles.dropdownCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <ThemedText type="smallBold" style={styles.dropdownTitle}>
              Cash Flow Timeline
            </ThemedText>
            {HOME_SNAPSHOT_TIMELINES.map((option, index) => {
              const selected = homeSnapshotTimeline === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => {
                    setTimelineMenuVisible(false);
                    if (homeSnapshotTimeline !== option) {
                      void setHomeSnapshotTimeline(option);
                    }
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.dropdownOption,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.border,
                    },
                    selected && { backgroundColor: theme.backgroundSelected },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    type={selected ? 'smallBold' : 'small'}
                    themeColor={selected ? 'primary' : 'text'}>
                    {HOME_SNAPSHOT_TIMELINE_LABELS[option]}
                  </ThemedText>
                  {selected && (
                    <View style={[styles.dropdownSelectedDot, { backgroundColor: theme.primary }]} />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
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
    paddingTop: Spacing.one,
    paddingBottom: Spacing.six,
  },
  pressed: { opacity: 0.78 },
  messageCard: { gap: Spacing.three, alignItems: 'flex-start' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  linkButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.one },
  inlineLink: { minHeight: 36, justifyContent: 'center', paddingHorizontal: Spacing.one },
  heroSection: {
    borderBottomWidth: 1,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.three,
  },
  heroMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  heroAmountCol: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.one,
  },
  heroSourcesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  heroSourceIcon: {
    width: 30,
    height: 30,
    borderRadius: Radii.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSourceOverflow: {
    paddingHorizontal: 5,
    minWidth: 30,
    width: 'auto',
  },
  heroSourceOverflowText: {
    fontSize: 11,
    lineHeight: 14,
  },
  section: { gap: Spacing.two },
  groupCard: { padding: 0, gap: 0 },
  setupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 64,
  },
  smallIconBox: {
    width: 28,
    height: 28,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashCard: {
    gap: Spacing.two,
    padding: Spacing.three,
  },
  cashHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cashTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  cashTitleText: {
    flex: 1,
    minWidth: 0,
  },
  cashStatsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cashExpected: {
    gap: 2,
  },
  cashFlows: {
    alignItems: 'flex-end',
    gap: 2,
  },
  snapshotGraphCard: {
    borderRadius: Radii.small,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  snapshotTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  snapshotPeriodCol: {
    paddingTop: 2,
  },
  snapshotStatsRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  snapshotStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  snapshotStatLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  snapshotSwatch: {
    width: 7,
    height: 7,
    borderRadius: 2,
  },
  snapshotStatLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  snapshotStatValue: {
    fontSize: 13,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  snapshotTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  horizontalBarList: {
    flex: 1,
    justifyContent: 'space-evenly',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  horizontalBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  horizontalBarLabel: {
    width: 46,
    fontSize: 11,
    lineHeight: 14,
  },
  horizontalTracksCol: {
    flex: 1,
    gap: 3,
  },
  horizontalTrack: {
    height: 7,
    borderRadius: 2,
    overflow: 'hidden',
  },
  horizontalFill: {
    height: '100%',
    borderRadius: 2,
  },
  dropdownBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  dropdownCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: Radii.small,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dropdownTitle: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
  },
  dropdownSelectedDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  snapshotDivider: {
    height: StyleSheet.hairlineWidth,
  },
  snapshotEmiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 28,
  },
  snapshotEmiRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  cardList: {
    gap: Spacing.two,
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    minHeight: 62,
  },
  rowIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowDetails: { flex: 1, minWidth: 0, gap: 2 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  amountCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

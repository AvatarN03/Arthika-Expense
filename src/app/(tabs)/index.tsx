import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ShortfallWarningsCard } from '@/components/emis/shortfall-warnings-card';
import { ExpenseDetailModal } from '@/components/expenses/expense-detail-modal';
import { HomeBudgetCard } from '@/components/home/home-budget-card';
import { HomeCashCard, type HomeCashMetrics } from '@/components/home/home-cash-card';
import { HomeCashFlowCard } from '@/components/home/home-cash-flow-card';
import { HomeHeroCard } from '@/components/home/home-hero-card';
import {
  HomeQuickSetup,
  HomeRecentActivitySection,
  HomeUpcomingEmisSection,
} from '@/components/home/home-lists-sections';
import { HomeTimelineMenuModal } from '@/components/home/home-timeline-menu-modal';
import { UpdateBalancePickerModal } from '@/components/sources/update-balance-picker-modal';
import { ThemedView } from '@/components/themed-view';
import { DonutChart } from '@/components/ui/donut-chart';
import { SectionHeader } from '@/components/ui/section-header';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createBudgetPreferencesRepository } from '@/database/repositories/budget-preferences';
import {
  createEmiScheduleRepository,
  type EmiSchedule,
} from '@/database/repositories/emi-schedules';
import {
  createMoneySourceRepository,
  type MoneySource,
} from '@/database/repositories/money-sources';
import { createReminderPreferencesRepository } from '@/database/repositories/reminder-preferences';
import {
  createReminderRepository,
  type PersonalReminder,
} from '@/database/repositories/reminders';
import { createSourceVisibilityRepository } from '@/database/repositories/source-visibility';
import {
  createTransactionRepository,
  type EmiPayment,
  type Transaction,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import { calculateBalancesForSources } from '@/domain/balance';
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
  toPaidOccurrenceKeySet,
} from '@/domain/emi-commitments';
import {
  calculateMonthlySpendingTotals,
  listUpcomingEmiPreview,
  localMonthBounds,
} from '@/domain/spending-summary';
import { useFocusAndRevisionReload } from '@/hooks/use-focus-and-revision-reload';
import { useTheme } from '@/hooks/use-theme';
import { formatYyyyMmDdShort, localTodayYyyyMmDd } from '@/lib/date';
import { syncAllRemindersFromData } from '@/services/reminder-sync';

export default function HomeScreen() {
  const theme = useTheme();
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const sourceVisibilityRepository = useMemo(
    () => createSourceVisibilityRepository(client),
    [client],
  );
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const preferencesRepository = useMemo(() => createReminderPreferencesRepository(client), [client]);
  const reminderRepository = useMemo(() => createReminderRepository(client), [client]);
  const budgetRepository = useMemo(() => createBudgetPreferencesRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [allSources, setAllSources] = useState<MoneySource[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [monthTransactions, setMonthTransactions] = useState<Transaction[]>([]);
  const [timelineTransactions, setTimelineTransactions] = useState<Transaction[]>([]);
  const [activeSchedules, setActiveSchedules] = useState<EmiSchedule[]>([]);
  const [openReminders, setOpenReminders] = useState<PersonalReminder[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [monthlyBudgetMinor, setMonthlyBudgetMinor] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUpdatePickerVisible, setUpdatePickerVisible] = useState(false);
  const [pickerInitialSourceId, setPickerInitialSourceId] = useState<string | null>(null);
  const [isTimelineMenuVisible, setTimelineMenuVisible] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const {
    defaultCurrency: preferredCurrency,
    homeSnapshotTimeline,
    setHomeSnapshotTimeline,
    dataRevision,
    notifyDataChanged,
  } = useAppPreferences();
  const { hasPin } = useAppLock();
  const { isPrivacyEnabled } = usePrivacy();
  const redactReminderAmounts = isPrivacyEnabled || hasPin;

  const loadHomeData = useCallback(
    (isCancelled?: () => boolean) => {
      const monthBounds = localMonthBounds();
      const timelineBounds = getSpendingTimelineBounds(homeSnapshotTimeline);
      return Promise.all([
        sourceRepository.list({ includeArchived: true }),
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
        budgetRepository.getMonthlyLimitMinor(),
        reminderRepository.list({ status: 'open' }),
      ])
        .then(
          ([
            sourceList,
            hiddenIds,
            entries,
            activity,
            monthList,
            timelineList,
            schedules,
            payments,
            prefs,
            budgetLimit,
            reminderList,
          ]) => {
            if (isCancelled?.()) return;
            const hiddenSet = new Set(hiddenIds);
            const activeSourceList = sourceList.filter((item) => !item.isArchived);
            const visibleList = activeSourceList.filter(
              (item) => !hiddenSet.has(item.id),
            );
            setAllSources(sourceList);
            setSources(visibleList);
            setLedgerEntries(entries);
            setRecent(activity);
            setMonthTransactions(monthList);
            setTimelineTransactions(timelineList);
            setActiveSchedules(schedules);
            setEmiPayments(payments);
            setMonthlyBudgetMinor(budgetLimit);
            setOpenReminders(reminderList);
            setLoadError(null);
            void syncAllRemindersFromData({
              schedules,
              sources: activeSourceList,
              ledgerEntries: entries,
              paidOccurrences: payments,
              preferences: prefs,
              redactAmounts: redactReminderAmounts,
              personalReminders: reminderList,
            }).catch(() => {});
          },
        )
        .catch((cause: unknown) => {
          if (isCancelled?.()) return;
          setLoadError(
            cause instanceof Error ? cause.message : 'Unable to load overview.',
          );
        })
        .finally(() => {
          if (!isCancelled?.()) setIsLoading(false);
        });
    },
    [
      sourceRepository,
      sourceVisibilityRepository,
      transactionRepository,
      emiRepository,
      preferencesRepository,
      reminderRepository,
      budgetRepository,
      redactReminderAmounts,
      homeSnapshotTimeline,
    ],
  );

  useFocusAndRevisionReload(loadHomeData, dataRevision);

  function refresh() {
    setIsLoading(true);
    setLoadError(null);
    void loadHomeData();
  }

  function handlePullRefresh() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setLoadError(null);
    void loadHomeData().finally(() => setIsRefreshing(false));
  }

  const activeBalances = useMemo(
    () => calculateBalancesForSources(sources, ledgerEntries),
    [sources, ledgerEntries],
  );

  const balanceById = useMemo(
    () => new Map(activeBalances.sources.map((balance) => [balance.sourceId, balance])),
    [activeBalances],
  );
  const sourceNameById = useMemo(
    () => new Map(allSources.map((source) => [source.id, source.name])),
    [allSources],
  );
  const sourceCurrencyById = useMemo(
    () => new Map(allSources.map((source) => [source.id, source.currencyCode])),
    [allSources],
  );

  const monthExpenses = useMemo(
    () => monthTransactions.filter((tx) => tx.type === 'expense'),
    [monthTransactions],
  );

  const today = localTodayYyyyMmDd();
  const horizonEndDate = addDaysToYyyyMmDd(today, DEFAULT_COMMITMENT_HORIZON_DAYS);
  const paidKeys = useMemo(() => toPaidOccurrenceKeySet(emiPayments), [emiPayments]);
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

  const upcomingWindowReminders = useMemo(
    () => openReminders.filter((item) => item.dueDate <= horizonEndDate),
    [openReminders, horizonEndDate],
  );
  const upcomingReminders = useMemo(
    () => upcomingWindowReminders.slice(0, 3),
    [upcomingWindowReminders],
  );

  const primaryCurrency =
    activeBalances.totals.find((entry) => entry.currencyCode === preferredCurrency)
      ?.currencyCode ??
    activeBalances.totals[0]?.currencyCode ??
    preferredCurrency;
  const primaryTotalMinor =
    activeBalances.totals.find((entry) => entry.currencyCode === primaryCurrency)
      ?.totalMinor ?? 0;
  const secondaryTotals = activeBalances.totals.filter(
    (entry) => entry.currencyCode !== primaryCurrency,
  );

  const monthBounds = useMemo(() => localMonthBounds(), []);
  const monthSpentMinor = useMemo(
    () =>
      calculateMonthlySpendingTotals({
        transactions: monthTransactions,
        sourceCurrencyById,
        year: monthBounds.year,
        monthIndex: monthBounds.monthIndex,
      }).find((entry) => entry.currencyCode === primaryCurrency)?.spentMinor ?? 0,
    [monthTransactions, sourceCurrencyById, monthBounds, primaryCurrency],
  );

  const snapshotCommitted =
    commitments.totals.find((entry) => entry.currencyCode === primaryCurrency)
      ?.committedMinor ?? 0;
  const totalUnpaidCount = commitments.totals.reduce(
    (sum, item) => sum + item.unpaidOccurrenceCount,
    0,
  );
  const { upcomingPayReminderMinor, upcomingCollectReminderMinor } = useMemo(() => {
    let payMinor = 0;
    let collectMinor = 0;
    for (const item of upcomingWindowReminders) {
      if (item.currencyCode !== primaryCurrency || item.amountMinor === null) continue;
      if (item.direction === 'pay') {
        payMinor += item.amountMinor;
      } else {
        collectMinor += item.amountMinor;
      }
    }
    return {
      upcomingPayReminderMinor: payMinor,
      upcomingCollectReminderMinor: collectMinor,
    };
  }, [upcomingWindowReminders, primaryCurrency]);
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
  const cashMetrics: HomeCashMetrics | null = useMemo(() => {
    if (!primaryCashSource) return null;
    const expectedMinor =
      balanceById.get(primaryCashSource.id)?.balanceMinor ??
      primaryCashSource.openingBalanceMinor;
    let spentMinor = 0;
    let transferredInMinor = 0;
    for (const tx of monthTransactions) {
      if (tx.sourceId !== primaryCashSource.id) continue;
      if (tx.type === 'expense' && tx.direction === 'debit') spentMinor += tx.amountMinor;
      if (tx.type === 'transfer' && tx.direction === 'credit') {
        transferredInMinor += tx.amountMinor;
      }
    }
    return { source: primaryCashSource, expectedMinor, spentMinor, transferredInMinor };
  }, [primaryCashSource, balanceById, monthTransactions]);

  const spendingChart = useMemo(
    () =>
      buildBreakdownSegments(
        monthExpenses
          .filter(
            (tx) =>
              (sourceCurrencyById.get(tx.sourceId) ?? primaryCurrency) ===
              primaryCurrency,
          )
          .map((tx) => {
            const label = tx.category ?? 'Uncategorized';
            return { id: label.toLowerCase(), label, valueMinor: tx.amountMinor };
          }),
        { maxSegments: 5 },
      ),
    [monthExpenses, sourceCurrencyById, primaryCurrency],
  );
  const hasInsightsData = spendingChart.segments.length > 0;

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
          {isLoading && sources.length === 0 && recent.length === 0 ? (
            <LoadingCard message="Loading overview…" />
          ) : loadError ? (
            <ErrorCard message={loadError} onAction={refresh} />
          ) : (
            <>
              {sources.length === 0 ? (
                <HomeQuickSetup />
              ) : (
                <>
                  <HomeHeroCard
                    primaryCurrency={primaryCurrency}
                    totalBalanceMinor={primaryTotalMinor}
                    secondaryTotals={secondaryTotals}
                    committedMinor={snapshotCommitted}
                    monthSpentMinor={monthSpentMinor}
                    monthLabel={monthBounds.monthLabel}
                  />

                  <ShortfallWarningsCard
                    shortfalls={shortfalls}
                    sourceNameById={sourceNameById}
                    horizonDays={DEFAULT_COMMITMENT_HORIZON_DAYS}
                    horizonEndDateLabel={formatYyyyMmDdShort(horizonEndDate)}
                  />

                  {monthlyBudgetMinor !== null && (
                    <HomeBudgetCard
                      monthLabel={monthBounds.monthLabel}
                      currencyCode={primaryCurrency}
                      spentMinor={monthSpentMinor}
                      limitMinor={monthlyBudgetMinor}
                    />
                  )}

                  <HomeCashFlowCard
                    timelineLabel={timelineLabel}
                    primaryCurrency={primaryCurrency}
                    totalExpenseMinor={cashFlowChart.totalExpenseMinor}
                    totalIncomeMinor={cashFlowChart.totalIncomeMinor}
                    bars={cashFlowChart.bars}
                    snapshotCommittedMinor={snapshotCommitted}
                    totalUnpaidCount={totalUnpaidCount}
                    upcomingReminderCount={upcomingWindowReminders.length}
                    upcomingPayReminderMinor={upcomingPayReminderMinor}
                    upcomingCollectReminderMinor={upcomingCollectReminderMinor}
                    onOpenTimelineMenu={() => setTimelineMenuVisible(true)}
                  />

                  {cashMetrics && (
                    <HomeCashCard
                      metrics={cashMetrics}
                      onReconcile={(cashSourceId) => {
                        setPickerInitialSourceId(cashSourceId);
                        setUpdatePickerVisible(true);
                      }}
                    />
                  )}

                  <HomeUpcomingEmisSection
                    preview={upcomingPreview}
                    reminders={upcomingReminders}
                    totalReminderCount={upcomingWindowReminders.length}
                    sourceNameById={sourceNameById}
                    horizonEndDate={horizonEndDate}
                  />

                  <HomeRecentActivitySection
                    recent={recent}
                    sourceNameById={sourceNameById}
                    sourceCurrencyById={sourceCurrencyById}
                    preferredCurrency={preferredCurrency}
                    onSelectTransaction={setDetailId}
                  />

                  {hasInsightsData && (
                    <View style={styles.section}>
                      <SectionHeader title="Insights" />
                      <DonutChart
                        title="Spending by category"
                        subtitle={secondaryTotals.length > 0 ? primaryCurrency : undefined}
                        centerLabel="Spent"
                        segments={spendingChart.segments}
                        currencyCode={primaryCurrency}
                        totalMinor={spendingChart.totalMinor}
                        onPressSegment={(segment) => {
                          router.navigate({
                            pathname: '/activity',
                            params:
                              segment.id === '__other__'
                                ? {}
                                : { category: segment.label },
                          });
                        }}
                      />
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
        onUpdated={() => {
          notifyDataChanged();
          refresh();
        }}
        onVoided={() => {
          notifyDataChanged();
          refresh();
        }}
      />
      <UpdateBalancePickerModal
        key={isUpdatePickerVisible ? `picker-${pickerInitialSourceId ?? 'all'}` : 'picker-closed'}
        visible={isUpdatePickerVisible}
        initialSourceId={pickerInitialSourceId}
        sources={sources}
        balanceById={balanceById}
        onClose={() => {
          setUpdatePickerVisible(false);
          setPickerInitialSourceId(null);
        }}
        onUpdated={() => {
          notifyDataChanged();
          refresh();
        }}
        onOpenSources={() => router.push('/sources')}
      />
      <HomeTimelineMenuModal
        visible={isTimelineMenuVisible}
        selectedTimeline={homeSnapshotTimeline}
        onSelect={(option) => {
          void setHomeSnapshotTimeline(option);
        }}
        onClose={() => setTimelineMenuVisible(false)}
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
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.six,
  },
  section: { gap: Spacing.two },
});

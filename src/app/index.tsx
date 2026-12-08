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
import { TransferForm } from '@/components/transfers/transfer-form';
import { AmountDisplay } from '@/components/ui/amount-display';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { Radii, Spacing } from '@/constants/theme';
import { useAppLock } from '@/contexts/app-lock-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createEmiScheduleRepository, type EmiSchedule } from '@/database/repositories/emi-schedules';
import { createMoneySourceRepository, type MoneySource } from '@/database/repositories/money-sources';
import { createReminderPreferencesRepository } from '@/database/repositories/reminder-preferences';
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
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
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

export default function HomeScreen() {
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const preferencesRepository = useMemo(() => createReminderPreferencesRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [activeSchedules, setActiveSchedules] = useState<EmiSchedule[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAddExpenseVisible, setAddExpenseVisible] = useState(false);
  const [isTransferVisible, setTransferVisible] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const scheme = useColorScheme();
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { hasPin } = useAppLock();
  const { isPrivacyEnabled, togglePrivacy, formatAmount, formatSignedAmount } = usePrivacy();
  const redactReminderAmounts = isPrivacyEnabled || hasPin;
  const { width, fontScale } = useWindowDimensions();
  const stackSummaries = width < 360 || fontScale > 1.2;

  const loadHomeData = useCallback((isCancelled?: () => boolean) => {
    return Promise.all([
      sourceRepository.list(),
      transactionRepository.listLedgerEntries(),
      transactionRepository.list({ limit: 5 }),
      emiRepository.list({ status: 'active' }),
      transactionRepository.listAllEmiPayments(),
      preferencesRepository.get(),
    ]).then(([sourceList, entries, activity, schedules, payments, prefs]) => {
      if (isCancelled?.()) return;
      setSources(sourceList);
      setLedgerEntries(entries);
      setRecent(activity);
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
  const defaultCurrency = sources[0]?.currencyCode ?? 'INR';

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

          <View style={styles.greeting}>
            <ThemedText type="title">Your money</ThemedText>
            <ThemedText themeColor="textSecondary">
              A clear view of what you have and what needs attention.
            </ThemedText>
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
              <Card style={styles.balanceCard}>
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
              </Card>

              <View style={[styles.summaryRow, stackSummaries && styles.stacked]}>
                <Card style={styles.summaryCard}>
                  {availability.length === 0 ? (
                    <AmountDisplay label="Available after commitments" amount="—" size="compact" />
                  ) : (
                    availability.map((entry) => (
                      <AmountDisplay
                        key={entry.currencyCode}
                        label={availability.length > 1
                          ? `Available after commitments · ${entry.currencyCode}`
                          : 'Available after commitments'}
                        amount={formatMinor(entry.availableMinor, entry.currencyCode)}
                        size="compact"
                      />
                    ))
                  )}
                  <ThemedText type="small" themeColor="textSecondary">
                    {`Tracked minus next ${DEFAULT_COMMITMENT_HORIZON_DAYS} days (through ${formatHorizonDate(horizonEndDate)})`}
                  </ThemedText>
                </Card>
                <Card style={styles.summaryCard}>
                  {commitments.totals.length === 0 ? (
                    <AmountDisplay
                      label="Upcoming commitments"
                      amount={formatMinor(0, defaultCurrency)}
                      size="compact"
                    />
                  ) : (
                    commitments.totals.map((total) => (
                      <AmountDisplay
                        key={total.currencyCode}
                        label={commitments.totals.length > 1
                          ? `Upcoming commitments · ${total.currencyCode}`
                          : 'Upcoming commitments'}
                        amount={formatMinor(total.committedMinor, total.currencyCode)}
                        size="compact"
                      />
                    ))
                  )}
                  <ThemedText type="small" themeColor="textSecondary">
                    {`Next ${DEFAULT_COMMITMENT_HORIZON_DAYS} days · ${totalUnpaidCount} unpaid EMI${totalUnpaidCount === 1 ? '' : 's'}`}
                  </ThemedText>
                </Card>
              </View>

              <ShortfallWarningsCard
                shortfalls={shortfalls}
                sourceNameById={sourceNameById}
                horizonDays={DEFAULT_COMMITMENT_HORIZON_DAYS}
                horizonEndDateLabel={formatHorizonDate(horizonEndDate)}
              />

              <View style={styles.actions}>
                <Button label="Add expense" onPress={() => setAddExpenseVisible(true)} />
                <Button label="Transfer" variant="secondary" onPress={() => setTransferVisible(true)} />
                <Button
                  label="Update balance"
                  variant="ghost"
                  onPress={() => router.push('/sources')}
                />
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
                  <Card>
                    {sources.map((source) => {
                      const balanceMinor = balanceById.get(source.id)?.balanceMinor
                        ?? source.openingBalanceMinor;
                      const sourceShortfall = shortfallBySourceId.get(`${source.id}\0${source.currencyCode}`);
                      return (
                        <View key={source.id} style={styles.listRow}>
                          <View style={styles.rowDetails}>
                            <ThemedText type="smallBold">{source.name}</ThemedText>
                            <ThemedText type="small" themeColor="textSecondary">
                              {source.currencyCode}
                            </ThemedText>
                            {sourceShortfall && (
                              <ThemedText type="small" themeColor="warning">
                                {`Shortfall ${formatAmount(sourceShortfall.shortfallMinor, sourceShortfall.currencyCode)} (${formatAmount(sourceShortfall.committedMinor, sourceShortfall.currencyCode)} EMI in ${DEFAULT_COMMITMENT_HORIZON_DAYS}d)`}
                              </ThemedText>
                            )}
                          </View>
                          <ThemedText
                            type="smallBold"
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
                  <Card>
                    {recent.map((activity) => (
                      <Pressable
                        key={activity.id}
                        onPress={() => setDetailId(activity.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}>
                        <View style={styles.rowDetails}>
                          <ThemedText type="smallBold">
                            {activity.description ?? (activity.type === 'expense' ? 'Expense' : 'Adjustment')}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {formatActivityDate(activity.occurredAt)} · {activity.type}
                          </ThemedText>
                        </View>
                        <ThemedText
                          type="smallBold"
                          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                          {formatSignedAmount(
                            activity.amountMinor,
                            sources.find((s) => s.id === activity.sourceId)?.currencyCode ?? 'INR',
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
  privacyButton: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: Spacing.two,
    borderRadius: Radii.pill,
    borderWidth: 1,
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
  summaryRow: { flexDirection: 'row', gap: Spacing.two },
  stacked: { flexDirection: 'column' },
  summaryCard: { flex: 1, minWidth: 0, padding: Spacing.three },
  actions: { gap: Spacing.two },
  section: { gap: Spacing.two },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 44,
    paddingVertical: Spacing.two,
  },
  rowDetails: { flex: 1 },
});
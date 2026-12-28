import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddIncomeForm } from '@/components/expenses/add-income-form';
import { CashReconciliation } from '@/components/sources/cash-reconciliation';
import { ReconciliationHistory } from '@/components/sources/reconciliation-history';
import { SourceActionMenuModal } from '@/components/sources/source-action-menu-modal';
import { SourceDetailModal } from '@/components/sources/source-detail-modal';
import { SourceEditorForm } from '@/components/sources/source-editor-form';
import { SourceListCard } from '@/components/sources/source-list-card';
import { UpdateBalance } from '@/components/sources/update-balance';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppIcon } from '@/components/ui/app-icon';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DonutChart } from '@/components/ui/donut-chart';
import { EmptyState } from '@/components/ui/empty-state';
import { SortMenuModal, type SortMenuOption } from '@/components/ui/sort-menu-modal';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { useToast } from '@/components/ui/toast';
import { TransferForm } from '@/components/transfers/transfer-form';
import { Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createEmiScheduleRepository,
  type EmiSchedule,
} from '@/database/repositories/emi-schedules';
import {
  createMoneySourceRepository,
  type CreateMoneySource,
  type MoneySource,
  type SourceDetails,
} from '@/database/repositories/money-sources';
import { createSourceVisibilityRepository } from '@/database/repositories/source-visibility';
import {
  createTransactionRepository,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import {
  calculateBalancesForSources,
  calculateTrackedBalances,
} from '@/domain/balance';
import { buildBreakdownSegments } from '@/domain/chart-data';
import { useFocusAndRevisionReload } from '@/hooks/use-focus-and-revision-reload';
import { useTheme } from '@/hooks/use-theme';

type SourceSortOrder = 'default' | 'balance-desc' | 'balance-asc' | 'name-asc' | 'type';

const SOURCE_SORT_OPTIONS: readonly SortMenuOption<SourceSortOrder>[] = [
  { value: 'default', label: 'Default order' },
  { value: 'balance-desc', label: 'Balance (high → low)' },
  { value: 'balance-asc', label: 'Balance (low → high)' },
  { value: 'name-asc', label: 'Name (A → Z)' },
  { value: 'type', label: 'Type' },
];

const SOURCE_SORT_LABELS: Record<SourceSortOrder, string> = {
  default: 'Sort',
  'balance-desc': 'High → Low',
  'balance-asc': 'Low → High',
  'name-asc': 'A → Z',
  type: 'Type',
};

export default function SourcesScreen() {
  const theme = useTheme();
  const { showToast } = useToast();
  const { defaultCurrency, showHiddenSources, dataRevision, notifyDataChanged } = useAppPreferences();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const sourceVisibilityRepository = useMemo(
    () => createSourceVisibilityRepository(client),
    [client],
  );
  const transactionRepository = useMemo(
    () => createTransactionRepository(client),
    [client],
  );

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [activeEmis, setActiveEmis] = useState<EmiSchedule[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [sortOrder, setSortOrder] = useState<SourceSortOrder>('default');
  const [isSortMenuVisible, setSortMenuVisible] = useState(false);
  const [isAddVisible, setAddVisible] = useState(false);
  const [isIncomeVisible, setIncomeVisible] = useState(false);
  const [menuSourceId, setMenuSourceId] = useState<string | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [transferInitialFromId, setTransferInitialFromId] = useState<
    string | null | undefined
  >(undefined);
  const [confirmArchiveTarget, setConfirmArchiveTarget] = useState<MoneySource | null>(
    null,
  );
  const [pendingArchiveId, setPendingArchiveId] = useState<string | null>(null);
  const [pendingVisibilityId, setPendingVisibilityId] = useState<string | null>(null);
  const [updateTargetId, setUpdateTargetId] = useState<string | null>(null);
  const [historyTargetId, setHistoryTargetId] = useState<string | null>(null);

  const loadSourcesData = useCallback(
    (isCancelled?: () => boolean) => {
      return Promise.all([
        transactionRepository.listLedgerEntries(),
        sourceRepository.list({ includeArchived: true }),
        sourceVisibilityRepository.listHiddenIds(),
        emiRepository.list({ status: 'active' }),
      ])
        .then(([entries, sourceList, hiddenList, emiList]) => {
          if (isCancelled?.()) return;
          setSources(sourceList);
          setActiveEmis(emiList);
          setHiddenIds(hiddenList);
          setLedgerEntries(entries);
          setLoadError(null);
        })
        .catch((cause: unknown) => {
          if (isCancelled?.()) return;
          setLoadError(
            cause instanceof Error ? cause.message : 'Unable to load money sources.',
          );
        })
        .finally(() => {
          if (!isCancelled?.()) setIsLoading(false);
        });
    },
    [sourceRepository, sourceVisibilityRepository, transactionRepository, emiRepository],
  );

  useFocusAndRevisionReload(loadSourcesData, dataRevision);

  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);

  const balances = useMemo(
    () => calculateTrackedBalances(sources, ledgerEntries),
    [sources, ledgerEntries],
  );
  const activeSources = useMemo(
    () => sources.filter((source) => !source.isArchived),
    [sources],
  );
  const visibleOverviewSources = useMemo(
    () => activeSources.filter((source) => !hiddenSet.has(source.id)),
    [activeSources, hiddenSet],
  );
  const activeBalances = useMemo(
    () => calculateBalancesForSources(visibleOverviewSources, ledgerEntries),
    [visibleOverviewSources, ledgerEntries],
  );
  const balanceById = useMemo(
    () => new Map(balances.sources.map((balance) => [balance.sourceId, balance])),
    [balances],
  );
  const menuTarget = useMemo(
    () => sources.find((source) => source.id === menuSourceId) ?? null,
    [sources, menuSourceId],
  );
  const detailTarget = useMemo(
    () => sources.find((source) => source.id === detailTargetId) ?? null,
    [sources, detailTargetId],
  );
  const editTarget = useMemo(
    () => sources.find((source) => source.id === editTargetId) ?? null,
    [sources, editTargetId],
  );
  const updateTarget = useMemo(
    () => sources.find((source) => source.id === updateTargetId) ?? null,
    [sources, updateTargetId],
  );
  const historyTarget = useMemo(
    () => sources.find((source) => source.id === historyTargetId) ?? null,
    [sources, historyTargetId],
  );
  const visibleRows = useMemo(() => {
    const base = (showArchived ? sources : activeSources).filter(
      (source) => showHiddenSources || !hiddenSet.has(source.id),
    );
    if (sortOrder === 'default') return base;
    const copy = [...base];
    copy.sort((a, b) => {
      if (sortOrder === 'name-asc') return a.name.localeCompare(b.name);
      if (sortOrder === 'type') {
        const typeDiff = a.type.localeCompare(b.type);
        return typeDiff !== 0 ? typeDiff : a.name.localeCompare(b.name);
      }
      const balA = balanceById.get(a.id)?.balanceMinor ?? a.openingBalanceMinor;
      const balB = balanceById.get(b.id)?.balanceMinor ?? b.openingBalanceMinor;
      return sortOrder === 'balance-desc' ? balB - balA : balA - balB;
    });
    return copy;
  }, [showArchived, showHiddenSources, sources, activeSources, hiddenSet, sortOrder, balanceById]);
  const hasArchived = sources.some((source) => source.isArchived);
  const canTransfer = activeSources.length >= 2;
  const chartCurrency =
    visibleOverviewSources.find((source) => source.currencyCode === defaultCurrency)
      ?.currencyCode ??
    visibleOverviewSources[0]?.currencyCode ??
    defaultCurrency;
  const chartCurrencySources = useMemo(
    () => visibleOverviewSources.filter((source) => source.currencyCode === chartCurrency),
    [visibleOverviewSources, chartCurrency],
  );
  const hasNonPositiveInChart = useMemo(
    () =>
      chartCurrencySources.some(
        (source) =>
          (balanceById.get(source.id)?.balanceMinor ?? source.openingBalanceMinor) <= 0,
      ),
    [chartCurrencySources, balanceById],
  );
  const sourceMixChart = useMemo(
    () =>
      buildBreakdownSegments(
        chartCurrencySources.map((source) => ({
          id: source.id,
          label: source.name,
          valueMinor:
            balanceById.get(source.id)?.balanceMinor ?? source.openingBalanceMinor,
        })),
        { maxSegments: 5 },
      ),
    [chartCurrencySources, balanceById],
  );

  function refresh(notify = false) {
    setIsLoading(true);
    setLoadError(null);
    if (notify) notifyDataChanged();
    void loadSourcesData();
  }

  function handlePullRefresh() {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setLoadError(null);
    void loadSourcesData().finally(() => setIsRefreshing(false));
  }

  async function handleToggleHide(source: MoneySource) {
    if (pendingVisibilityId) return;
    setPendingVisibilityId(source.id);
    setActionError(null);
    try {
      const nextHidden = !hiddenSet.has(source.id);
      const updated = await sourceVisibilityRepository.setHidden(source.id, nextHidden);
      setHiddenIds(updated);
      notifyDataChanged();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : 'Unable to update source visibility.',
      );
    } finally {
      setPendingVisibilityId(null);
    }
  }

  async function handleConfirmArchive() {
    if (!confirmArchiveTarget || pendingArchiveId) return;
    const id = confirmArchiveTarget.id;
    setPendingArchiveId(id);
    setActionError(null);
    try {
      await sourceRepository.archive(id);
      setConfirmArchiveTarget(null);
      refresh(true);
    } catch (cause) {
      setConfirmArchiveTarget(null);
      setActionError(
        cause instanceof Error ? cause.message : 'Unable to archive this source.',
      );
    } finally {
      setPendingArchiveId(null);
    }
  }

  async function handleUnarchive(source: MoneySource) {
    if (pendingArchiveId) return;
    setPendingArchiveId(source.id);
    setActionError(null);
    try {
      await sourceRepository.unarchive(source.id);
      showToast(`"${source.name}" restored.`, 'positive');
      refresh(true);
    } catch (cause) {
      showToast(
        cause instanceof Error ? cause.message : 'Unable to unarchive this source.',
        'destructive',
      );
    } finally {
      setPendingArchiveId(null);
    }
  }

  async function handleCreate(input: CreateMoneySource) {
    await sourceRepository.create(input);
    refresh(true);
  }

  async function handleUpdate(id: string, input: SourceDetails) {
    await sourceRepository.updateDetails(id, input);
    refresh(true);
  }

  const confirmArchiveActiveEmiCount = useMemo(
    () =>
      confirmArchiveTarget
        ? activeEmis.filter((emi) => emi.sourceId === confirmArchiveTarget.id).length
        : 0,
    [confirmArchiveTarget, activeEmis],
  );

  const activeSourceTypes = useMemo(
    () => Array.from(new Set(visibleOverviewSources.map((s) => s.type))),
    [visibleOverviewSources],
  );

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
              <ThemedText type="title">Sources</ThemedText>
            </View>
            <Pressable
              onPress={() => setAddVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Add money source"
              style={({ pressed }) => [
                styles.topAddButton,
                { backgroundColor: theme.primary },
                pressed && styles.pressed,
              ]}>
              <AppIcon name="add" size={16} colorKey="primaryForeground" />
              <ThemedText type="smallBold" themeColor="primaryForeground">
                Add
              </ThemedText>
            </Pressable>
          </View>

          {isLoading && sources.length === 0 ? (
            <LoadingCard message="Loading money sources…" />
          ) : loadError ? (
            <ErrorCard message={loadError} onAction={() => refresh()} />
          ) : (
            <>
              {activeBalances.totals.length > 0 && (
                <View style={[styles.totalStrip, { borderBottomColor: theme.border }]}>
                  <View style={styles.totalLeft}>
                    <ThemedText type="small" themeColor="textSecondary">
                      Total balance
                    </ThemedText>
                    <View style={styles.avatarStack}>
                      {activeSourceTypes.slice(0, 4).map((type, idx) => (
                        <View
                          key={type}
                          style={[
                            styles.avatarBubble,
                            {
                              backgroundColor: theme.backgroundSelected,
                              borderColor: theme.background,
                              marginLeft: idx === 0 ? 0 : -8,
                            },
                          ]}>
                          <AppIcon name={type} size={13} colorKey="primary" />
                        </View>
                      ))}
                    </View>
                  </View>
                  <View style={styles.totalAmountsCol}>
                    {activeBalances.totals.map((total) => (
                      <ThemedText
                        key={total.currencyCode}
                        type="heading"
                        style={styles.tabularAmount}
                        accessibilityLabel={
                          isPrivacyEnabled ? 'Amount hidden' : undefined
                        }>
                        {formatAmount(total.totalMinor, total.currencyCode)}
                      </ThemedText>
                    ))}
                  </View>
                </View>
              )}

              {(activeSources.length > 0 || canTransfer || hasArchived) && (
                <View style={styles.utilityRow}>
                  <View style={styles.utilityActions}>
                    {activeSources.length > 0 && (
                      <Pressable
                        onPress={() => setIncomeVisible(true)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.utilityPill,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.border,
                          },
                          pressed && styles.pressed,
                        ]}>
                        <AppIcon name="income" size={14} colorKey="positive" />
                        <ThemedText type="smallBold" themeColor="positive">
                          Income
                        </ThemedText>
                      </Pressable>
                    )}
                    {canTransfer && (
                      <Pressable
                        onPress={() => setTransferInitialFromId(null)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.utilityPill,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.border,
                          },
                          pressed && styles.pressed,
                        ]}>
                        <AppIcon name="transfer" size={14} colorKey="primary" />
                        <ThemedText type="smallBold" themeColor="primary">
                          Transfer
                        </ThemedText>
                      </Pressable>
                    )}
                  </View>
                  <View style={styles.utilityTrailing}>
                    {visibleRows.length > 1 && (
                      <Pressable
                        onPress={() => setSortMenuVisible(true)}
                        accessibilityRole="button"
                        accessibilityLabel={`Sort sources, currently ${SOURCE_SORT_LABELS[sortOrder]}`}
                        style={({ pressed }) => [
                          styles.toggle,
                          pressed && styles.pressed,
                        ]}>
                        <AppIcon
                          name="filter"
                          size={13}
                          colorKey={sortOrder !== 'default' ? 'primary' : 'textSecondary'}
                        />
                        <ThemedText
                          type="label"
                          themeColor={sortOrder !== 'default' ? 'primary' : 'textSecondary'}>
                          {SOURCE_SORT_LABELS[sortOrder]}
                        </ThemedText>
                      </Pressable>
                    )}
                    {hasArchived && (
                      <Pressable
                        onPress={() => setShowArchived((value) => !value)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
                        <ThemedText type="label" themeColor="primary">
                          {showArchived ? 'Hide archived' : 'Show archived'}
                        </ThemedText>
                        <AppIcon
                          name={showArchived ? 'chevron-up' : 'chevron-down'}
                          size={14}
                          colorKey="primary"
                        />
                      </Pressable>
                    )}
                  </View>
                </View>
              )}

              {actionError && (
                <ThemedText themeColor="destructive" accessibilityRole="alert">
                  {actionError}
                </ThemedText>
              )}

              {visibleRows.length === 0 ? (
                <EmptyState
                  title="No sources yet"
                  description="Tap + Add above to track a bank account, cash, or wallet."
                />
              ) : (
                <>
                  <SourceListCard
                    sources={visibleRows}
                    balanceById={balanceById}
                    hiddenIds={hiddenSet}
                    onOpenDetail={setDetailTargetId}
                    onOpenMenu={setMenuSourceId}
                  />

                  {sourceMixChart.segments.length > 0 && (
                    <DonutChart
                      title="Sources breakdown"
                      subtitle={
                        activeBalances.totals.length > 1
                          ? hasNonPositiveInChart
                            ? `${chartCurrency} · positive balances`
                            : chartCurrency
                          : hasNonPositiveInChart
                            ? 'Positive balances only'
                            : undefined
                      }
                      segments={sourceMixChart.segments}
                      currencyCode={chartCurrency}
                      totalMinor={sourceMixChart.totalMinor}
                    />
                  )}
                </>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <SourceActionMenuModal
        target={menuTarget}
        isHidden={menuTarget ? hiddenSet.has(menuTarget.id) : false}
        isArchiving={menuTarget !== null && pendingArchiveId === menuTarget.id}
        onClose={() => setMenuSourceId(null)}
        onUpdateBalance={setUpdateTargetId}
        onEdit={setEditTargetId}
        onHistory={setHistoryTargetId}
        onToggleHide={(source) => {
          void handleToggleHide(source);
        }}
        onRequestArchive={setConfirmArchiveTarget}
        onUnarchive={(source) => {
          void handleUnarchive(source);
        }}
      />

      <SortMenuModal
        visible={isSortMenuVisible}
        title="Sort sources"
        options={SOURCE_SORT_OPTIONS}
        selectedValue={sortOrder}
        onSelect={setSortOrder}
        onClose={() => setSortMenuVisible(false)}
      />

      <ConfirmDialog
        visible={confirmArchiveTarget !== null}
        title="Archive money source?"
        message={
          confirmArchiveTarget
            ? confirmArchiveActiveEmiCount > 0
              ? `Are you sure you want to archive "${confirmArchiveTarget.name}"?\n\n${confirmArchiveActiveEmiCount} active ${confirmArchiveActiveEmiCount === 1 ? 'EMI uses' : 'EMIs use'} this source. Reassign ${confirmArchiveActiveEmiCount === 1 ? 'it' : 'them'} on the Due tab before marking paid.\n\nPast transactions stay in your history.`
              : `Are you sure you want to archive "${confirmArchiveTarget.name}"?\n\nPast transactions stay in your history. It will be hidden from future transfers and expenses.`
            : ''
        }
        confirmLabel={pendingArchiveId ? 'Archiving…' : 'Archive'}
        busy={pendingArchiveId !== null}
        onCancel={() => setConfirmArchiveTarget(null)}
        onConfirm={() => {
          void handleConfirmArchive();
        }}
      />

      {detailTarget && (
        <SourceDetailModal
          visible
          source={detailTarget}
          balanceMinor={
            balanceById.get(detailTarget.id)?.balanceMinor ??
            detailTarget.openingBalanceMinor
          }
          canTransfer={canTransfer}
          onClose={() => setDetailTargetId(null)}
          onEdit={() => {
            const id = detailTarget.id;
            setDetailTargetId(null);
            setEditTargetId(id);
          }}
          onUpdateBalance={() => {
            const id = detailTarget.id;
            setDetailTargetId(null);
            setUpdateTargetId(id);
          }}
          onTransfer={() => {
            const id = detailTarget.id;
            setDetailTargetId(null);
            setTransferInitialFromId(id);
          }}
          onHistory={() => {
            const id = detailTarget.id;
            setDetailTargetId(null);
            setHistoryTargetId(id);
          }}
        />
      )}

      {isAddVisible && (
        <SourceEditorForm
          mode="create"
          visible
          onClose={() => setAddVisible(false)}
          onCreate={handleCreate}
        />
      )}

      {editTarget && (
        <SourceEditorForm
          mode="edit"
          visible
          source={editTarget}
          onClose={() => setEditTargetId(null)}
          onUpdate={(details) => handleUpdate(editTarget.id, details)}
        />
      )}

      {isIncomeVisible && (
        <AddIncomeForm
          visible
          onClose={() => setIncomeVisible(false)}
          onSaved={() => {
            refresh(true);
          }}
        />
      )}

      {transferInitialFromId !== undefined && (
        <TransferForm
          initialFromId={transferInitialFromId}
          onClose={() => setTransferInitialFromId(undefined)}
          onSaved={() => {
            setTransferInitialFromId(undefined);
            refresh(true);
          }}
        />
      )}

      {updateTarget && updateTarget.type === 'cash' && (
        <CashReconciliation
          sourceId={updateTarget.id}
          sourceName={updateTarget.name}
          currencyCode={updateTarget.currencyCode}
          balanceMinor={
            balanceById.get(updateTarget.id)?.balanceMinor ??
            updateTarget.openingBalanceMinor
          }
          onClose={() => setUpdateTargetId(null)}
          onSaved={() => {
            setUpdateTargetId(null);
            refresh(true);
          }}
        />
      )}

      {updateTarget && updateTarget.type !== 'cash' && (
        <UpdateBalance
          sourceId={updateTarget.id}
          sourceName={updateTarget.name}
          currencyCode={updateTarget.currencyCode}
          balanceMinor={
            balanceById.get(updateTarget.id)?.balanceMinor ??
            updateTarget.openingBalanceMinor
          }
          onClose={() => setUpdateTargetId(null)}
          onSaved={() => {
            setUpdateTargetId(null);
            refresh(true);
          }}
        />
      )}

      {historyTarget && (
        <ReconciliationHistory
          sourceId={historyTarget.id}
          sourceName={historyTarget.name}
          currencyCode={historyTarget.currencyCode}
          onClose={() => setHistoryTargetId(null)}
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
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerText: { flex: 1, minWidth: 0 },
  topAddButton: {
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.small,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  totalStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  totalLeft: {
    gap: 6,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarBubble: {
    width: 26,
    height: 26,
    borderRadius: Radii.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalAmountsCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  utilityActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  utilityTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  utilityPill: {
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.small,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toggle: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.one,
  },
  pressed: { opacity: 0.72 },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

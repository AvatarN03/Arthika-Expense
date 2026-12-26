/**
 * Source history bottom drawer (`82%` height) with segmented tabs for:
 *  - `Transactions` (default): regular expenses, income, transfers & adjustments
 *  - `Reconciliations`: balance reconciliation / cash-count history
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { ActivityRow } from '@/components/activity/activity-row';
import { ExpenseDetailModal } from '@/components/expenses/expense-detail-modal';
import { AppIcon } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createReconciliationRepository,
  type Reconciliation,
} from '@/database/repositories/reconciliations';
import {
  createTransactionRepository,
  type Transaction,
} from '@/database/repositories/transactions';
import { useTheme } from '@/hooks/use-theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { formatIsoDateMedium } from '@/lib/date';
import { MASKED_AMOUNT } from '@/lib/money';

import { ThemedText } from '../themed-text';

type HistoryTab = 'transactions' | 'reconciliations';

type ReconciliationHistoryProps = {
  sourceId: string;
  sourceName: string;
  currencyCode: string;
  onClose: () => void;
};

export function ReconciliationHistory({
  sourceId,
  sourceName,
  currencyCode,
  onClose,
}: ReconciliationHistoryProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { isPrivacyEnabled, formatAmount, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const reconciliationRepo = useMemo(
    () => createReconciliationRepository(client),
    [client],
  );
  const transactionRepo = useMemo(
    () => createTransactionRepository(client),
    [client],
  );

  const [activeTab, setActiveTab] = useState<HistoryTab>('transactions');
  const [tabWidth, setTabWidth] = useState(0);
  const [slideAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: activeTab === 'transactions' ? 0 : 1,
      duration: reducedMotion ? 0 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeTab, reducedMotion, slideAnim]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [reconciliations, setReconciliations] = useState<Reconciliation[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      transactionRepo.list({ sourceId }),
      reconciliationRepo.list(sourceId),
    ])
      .then(([txList, recList]) => {
        if (!active) return;
        setTransactions(txList);
        setReconciliations(recList);
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setLoadError(
          cause instanceof Error ? cause.message : 'Unable to load source history.',
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sourceId, transactionRepo, reconciliationRepo, reloadTick]);

  return (
    <BottomDrawerSheet
      visible
      title="History"
      subtitle={sourceName}
      heightPct="82%"
      onClose={onClose}>
      <View style={styles.tabsWrap}>
        <View
          onLayout={(event) => {
            const inner = event.nativeEvent.layout.width - 8;
            if (inner > 0) setTabWidth(inner / 2);
          }}
          style={[
            styles.segmentedTrack,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}>
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.segmentedIndicator,
                {
                  width: tabWidth,
                  backgroundColor: theme.primary,
                  transform: [
                    {
                      translateX: slideAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, tabWidth],
                      }),
                    },
                  ],
                },
              ]}
            />
          )}
          {(
            [
              { key: 'transactions', label: 'Transactions' },
              { key: 'reconciliations', label: 'Reconciliations' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={styles.segmentedOption}>
                <ThemedText
                  type={active ? 'smallBold' : 'small'}
                  themeColor={active ? 'primaryForeground' : 'text'}>
                  {tab.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}>
        {isLoading ? (
          <LoadingCard message="Loading history…" />
        ) : loadError ? (
          <ErrorCard message={loadError} />
        ) : activeTab === 'transactions' ? (
          transactions.length === 0 ? (
            <EmptyState
              title="No transactions yet"
              description="Expenses, income, and transfers for this source will appear here."
            />
          ) : (
            <View style={styles.txList}>
              {transactions.map((item, index) => (
                <ActivityRow
                  key={item.id}
                  item={item}
                  currencyCode={currencyCode}
                  transferMeta={null}
                  showTransferDirectionSign
                  isFirst={index === 0}
                  isLast={index === transactions.length - 1}
                  onPress={() => setDetailId(item.id)}
                />
              ))}
            </View>
          )
        ) : reconciliations.length === 0 ? (
          <EmptyState
            title="No reconciliations yet"
            description="Balance updates and cash counts for this source will appear here."
          />
        ) : (
          <Card style={styles.listCard}>
            {reconciliations.map((rec, index) => {
              const diff = rec.differenceMinor;
              const diffColor =
                diff > 0
                  ? 'positive'
                  : diff < 0
                    ? 'destructive'
                    : 'textSecondary';
              const diffSign = diff > 0 ? '+' : diff < 0 ? '−' : '';
              const isLast = index === reconciliations.length - 1;

              return (
                <View
                  key={rec.id}
                  style={[
                    styles.row,
                    !isLast && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.border,
                    },
                  ]}>
                  <View style={styles.rowLeft}>
                    <ThemedText type="smallBold">
                      {formatIsoDateMedium(rec.createdAt)}
                    </ThemedText>

                    <View style={styles.balanceRow}>
                      <ThemedText
                        type="small"
                        themeColor="textSecondary"
                        style={styles.tabularAmount}
                        accessibilityLabel={
                          isPrivacyEnabled ? 'Amount hidden' : undefined
                        }>
                        {formatAmount(rec.previousBalanceMinor, currencyCode)}
                      </ThemedText>
                      <AppIcon name="arrow-right" size={14} colorKey="textSecondary" />
                      <ThemedText
                        type="small"
                        style={styles.tabularAmount}
                        accessibilityLabel={
                          isPrivacyEnabled ? 'Amount hidden' : undefined
                        }>
                        {formatAmount(rec.enteredBalanceMinor, currencyCode)}
                      </ThemedText>
                    </View>

                    {rec.reason ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        {rec.reason}
                      </ThemedText>
                    ) : null}
                  </View>

                  <View style={styles.diffCol}>
                    <ThemedText
                      type="smallBold"
                      themeColor={diffColor}
                      style={styles.tabularAmount}
                      accessibilityLabel={
                        isPrivacyEnabled ? 'Amount hidden' : undefined
                      }>
                      {isPrivacyEnabled
                        ? MASKED_AMOUNT
                        : diff === 0
                          ? 'No change'
                          : formatSignedAmount(
                              Math.abs(diff),
                              currencyCode,
                              diffSign,
                            )}
                    </ThemedText>
                    {diff !== 0 && (
                      <ThemedText type="small" themeColor="textSecondary">
                        {diff > 0 ? 'credited' : 'debited'}
                      </ThemedText>
                    )}
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </ScrollView>

      <ExpenseDetailModal
        key={detailId ?? 'none'}
        transactionId={detailId}
        onClose={() => setDetailId(null)}
        onUpdated={() => {
          setReloadTick((t) => t + 1);
        }}
        onVoided={() => {
          setDetailId(null);
          setReloadTick((t) => t + 1);
        }}
      />
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  tabsWrap: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two + 2,
    paddingBottom: Spacing.one,
  },
  segmentedTrack: {
    position: 'relative',
    flexDirection: 'row',
    borderRadius: Radii.medium,
    borderWidth: 1,
    padding: 4,
    overflow: 'hidden',
  },
  segmentedIndicator: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: Radii.small,
  },
  segmentedOption: {
    flex: 1,
    minHeight: 36,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  txList: {
    gap: 0,
  },
  listCard: { padding: 0, gap: 0, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  rowLeft: { flex: 1, gap: Spacing.one },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  diffCol: { alignItems: 'flex-end', gap: Spacing.half },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ExpenseDetailModal } from "@/components/expenses/expense-detail-modal";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { AmountDisplay } from "@/components/ui/amount-display";
import { IconBadge } from "@/components/ui/app-icon";
import { BreakdownBarChart } from "@/components/ui/breakdown-bar-chart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SectionHeader } from "@/components/ui/section-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { Radii, Spacing } from "@/constants/theme";
import { useAppPreferences } from "@/contexts/app-preferences-context";
import { usePrivacy } from "@/contexts/privacy-context";
import { useDatabase } from "@/database/database-provider";
import {
    createCategoryPreferencesRepository,
    DEFAULT_EXPENSE_CATEGORIES,
    mergeCategories,
} from "@/database/repositories/category-preferences";
import {
    createMoneySourceRepository,
    type MoneySource,
} from "@/database/repositories/money-sources";
import {
    createTransactionRepository,
    type Transaction,
    type TransactionType,
} from "@/database/repositories/transactions";
import {
    ACTIVITY_DATE_PRESETS,
    filterActivityTransactions,
    resolveActivityDateBounds,
    summarizeActivityTransactions,
    UNCATEGORIZED_FILTER_KEY,
    type ActivityDateRangePreset,
} from "@/domain/activity-filter";
import { buildBreakdownSegments } from "@/domain/chart-data";
import { useTheme } from "@/hooks/use-theme";
import { formatMinor } from "@/lib/money";

const typeLabel: Record<TransactionType, string> = {
  expense: "Expense",
  transfer: "Transfer",
  adjustment: "Adjustment",
};

const typeColor: Record<
  TransactionType,
  "destructive" | "primary" | "warning"
> = {
  expense: "destructive",
  transfer: "primary",
  adjustment: "warning",
};

/** Returns a human-readable title for a transaction row. */
function rowTitle(item: Transaction): string {
  if (item.isVoided) {
    return (item.description ?? typeLabel[item.type]) + " · Voided";
  }
  if (item.type === "adjustment") {
    const desc = item.description ?? "";
    if (desc === "Reconciliation adjustment" || desc === "") {
      return "Balance reconciliation";
    }
    if (desc.startsWith("Voided: ")) {
      return "Reversal: " + desc.slice("Voided: ".length);
    }
    return desc;
  }
  return (
    item.description ??
    (item.type === "expense" ? (item.category ?? "Expense") : typeLabel[item.type])
  );
}

/** Returns a subtitle line for a transaction row (below the title). */
function rowSubtitle(
  item: Transaction,
  transferMeta: string | null,
  sourceNameById: Map<string, string>,
  formatDate: (s: string) => string,
): string {
  if (transferMeta) return transferMeta;
  const date = formatDate(item.occurredAt);
  if (item.type === "adjustment") {
    const sourceName = sourceNameById.get(item.sourceId);
    return sourceName ? `${date} · ${sourceName}` : date;
  }
  const primaryTag = item.category ?? typeLabel[item.type];
  return item.paymentMethod
    ? `${date} · ${primaryTag} · ${item.paymentMethod}`
    : `${date} · ${primaryTag}`;
}

const filters: { key: "all" | TransactionType; label: string }[] = [
  { key: "all", label: "All" },
  { key: "expense", label: "Expenses" },
  { key: "transfer", label: "Transfers" },
  { key: "adjustment", label: "Adjustments" },
];

const datePresetLabels: Record<ActivityDateRangePreset, string> = {
  all: "All time",
  "this-month": "This month",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  custom: "Custom",
};

function formatActivityDate(occurredAt: string): string {
  const date = new Date(occurredAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export default function ActivityScreen() {
  const theme = useTheme();
  const { defaultCurrency } = useAppPreferences();
  const { isPrivacyEnabled, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const categoryRepository = useMemo(
    () => createCategoryPreferencesRepository(client),
    [client],
  );
  const sourceRepository = useMemo(
    () => createMoneySourceRepository(client),
    [client],
  );
  const transactionRepository = useMemo(
    () => createTransactionRepository(client),
    [client],
  );

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [sources, setSources] = useState<MoneySource[]>([]);
  const [categories, setCategories] = useState<string[]>([
    ...DEFAULT_EXPENSE_CATEGORIES,
  ]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<"all" | TransactionType>(
    "all",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [datePreset, setDatePreset] = useState<ActivityDateRangePreset>("all");
  const [customFromDate, setCustomFromDate] = useState("");
  const [customToDate, setCustomToDate] = useState("");
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const loadActivityData = useCallback(
    (isCancelled?: () => boolean) => {
      return Promise.all([
        transactionRepository.listByDateRange({}),
        sourceRepository.list({ includeArchived: true }),
        categoryRepository.listAll(),
      ])
        .then(([list, sourceList, loadedCategories]) => {
          if (isCancelled?.()) return;
          setTransactions(list);
          setSources(sourceList);
          setCategories(loadedCategories);
          setLoadError(null);
        })
        .catch((cause: unknown) => {
          if (isCancelled?.()) return;
          setLoadError(
            cause instanceof Error ? cause.message : "Unable to load activity.",
          );
        })
        .finally(() => {
          if (!isCancelled?.()) setIsLoading(false);
        });
    },
    [transactionRepository, sourceRepository, categoryRepository],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadActivityData(() => !active);
      return () => {
        active = false;
      };
    }, [loadActivityData]),
  );

  function refresh() {
    setIsLoading(true);
    setLoadError(null);
    void loadActivityData();
  }

  const currencyById = useMemo(
    () => new Map(sources.map((source) => [source.id, source.currencyCode])),
    [sources],
  );
  const sourceNameById = useMemo(
    () => new Map(sources.map((source) => [source.id, source.name])),
    [sources],
  );

  // For transfers, pair the debit and credit rows by transfer_id to show
  // "from X → to Y" and to keep each logical transfer visible once.
  const transferPairs = useMemo(() => {
    const byId = new Map<
      string,
      { from: string; to: string; transferId: string }
    >();
    for (const item of transactions) {
      if (item.type !== "transfer" || !item.transferId) continue;
      const existing = byId.get(item.transferId);
      if (!existing) {
        byId.set(item.transferId, {
          from: item.direction === "debit" ? item.sourceId : "",
          to: item.direction === "credit" ? item.sourceId : "",
          transferId: item.transferId,
        });
      } else {
        if (item.direction === "debit") existing.from = item.sourceId;
        if (item.direction === "credit") existing.to = item.sourceId;
      }
    }
    return byId;
  }, [transactions]);

  const availableCategories = useMemo(() => {
    const extras = transactions
      .map((item) => item.category)
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    return mergeCategories([...categories, ...extras]);
  }, [categories, transactions]);

  const dateBounds = useMemo(
    () => resolveActivityDateBounds(datePreset, customFromDate, customToDate),
    [datePreset, customFromDate, customToDate],
  );

  const baseFiltered = useMemo(
    () =>
      filterActivityTransactions(transactions, {
        query: searchQuery,
        type: "all",
        sourceId: selectedSourceId,
        category: selectedCategory,
        fromIso: dateBounds.fromIso,
        toIso: dateBounds.toIso,
        sourceNameById,
      }),
    [
      transactions,
      searchQuery,
      selectedSourceId,
      selectedCategory,
      dateBounds.fromIso,
      dateBounds.toIso,
      sourceNameById,
    ],
  );

  const visible = useMemo(
    () =>
      activeFilter === "all"
        ? baseFiltered
        : baseFiltered.filter((item) => item.type === activeFilter),
    [baseFiltered, activeFilter],
  );

  const periodSummary = useMemo(
    () => summarizeActivityTransactions(visible, currencyById),
    [visible, currencyById],
  );

  const activeAdvancedFilterCount =
    (datePreset !== "all" ? 1 : 0) +
    (selectedSourceId ? 1 : 0) +
    (selectedCategory ? 1 : 0);
  const hasAnyFilter =
    activeAdvancedFilterCount > 0 ||
    activeFilter !== "all" ||
    searchQuery.trim().length > 0;

  function resetAllFilters() {
    setActiveFilter("all");
    setSearchQuery("");
    setDatePreset("all");
    setCustomFromDate("");
    setCustomToDate("");
    setSelectedSourceId(null);
    setSelectedCategory(null);
  }

  const fallbackCurrency =
    sources.length === 1
      ? sources[0].currencyCode
      : (currencyById.get(visible[0]?.sourceId ?? "") ?? defaultCurrency);
  const categoryChartCurrency =
    periodSummary.spentByCurrency[0]?.currencyCode ?? fallbackCurrency;
  const categoryChart = useMemo(
    () =>
      buildBreakdownSegments(
        visible
          .filter(
            (tx) =>
              tx.type === "expense" &&
              tx.direction === "debit" &&
              !tx.isVoided &&
              (currencyById.get(tx.sourceId) ?? categoryChartCurrency) ===
                categoryChartCurrency,
          )
          .map((tx) => {
            const label = tx.category ?? "Uncategorized";
            return {
              id: label.toLowerCase(),
              label,
              valueMinor: tx.amountMinor,
            };
          }),
        { maxSegments: 5 },
      ),
    [visible, currencyById, categoryChartCurrency],
  );

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <ThemedText type="title">Activity</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Expenses, transfers, and adjustments.
            </ThemedText>
          </View>

          <Card variant="hero" style={styles.summaryCard}>
            {periodSummary.spentByCurrency.length === 0 ? (
              <AmountDisplay
                label={hasAnyFilter ? "Filtered expense total" : "Expense total"}
                amount={formatMinor(0, fallbackCurrency)}
                size="compact"
              />
            ) : (
              periodSummary.spentByCurrency.map((entry) => (
                <AmountDisplay
                  key={entry.currencyCode}
                  label={
                    periodSummary.spentByCurrency.length > 1
                      ? `${hasAnyFilter ? "Filtered expense total" : "Expense total"} · ${entry.currencyCode}`
                      : hasAnyFilter
                        ? "Filtered expense total"
                        : "Expense total"
                  }
                  amount={formatMinor(entry.spentMinor, entry.currencyCode)}
                  size="compact"
                />
              ))
            )}
            <ThemedText type="small" themeColor="textSecondary">
              {periodSummary.expenseCount} expense
              {periodSummary.expenseCount === 1 ? "" : "s"} ·{" "}
              {periodSummary.transferCount} transfer
              {periodSummary.transferCount === 1 ? "" : "s"} ·{" "}
              {periodSummary.adjustmentCount} adjustment
              {periodSummary.adjustmentCount === 1 ? "" : "s"}
            </ThemedText>
          </Card>

          {categoryChart.segments.length > 0 && (
            <BreakdownBarChart
              title={
                hasAnyFilter ? "Filtered spending split" : "Spending by category"
              }
              subtitle={categoryChartCurrency}
              segments={categoryChart.segments}
              currencyCode={categoryChartCurrency}
            />
          )}

          <View style={styles.searchRow}>
            <Input
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search notes, category, method, source..."
              accessibilityLabel="Search activity"
              style={styles.searchInput}
            />
            {searchQuery.trim().length > 0 && (
              <Pressable
                onPress={() => setSearchQuery("")}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={({ pressed }) => [
                  styles.filterChip,
                  { borderColor: theme.border, backgroundColor: theme.surface },
                  pressed && styles.pressed,
                ]}
              >
                <ThemedText type="smallBold" themeColor="primary">
                  Clear
                </ThemedText>
              </Pressable>
            )}
          </View>

          <View style={styles.filterRow}>
            {filters.map((filter) => {
              const selected = activeFilter === filter.key;
              const count =
                filter.key === "all"
                  ? baseFiltered.length
                  : baseFiltered.filter((item) => item.type === filter.key)
                      .length;
              return (
                <Pressable
                  key={filter.key}
                  onPress={() => setActiveFilter(filter.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.filterChip,
                    { borderColor: theme.border },
                    selected && {
                      backgroundColor: theme.primary,
                      borderColor: theme.primary,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText
                    type="small"
                    themeColor={selected ? "primaryForeground" : "text"}
                  >
                    {filter.label} ({count})
                  </ThemedText>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setShowFiltersPanel((value) => !value)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showFiltersPanel }}
              style={({ pressed }) => [
                styles.filterChip,
                {
                  borderColor:
                    activeAdvancedFilterCount > 0 ? theme.primary : theme.border,
                  backgroundColor:
                    activeAdvancedFilterCount > 0
                      ? theme.backgroundElement
                      : theme.surface,
                },
                pressed && styles.pressed,
              ]}
            >
              <ThemedText
                type="smallBold"
                themeColor={
                  activeAdvancedFilterCount > 0 ? "primary" : "text"
                }
              >
                {activeAdvancedFilterCount > 0
                  ? `Filters (${activeAdvancedFilterCount})`
                  : showFiltersPanel
                    ? "Hide filters"
                    : "More filters"}
              </ThemedText>
            </Pressable>
            {hasAnyFilter && (
              <Pressable
                onPress={resetAllFilters}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.filterChip,
                  { borderColor: theme.border },
                  pressed && styles.pressed,
                ]}
              >
                <ThemedText type="smallBold" themeColor="primary">
                  Reset
                </ThemedText>
              </Pressable>
            )}
          </View>

          {showFiltersPanel && (
            <Card style={styles.filtersCard}>
              <View style={styles.filterGroup}>
                <ThemedText type="label" themeColor="textSecondary">
                  Date range
                </ThemedText>
                <View style={styles.filterRow}>
                  {ACTIVITY_DATE_PRESETS.map((preset) => {
                    const selected = datePreset === preset;
                    return (
                      <Pressable
                        key={preset}
                        onPress={() => setDatePreset(preset)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        style={({ pressed }) => [
                          styles.filterChip,
                          { borderColor: theme.border },
                          selected && {
                            backgroundColor: theme.primary,
                            borderColor: theme.primary,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? "primaryForeground" : "text"}
                        >
                          {datePresetLabels[preset]}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                {datePreset === "custom" && (
                  <View style={styles.customDateRow}>
                    <Input
                      value={customFromDate}
                      onChangeText={setCustomFromDate}
                      placeholder="From YYYY-MM-DD"
                      accessibilityLabel="Filter from date"
                      style={styles.customDateInput}
                    />
                    <Input
                      value={customToDate}
                      onChangeText={setCustomToDate}
                      placeholder="To YYYY-MM-DD"
                      accessibilityLabel="Filter to date"
                      style={styles.customDateInput}
                    />
                  </View>
                )}
                {dateBounds.error && (
                  <ThemedText
                    type="small"
                    themeColor="destructive"
                    accessibilityRole="alert"
                  >
                    {dateBounds.error}
                  </ThemedText>
                )}
              </View>

              <View style={styles.filterGroup}>
                <ThemedText type="label" themeColor="textSecondary">
                  Category
                </ThemedText>
                <View style={styles.filterRow}>
                  <Pressable
                    onPress={() => setSelectedCategory(null)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selectedCategory === null }}
                    style={({ pressed }) => [
                      styles.filterChip,
                      { borderColor: theme.border },
                      selectedCategory === null && {
                        backgroundColor: theme.primary,
                        borderColor: theme.primary,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <ThemedText
                      type="small"
                      themeColor={
                        selectedCategory === null ? "primaryForeground" : "text"
                      }
                    >
                      All
                    </ThemedText>
                  </Pressable>
                  {availableCategories.map((cat) => {
                    const selected =
                      selectedCategory?.toLowerCase() === cat.toLowerCase();
                    return (
                      <Pressable
                        key={cat}
                        onPress={() =>
                          setSelectedCategory(selected ? null : cat)
                        }
                        accessibilityRole="radio"
                        accessibilityState={{ checked: selected }}
                        style={({ pressed }) => [
                          styles.filterChip,
                          { borderColor: theme.border },
                          selected && {
                            backgroundColor: theme.primary,
                            borderColor: theme.primary,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? "primaryForeground" : "text"}
                        >
                          {cat}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() =>
                      setSelectedCategory(
                        selectedCategory === UNCATEGORIZED_FILTER_KEY
                          ? null
                          : UNCATEGORIZED_FILTER_KEY,
                      )
                    }
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: selectedCategory === UNCATEGORIZED_FILTER_KEY,
                    }}
                    style={({ pressed }) => [
                      styles.filterChip,
                      { borderColor: theme.border },
                      selectedCategory === UNCATEGORIZED_FILTER_KEY && {
                        backgroundColor: theme.primary,
                        borderColor: theme.primary,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <ThemedText
                      type="small"
                      themeColor={
                        selectedCategory === UNCATEGORIZED_FILTER_KEY
                          ? "primaryForeground"
                          : "text"
                      }
                    >
                      Uncategorized
                    </ThemedText>
                  </Pressable>
                </View>
              </View>

              {sources.length > 0 && (
                <View style={styles.filterGroup}>
                  <ThemedText type="label" themeColor="textSecondary">
                    Money source
                  </ThemedText>
                  <View style={styles.filterRow}>
                    <Pressable
                      onPress={() => setSelectedSourceId(null)}
                      accessibilityRole="radio"
                      accessibilityState={{
                        checked: selectedSourceId === null,
                      }}
                      style={({ pressed }) => [
                        styles.filterChip,
                        { borderColor: theme.border },
                        selectedSourceId === null && {
                          backgroundColor: theme.primary,
                          borderColor: theme.primary,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <ThemedText
                        type="small"
                        themeColor={
                          selectedSourceId === null
                            ? "primaryForeground"
                            : "text"
                        }
                      >
                        All sources
                      </ThemedText>
                    </Pressable>
                    {sources.map((src) => {
                      const selected = selectedSourceId === src.id;
                      return (
                        <Pressable
                          key={src.id}
                          onPress={() =>
                            setSelectedSourceId(selected ? null : src.id)
                          }
                          accessibilityRole="radio"
                          accessibilityState={{ checked: selected }}
                          style={({ pressed }) => [
                            styles.filterChip,
                            { borderColor: theme.border },
                            selected && {
                              backgroundColor: theme.primary,
                              borderColor: theme.primary,
                            },
                            pressed && styles.pressed,
                          ]}
                        >
                          <ThemedText
                            type="small"
                            themeColor={
                              selected ? "primaryForeground" : "text"
                            }
                          >
                            {src.name}
                            {src.isArchived ? " (Archived)" : ""}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </Card>
          )}

          {isLoading && transactions.length === 0 ? (
            <Card style={styles.messageCard}>
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.primary} />
                <ThemedText type="small" themeColor="textSecondary">
                  Loading activity…
                </ThemedText>
              </View>
            </Card>
          ) : loadError ? (
            <Card style={styles.messageCard}>
              <ThemedText themeColor="destructive" accessibilityRole="alert">
                {loadError}
              </ThemedText>
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" themeColor="primary">
                  Try again
                </ThemedText>
              </Pressable>
            </Card>
          ) : (
            <View style={styles.section}>
              <SectionHeader
                title="History"
                subtitle={
                  isLoading
                    ? "Refreshing…"
                    : `${visible.length} record${visible.length === 1 ? "" : "s"}`
                }
              />

              {visible.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <EmptyState
                    title={hasAnyFilter ? "No matching activity" : "No activity"}
                    description={
                      hasAnyFilter
                        ? "Try clearing your search or expanding your date, category, or source filters."
                        : "Recorded expenses, transfers, and adjustments will appear here."
                    }
                  />
                  {hasAnyFilter && (
                    <Button
                      label="Reset filters"
                      variant="secondary"
                      onPress={resetAllFilters}
                    />
                  )}
                </View>
              ) : (
                <Card style={styles.listCard}>
                  {visible.map((item, index) => {
                    const isTransfer = item.type === "transfer";
                    const pair =
                      isTransfer && item.transferId
                        ? transferPairs.get(item.transferId)
                        : undefined;
                    const transferMeta =
                      isTransfer && pair
                        ? `${sourceNameById.get(pair.from) ?? pair.from} → ${sourceNameById.get(pair.to) ?? pair.to}`
                        : null;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => setDetailId(item.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.row,
                          index < visible.length - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: theme.border,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.rowLeft}>
                          <IconBadge
                            name={item.type}
                            colorKey={typeColor[item.type]}
                          />
                          <View style={styles.rowDetails}>
                            <View style={styles.rowTitleLine}>
                              <ThemedText type="smallBold">
                                {rowTitle(item)}
                              </ThemedText>
                              {item.category && (
                                <StatusBadge
                                  label={item.category}
                                  tone="neutral"
                                />
                              )}
                              {item.isVoided && (
                                <StatusBadge label="Voided" tone="destructive" />
                              )}
                            </View>
                            <ThemedText type="small" themeColor="textSecondary">
                              {rowSubtitle(
                                item,
                                transferMeta,
                                sourceNameById,
                                formatActivityDate,
                              )}
                            </ThemedText>
                          </View>
                        </View>
                        <ThemedText
                          type="smallBold"
                          themeColor={
                            item.direction === "credit"
                              ? "positive"
                              : "destructive"
                          }
                          style={styles.tabularAmount}
                          accessibilityLabel={
                            isPrivacyEnabled ? "Amount hidden" : undefined
                          }
                        >
                          {formatSignedAmount(
                            item.amountMinor,
                            currencyById.get(item.sourceId) ?? defaultCurrency,
                            item.direction === "debit" ? "−" : "+",
                          )}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </Card>
              )}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
      <ExpenseDetailModal
        key={detailId ?? "none"}
        transactionId={detailId}
        onClose={() => setDetailId(null)}
        onVoided={refresh}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    gap: Spacing.four,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  header: { gap: Spacing.one },
  summaryCard: { gap: Spacing.two },
  searchRow: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  searchInput: { flex: 1 },
  filtersCard: { gap: Spacing.three },
  filterGroup: { gap: Spacing.one },
  customDateRow: { flexDirection: "row", gap: Spacing.two },
  customDateInput: { flex: 1 },
  emptyWrap: { gap: Spacing.two },
  messageCard: { gap: Spacing.three, alignItems: "flex-start" },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  retryButton: { minHeight: 44, justifyContent: "center" },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  filterChip: {
    minHeight: 44,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  pressed: { opacity: 0.72 },
  section: { gap: Spacing.two },
  listCard: { padding: 0, gap: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
    minHeight: 56,
    padding: Spacing.three,
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    flex: 1,
  },
  rowDetails: { flex: 1, gap: Spacing.half },
  rowTitleLine: { flexDirection: "row", alignItems: "center", gap: Spacing.two, flexWrap: "wrap" },
  tabularAmount: { fontVariant: ["tabular-nums"] },
});

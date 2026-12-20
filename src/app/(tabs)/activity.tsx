import { useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActivityRow } from '@/components/activity/activity-row';
import {
  ALL_TIME_FILTER,
  DateRangeFilterModal,
  formatDateFilterLabel,
  resolveDateFilterBounds,
  type ActivityDateFilter,
} from '@/components/activity/date-range-filter-modal';
import { ExpenseDetailModal } from '@/components/expenses/expense-detail-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AppIcon } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorCard, LoadingCard } from '@/components/ui/state-cards';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { useDatabase } from '@/database/database-provider';
import {
  createCategoryPreferencesRepository,
  DEFAULT_EXPENSE_CATEGORIES,
} from '@/database/repositories/category-preferences';
import {
  createMoneySourceRepository,
  type MoneySource,
} from '@/database/repositories/money-sources';
import {
  createTransactionRepository,
  type Transaction,
  type TransactionType,
} from '@/database/repositories/transactions';
import {
  collapsePairedTransfers,
  filterActivityTransactions,
  groupTransactionsByDate,
  type ActivityDateSection,
} from '@/domain/activity-filter';
import { useFocusAndRevisionReload } from '@/hooks/use-focus-and-revision-reload';
import { useTheme } from '@/hooks/use-theme';

const PAGE_SIZE = 25;

const TYPE_FILTER_OPTIONS: readonly { value: 'all' | TransactionType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'adjustment', label: 'Adjustment' },
];

export default function ActivityScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ category?: string }>();
  const { defaultCurrency, dataRevision, notifyDataChanged } = useAppPreferences();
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
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const loadedCountRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedType, setSelectedType] = useState<'all' | TransactionType>('all');
  const [isTypeMenuVisible, setTypeMenuVisible] = useState(false);
  const [dateFilter, setDateFilter] = useState<ActivityDateFilter>(ALL_TIME_FILTER);
  const [isDateFilterVisible, setDateFilterVisible] = useState(false);
  const routeCategory =
    typeof params.category === 'string' && params.category.trim()
      ? params.category.trim()
      : null;
  const [lastRouteCategory, setLastRouteCategory] = useState<string | null>(routeCategory);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(routeCategory);
  const [detailId, setDetailId] = useState<string | null>(null);

  if (routeCategory !== lastRouteCategory) {
    setLastRouteCategory(routeCategory);
    if (routeCategory !== null) {
      setSelectedCategory(routeCategory);
    }
  }

  const dateBounds = useMemo(
    () => resolveDateFilterBounds(dateFilter),
    [dateFilter],
  );

  const loadActivityData = useCallback(
    (isCancelled?: () => boolean) => {
      return Promise.all([
        transactionRepository.listByDateRange({
          ...dateBounds,
          type: selectedType === 'all' ? undefined : selectedType,
          limit: PAGE_SIZE,
          offset: 0,
        }),
        sourceRepository.list({ includeArchived: true }),
        categoryRepository.listAll(),
      ])
        .then(([list, sourceList, loadedCategories]) => {
          if (isCancelled?.()) return;
          setTransactions(list);
          loadedCountRef.current = list.length;
          setHasMore(list.length === PAGE_SIZE);
          setSources(sourceList);
          setCategories(loadedCategories);
          setLoadError(null);
        })
        .catch((cause: unknown) => {
          if (isCancelled?.()) return;
          setLoadError(
            cause instanceof Error ? cause.message : 'Unable to load activity.',
          );
        })
        .finally(() => {
          if (!isCancelled?.()) setIsLoading(false);
        });
    },
    [transactionRepository, sourceRepository, categoryRepository, selectedType, dateBounds],
  );

  useFocusAndRevisionReload(loadActivityData, dataRevision);

  const loadMore = useCallback(() => {
    if (isLoading || loadingMoreRef.current || !hasMore) return;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    const offset = loadedCountRef.current;
    transactionRepository
      .listByDateRange({
        ...dateBounds,
        type: selectedType === 'all' ? undefined : selectedType,
        limit: PAGE_SIZE,
        offset,
      })
      .then((nextPage) => {
        loadedCountRef.current = offset + nextPage.length;
        setHasMore(nextPage.length === PAGE_SIZE);
        setTransactions((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const merged = [...prev];
          for (const item of nextPage) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
      })
      .catch(() => {
        // Keep current loaded rows visible if pagination fails transiently.
      })
      .finally(() => {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      });
  }, [hasMore, isLoading, selectedType, dateBounds, transactionRepository]);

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

  const transferPairs = useMemo(() => {
    const byId = new Map<
      string,
      { from: string; to: string; transferId: string }
    >();
    for (const item of transactions) {
      if (item.type !== 'transfer' || !item.transferId) continue;
      const existing = byId.get(item.transferId);
      if (!existing) {
        byId.set(item.transferId, {
          from: item.direction === 'debit' ? item.sourceId : '',
          to: item.direction === 'credit' ? item.sourceId : '',
          transferId: item.transferId,
        });
      } else {
        if (item.direction === 'debit') existing.from = item.sourceId;
        if (item.direction === 'credit') existing.to = item.sourceId;
      }
    }
    return byId;
  }, [transactions]);

  const activeCategory = useMemo(() => {
    if (!selectedCategory) return null;
    const match = categories.find(
      (cat) => cat.toLowerCase() === selectedCategory.toLowerCase(),
    );
    return match ?? null;
  }, [categories, selectedCategory]);

  const categoryOptions = useMemo(
    () => [
      { key: '__all__', value: null as string | null, label: 'All' },
      ...categories.map((cat) => ({ key: cat, value: cat, label: cat })),
    ],
    [categories],
  );

  const visible = useMemo(
    () =>
      collapsePairedTransfers(
        filterActivityTransactions(transactions, {
          query: searchQuery,
          type: selectedType,
          category: activeCategory,
          sourceNameById,
        }),
      ),
    [transactions, searchQuery, selectedType, activeCategory, sourceNameById],
  );

  const sections = useMemo<ActivityDateSection[]>(
    () => groupTransactionsByDate(visible),
    [visible],
  );

  const hasAnyFilter =
    selectedType !== 'all' ||
    activeCategory !== null ||
    dateFilter.preset !== 'all' ||
    searchQuery.trim().length > 0;

  function resetFilters() {
    setSearchQuery('');
    setSelectedType('all');
    setSelectedCategory(null);
    setDateFilter(ALL_TIME_FILTER);
  }

  const isBlockingInitialLoad = isLoading && transactions.length === 0;
  const listSections = isBlockingInitialLoad || loadError ? [] : sections;

  const listEmptyElement = isBlockingInitialLoad ? (
    <LoadingCard message="Loading activity…" />
  ) : loadError ? (
    <ErrorCard message={loadError} onAction={refresh} />
  ) : (
    <View style={styles.emptyWrap}>
      <EmptyState
        title={hasAnyFilter ? 'No matching activity' : 'No activity yet'}
        description={
          hasAnyFilter
            ? 'Try a different search term or clear the category filter.'
            : 'Recorded expenses, transfers, and adjustments will appear here.'
        }
      />
      {hasAnyFilter && (
        <Button
          label="Clear filters"
          variant="secondary"
          onPress={resetFilters}
        />
      )}
    </View>
  );

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={['left', 'right']} style={styles.screen}>
        <View style={styles.topBar}>
          <View style={styles.headerRow}>
            <ThemedText type="title">Activity</ThemedText>
            <View style={styles.headerMeta}>
              {hasAnyFilter && (
                <Pressable
                  onPress={resetFilters}
                  accessibilityRole="button"
                  accessibilityLabel="Clear all filters"
                  hitSlop={6}
                  style={({ pressed }) => [pressed && styles.pressed]}>
                  <ThemedText type="label" themeColor="primary">
                    Reset
                  </ThemedText>
                </Pressable>
              )}
              <Pressable
                onPress={() => setDateFilterVisible(true)}
                accessibilityRole="button"
                accessibilityLabel={`Filter by date, currently ${formatDateFilterLabel(dateFilter)}`}
                hitSlop={4}
                style={({ pressed }) => [
                  styles.dateFilterPill,
                  {
                    backgroundColor:
                      dateFilter.preset !== 'all'
                        ? theme.backgroundSelected
                        : theme.surface,
                    borderColor: theme.primary,
                  },
                  pressed && styles.pressed,
                ]}>
                <AppIcon name="calendar" size={13} colorKey="primary" />
                <ThemedText type="label" themeColor="primary" numberOfLines={1}>
                  {formatDateFilterLabel(dateFilter)}
                </ThemedText>
                <AppIcon name="chevron-down" size={12} colorKey="primary" />
              </Pressable>
            </View>
          </View>

          <View style={styles.searchRow}>
            <View
              style={[
                styles.searchBox,
                {
                  backgroundColor: theme.surface,
                  borderColor: searchFocused ? theme.primary : theme.border,
                },
              ]}>
              <AppIcon
                name="search"
                size={16}
                colorKey={searchFocused ? 'primary' : 'textSecondary'}
              />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search notes, category, source..."
                placeholderTextColor={theme.textSecondary}
                selectionColor={theme.primary}
                returnKeyType="search"
                accessibilityLabel="Search activity"
                style={[styles.searchInput, { color: theme.text }]}
              />
              {searchQuery.length > 0 && (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={8}
                  style={({ pressed }) => [styles.clearSearchBtn, pressed && styles.pressed]}>
                  <AppIcon name="close" size={15} colorKey="textSecondary" />
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={() => setTypeMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={`Filter by type, currently ${TYPE_FILTER_OPTIONS.find((o) => o.value === selectedType)?.label ?? 'All'}`}
              style={({ pressed }) => [
                styles.typeFilterButton,
                {
                  backgroundColor:
                    selectedType !== 'all' ? theme.backgroundSelected : theme.surface,
                  borderColor: selectedType !== 'all' ? theme.primary : theme.border,
                },
                pressed && styles.pressed,
              ]}>
              <AppIcon
                name="filter"
                size={14}
                colorKey={selectedType !== 'all' ? 'primary' : 'textSecondary'}
              />
              <ThemedText
                type="label"
                themeColor={selectedType !== 'all' ? 'primary' : 'textSecondary'}
                numberOfLines={1}>
                {TYPE_FILTER_OPTIONS.find((o) => o.value === selectedType)?.label ?? 'All'}
              </ThemedText>
              <AppIcon
                name="chevron-down"
                size={12}
                colorKey={selectedType !== 'all' ? 'primary' : 'textSecondary'}
              />
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryList}>
            {categoryOptions.map((option) => {
              const selected =
                option.value === null
                  ? activeCategory === null
                  : activeCategory?.toLowerCase() === option.value.toLowerCase();
              return (
                <Pressable
                  key={option.key}
                  onPress={() => {
                    if (option.value === null) {
                      setSelectedCategory(null);
                    } else {
                      setSelectedCategory(selected ? null : option.value);
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 4, bottom: 4 }}
                  style={({ pressed }) => [
                    styles.categoryChip,
                    {
                      backgroundColor: selected ? theme.primary : theme.surface,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    type="label"
                    themeColor={selected ? 'primaryForeground' : 'textSecondary'}
                    numberOfLines={1}>
                    {option.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <SectionList
          sections={listSections}
          keyExtractor={(item) => item.id}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={16}
          windowSize={7}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={listEmptyElement}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerWrap}>
                <ActivityIndicator size="small" color={theme.primary} />
                <ThemedText type="label" themeColor="textSecondary">
                  Loading older entries…
                </ThemedText>
              </View>
            ) : hasMore && !isBlockingInitialLoad && !loadError ? (
              <Pressable
                onPress={loadMore}
                accessibilityRole="button"
                accessibilityLabel="Load older entries"
                style={({ pressed }) => [
                  styles.loadMoreButton,
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="label" themeColor="primary">
                  Load older entries
                </ThemedText>
              </Pressable>
            ) : !isBlockingInitialLoad &&
              !loadError &&
              transactions.length > PAGE_SIZE ? (
              <View style={styles.footerWrap}>
                <ThemedText type="label" themeColor="textSecondary">
                  Showing all entries
                </ThemedText>
              </View>
            ) : undefined
          }
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <ThemedText type="label" themeColor="textSecondary">
                {section.title}
              </ThemedText>
              <ThemedText type="label" themeColor="textSecondary">
                {section.data.length}
              </ThemedText>
            </View>
          )}
          renderItem={({ item, index, section }) => {
            const pair =
              item.type === 'transfer' && item.transferId
                ? transferPairs.get(item.transferId)
                : undefined;
            const transferMeta = pair
              ? `${sourceNameById.get(pair.from) ?? pair.from} → ${sourceNameById.get(pair.to) ?? pair.to}`
              : null;
            return (
              <ActivityRow
                item={item}
                currencyCode={currencyById.get(item.sourceId) ?? defaultCurrency}
                transferMeta={transferMeta}
                sourceName={sourceNameById.get(item.sourceId)}
                showTransferDirectionSign={false}
                isFirst={index === 0}
                isLast={index === section.data.length - 1}
                onPress={() => setDetailId(item.id)}
              />
            );
          }}
        />
      </SafeAreaView>

      <ExpenseDetailModal
        key={detailId ?? 'none'}
        transactionId={detailId}
        onClose={() => setDetailId(null)}
        onVoided={() => {
          notifyDataChanged();
          refresh();
        }}
      />

      <DateRangeFilterModal
        visible={isDateFilterVisible}
        value={dateFilter}
        onApply={setDateFilter}
        onClose={() => setDateFilterVisible(false)}
      />

      <Modal
        visible={isTypeMenuVisible}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setTypeMenuVisible(false)}>
        <Pressable
          style={[styles.typeBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setTypeMenuVisible(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.typeMenuCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View
              style={[
                styles.typeMenuHeader,
                {
                  backgroundColor: theme.backgroundElement,
                  borderBottomColor: theme.border,
                },
              ]}>
              <ThemedText type="smallBold">Transaction type</ThemedText>
            </View>
            {TYPE_FILTER_OPTIONS.map((option, index) => {
              const selected = selectedType === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setSelectedType(option.value);
                    setTypeMenuVisible(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.typeMenuOption,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.border,
                    },
                    selected && { backgroundColor: theme.backgroundSelected },
                    pressed && !selected && { backgroundColor: theme.backgroundElement },
                  ]}>
                  <ThemedText
                    type={selected ? 'smallBold' : 'small'}
                    themeColor={selected ? 'primary' : 'text'}>
                    {option.label}
                  </ThemedText>
                  {selected && (
                    <View
                      style={[
                        styles.typeMenuDot,
                        { backgroundColor: theme.primary },
                      ]}
                    />
                  )}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    gap: Spacing.two + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  dateFilterPill: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.two + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 190,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  searchBox: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  typeFilterButton: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamilies.medium,
    fontSize: 15,
    paddingVertical: Spacing.two,
  },
  clearSearchBtn: {
    width: 26,
    height: 26,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryList: {
    gap: Spacing.one + 2,
    paddingRight: Spacing.two,
  },
  categoryChip: {
    minHeight: 34,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: 6,
  },
  typeBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  typeMenuCard: {
    width: '100%',
    maxWidth: 280,
    borderRadius: Radii.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  typeMenuHeader: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  typeMenuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
  },
  typeMenuDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  listContent: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.six,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.three,
    paddingBottom: Spacing.one + 2,
    paddingHorizontal: Spacing.one,
  },
  emptyWrap: {
    paddingTop: Spacing.three,
    gap: Spacing.two,
  },
  footerWrap: {
    paddingVertical: Spacing.four,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  loadMoreButton: {
    paddingVertical: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
});

import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CashReconciliation } from "@/components/sources/cash-reconciliation";
import { ReconciliationHistory } from "@/components/sources/reconciliation-history";
import { SourceDetailModal } from "@/components/sources/source-detail-modal";
import { UpdateBalance } from "@/components/sources/update-balance";
import { TransferForm } from "@/components/transfers/transfer-form";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { AppIcon } from "@/components/ui/app-icon";
import { BreakdownBarChart } from "@/components/ui/breakdown-bar-chart";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/ui/status-badge";
import { Radii, Spacing } from "@/constants/theme";
import { useAppPreferences } from "@/contexts/app-preferences-context";
import { usePrivacy } from "@/contexts/privacy-context";
import { useDatabase } from "@/database/database-provider";
import { COMMON_CURRENCIES } from "@/database/repositories/display-preferences";
import {
  createMoneySourceRepository,
  type CreateMoneySource,
  type MoneySource,
  type MoneySourceType,
  type SourceDetails,
} from "@/database/repositories/money-sources";
import { createSourceVisibilityRepository } from "@/database/repositories/source-visibility";
import {
  createTransactionRepository,
  type TransactionLedgerEntry,
} from "@/database/repositories/transactions";
import { calculateTrackedBalances } from "@/domain/balance";
import { buildBreakdownSegments } from "@/domain/chart-data";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useTheme } from "@/hooks/use-theme";
import { parseMajorToMinor } from "@/lib/money";

const typeLabel: Record<MoneySourceType, string> = {
  bank: "Bank",
  cash: "Cash",
  wallet: "Wallet",
};

export default function SourcesScreen() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { defaultCurrency, notifyDataChanged } = useAppPreferences();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const client = useDatabase();
  const sourceRepository = useMemo(
    () => createMoneySourceRepository(client),
    [client],
  );
  const sourceVisibilityRepository = useMemo(
    () => createSourceVisibilityRepository(client),
    [client],
  );
  const transactionRepository = useMemo(
    () => createTransactionRepository(client),
    [client],
  );

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [isAddVisible, setAddVisible] = useState(false);
  const [menuSourceId, setMenuSourceId] = useState<string | null>(null);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [detailTargetId, setDetailTargetId] = useState<string | null>(null);
  const [transferInitialFromId, setTransferInitialFromId] = useState<string | null | undefined>(
    undefined,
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
      ])
        .then(([entries, sourceList, hiddenList]) => {
          if (isCancelled?.()) return;
          setSources(sourceList);
          setHiddenIds(hiddenList);
          setLedgerEntries(entries);
          setLoadError(null);
        })
        .catch((cause: unknown) => {
          if (isCancelled?.()) return;
          setLoadError(
            cause instanceof Error
              ? cause.message
              : "Unable to load money sources.",
          );
        })
        .finally(() => {
          if (!isCancelled?.()) setIsLoading(false);
        });
    },
    [sourceRepository, sourceVisibilityRepository, transactionRepository],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadSourcesData(() => !active);
      return () => {
        active = false;
      };
    }, [loadSourcesData]),
  );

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
  const activeBalances = useMemo(() => {
    const ids = new Set(visibleOverviewSources.map((source) => source.id));
    return calculateTrackedBalances(
      visibleOverviewSources,
      ledgerEntries.filter((entry) => ids.has(entry.sourceId)),
    );
  }, [visibleOverviewSources, ledgerEntries]);
  const balanceById = useMemo(
    () =>
      new Map(balances.sources.map((balance) => [balance.sourceId, balance])),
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

  const visibleRows = showArchived ? sources : activeSources;
  const hasArchived = sources.some((source) => source.isArchived);
  const canTransfer = activeSources.length >= 2;
  const chartCurrency = visibleOverviewSources[0]?.currencyCode ?? defaultCurrency;
  const typeMixChart = useMemo(
    () =>
      buildBreakdownSegments(
        visibleOverviewSources
          .filter((source) => source.currencyCode === chartCurrency)
          .map((source) => ({
            id: source.type,
            label: typeLabel[source.type],
            valueMinor:
              balanceById.get(source.id)?.balanceMinor ??
              source.openingBalanceMinor,
          })),
        { maxSegments: 3 },
      ),
    [visibleOverviewSources, balanceById, chartCurrency],
  );

  function refresh(notify = false) {
    setIsLoading(true);
    setLoadError(null);
    if (notify) notifyDataChanged();
    void loadSourcesData();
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
        cause instanceof Error
          ? cause.message
          : "Unable to update source visibility.",
      );
    } finally {
      setPendingVisibilityId(null);
    }
  }

  async function handleArchive(id: string) {
    if (pendingArchiveId) return;
    setPendingArchiveId(id);
    setActionError(null);
    try {
      await sourceRepository.archive(id);
      refresh(true);
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to archive this source.",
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

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={["left", "right"]} style={styles.screen}>
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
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
              ]}
            >
              <AppIcon name="add" size={16} colorKey="primaryForeground" />
              <ThemedText type="smallBold" themeColor="primaryForeground">
                Add
              </ThemedText>
            </Pressable>
          </View>

          {isLoading && sources.length === 0 ? (
            <Card style={styles.messageCard}>
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.primary} />
                <ThemedText type="small" themeColor="textSecondary">
                  Loading money sources…
                </ThemedText>
              </View>
            </Card>
          ) : loadError ? (
            <Card style={styles.messageCard}>
              <ThemedText themeColor="destructive" accessibilityRole="alert">
                {loadError}
              </ThemedText>
              <Button label="Try again" variant="secondary" onPress={() => refresh()} />
            </Card>
          ) : (
            <>
              {typeMixChart.segments.length > 0 && (
                <BreakdownBarChart
                  title="Allocation by source type"
                  subtitle={activeBalances.totals.length > 1 ? chartCurrency : undefined}
                  segments={typeMixChart.segments}
                  currencyCode={chartCurrency}
                />
              )}

              {activeBalances.totals.length > 0 && (
                <View style={[styles.totalStrip, { borderBottomColor: theme.border }]}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Total amount
                  </ThemedText>
                  <View style={styles.totalAmountsCol}>
                    {activeBalances.totals.map((total) => (
                      <ThemedText
                        key={total.currencyCode}
                        type="heading"
                        style={styles.tabularAmount}
                        accessibilityLabel={isPrivacyEnabled ? "Amount hidden" : undefined}
                      >
                        {formatAmount(total.totalMinor, total.currencyCode)}
                      </ThemedText>
                    ))}
                  </View>
                </View>
              )}

              {(canTransfer || hasArchived) && (
                <View style={styles.utilityRow}>
                  {canTransfer && (
                    <Pressable
                      onPress={() => setTransferInitialFromId(null)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.utilityPill,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppIcon name="transfer" size={14} colorKey="primary" />
                      <ThemedText type="smallBold" themeColor="primary">
                        Transfer
                      </ThemedText>
                    </Pressable>
                  )}
                  {hasArchived && (
                    <Pressable
                      onPress={() => setShowArchived((value) => !value)}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
                    >
                      <ThemedText type="smallBold" themeColor="primary">
                        {showArchived ? "Hide archived" : "Show archived"}
                      </ThemedText>
                    </Pressable>
                  )}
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
                <Card style={styles.listCard}>
                  {visibleRows.map((source, index) => {
                    const balanceMinor =
                      balanceById.get(source.id)?.balanceMinor ??
                      source.openingBalanceMinor;
                    const isHidden = hiddenSet.has(source.id);

                    return (
                      <View
                        key={source.id}
                        style={[
                          styles.sourceRowWrap,
                          index > 0 && {
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: theme.border,
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => setDetailTargetId(source.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`Open details for ${source.name}`}
                          style={({ pressed }) => [
                            styles.sourceRowMain,
                            pressed && { backgroundColor: theme.backgroundElement },
                          ]}
                        >
                          <View
                            style={[
                              styles.rowIconBox,
                              { backgroundColor: theme.backgroundElement },
                            ]}
                          >
                            <AppIcon
                              name={source.type}
                              size={17}
                              colorKey={isHidden ? "textSecondary" : "primary"}
                            />
                          </View>

                          <View style={styles.sourceDetails}>
                            <View style={styles.sourceTitleLine}>
                              <ThemedText
                                type="smallBold"
                                themeColor={isHidden ? "textSecondary" : "text"}
                                numberOfLines={1}
                              >
                                {source.name}
                              </ThemedText>
                              {isHidden && !source.isArchived && (
                                <StatusBadge label="Hidden" tone="neutral" />
                              )}
                              {source.isArchived && (
                                <StatusBadge label="Archived" tone="neutral" />
                              )}
                            </View>
                            <ThemedText type="label" themeColor="textSecondary">
                              {typeLabel[source.type]}
                            </ThemedText>
                          </View>

                          <ThemedText
                            type="smallBold"
                            themeColor={isHidden ? "textSecondary" : "text"}
                            style={styles.tabularAmount}
                            accessibilityLabel={isPrivacyEnabled ? "Amount hidden" : undefined}
                          >
                            {formatAmount(balanceMinor, source.currencyCode)}
                          </ThemedText>
                        </Pressable>

                        {!source.isArchived && (
                          <Pressable
                            onPress={() => setMenuSourceId(source.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`Actions for ${source.name}`}
                            style={({ pressed }) => [
                              styles.menuButton,
                              pressed && { backgroundColor: theme.backgroundElement },
                            ]}
                          >
                            <AppIcon name="more" size={18} colorKey="textSecondary" />
                          </Pressable>
                        )}
                      </View>
                    );
                  })}
                </Card>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <Modal
        visible={menuTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuSourceId(null)}
      >
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuSourceId(null)}>
          {menuTarget && (
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                styles.menuCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={[styles.menuHeader, { borderBottomColor: theme.border }]}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {menuTarget.name}
                </ThemedText>
                <ThemedText type="label" themeColor="textSecondary">
                  {typeLabel[menuTarget.type]}
                </ThemedText>
              </View>

              {[
                {
                  key: "update",
                  label: menuTarget.type === "cash" ? "Count cash" : "Update balance",
                  tone: "text" as const,
                  onPress: () => {
                    const id = menuTarget.id;
                    setMenuSourceId(null);
                    setUpdateTargetId(id);
                  },
                },
                {
                  key: "edit",
                  label: "Edit",
                  tone: "text" as const,
                  onPress: () => {
                    const id = menuTarget.id;
                    setMenuSourceId(null);
                    setEditTargetId(id);
                  },
                },
                {
                  key: "history",
                  label: "History",
                  tone: "text" as const,
                  onPress: () => {
                    const id = menuTarget.id;
                    setMenuSourceId(null);
                    setHistoryTargetId(id);
                  },
                },
                {
                  key: "hide",
                  label: hiddenSet.has(menuTarget.id)
                    ? "Show in overview & expenses"
                    : "Hide from overview & expenses",
                  tone: "text" as const,
                  onPress: () => {
                    const target = menuTarget;
                    setMenuSourceId(null);
                    void handleToggleHide(target);
                  },
                },
                {
                  key: "archive",
                  label: pendingArchiveId === menuTarget.id ? "Archiving…" : "Archive",
                  tone: "destructive" as const,
                  onPress: () => {
                    const id = menuTarget.id;
                    setMenuSourceId(null);
                    void handleArchive(id);
                  },
                },
              ].map((action, index) => (
                <Pressable
                  key={action.key}
                  onPress={action.onPress}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.menuItem,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.border,
                    },
                    pressed && { backgroundColor: theme.backgroundElement },
                  ]}
                >
                  <ThemedText type="small" themeColor={action.tone}>
                    {action.label}
                  </ThemedText>
                </Pressable>
              ))}
            </Pressable>
          )}
        </Pressable>
      </Modal>

      <Modal
        visible={detailTarget !== null}
        animationType={reducedMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setDetailTargetId(null)}
      >
        {detailTarget && (
          <SourceDetailModal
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
      </Modal>

      <Modal
        visible={isAddVisible}
        animationType={reducedMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setAddVisible(false)}
      >
        {isAddVisible && (
          <SourceEditorForm
            mode="create"
            onClose={() => setAddVisible(false)}
            onCreate={handleCreate}
          />
        )}
      </Modal>

      <Modal
        visible={editTarget !== null}
        animationType={reducedMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setEditTargetId(null)}
      >
        {editTarget && (
          <SourceEditorForm
            mode="edit"
            source={editTarget}
            onClose={() => setEditTargetId(null)}
            onUpdate={(details) => handleUpdate(editTarget.id, details)}
          />
        )}
      </Modal>

      <Modal
        visible={transferInitialFromId !== undefined}
        animationType={reducedMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setTransferInitialFromId(undefined)}
      >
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
      </Modal>

      <Modal
        visible={updateTarget !== null}
        animationType={reducedMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setUpdateTargetId(null)}
      >
        {updateTarget && updateTarget.type === "cash" ? (
          <CashReconciliation
            sourceId={updateTarget.id}
            sourceName={updateTarget.name}
            currencyCode={updateTarget.currencyCode}
            balanceMinor={
              balanceById.get(updateTarget.id)?.balanceMinor ??
              updateTarget.openingBalanceMinor
            }
            onClose={() => {
              setUpdateTargetId(null);
              refresh(true);
            }}
            onSaved={() => {
              setUpdateTargetId(null);
              refresh(true);
            }}
          />
        ) : updateTarget ? (
          <UpdateBalance
            sourceId={updateTarget.id}
            sourceName={updateTarget.name}
            currencyCode={updateTarget.currencyCode}
            balanceMinor={
              balanceById.get(updateTarget.id)?.balanceMinor ??
              updateTarget.openingBalanceMinor
            }
            onClose={() => {
              setUpdateTargetId(null);
              refresh(true);
            }}
            onSaved={() => {
              setUpdateTargetId(null);
              refresh(true);
            }}
          />
        ) : null}
      </Modal>

      <Modal
        visible={historyTarget !== null}
        animationType={reducedMotion ? "none" : "slide"}
        presentationStyle="pageSheet"
        onRequestClose={() => setHistoryTargetId(null)}
      >
        {historyTarget && (
          <ReconciliationHistory
            sourceId={historyTarget.id}
            sourceName={historyTarget.name}
            currencyCode={historyTarget.currencyCode}
            onClose={() => setHistoryTargetId(null)}
          />
        )}
      </Modal>
    </ThemedView>
  );
}

type SourceEditorFormProps =
  | {
      mode: "create";
      onClose: () => void;
      onCreate: (input: CreateMoneySource) => Promise<void>;
    }
  | {
      mode: "edit";
      source: MoneySource;
      onClose: () => void;
      onUpdate: (input: SourceDetails) => Promise<void>;
    };

function SourceEditorForm(props: SourceEditorFormProps) {
  const theme = useTheme();
  const { defaultCurrency } = useAppPreferences();
  const isEdit = props.mode === "edit";
  const initialSource = isEdit ? props.source : null;

  const [name, setName] = useState(initialSource?.name ?? "");
  const [type, setType] = useState<MoneySourceType>(initialSource?.type ?? "bank");
  const [balance, setBalance] = useState("");
  const [currency, setCurrency] = useState(initialSource?.currencyCode ?? defaultCurrency);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  async function handleSave() {
    if (savingRef.current) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Source name is required.");
      return;
    }

    if (props.mode === "edit") {
      savingRef.current = true;
      setIsSaving(true);
      setError(null);
      try {
        await props.onUpdate({ name: trimmedName, type });
        props.onClose();
      } catch (cause) {
        savingRef.current = false;
        setError(
          cause instanceof Error ? cause.message : "Unable to update this source.",
        );
        setIsSaving(false);
      }
      return;
    }

    let openingBalanceMinor: number;
    try {
      openingBalanceMinor = parseMajorToMinor(balance);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Enter a valid opening balance.",
      );
      return;
    }
    if (openingBalanceMinor < 0) {
      setError("Opening balance must be zero or greater.");
      return;
    }

    const currencyCode = currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currencyCode)) {
      setError(`Use a three-letter currency code such as ${defaultCurrency}.`);
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    setError(null);
    try {
      await props.onCreate({
        name: trimmedName,
        type,
        openingBalanceMinor,
        currencyCode,
      });
      props.onClose();
    } catch (cause) {
      savingRef.current = false;
      setError(
        cause instanceof Error ? cause.message : "Unable to save this source.",
      );
      setIsSaving(false);
    }
  }

  const types: MoneySourceType[] = ["bank", "cash", "wallet"];

  return (
    <SafeAreaView style={[styles.modalScreen, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior={
          Platform.OS === "ios"
            ? "padding"
            : Platform.OS === "android"
              ? "height"
              : undefined
        }
        style={styles.modalScreen}
      >
        <ScrollView
          contentContainerStyle={styles.modalContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderText}>
              <ThemedText type="heading">
                {isEdit ? "Edit source" : "Add source"}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {isEdit
                  ? "Update source name or account type."
                  : "Track a new bank account, cash, or wallet."}
              </ThemedText>
            </View>
            <Pressable
              onPress={props.onClose}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [
                styles.closeButton,
                { backgroundColor: theme.backgroundElement },
                pressed && styles.pressed,
                isSaving && styles.disabled,
              ]}
            >
              <ThemedText type="heading" themeColor="textSecondary">
                ×
              </ThemedText>
            </Pressable>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Name</ThemedText>
            <Input
              value={name}
              onChangeText={(value) => {
                setName(value);
                setError(null);
              }}
              editable={!isSaving}
              placeholder="e.g. Main bank account"
              accessibilityLabel="Source name"
            />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Type</ThemedText>
            <View style={styles.chipRow}>
              {types.map((item) => {
                const selected = type === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      setType(item);
                      setError(null);
                    }}
                    disabled={isSaving}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled: isSaving }}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        borderColor: selected ? theme.primary : theme.border,
                        backgroundColor: selected ? theme.primary : theme.surface,
                      },
                      pressed && styles.pressed,
                      isSaving && styles.disabled,
                    ]}
                  >
                    <ThemedText
                      type="small"
                      themeColor={selected ? "primaryForeground" : "text"}
                    >
                      {typeLabel[item]}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {!isEdit && (
            <>
              <View style={styles.fieldGroup}>
                <ThemedText type="label">Opening balance</ThemedText>
                <Input
                  value={balance}
                  onChangeText={(value) => {
                    setBalance(value);
                    setError(null);
                  }}
                  editable={!isSaving}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  accessibilityLabel="Opening balance"
                />
                <ThemedText type="small" themeColor="textSecondary">
                  Zero or greater, with up to two decimal places.
                </ThemedText>
              </View>

              <View style={styles.fieldGroup}>
                <ThemedText type="label">Currency</ThemedText>
                <View style={styles.chipRow}>
                  {COMMON_CURRENCIES.map((code) => {
                    const selected = currency.trim().toUpperCase() === code;
                    return (
                      <Pressable
                        key={code}
                        onPress={() => {
                          setCurrency(code);
                          setError(null);
                        }}
                        disabled={isSaving}
                        accessibilityRole="button"
                        accessibilityState={{ selected, disabled: isSaving }}
                        style={({ pressed }) => [
                          styles.chip,
                          {
                            borderColor: selected ? theme.primary : theme.border,
                            backgroundColor: selected ? theme.primary : theme.surface,
                          },
                          pressed && styles.pressed,
                          isSaving && styles.disabled,
                        ]}
                      >
                        <ThemedText
                          type="small"
                          themeColor={selected ? "primaryForeground" : "text"}
                        >
                          {code}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <Input
                  value={currency}
                  onChangeText={(value) => {
                    setCurrency(value);
                    setError(null);
                  }}
                  editable={!isSaving}
                  placeholder={defaultCurrency}
                  autoCapitalize="characters"
                  maxLength={3}
                  accessibilityLabel="Currency code"
                />
              </View>
            </>
          )}

          {error && (
            <ThemedText themeColor="destructive" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}

          <Button
            label={
              isSaving
                ? "Saving…"
                : isEdit
                  ? "Save changes"
                  : "Save source"
            }
            onPress={handleSave}
            disabled={isSaving}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  headerText: { flex: 1, minWidth: 0 },
  topAddButton: {
    minHeight: 38,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.small,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  totalStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  totalAmountsCol: {
    alignItems: "flex-end",
    gap: 2,
  },
  utilityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  utilityPill: {
    minHeight: 36,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.small,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  messageCard: { borderRadius: Radii.small, gap: Spacing.three, alignItems: "flex-start" },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  toggle: { minHeight: 36, justifyContent: "center", paddingHorizontal: Spacing.one },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  listCard: {
    borderRadius: Radii.small,
    padding: 0,
    gap: 0,
    overflow: "hidden",
  },
  sourceRowWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  sourceRowMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    paddingVertical: Spacing.three,
  },
  rowIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radii.small,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceDetails: { flex: 1, minWidth: 0, gap: 2 },
  sourceTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    flexWrap: "wrap",
  },
  tabularAmount: { fontVariant: ["tabular-nums"] },
  menuButton: {
    width: 44,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.four,
  },
  menuCard: {
    width: "100%",
    maxWidth: 320,
    borderRadius: Radii.small,
    borderWidth: 1,
    overflow: "hidden",
  },
  menuHeader: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  menuItem: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
    justifyContent: "center",
  },
  modalScreen: { flex: 1 },
  modalContent: {
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
    gap: Spacing.three,
    padding: Spacing.three,
    paddingBottom: Spacing.six,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  modalHeaderText: { flex: 1 },
  closeButton: {
    minWidth: 42,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radii.small,
  },
  fieldGroup: { gap: Spacing.two },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
});

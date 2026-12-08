import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import { StatusBadge, type StatusBadgeTone } from "@/components/ui/status-badge";
import { EditEmi } from "@/components/emis/edit-emi";
import { ShortfallWarningsCard } from "@/components/emis/shortfall-warnings-card";
import { Spacing, Radii } from "@/constants/theme";
import { useAppLock } from "@/contexts/app-lock-context";
import { useAppPreferences } from "@/contexts/app-preferences-context";
import { usePrivacy } from "@/contexts/privacy-context";
import { useDatabase } from "@/database/database-provider";
import {
  createTransactionRepository,
  type EmiPayment,
  type TransactionLedgerEntry,
} from "@/database/repositories/transactions";
import {
  createEmiScheduleRepository,
  type CreateEmiSchedule,
  type EmiFrequency,
  type EmiSchedule,
  type EmiStatus,
} from "@/database/repositories/emi-schedules";
import {
  createMoneySourceRepository,
  type MoneySource,
} from "@/database/repositories/money-sources";
import {
  createReminderPreferencesRepository,
  DEFAULT_REMINDER_PREFERENCES,
  type ReminderPreferences,
} from "@/database/repositories/reminder-preferences";
import { calculateTrackedBalances } from "@/domain/balance";
import { buildBreakdownSegments } from "@/domain/chart-data";
import {
  generateOccurrences,
  type EmiOccurrence,
} from "@/domain/emi-occurrences";
import {
  DEFAULT_COMMITMENT_HORIZON_DAYS,
  addDaysToYyyyMmDd,
  calculateEmiCommitments,
  calculateSourceShortfalls,
  emiOccurrenceKey,
} from "@/domain/emi-commitments";
import {
  calculateOccurrenceStatus,
  occurrenceStatusColor,
  occurrenceStatusLabel,
  type OccurrenceStatus,
} from "@/domain/emi-status";
import { formatMinor, parseMajorToMinor } from "@/lib/money";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useTheme } from "@/hooks/use-theme";
import {
  cancelEmiOccurrenceReminders,
  cancelEmiScheduleReminders,
  rescheduleEmiSchedule,
} from "@/services/emi-reminders";
import { syncAllRemindersFromData } from "@/services/reminder-sync";

// ── Helpers ───────────────────────────────────────────────────────────────────

function localToday(): string {
  return new Date().toLocaleDateString("en-CA");
}

function horizonDate(): string {
  return addDaysToYyyyMmDd(localToday(), DEFAULT_COMMITMENT_HORIZON_DAYS);
}

function formatDueDate(yyyyMmDd: string): string {
  const [y, m, day] = yyyyMmDd.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, day));
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

// ── Types ─────────────────────────────────────────────────────────────────────

type OccurrenceRow = {
  schedule: EmiSchedule;
  occurrence: EmiOccurrence;
  status: OccurrenceStatus;
};

// ── Main screen ───────────────────────────────────────────────────────────────

export default function EmisScreen() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { hasPin } = useAppLock();
  const { defaultCurrency } = useAppPreferences();
  const { isPrivacyEnabled } = usePrivacy();
  const redactReminderAmounts = isPrivacyEnabled || hasPin;
  const client = useDatabase();
  const emiRepository = useMemo(() => createEmiScheduleRepository(client), [client]);
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);
  const preferencesRepository = useMemo(() => createReminderPreferencesRepository(client), [client]);

  const [schedules, setSchedules] = useState<EmiSchedule[]>([]);
  const [sources, setSources] = useState<MoneySource[]>([]);
  const [emiPayments, setEmiPayments] = useState<EmiPayment[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(DEFAULT_REMINDER_PREFERENCES);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isAddVisible, setAddVisible] = useState(false);
  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  const loadEmisData = useCallback((isCancelled?: () => boolean) => {
    return Promise.all([
      emiRepository.list(),
      sourceRepository.list(),
      transactionRepository.listAllEmiPayments(),
      transactionRepository.listLedgerEntries(),
      preferencesRepository.get(),
    ])
      .then(([emiList, sourceList, payments, entries, prefs]) => {
        if (isCancelled?.()) return;
        setSchedules(emiList);
        setSources(sourceList);
        setEmiPayments(payments);
        setLedgerEntries(entries);
        setReminderPrefs(prefs);
        setLoadError(null);
        void syncAllRemindersFromData({
          schedules: emiList,
          sources: sourceList,
          ledgerEntries: entries,
          paidOccurrences: payments,
          preferences: prefs,
          redactAmounts: redactReminderAmounts,
        }).catch(() => {});
      })
      .catch((cause: unknown) => {
        if (isCancelled?.()) return;
        setLoadError(cause instanceof Error ? cause.message : "Unable to load EMI schedules.");
      })
      .finally(() => {
        if (!isCancelled?.()) setIsLoading(false);
      });
  }, [emiRepository, sourceRepository, transactionRepository, preferencesRepository, redactReminderAmounts]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadEmisData(() => !active);
      return () => { active = false; };
    }, [loadEmisData]),
  );

  function refresh() {
    setIsLoading(true);
    setLoadError(null);
    return loadEmisData();
  }

  const sourceNameById = useMemo(
    () => new Map(sources.map((s) => [s.id, s.name])),
    [sources],
  );

  const editTarget = useMemo(
    () => schedules.find((s) => s.id === editTargetId) ?? null,
    [schedules, editTargetId],
  );

  const paidKeys = useMemo(
    () => new Set(emiPayments.map((p) => emiOccurrenceKey(p.scheduleId, p.occurrenceNumber))),
    [emiPayments],
  );

  const { activeRows, pastRows, commitmentTotals, totalUnpaidCount, shortfalls } = useMemo(() => {
    const today = localToday();
    const horizon = horizonDate();
    const active: OccurrenceRow[] = [];
    const past: OccurrenceRow[] = [];

    for (const schedule of schedules) {
      if (schedule.status === "completed") continue;
      const occurrences = generateOccurrences(
        { startDate: schedule.startDate, frequency: schedule.frequency, totalOccurrences: schedule.totalOccurrences },
        horizon,
      );
      for (const occ of occurrences) {
        const status = calculateOccurrenceStatus({
          dueDate: occ.dueDate,
          isPaid: paidKeys.has(emiOccurrenceKey(schedule.id, occ.occurrenceNumber)),
          isSkipped: false,
          today,
        });
        const row: OccurrenceRow = { schedule, occurrence: occ, status };
        if (status === "paid" || status === "skipped") { past.push(row); } else { active.push(row); }
      }
    }

    const statusOrder: Record<OccurrenceStatus, number> = { overdue: 0, "due-today": 1, upcoming: 2, paid: 3, skipped: 4 };
    active.sort((a, b) => {
      const diff = statusOrder[a.status] - statusOrder[b.status];
      return diff !== 0 ? diff : a.occurrence.dueDate.localeCompare(b.occurrence.dueDate);
    });

    const commitments = calculateEmiCommitments({
      schedules,
      paidOccurrences: paidKeys,
      endDate: horizon,
    });

    const activeIds = new Set(sources.map((source) => source.id));
    const balances = calculateTrackedBalances(
      sources,
      ledgerEntries.filter((entry) => activeIds.has(entry.sourceId)),
    );

    return {
      activeRows: active,
      pastRows: past,
      commitmentTotals: commitments.totals,
      totalUnpaidCount: commitments.totals.reduce((sum, item) => sum + item.unpaidOccurrenceCount, 0),
      shortfalls: calculateSourceShortfalls(balances.sources, commitments),
    };
  }, [schedules, paidKeys, sources, ledgerEntries]);

  const visibleSchedules = useMemo(
    () => schedules.filter((s) => showCompleted || s.status !== "completed"),
    [schedules, showCompleted],
  );

  const completedCount = useMemo(
    () => schedules.filter((s) => s.status === "completed").length,
    [schedules],
  );
  const chartCurrency = commitmentTotals[0]?.currencyCode ?? sources[0]?.currencyCode ?? defaultCurrency;
  const emiBreakdownChart = useMemo(
    () =>
      buildBreakdownSegments(
        activeRows
          .filter((row) => row.schedule.status === "active" && row.schedule.currencyCode === chartCurrency)
          .map((row) => ({
            id: row.schedule.id,
            label: row.schedule.name,
            valueMinor: row.schedule.amountMinor,
          })),
        { maxSegments: 5 },
      ),
    [activeRows, chartCurrency],
  );

  async function handleSetStatus(id: string, status: EmiStatus) {
    setActionError(null);
    try {
      const updated = await emiRepository.setStatus(id, status);
      if (status === "paused" || status === "completed") {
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
      refresh();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to update this EMI.");
    }
  }

  async function handleCreate(input: CreateEmiSchedule) {
    const created = await emiRepository.create(input);
    void rescheduleEmiSchedule({
      schedule: created,
      sourceName: sourceNameById.get(created.sourceId),
      enabled: reminderPrefs.emiRemindersEnabled,
      leadDays: reminderPrefs.emiLeadDays,
      reminderHour: reminderPrefs.reminderHour,
      redactAmounts: redactReminderAmounts,
    }).catch(() => {});
    refresh();
  }

  async function handleMarkPaid(row: OccurrenceRow): Promise<void> {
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
      await refresh();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to mark this EMI instalment as paid.");
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView edges={["top", "left", "right"]} style={styles.screen}>
        <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <ThemedText type="title">EMIs</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Upcoming commitments and payment history.
            </ThemedText>
          </View>

          <Card variant="hero" style={styles.summaryCard}>
            {commitmentTotals.length === 0 ? (
              <AmountDisplay
                label="Upcoming commitments"
                amount={formatMinor(0, sources[0]?.currencyCode ?? defaultCurrency)}
                size="compact"
              />
            ) : (
              commitmentTotals.map((total) => (
                <AmountDisplay
                  key={total.currencyCode}
                  label={commitmentTotals.length > 1
                    ? `Upcoming commitments · ${total.currencyCode}`
                    : "Upcoming commitments"}
                  amount={formatMinor(total.committedMinor, total.currencyCode)}
                  size="compact"
                />
              ))
            )}
            <ThemedText type="small" themeColor="textSecondary">
              Next {DEFAULT_COMMITMENT_HORIZON_DAYS} days · {totalUnpaidCount} unpaid EMI{totalUnpaidCount === 1 ? "" : "s"}
            </ThemedText>
          </Card>

          {emiBreakdownChart.segments.length > 0 && (
            <BreakdownBarChart
              title="30-day EMI split"
              subtitle={chartCurrency}
              segments={emiBreakdownChart.segments}
              currencyCode={chartCurrency}
            />
          )}

          <ShortfallWarningsCard
            shortfalls={shortfalls}
            sourceNameById={sourceNameById}
            horizonDays={DEFAULT_COMMITMENT_HORIZON_DAYS}
          />

          <View style={styles.actions}>
            <Button label="Add EMI" onPress={() => setAddVisible(true)} />
          </View>

          {actionError && (
            <ThemedText themeColor="destructive" accessibilityRole="alert">{actionError}</ThemedText>
          )}

          {isLoading && schedules.length === 0 ? (
            <Card style={styles.messageCard}>
              <View style={styles.loadingRow}>
                <ActivityIndicator color={theme.primary} />
                <ThemedText type="small" themeColor="textSecondary">Loading EMIs...</ThemedText>
              </View>
            </Card>
          ) : loadError ? (
            <Card style={styles.messageCard}>
              <ThemedText themeColor="destructive" accessibilityRole="alert">{loadError}</ThemedText>
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                style={({ pressed }) => [styles.toggleButton, pressed && styles.pressed]}>
                <ThemedText type="smallBold" themeColor="primary">Try again</ThemedText>
              </Pressable>
            </Card>
          ) : (
            <>
              {/* Active occurrences */}
              <View style={styles.section}>
                <SectionHeader
                  title="Active"
                  subtitle={`Due within ${DEFAULT_COMMITMENT_HORIZON_DAYS} days`}
                  accessory={
                    <ThemedText type="small" themeColor="textSecondary">
                      {isLoading ? "..." : activeRows.length}
                    </ThemedText>
                  }
                />
                {activeRows.length === 0 ? (
                  <EmptyState title="No upcoming EMIs" description="Add a commitment to track upcoming payments." />
                ) : (
                  <View style={styles.list}>
                    {activeRows.map((row) => (
                      <OccurrenceCard
                        key={`${row.schedule.id}-${row.occurrence.occurrenceNumber}`}
                        row={row}
                        sourceName={sourceNameById.get(row.schedule.sourceId) ?? row.schedule.sourceId}
                        onMarkPaid={() => handleMarkPaid(row)}
                      />
                    ))}
                  </View>
                )}
              </View>

              {/* Past occurrences */}
              {pastRows.length > 0 && (
                <View style={styles.section}>
                  <SectionHeader title="Past" subtitle="Paid and skipped" />
                  <View style={styles.list}>
                    {pastRows.map((row) => (
                      <OccurrenceCard
                        key={`${row.schedule.id}-${row.occurrence.occurrenceNumber}`}
                        row={row}
                        sourceName={sourceNameById.get(row.schedule.sourceId) ?? row.schedule.sourceId}
                        onMarkPaid={() => handleMarkPaid(row)}
                      />
                    ))}
                  </View>
                </View>
              )}

              {/* Schedules management */}
              <View style={styles.section}>
                <SectionHeader
                  title="Schedules"
                  subtitle="Manage your EMI commitments"
                  accessory={
                    completedCount > 0 ? (
                      <Pressable
                        onPress={() => setShowCompleted((v) => !v)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.toggleButton, pressed && styles.pressed]}>
                        <ThemedText type="small" themeColor="primary">
                          {showCompleted ? "Hide completed" : `Show completed (${completedCount})`}
                        </ThemedText>
                      </Pressable>
                    ) : undefined
                  }
                />
                {visibleSchedules.length === 0 ? (
                  <EmptyState title="No schedules" description="Add an EMI to get started." />
                ) : (
                  <View style={styles.list}>
                    {visibleSchedules.map((schedule) => (
                      <ScheduleCard
                        key={schedule.id}
                        schedule={schedule}
                        sourceName={sourceNameById.get(schedule.sourceId) ?? schedule.sourceId}
                        onEdit={() => setEditTargetId(schedule.id)}
                        onSetStatus={(status) => { void handleSetStatus(schedule.id, status); }}
                      />
                    ))}
                  </View>
                )}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Add modal */}
      <Modal visible={isAddVisible} animationType={reducedMotion ? "none" : "slide"} presentationStyle="pageSheet" onRequestClose={() => setAddVisible(false)}>
        {isAddVisible && (
          <AddEmiForm sources={sources} onClose={() => setAddVisible(false)} onSave={handleCreate} />
        )}
      </Modal>

      {/* Edit modal */}
      <Modal visible={editTarget !== null} animationType={reducedMotion ? "none" : "slide"} presentationStyle="pageSheet" onRequestClose={() => setEditTargetId(null)}>
        {editTarget && (
          <EditEmi
            schedule={editTarget}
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
              refresh();
            }}
          />
        )}
      </Modal>
    </ThemedView>
  );
}

// ── Occurrence card ───────────────────────────────────────────────────────────

function OccurrenceCard({ row, sourceName, onMarkPaid }: { row: OccurrenceRow; sourceName: string; onMarkPaid: (row: OccurrenceRow) => Promise<void> }) {
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const { schedule, occurrence, status } = row;
  const [isMarking, setIsMarking] = useState(false);
  const occurrenceTone: Record<OccurrenceStatus, StatusBadgeTone> = {
    overdue: "destructive",
    "due-today": "warning",
    upcoming: "primary",
    paid: "positive",
    skipped: "neutral",
  };

  async function handlePress() {
    if (isMarking) return;
    setIsMarking(true);
    try {
      await onMarkPaid(row);
    } finally {
      setIsMarking(false);
    }
  }

  return (
    <Card style={styles.emiCard}>
      <View style={styles.emiHeader}>
        <IconBadge
          name="calendar"
          colorKey={occurrenceStatusColor[status] === "textSecondary" ? "primary" : occurrenceStatusColor[status]}
        />
        <View style={styles.emiDetails}>
          <ThemedText type="smallBold">{schedule.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {sourceName} · #{occurrence.occurrenceNumber} · Due {formatDueDate(occurrence.dueDate)}
          </ThemedText>
        </View>
        <StatusBadge label={occurrenceStatusLabel[status]} tone={occurrenceTone[status]} />
      </View>
      <View style={styles.emiFooter}>
        <ThemedText
          type="heading"
          style={styles.tabularAmount}
          accessibilityLabel={isPrivacyEnabled ? "Amount hidden" : undefined}>
          {formatAmount(schedule.amountMinor, schedule.currencyCode)}
        </ThemedText>
        {(status === "upcoming" || status === "due-today" || status === "overdue") && (
          <Button label={isMarking ? "Marking..." : "Mark paid"} variant="secondary" onPress={() => { void handlePress(); }} disabled={isMarking} />
        )}
      </View>
    </Card>
  );
}

// ── Schedule card ─────────────────────────────────────────────────────────────

type ScheduleCardProps = {
  schedule: EmiSchedule;
  sourceName: string;
  onEdit: () => void;
  onSetStatus: (status: EmiStatus) => void;
};

function ScheduleCard({ schedule, sourceName, onEdit, onSetStatus }: ScheduleCardProps) {
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const freqLabel: Record<string, string> = { monthly: "Monthly", weekly: "Weekly", quarterly: "Quarterly" };
  const scheduleStatusTone: Record<EmiStatus, StatusBadgeTone> = {
    active: "primary",
    paused: "warning",
    completed: "positive",
  };

  return (
    <Card style={styles.scheduleCard}>
      <View style={styles.emiHeader}>
        <IconBadge name="calendar" />
        <View style={styles.emiDetails}>
          <ThemedText type="smallBold">{schedule.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {sourceName} · {freqLabel[schedule.frequency] ?? schedule.frequency}
            {schedule.totalOccurrences !== null ? ` · ${schedule.totalOccurrences} instalments` : " · Indefinite"}
          </ThemedText>
          {schedule.notes ? (
            <ThemedText type="small" themeColor="textSecondary">{schedule.notes}</ThemedText>
          ) : null}
        </View>
        <StatusBadge
          label={schedule.status.charAt(0).toUpperCase() + schedule.status.slice(1)}
          tone={scheduleStatusTone[schedule.status]}
        />
      </View>

      <ThemedText
        type="heading"
        style={styles.tabularAmount}
        accessibilityLabel={isPrivacyEnabled ? "Amount hidden" : undefined}>
        {formatAmount(schedule.amountMinor, schedule.currencyCode)}
      </ThemedText>

      {schedule.status !== "completed" && (
        <View style={styles.scheduleActions}>
          <Button label="Edit" variant="secondary" onPress={onEdit} />
          {schedule.status === "active" && (
            <Button label="Pause" variant="secondary" onPress={() => onSetStatus("paused")} />
          )}
          {schedule.status === "paused" && (
            <Button label="Resume" variant="secondary" onPress={() => onSetStatus("active")} />
          )}
          <Pressable
            onPress={() => onSetStatus("completed")}
            accessibilityRole="button"
            style={({ pressed }) => [styles.completeButton, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">Complete</ThemedText>
          </Pressable>
        </View>
      )}
    </Card>
  );
}

// ── Add EMI form ──────────────────────────────────────────────────────────────

type AddEmiFormProps = {
  sources: MoneySource[];
  onClose: () => void;
  onSave: (input: CreateEmiSchedule) => Promise<void>;
};

function AddEmiForm({ sources, onClose, onSave }: AddEmiFormProps) {
  const theme = useTheme();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [frequency, setFrequency] = useState<EmiFrequency>("monthly");
  const [totalOccurrences, setTotalOccurrences] = useState("");
  const [selectedSourceId, setSelectedSourceId] = useState<string>(sources[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const frequencies: EmiFrequency[] = ["monthly", "weekly", "quarterly"];
  const freqLabel: Record<EmiFrequency, string> = { monthly: "Monthly", weekly: "Weekly", quarterly: "Quarterly" };

  async function handleSave() {
    if (isSaving) return;
    const trimmedName = name.trim();
    if (!trimmedName) { setError("EMI name is required."); return; }
    let amountMinor: number;
    try { amountMinor = parseMajorToMinor(amount); } catch (cause) { setError(cause instanceof Error ? cause.message : "Enter a valid amount."); return; }
    if (amountMinor <= 0) { setError("Amount must be greater than zero."); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) { setError("Start date must be in YYYY-MM-DD format, e.g. 2026-01-01."); return; }
    if (!selectedSourceId) { setError("Select a money source."); return; }
    let occurrences: number | null = null;
    if (totalOccurrences.trim()) {
      const parsed = parseInt(totalOccurrences.trim(), 10);
      if (!Number.isInteger(parsed) || parsed < 1) { setError("Total instalments must be a positive whole number, or leave blank for indefinite."); return; }
      occurrences = parsed;
    }
    const source = sources.find((s) => s.id === selectedSourceId);
    if (!source) { setError("Selected source not found."); return; }
    setIsSaving(true);
    setError(null);
    try {
      await onSave({ name: trimmedName, amountMinor, currencyCode: source.currencyCode, sourceId: selectedSourceId, frequency, startDate: startDate.trim(), totalOccurrences: occurrences });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save this EMI.");
    } finally { setIsSaving(false); }
  }

  return (
    <SafeAreaView style={styles.modalScreen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined}
        style={styles.modalScreen}>
        <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderText}>
              <ThemedText type="heading">Add EMI</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">Track a recurring payment commitment.</ThemedText>
            </View>
            <Pressable
              onPress={onClose}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [styles.closeButton, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed, isSaving && styles.disabled]}>
              <ThemedText type="heading" themeColor="textSecondary">x</ThemedText>
            </Pressable>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Name</ThemedText>
            <Input value={name} onChangeText={(v) => { setName(v); setError(null); }} editable={!isSaving} placeholder="e.g. Home loan EMI" accessibilityLabel="EMI name" />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Instalment amount</ThemedText>
            <Input value={amount} onChangeText={(v) => { setAmount(v); setError(null); }} editable={!isSaving} keyboardType="decimal-pad" placeholder="0.00" accessibilityLabel="Instalment amount" />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Start date</ThemedText>
            <Input value={startDate} onChangeText={(v) => { setStartDate(v); setError(null); }} editable={!isSaving} placeholder="YYYY-MM-DD" accessibilityLabel="Start date" />
            <ThemedText type="small" themeColor="textSecondary">The due date of the first instalment.</ThemedText>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Frequency</ThemedText>
            <View style={styles.chipRow}>
              {frequencies.map((f) => {
                const selected = frequency === f;
                return (
                  <Pressable key={f} onPress={() => { setFrequency(f); setError(null); }} disabled={isSaving}
                    accessibilityRole="button" accessibilityState={{ selected, disabled: isSaving }}
                    style={({ pressed }) => [styles.chip, { borderColor: theme.border }, selected && { backgroundColor: theme.primary, borderColor: theme.primary }, pressed && styles.pressed, isSaving && styles.disabled]}>
                    <ThemedText type="small" themeColor={selected ? "primaryForeground" : "text"}>{freqLabel[f]}</ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Total instalments (optional)</ThemedText>
            <Input value={totalOccurrences} onChangeText={(v) => { setTotalOccurrences(v); setError(null); }} editable={!isSaving} keyboardType="number-pad" placeholder="Leave blank for indefinite" accessibilityLabel="Total instalments" />
            <ThemedText type="small" themeColor="textSecondary">Leave blank if the commitment has no fixed end.</ThemedText>
          </View>

          {sources.length > 0 && (
            <View style={styles.fieldGroup}>
              <ThemedText type="label">Money source</ThemedText>
              <View style={styles.optionGroup}>
                {sources.map((s) => {
                  const selected = selectedSourceId === s.id;
                  return (
                    <Pressable key={s.id} onPress={() => { setSelectedSourceId(s.id); setError(null); }} disabled={isSaving}
                      accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: isSaving }}
                      style={({ pressed }) => [styles.option, { borderColor: theme.border }, selected && { borderColor: theme.primary, backgroundColor: theme.backgroundElement }, pressed && styles.pressed, isSaving && styles.disabled]}>
                      <ThemedText type="smallBold">{s.name}</ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">{s.currencyCode}</ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {sources.length === 0 && (
            <ThemedText type="small" themeColor="textSecondary">Add a money source first before creating an EMI schedule.</ThemedText>
          )}

          {error && <ThemedText themeColor="destructive" accessibilityRole="alert">{error}</ThemedText>}

          <Button label={isSaving ? "Saving..." : "Save EMI"} onPress={handleSave} disabled={isSaving || sources.length === 0} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: "100%", maxWidth: 600, alignSelf: "center", gap: Spacing.four, padding: Spacing.four, paddingBottom: Spacing.six },
  header: { gap: Spacing.one },
  summaryCard: { gap: Spacing.two },
  messageCard: { gap: Spacing.three, alignItems: "flex-start" },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  actions: { flexDirection: "row", gap: Spacing.two },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  section: { gap: Spacing.two },
  list: { gap: Spacing.three },
  emiCard: { gap: Spacing.three },
  scheduleCard: { gap: Spacing.three },
  emiHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: Spacing.two },
  emiDetails: { flex: 1, gap: Spacing.half },
  tabularAmount: { fontVariant: ["tabular-nums"] },
  emiFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.two, flexWrap: "wrap" },
  scheduleActions: { flexDirection: "row", alignItems: "center", gap: Spacing.two, flexWrap: "wrap" },
  completeButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: Spacing.two },
  toggleButton: { minHeight: 44, justifyContent: "center" },
  modalScreen: { flex: 1 },
  modalContent: { width: "100%", maxWidth: 600, alignSelf: "center", gap: Spacing.four, padding: Spacing.four, paddingBottom: Spacing.six },
  modalHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: Spacing.two },
  modalHeaderText: { flex: 1 },
  closeButton: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: Radii.medium },
  fieldGroup: { gap: Spacing.two },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  chip: { minHeight: 48, justifyContent: "center", borderWidth: 1, borderRadius: Radii.medium, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  optionGroup: { gap: Spacing.two },
  option: { borderWidth: 1, borderRadius: Radii.medium, padding: Spacing.three, gap: Spacing.one },
});

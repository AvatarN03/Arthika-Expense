import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Radii, Spacing } from "@/constants/theme";
import { usePrivacy } from "@/contexts/privacy-context";
import {
  createEmiScheduleRepository,
  type EmiSchedule,
  type UpdateEmiSchedule,
} from "@/database/repositories/emi-schedules";
import { useDatabase } from "@/database/database-provider";
import { useTheme } from "@/hooks/use-theme";
import { parseMajorToMinor } from "@/lib/money";

import { ThemedText } from "../themed-text";

type EditEmiProps = {
  schedule: EmiSchedule;
  onClose: () => void;
  onSaved: (updated: EmiSchedule | null) => void;
};

export function EditEmi({ schedule, onClose, onSaved }: EditEmiProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const client = useDatabase();
  const repository = useMemo(() => createEmiScheduleRepository(client), [client]);

  const [name, setName] = useState(schedule.name);
  const [amount, setAmount] = useState((schedule.amountMinor / 100).toFixed(2));
  const [totalOccurrences, setTotalOccurrences] = useState(
    schedule.totalOccurrences !== null ? String(schedule.totalOccurrences) : "",
  );
  const [notes, setNotes] = useState(schedule.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const freqLabel: Record<string, string> = {
    monthly: "Monthly",
    weekly: "Weekly",
    quarterly: "Quarterly",
  };

  async function handleSave() {
    if (isSaving) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("EMI name is required.");
      return;
    }
    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(amount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enter a valid amount.");
      return;
    }
    if (amountMinor <= 0) {
      setError("Amount must be greater than zero.");
      return;
    }
    let occurrences: number | null = null;
    if (totalOccurrences.trim()) {
      const parsed = parseInt(totalOccurrences.trim(), 10);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setError("Total instalments must be a positive whole number, or leave blank for indefinite.");
        return;
      }
      occurrences = parsed;
    }
    const update: UpdateEmiSchedule = {
      name: trimmedName,
      amountMinor,
      totalOccurrences: occurrences,
      notes: notes.trim() || null,
    };
    setIsSaving(true);
    setError(null);
    try {
      const updated = await repository.updateDetails(schedule.id, update);
      setSaved(true);
      onSaved(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save changes.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined}
        style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.headerText}>
              <ThemedText type="heading">Edit EMI</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">{schedule.name}</ThemedText>
            </View>
            <Pressable
              onPress={onClose}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [
                styles.closeButton,
                { backgroundColor: theme.backgroundElement },
                pressed && styles.pressed,
                isSaving && styles.disabled,
              ]}>
              <ThemedText type="heading" themeColor="textSecondary">x</ThemedText>
            </Pressable>
          </View>

          <Card style={styles.infoCard}>
            <View style={styles.infoRow}>
              <ThemedText type="small" themeColor="textSecondary">Frequency</ThemedText>
              <ThemedText type="smallBold">{freqLabel[schedule.frequency] ?? schedule.frequency}</ThemedText>
            </View>
            <View style={styles.infoRow}>
              <ThemedText type="small" themeColor="textSecondary">Start date</ThemedText>
              <ThemedText type="smallBold">{schedule.startDate}</ThemedText>
            </View>
            <View style={styles.infoRow}>
              <ThemedText type="small" themeColor="textSecondary">Current amount</ThemedText>
              <ThemedText
                type="smallBold"
                accessibilityLabel={isPrivacyEnabled ? "Amount hidden" : undefined}>
                {formatAmount(schedule.amountMinor, schedule.currencyCode)}
              </ThemedText>
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Frequency and start date cannot be changed.
            </ThemedText>
          </Card>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Name</ThemedText>
            <Input
              value={name}
              onChangeText={(v) => { setName(v); setError(null); setSaved(false); }}
              editable={!isSaving}
              placeholder="EMI name"
              accessibilityLabel="EMI name"
            />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Instalment amount</ThemedText>
            <Input
              value={amount}
              onChangeText={(v) => { setAmount(v); setError(null); setSaved(false); }}
              editable={!isSaving}
              keyboardType="decimal-pad"
              placeholder="0.00"
              accessibilityLabel="Instalment amount"
            />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Total instalments (optional)</ThemedText>
            <Input
              value={totalOccurrences}
              onChangeText={(v) => { setTotalOccurrences(v); setError(null); setSaved(false); }}
              editable={!isSaving}
              keyboardType="number-pad"
              placeholder="Leave blank for indefinite"
              accessibilityLabel="Total instalments"
            />
            <ThemedText type="small" themeColor="textSecondary">
              Leave blank if the commitment has no fixed end.
            </ThemedText>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">Notes (optional)</ThemedText>
            <Input
              value={notes}
              onChangeText={(v) => { setNotes(v); setError(null); setSaved(false); }}
              editable={!isSaving}
              placeholder="Any notes about this EMI?"
              accessibilityLabel="Notes"
            />
          </View>

          {error && (
            <ThemedText themeColor="destructive" accessibilityRole="alert">{error}</ThemedText>
          )}
          {saved && (
            <ThemedText themeColor="positive" accessibilityRole="alert">Changes saved.</ThemedText>
          )}

          <Button
            label={isSaving ? "Saving..." : saved ? "Saved" : "Save changes"}
            onPress={handleSave}
            disabled={isSaving || saved}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  keyboardView: { flex: 1 },
  content: { width: "100%", maxWidth: 600, alignSelf: "center", gap: Spacing.four, padding: Spacing.four, paddingBottom: Spacing.six },
  header: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: Spacing.two },
  headerText: { flex: 1 },
  closeButton: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: Radii.medium },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  infoCard: { gap: Spacing.two },
  infoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  fieldGroup: { gap: Spacing.two },
});

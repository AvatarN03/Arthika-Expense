import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { createReconciliationRepository } from '@/database/repositories/reconciliations';
import { useDatabase } from '@/database/database-provider';
import { useTheme } from '@/hooks/use-theme';
import { parseMajorToMinor } from '@/lib/money';

import { ThemedText } from '../themed-text';

type UpdateBalanceProps = {
  sourceId: string;
  sourceName: string;
  currencyCode: string;
  balanceMinor: number;
  onClose: () => void;
  onSaved: () => void;
};

export function UpdateBalance({
  sourceId,
  sourceName,
  currencyCode,
  balanceMinor,
  onClose,
  onSaved,
}: UpdateBalanceProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const repository = useMemo(() => createReconciliationRepository(client), [client]);

  const [enteredBalance, setEnteredBalance] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const currentBalance = formatAmount(balanceMinor, currencyCode);
  const previewDiffMinor = useMemo(() => {
    if (!enteredBalance.trim()) return null;
    try {
      return parseMajorToMinor(enteredBalance) - balanceMinor;
    } catch {
      return null;
    }
  }, [enteredBalance, balanceMinor]);

  async function handleSave() {
    if (isSaving) return;

    let enteredBalanceMinor: number;
    try {
      enteredBalanceMinor = parseMajorToMinor(enteredBalance);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid balance.');
      setSaved(false);
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await repository.create({
        sourceId,
        previousBalanceMinor: balanceMinor,
        enteredBalanceMinor,
        currencyCode,
        occurredAt: new Date().toISOString(),
        reason: reason || null,
      });
      setSaved(true);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this balance.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
          style={styles.keyboardView}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.header}>
              <View style={styles.headerText}>
                <ThemedText type="heading">Update balance</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Source: {sourceName}
                </ThemedText>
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
                <ThemedText type="heading" themeColor="textSecondary">×</ThemedText>
              </Pressable>
            </View>

            <Card style={styles.summaryCard}>
              <ThemedText type="small" themeColor="textSecondary">Currently tracked</ThemedText>
              <ThemedText
                type="title"
                accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                {currentBalance}
              </ThemedText>
            </Card>

            <View style={styles.fieldGroup}>
              <ThemedText type="label">Actual balance</ThemedText>
              <Input
                value={enteredBalance}
                onChangeText={(value) => { setEnteredBalance(value); setError(null); setSaved(false); }}
                editable={!isSaving}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Actual balance"
                style={styles.input}
              />
              <ThemedText type="small" themeColor="textSecondary">
                Enter the balance you actually observe for {sourceName}.
              </ThemedText>
              {previewDiffMinor !== null && (
                <View
                  style={[
                    styles.diffPreview,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}>
                  <ThemedText type="label" themeColor="textSecondary">
                    Difference preview
                  </ThemedText>
                  <ThemedText
                    type="smallBold"
                    themeColor={
                      previewDiffMinor > 0
                        ? 'positive'
                        : previewDiffMinor < 0
                          ? 'destructive'
                          : 'textSecondary'
                    }
                    style={styles.tabularAmount}
                    accessibilityLabel={isPrivacyEnabled ? 'Difference hidden' : undefined}>
                    {previewDiffMinor === 0
                      ? 'Matches tracked balance'
                      : `${formatSignedAmount(
                          Math.abs(previewDiffMinor),
                          currencyCode,
                          previewDiffMinor > 0 ? '+' : '−',
                        )} (${previewDiffMinor > 0 ? 'credit' : 'debit'})`}
                  </ThemedText>
                </View>
              )}
            </View>

            <View style={styles.fieldGroup}>
              <ThemedText type="label">Reason (optional)</ThemedText>
              <Input
                value={reason}
                onChangeText={(value) => { setReason(value); setError(null); setSaved(false); }}
                editable={!isSaving}
                placeholder="Why is this different?"
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="Reconciliation reason"
              />
            </View>

            {error && (
              <ThemedText themeColor="destructive" accessibilityRole="alert">{error}</ThemedText>
            )}
            {saved && (
              <ThemedText themeColor="positive" accessibilityRole="alert">Balance updated.</ThemedText>
            )}

            <Button
              label={isSaving ? 'Saving…' : saved ? 'Saved' : 'Save balance update'}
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
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: Spacing.three, padding: Spacing.three, paddingBottom: Spacing.six },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: Spacing.two },
  headerText: { flex: 1 },
  closeButton: { minWidth: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: Radii.small },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  summaryCard: { borderRadius: Radii.small, padding: Spacing.three, gap: Spacing.one },
  fieldGroup: { gap: Spacing.two },
  input: { minHeight: 46, borderWidth: 1, borderRadius: Radii.small, paddingHorizontal: Spacing.three },
  diffPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});
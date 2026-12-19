import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ModalFormScaffold } from '@/components/ui/modal-sheet';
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
    <ModalFormScaffold
      title="Update balance"
      subtitle={`Source: ${sourceName}`}
      onClose={onClose}
      closeDisabled={isSaving}>
      <Card style={styles.summaryCard}>
        <ThemedText type="small" themeColor="textSecondary">Currently tracked</ThemedText>
        <ThemedText
          type="title"
          style={styles.tabularAmount}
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
          accessibilityLabel="Actual balance"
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
    </ModalFormScaffold>
  );
}

const styles = StyleSheet.create({
  summaryCard: { gap: Spacing.one },
  fieldGroup: { gap: Spacing.two },
  diffPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createReconciliationRepository } from '@/database/repositories/reconciliations';
import { useTheme } from '@/hooks/use-theme';
import { formatLiveAmountInput, getCurrencySymbol, parseMajorToMinor } from '@/lib/money';

import { ThemedText } from '../themed-text';

type UpdateBalanceProps = {
  sourceId: string;
  sourceName: string;
  currencyCode: string;
  balanceMinor: number;
  /** Set true when already rendered inside a parent Modal to avoid nesting. */
  embedded?: boolean;
  onClose: () => void;
  onSaved: () => void;
};

/**
 * Two-thirds bottom drawer to reconcile a source's tracked balance with the
 * actual observed balance.
 */
export function UpdateBalance({
  sourceId,
  sourceName,
  currencyCode,
  balanceMinor,
  embedded = false,
  onClose,
  onSaved,
}: UpdateBalanceProps) {
  const theme = useTheme();
  const { showToast } = useToast();
  const { isPrivacyEnabled, formatAmount, formatSignedAmount } = usePrivacy();
  const client = useDatabase();
  const repository = useMemo(() => createReconciliationRepository(client), [client]);

  const [enteredBalance, setEnteredBalance] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const currencySymbol = getCurrencySymbol(currencyCode);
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
      showToast('Balance reconciled.', 'positive');
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this balance.');
    } finally {
      setIsSaving(false);
    }
  }

  const formContent = (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}>
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View
          style={[
            styles.amountCard,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}>
          <ThemedText type="label" themeColor="textSecondary">
            Actual balance
          </ThemedText>
          <View style={styles.amountRow}>
            <ThemedText
              type="title"
              themeColor="primary"
              style={styles.currencySymbol}>
              {currencySymbol}
            </ThemedText>
            <TextInput
              value={enteredBalance}
              onChangeText={(value) => {
                setEnteredBalance(formatLiveAmountInput(value, currencyCode));
                setError(null);
              }}
              editable={!isSaving}
              autoFocus={!embedded}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={theme.textSecondary}
              selectionColor={theme.primary}
              accessibilityLabel="Actual balance"
              style={[styles.amountInput, { color: theme.text }]}
            />
          </View>
          <View style={styles.trackedFooter}>
            <ThemedText
              type="label"
              themeColor="textSecondary"
              style={styles.tabularAmount}
              accessibilityLabel={isPrivacyEnabled ? 'Tracked balance hidden' : undefined}>
              {`Tracked: ${currentBalance}`}
            </ThemedText>
          </View>
        </View>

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

        <View style={styles.fieldGroup}>
          <ThemedText type="label" themeColor="textSecondary">
            Reason (optional)
          </ThemedText>
          <Input
            value={reason}
            onChangeText={(value) => {
              setReason(value);
              setError(null);
            }}
            editable={!isSaving}
            placeholder="Why is this different?"
            accessibilityLabel="Reconciliation reason"
          />
        </View>

        {error && (
          <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
            {error}
          </ThemedText>
        )}

        <View style={styles.footer}>
          <Button
            label={isSaving ? 'Saving…' : 'Save reconciliation'}
            onPress={() => {
              void handleSave();
            }}
            disabled={isSaving || !enteredBalance.trim()}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  if (embedded) {
    return formContent;
  }

  return (
    <BottomDrawerSheet
      visible
      title="Reconcile balance"
      subtitle={sourceName}
      closeDisabled={isSaving}
      onClose={onClose}>
      {formContent}
    </BottomDrawerSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  trackedFooter: {
    alignItems: 'flex-end',
    paddingTop: 2,
  },
  amountCard: {
    borderRadius: Radii.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  currencySymbol: {
    fontSize: 28,
    lineHeight: 34,
  },
  amountInput: {
    flex: 1,
    fontFamily: FontFamilies.bold,
    fontSize: 32,
    lineHeight: 38,
    fontVariant: ['tabular-nums'],
    paddingVertical: 4,
  },
  fieldGroup: {
    gap: Spacing.one + 2,
  },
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
  footer: {
    paddingTop: Spacing.one,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LowBalanceBanner } from '@/components/ui/low-balance-banner';
import { ModalFormScaffold } from '@/components/ui/modal-sheet';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import { createMoneySourceRepository, type MoneySource } from '@/database/repositories/money-sources';
import {
  createTransactionRepository,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import { calculateBalancesForSources } from '@/domain/balance';
import { validateTransfer } from '@/domain/transfer';
import { useTheme } from '@/hooks/use-theme';
import { getCurrencySymbol, parseMajorToMinor } from '@/lib/money';

import { ThemedText } from '../themed-text';

type TransferFormProps = {
  initialFromId?: string | null;
  onClose: () => void;
  onSaved?: () => void;
};

export function TransferForm({ initialFromId, onClose, onSaved }: TransferFormProps) {
  const theme = useTheme();
  const { defaultCurrency } = useAppPreferences();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const transactionRepository = useMemo(() => createTransactionRepository(client), [client]);

  const [sources, setSources] = useState<MoneySource[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<TransactionLedgerEntry[]>([]);
  const [sourcesError, setSourcesError] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [fromId, setFromId] = useState<string | null>(initialFromId ?? null);
  const [toId, setToId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([sourceRepository.list(), transactionRepository.listLedgerEntries()])
      .then(([list, entries]) => {
        if (!active) return;
        setSources(list);
        setLedgerEntries(entries);
        setSourcesError(null);
        if (list.length > 0) {
          const preferredFrom =
            initialFromId && list.some((s) => s.id === initialFromId)
              ? initialFromId
              : list[0].id;
          setFromId((current) => current ?? preferredFrom);
          const fallbackTo = list.find((s) => s.id !== preferredFrom)?.id ?? null;
          setToId((current) => current ?? fallbackTo);
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setSourcesError(cause instanceof Error ? cause.message : 'Unable to load money sources.');
      });
    return () => { active = false; };
  }, [sourceRepository, transactionRepository, initialFromId]);

  const balanceById = useMemo(() => {
    const tracked = calculateBalancesForSources(sources, ledgerEntries);
    return new Map(tracked.sources.map((item) => [item.sourceId, item.balanceMinor]));
  }, [sources, ledgerEntries]);

  function resetDirtyState() {
    setError(null);
    setSaved(false);
  }

  function handleSelectFrom(nextFromId: string) {
    setFromId(nextFromId);
    if (toId === nextFromId) {
      const nextTo = sources.find((s) => s.id !== nextFromId)?.id ?? null;
      setToId(nextTo);
    }
    resetDirtyState();
  }

  async function handleSave() {
    if (savingRef.current) return;
    if (!fromId || !toId) {
      setError('Select both a source and a destination.');
      setSaved(false);
      return;
    }

    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(amount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid amount.');
      setSaved(false);
      return;
    }
    if (amountMinor <= 0) {
      setError('Enter a positive amount.');
      setSaved(false);
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    setError(null);
    try {
      const transfer = validateTransfer({
        fromSourceId: fromId,
        toSourceId: toId,
        amountMinor,
        occurredAt: new Date().toISOString(),
      });
      await transactionRepository.createTransfer({
        sourceId: transfer.fromSourceId,
        toSourceId: transfer.toSourceId,
        amountMinor: transfer.amountMinor,
        occurredAt: transfer.occurredAt,
        description: note || null,
      });
      setSaved(true);
      onSaved?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this transfer.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  const selectedSource = sources.find((s) => s.id === fromId) ?? sources[0];
  const currencySymbol = getCurrencySymbol(selectedSource?.currencyCode ?? defaultCurrency);
  const selectedBalanceMinor = selectedSource
    ? (balanceById.get(selectedSource.id) ?? selectedSource.openingBalanceMinor)
    : 0;
  const parsedAmountMinor = useMemo(() => {
    if (!amount.trim()) return null;
    try {
      const value = parseMajorToMinor(amount);
      return value > 0 ? value : null;
    } catch {
      return null;
    }
  }, [amount]);
  const hasLowBalanceWarning =
    Boolean(selectedSource) &&
    parsedAmountMinor !== null &&
    parsedAmountMinor > selectedBalanceMinor;

  return (
    <ModalFormScaffold
      title="Transfer"
      subtitle="Move money between your sources"
      onClose={onClose}
      closeDisabled={isSaving}>
      <Card style={styles.amountCard}>
        <View style={styles.amountHeaderRow}>
          <ThemedText type="label" themeColor="textSecondary">Amount</ThemedText>
          {selectedSource && (
            <ThemedText
              type="label"
              themeColor={hasLowBalanceWarning ? 'warning' : 'textSecondary'}
              style={styles.tabularAmount}
              accessibilityLabel={isPrivacyEnabled ? 'Source balance hidden' : undefined}>
              {`${selectedSource.name}: ${formatAmount(selectedBalanceMinor, selectedSource.currencyCode)}`}
            </ThemedText>
          )}
        </View>
        <View style={styles.amountRow}>
          <ThemedText type="amount" style={styles.currencyPrefix}>{currencySymbol}</ThemedText>
          <TextInput
            value={amount}
            onChangeText={(value) => { setAmount(value); resetDirtyState(); }}
            editable={!isSaving}
            keyboardType="decimal-pad"
            placeholder="0.00"
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel="Transfer amount"
            style={[styles.amountInput, { color: theme.text }]}
          />
        </View>
        {hasLowBalanceWarning && selectedSource && (
          <LowBalanceBanner
            message={`Exceeds ${selectedSource.name}'s balance (${formatAmount(selectedBalanceMinor, selectedSource.currencyCode)}).`}
          />
        )}
      </Card>

      {sourcesError ? (
        <ThemedText themeColor="destructive" accessibilityRole="alert">{sourcesError}</ThemedText>
      ) : sources.length < 2 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Add at least two active money sources to make a transfer.
        </ThemedText>
      ) : (
        <>
          <View style={styles.fieldGroup}>
            <ThemedText type="label">From</ThemedText>
            <View style={styles.optionGroup}>
              {sources.map((item) => {
                const selected = fromId === item.id;
                const bal = balanceById.get(item.id) ?? item.openingBalanceMinor;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleSelectFrom(item.id)}
                    disabled={isSaving}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected, disabled: isSaving }}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        borderColor: selected ? theme.primary : theme.border,
                        backgroundColor: selected ? theme.backgroundElement : theme.surface,
                      },
                      pressed && styles.pressed,
                      isSaving && styles.disabled,
                    ]}>
                    <View style={styles.optionLeft}>
                      <AppIcon
                        name={item.type}
                        size={16}
                        colorKey={selected ? 'primary' : 'textSecondary'}
                      />
                      <ThemedText type="smallBold" numberOfLines={1}>{item.name}</ThemedText>
                    </View>
                    <ThemedText
                      type="smallBold"
                      style={styles.tabularAmount}
                      accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                      {formatAmount(bal, item.currencyCode)}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText type="label">To</ThemedText>
            <View style={styles.optionGroup}>
              {sources
                .filter((item) => item.id !== fromId)
                .map((item) => {
                  const selected = toId === item.id;
                  const bal = balanceById.get(item.id) ?? item.openingBalanceMinor;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => { setToId(item.id); resetDirtyState(); }}
                      disabled={isSaving}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected, disabled: isSaving }}
                      style={({ pressed }) => [
                        styles.option,
                        {
                          borderColor: selected ? theme.primary : theme.border,
                          backgroundColor: selected ? theme.backgroundElement : theme.surface,
                        },
                        pressed && styles.pressed,
                        isSaving && styles.disabled,
                      ]}>
                      <View style={styles.optionLeft}>
                        <AppIcon
                          name={item.type}
                          size={16}
                          colorKey={selected ? 'primary' : 'textSecondary'}
                        />
                        <ThemedText type="smallBold" numberOfLines={1}>{item.name}</ThemedText>
                      </View>
                      <ThemedText
                        type="smallBold"
                        style={styles.tabularAmount}
                        accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                        {formatAmount(bal, item.currencyCode)}
                      </ThemedText>
                    </Pressable>
                  );
                })}
            </View>
          </View>
        </>
      )}

      <View style={styles.fieldGroup}>
        <ThemedText type="label">Note (optional)</ThemedText>
        <Input
          value={note}
          onChangeText={(value) => { setNote(value); resetDirtyState(); }}
          editable={!isSaving}
          placeholder="What was this for?"
          accessibilityLabel="Transfer note"
        />
      </View>

      {error && (
        <ThemedText themeColor="destructive" accessibilityRole="alert">{error}</ThemedText>
      )}
      {saved && (
        <ThemedText themeColor="positive" accessibilityRole="alert">Transfer saved.</ThemedText>
      )}

      <Button
        label={isSaving ? 'Saving…' : saved ? 'Saved' : 'Save transfer'}
        onPress={handleSave}
        disabled={isSaving || saved || sources.length < 2}
      />
    </ModalFormScaffold>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  amountCard: { gap: Spacing.two },
  amountHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  currencyPrefix: { fontFamily: FontFamilies.bold },
  amountInput: { flex: 1, fontFamily: FontFamilies.bold, fontSize: 30, lineHeight: 36, padding: 0, fontVariant: ['tabular-nums'] },
  fieldGroup: { gap: Spacing.two },
  optionGroup: { gap: Spacing.two },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    minHeight: 48,
  },
  optionLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flex: 1, minWidth: 0 },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

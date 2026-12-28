import { useEffect, useMemo, useRef, useState } from 'react';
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
import { LowBalanceBanner } from '@/components/ui/low-balance-banner';
import { SelectDropdown, type SelectOption } from '@/components/ui/select-dropdown';
import { useToast } from '@/components/ui/toast';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import { useDatabase } from '@/database/database-provider';
import {
  createMoneySourceRepository,
  type MoneySource,
} from '@/database/repositories/money-sources';
import {
  createTransactionRepository,
  type TransactionLedgerEntry,
} from '@/database/repositories/transactions';
import { calculateBalancesForSources } from '@/domain/balance';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { validateTransfer } from '@/domain/transfer';
import { useTheme } from '@/hooks/use-theme';
import { formatLiveAmountInput, getCurrencySymbol, parseMajorToMinor } from '@/lib/money';

import { ThemedText } from '../themed-text';

type TransferFormProps = {
  initialFromId?: string | null;
  /** Set true when rendered inside the center `+` sheet to avoid a nested modal. */
  embedded?: boolean;
  onClose: () => void;
  onSaved?: () => void;
};

/**
 * Transfer form using dropdown pickers for `From` and `To` (preventing identical
 * source/destination selection). Opens as a two-thirds bottom drawer unless
 * `embedded` is true.
 */
export function TransferForm({
  initialFromId,
  embedded = false,
  onClose,
  onSaved,
}: TransferFormProps) {
  const theme = useTheme();
  const { showToast } = useToast();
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
          const fromCurrency = list.find((s) => s.id === preferredFrom)?.currencyCode;
          setFromId((current) => current ?? preferredFrom);
          const fallbackTo =
            list.find((s) => s.id !== preferredFrom && s.currencyCode === fromCurrency)?.id ??
            list.find((s) => s.id !== preferredFrom)?.id ??
            null;
          setToId((current) => current ?? fallbackTo);
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setSourcesError(
          cause instanceof Error ? cause.message : 'Unable to load money sources.',
        );
      });
    return () => {
      active = false;
    };
  }, [sourceRepository, transactionRepository, initialFromId]);

  const balanceById = useMemo(() => {
    const tracked = calculateBalancesForSources(sources, ledgerEntries);
    return new Map(tracked.sources.map((item) => [item.sourceId, item.balanceMinor]));
  }, [sources, ledgerEntries]);

  function toSelectOption(item: MoneySource): SelectOption {
    const bal = balanceById.get(item.id) ?? item.openingBalanceMinor;
    return {
      value: item.id,
      label: item.name,
      subtitle: `${SOURCE_TYPE_LABELS[item.type]} · ${item.currencyCode}`,
      trailing: isPrivacyEnabled ? undefined : formatAmount(bal, item.currencyCode),
      icon: item.type,
    };
  }

  function handleSelectFrom(nextFromId: string) {
    const prevFromId = fromId;
    setFromId(nextFromId);
    const nextFrom = sources.find((s) => s.id === nextFromId);
    if (nextFrom && amount) {
      setAmount(formatLiveAmountInput(amount, nextFrom.currencyCode));
    }
    if (toId === nextFromId) {
      // Swap with previous From when available so From and To never match.
      const swapTarget =
        prevFromId && prevFromId !== nextFromId && sources.some((s) => s.id === prevFromId)
          ? prevFromId
          : (sources.find((s) => s.id !== nextFromId)?.id ?? null);
      setToId(swapTarget);
    }
    setError(null);
  }

  function handleSelectTo(nextToId: string) {
    if (nextToId === fromId) return;
    setToId(nextToId);
    setError(null);
  }

  async function handleSave() {
    if (savingRef.current) return;
    if (!fromId || !toId) {
      setError('Select both a source and a destination.');
      return;
    }
    if (fromId === toId) {
      setError('Source and destination must be different.');
      return;
    }
    const fromSource = sources.find((s) => s.id === fromId);
    const toSource = sources.find((s) => s.id === toId);
    if (fromSource && toSource && fromSource.currencyCode !== toSource.currencyCode) {
      setError(
        `Different currencies (${fromSource.currencyCode} → ${toSource.currencyCode}). Exchange-rate conversion is required before transferring across currencies.`,
      );
      return;
    }

    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(amount);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enter a valid amount.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Enter a positive amount.');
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
      showToast('Transfer saved.', 'positive');
      onSaved?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save this transfer.');
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  const selectedFrom = sources.find((s) => s.id === fromId) ?? null;
  const selectedTo = sources.find((s) => s.id === toId) ?? null;
  const hasCurrencyMismatch = Boolean(
    selectedFrom && selectedTo && selectedFrom.currencyCode !== selectedTo.currencyCode,
  );
  const activeCurrency = selectedFrom?.currencyCode ?? defaultCurrency;
  const currencySymbol = getCurrencySymbol(activeCurrency);
  const selectedBalanceMinor = selectedFrom
    ? (balanceById.get(selectedFrom.id) ?? selectedFrom.openingBalanceMinor)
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
    Boolean(selectedFrom) &&
    parsedAmountMinor !== null &&
    parsedAmountMinor > selectedBalanceMinor;

  const fromOptions = useMemo(
    () => sources.map(toSelectOption),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sources, balanceById, isPrivacyEnabled],
  );
  const toOptions = useMemo(
    () => sources.filter((s) => s.id !== fromId).map(toSelectOption),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sources, fromId, balanceById, isPrivacyEnabled],
  );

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
          <View style={styles.amountHeaderRow}>
            <ThemedText type="label" themeColor="textSecondary">
              Amount
            </ThemedText>
            {selectedFrom && (
              <ThemedText
                type="label"
                themeColor={hasLowBalanceWarning ? 'warning' : 'textSecondary'}
                style={styles.tabularAmount}
                accessibilityLabel={isPrivacyEnabled ? 'Source balance hidden' : undefined}>
                {`${selectedFrom.name}: ${formatAmount(selectedBalanceMinor, selectedFrom.currencyCode)}`}
              </ThemedText>
            )}
          </View>
          <View style={styles.amountRow}>
            <ThemedText
              type="title"
              themeColor="primary"
              style={styles.currencyPrefix}>
              {currencySymbol}
            </ThemedText>
            <TextInput
              value={amount}
              onChangeText={(value) => {
                setAmount(formatLiveAmountInput(value, activeCurrency));
                setError(null);
              }}
              editable={!isSaving}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={theme.textSecondary}
              selectionColor={theme.primary}
              accessibilityLabel="Transfer amount"
              style={[styles.amountInput, { color: theme.text }]}
            />
          </View>
          {hasLowBalanceWarning && selectedFrom && (
            <LowBalanceBanner
              message={`Exceeds ${selectedFrom.name}'s balance (${formatAmount(selectedBalanceMinor, selectedFrom.currencyCode)}).`}
            />
          )}
        </View>

        {sourcesError ? (
          <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
            {sourcesError}
          </ThemedText>
        ) : sources.length < 2 ? (
          <ThemedText type="small" themeColor="textSecondary">
            Add at least two active money sources to make a transfer.
          </ThemedText>
        ) : (
          <View style={styles.rowPair}>
            <View style={styles.rowHalf}>
              <SelectDropdown
                label="From"
                valueLabel={selectedFrom?.name ?? null}
                placeholder="Select source"
                icon={selectedFrom?.type}
                selectedValue={fromId}
                disabled={isSaving}
                options={fromOptions}
                onSelect={handleSelectFrom}
              />
            </View>
            <View style={styles.rowHalf}>
              <SelectDropdown
                label="To"
                valueLabel={selectedTo?.name ?? null}
                placeholder="Select destination"
                icon={selectedTo?.type}
                selectedValue={toId}
                disabled={isSaving}
                options={toOptions}
                onSelect={handleSelectTo}
              />
            </View>
          </View>
        )}

        {hasCurrencyMismatch && selectedFrom && selectedTo && (
          <LowBalanceBanner
            message={`Cross-currency transfer (${selectedFrom.currencyCode} → ${selectedTo.currencyCode}) is paused until an exchange-rate source is connected. Choose two ${selectedFrom.currencyCode} sources, or turn on internet once currency conversion is enabled.`}
          />
        )}

        <View style={styles.fieldGroup}>
          <ThemedText type="label" themeColor="textSecondary">
            Note (optional)
          </ThemedText>
          <Input
            value={note}
            onChangeText={(value) => {
              setNote(value);
              setError(null);
            }}
            editable={!isSaving}
            placeholder="What was this for?"
            accessibilityLabel="Transfer note"
          />
        </View>

        {error && (
          <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
            {error}
          </ThemedText>
        )}

        <View style={styles.footer}>
          <Button
            label={isSaving ? 'Saving…' : 'Save transfer'}
            onPress={() => {
              void handleSave();
            }}
            disabled={
              isSaving ||
              sources.length < 2 ||
              !fromId ||
              !toId ||
              fromId === toId ||
              hasCurrencyMismatch
            }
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
      title="Transfer"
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
  amountCard: {
    borderRadius: Radii.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  amountHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  currencyPrefix: {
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
  rowPair: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  rowHalf: {
    flex: 1,
    minWidth: 0,
  },
  fieldGroup: {
    gap: Spacing.one + 2,
  },
  footer: {
    paddingTop: Spacing.one,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

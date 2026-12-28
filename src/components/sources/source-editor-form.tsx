import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectDropdown } from '@/components/ui/select-dropdown';
import { FontFamilies, Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { COMMON_CURRENCIES } from '@/database/repositories/display-preferences';
import type {
  CreateMoneySource,
  MoneySource,
  MoneySourceType,
  SourceDetails,
} from '@/database/repositories/money-sources';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';
import { formatLiveAmountInput, getCurrencyInfo, parseMajorToMinor } from '@/lib/money';

type SourceEditorFormProps =
  | {
      mode: 'create';
      visible: boolean;
      onClose: () => void;
      onCreate: (input: CreateMoneySource) => Promise<void>;
    }
  | {
      mode: 'edit';
      visible: boolean;
      source: MoneySource;
      onClose: () => void;
      onUpdate: (input: SourceDetails) => Promise<void>;
    };

const SOURCE_TYPES: MoneySourceType[] = ['bank', 'cash', 'wallet', 'card'];
const MAX_SOURCE_NAME_LENGTH = 25;

/**
 * Two-thirds bottom drawer to create a new money source or edit an existing source.
 */
export function SourceEditorForm(props: SourceEditorFormProps) {
  const theme = useTheme();
  const { defaultCurrency } = useAppPreferences();
  const isEdit = props.mode === 'edit';
  const initialSource = isEdit ? props.source : null;

  const [name, setName] = useState(initialSource?.name ?? '');
  const [type, setType] = useState<MoneySourceType>(initialSource?.type ?? 'bank');
  const [balance, setBalance] = useState('');
  const [currency, setCurrency] = useState(initialSource?.currencyCode ?? defaultCurrency);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);

  const selectedCurrencyInfo = getCurrencyInfo(currency);

  const currencyOptions = COMMON_CURRENCIES.includes(
    currency as (typeof COMMON_CURRENCIES)[number],
  )
    ? COMMON_CURRENCIES
    : [currency, ...COMMON_CURRENCIES];

  async function handleSave() {
    if (savingRef.current) return;

    const trimmedName = name.trim().slice(0, MAX_SOURCE_NAME_LENGTH);
    if (!trimmedName) {
      setError('Source name is required.');
      return;
    }

    if (props.mode === 'edit') {
      savingRef.current = true;
      setIsSaving(true);
      setError(null);
      try {
        await props.onUpdate({ name: trimmedName, type });
        props.onClose();
      } catch (cause) {
        savingRef.current = false;
        setError(
          cause instanceof Error ? cause.message : 'Unable to update this source.',
        );
        setIsSaving(false);
      }
      return;
    }

    let openingBalanceMinor: number;
    try {
      openingBalanceMinor = parseMajorToMinor(balance || '0');
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Enter a valid opening balance.',
      );
      return;
    }
    if (openingBalanceMinor < 0) {
      setError('Opening balance must be zero or greater.');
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
        currencyCode: currency,
      });
      props.onClose();
    } catch (cause) {
      savingRef.current = false;
      setError(cause instanceof Error ? cause.message : 'Unable to save this source.');
      setIsSaving(false);
    }
  }

  return (
    <BottomDrawerSheet
      visible={props.visible}
      title={isEdit ? 'Edit source' : 'Add source'}
      closeDisabled={isSaving}
      onClose={props.onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.fieldGroup}>
            <ThemedText type="label" themeColor="textSecondary">
              Name
            </ThemedText>
            <Input
              value={name}
              onChangeText={(value) => {
                setName(value.slice(0, MAX_SOURCE_NAME_LENGTH));
                setError(null);
              }}
              editable={!isSaving}
              maxLength={MAX_SOURCE_NAME_LENGTH}
              autoFocus={!isEdit}
              placeholder="e.g. Main bank account"
              accessibilityLabel="Source name"
              returnKeyType="next"
            />
          </View>

          {!isEdit && (
            <View
              style={[
                styles.amountCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}>
              <ThemedText type="label" themeColor="textSecondary">
                Opening balance
              </ThemedText>
              <View style={styles.amountRow}>
                <ThemedText
                  type="title"
                  themeColor="primary"
                  style={styles.currencySymbol}>
                  {selectedCurrencyInfo.symbol}
                </ThemedText>
                <TextInput
                  value={balance}
                  onChangeText={(value) => {
                    setBalance(formatLiveAmountInput(value, currency));
                    setError(null);
                  }}
                  editable={!isSaving}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={theme.textSecondary}
                  selectionColor={theme.primary}
                  accessibilityLabel="Opening balance"
                  style={[styles.amountInput, { color: theme.text }]}
                />
              </View>
            </View>
          )}

          <View style={styles.rowPair}>
            <View style={styles.rowHalf}>
              <SelectDropdown
                label="Type"
                valueLabel={SOURCE_TYPE_LABELS[type]}
                placeholder="Select type"
                selectedValue={type}
                disabled={isSaving}
                options={SOURCE_TYPES.map((item) => ({
                  value: item,
                  label: SOURCE_TYPE_LABELS[item],
                  icon: item,
                }))}
                onSelect={(value) => {
                  setType(value as MoneySourceType);
                  setError(null);
                }}
              />
            </View>

            {!isEdit && (
              <View style={styles.rowHalf}>
                <SelectDropdown
                  label="Currency"
                  valueLabel={`${selectedCurrencyInfo.symbol} ${selectedCurrencyInfo.code}`}
                  placeholder="Currency"
                  selectedValue={currency}
                  disabled={isSaving}
                  options={currencyOptions.map((code) => {
                    const info = getCurrencyInfo(code);
                    return {
                      value: code,
                      label: `${info.code} — ${info.name}`,
                      subtitle: info.country || undefined,
                      trailing: info.symbol,
                    };
                  })}
                  onSelect={(value) => {
                    setCurrency(value);
                    if (balance) {
                      setBalance(formatLiveAmountInput(balance, value));
                    }
                    setError(null);
                  }}
                />
              </View>
            )}
          </View>

          {error && (
            <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}

          <View style={styles.footer}>
            <Button
              label={isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Save source'}
              onPress={() => {
                void handleSave();
              }}
              disabled={isSaving}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  fieldGroup: {
    gap: Spacing.one + 2,
  },
  rowPair: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  rowHalf: {
    flex: 1,
    minWidth: 0,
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
  footer: {
    paddingTop: Spacing.one,
  },
});

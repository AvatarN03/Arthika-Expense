import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ModalFormScaffold } from '@/components/ui/modal-sheet';
import { SelectableChip } from '@/components/ui/selectable-chip';
import { Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { COMMON_CURRENCIES } from '@/database/repositories/display-preferences';
import type {
  CreateMoneySource,
  MoneySource,
  MoneySourceType,
  SourceDetails,
} from '@/database/repositories/money-sources';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { parseMajorToMinor } from '@/lib/money';

type SourceEditorFormProps =
  | {
      mode: 'create';
      onClose: () => void;
      onCreate: (input: CreateMoneySource) => Promise<void>;
    }
  | {
      mode: 'edit';
      source: MoneySource;
      onClose: () => void;
      onUpdate: (input: SourceDetails) => Promise<void>;
    };

const SOURCE_TYPES: MoneySourceType[] = ['bank', 'cash', 'wallet'];

/**
 * Modal form to create a new money source or edit an existing source's name and type.
 */
export function SourceEditorForm(props: SourceEditorFormProps) {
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

  async function handleSave() {
    if (savingRef.current) return;

    const trimmedName = name.trim();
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
      openingBalanceMinor = parseMajorToMinor(balance);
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
      setError(cause instanceof Error ? cause.message : 'Unable to save this source.');
      setIsSaving(false);
    }
  }

  return (
    <ModalFormScaffold
      title={isEdit ? 'Edit source' : 'Add source'}
      subtitle={
        isEdit
          ? 'Update source name or account type.'
          : 'Track a new bank account, cash, or wallet.'
      }
      onClose={props.onClose}
      closeDisabled={isSaving}>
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
          {SOURCE_TYPES.map((item) => (
            <SelectableChip
              key={item}
              label={SOURCE_TYPE_LABELS[item]}
              selected={type === item}
              disabled={isSaving}
              accessibilityRole="radio"
              onPress={() => {
                setType(item);
                setError(null);
              }}
            />
          ))}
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
              {COMMON_CURRENCIES.map((code) => (
                <SelectableChip
                  key={code}
                  label={code}
                  selected={currency.trim().toUpperCase() === code}
                  disabled={isSaving}
                  accessibilityRole="radio"
                  onPress={() => {
                    setCurrency(code);
                    setError(null);
                  }}
                />
              ))}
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
          isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Save source'
        }
        onPress={handleSave}
        disabled={isSaving}
      />
    </ModalFormScaffold>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { gap: Spacing.two },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});

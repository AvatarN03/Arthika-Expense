import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { settingsSharedStyles } from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { formatLiveAmountInput, getCurrencySymbol, parseMajorToMinor } from '@/lib/money';

type SettingsBudgetSectionProps = {
  currencyCode: string;
  inputValue: string;
  savedBudgetMinor: number | null;
  isSaving: boolean;
  onChangeInput: (value: string) => void;
  onSave: () => void;
  onRemove: () => void;
};

/**
 * Settings section for configuring the optional overall monthly spending budget.
 * Save stays disabled until the entered value is valid and differs from the saved limit.
 */
export function SettingsBudgetSection({
  currencyCode,
  inputValue,
  savedBudgetMinor,
  isSaving,
  onChangeInput,
  onSave,
  onRemove,
}: SettingsBudgetSectionProps) {
  const symbol = getCurrencySymbol(currencyCode);

  const canSave = useMemo(() => {
    const trimmed = inputValue.trim();
    if (!trimmed) return false;
    try {
      const parsed = parseMajorToMinor(trimmed);
      return parsed > 0 && parsed !== savedBudgetMinor;
    } catch {
      return false;
    }
  }, [inputValue, savedBudgetMinor]);

  return (
    <View style={settingsSharedStyles.section}>
      <Card style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">
          Set an overall spending limit for {currencyCode}. Home shows a progress
          bar once configured.
        </ThemedText>

        <Input
          value={inputValue}
          onChangeText={(text) => onChangeInput(formatLiveAmountInput(text, currencyCode))}
          placeholder={`e.g. ${symbol}${formatLiveAmountInput('20000', currencyCode)}`}
          keyboardType="decimal-pad"
          accessibilityLabel="Monthly budget limit"
        />

        <Button
          label={isSaving ? 'Saving…' : 'Save budget'}
          onPress={onSave}
          disabled={isSaving || !canSave}
        />

        {savedBudgetMinor !== null && (
          <Button
            label="Remove budget"
            variant="ghost"
            onPress={onRemove}
            disabled={isSaving}
          />
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
});

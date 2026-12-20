import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { DEFAULT_EXPENSE_CATEGORIES } from '@/database/repositories/category-preferences';
import {
  DEFAULT_INCOME_CATEGORIES,
  MAX_TOTAL_INCOME_CATEGORIES,
} from '@/database/repositories/income-category-preferences';
import { DEFAULT_PAYMENT_METHODS } from '@/database/repositories/payment-method-preferences';
import { useTheme } from '@/hooks/use-theme';

const MAX_TOTAL_CATEGORIES = 9;
const MAX_TOTAL_PAYMENT_METHODS = 7;
const COLLAPSED_VISIBLE_COUNT = 4;

type CustomListBlockProps = {
  title: string;
  subtitle: string;
  builtInItems: readonly string[];
  items: readonly string[];
  maxTotal: number;
  newValue: string;
  isSaving: boolean;
  error: string | null;
  placeholder: string;
  removeLabelPrefix: string;
  separated?: boolean;
  onChangeNewValue: (value: string) => void;
  onAdd: () => void;
  onRemove: (name: string) => void;
};

function CustomListEditorBlock({
  title,
  subtitle,
  builtInItems,
  items,
  maxTotal,
  newValue,
  isSaving,
  error,
  placeholder,
  removeLabelPrefix,
  separated = false,
  onChangeNewValue,
  onAdd,
  onRemove,
}: CustomListBlockProps) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);

  const isAtLimit = items.length >= maxTotal;
  const hasOverflow = items.length > COLLAPSED_VISIBLE_COUNT;
  const visibleItems = expanded ? items : items.slice(0, COLLAPSED_VISIBLE_COUNT);
  const hiddenCount = items.length - COLLAPSED_VISIBLE_COUNT;

  return (
    <View
      style={[
        settingsSharedStyles.prefBlock,
        separated
          ? { borderTopColor: theme.border }
          : { borderTopWidth: 0 },
      ]}>
      <View style={styles.blockHeader}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="label" themeColor="textSecondary">
          {`${items.length} / ${maxTotal}`}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {subtitle}
      </ThemedText>

      <View style={styles.inlineAddRow}>
        <Input
          value={newValue}
          onChangeText={onChangeNewValue}
          editable={!isSaving && !isAtLimit}
          placeholder={isAtLimit ? `Limit of ${maxTotal} reached` : placeholder}
          accessibilityLabel={placeholder}
          style={styles.inlineAddInput}
        />
        <Button
          label={isSaving ? 'Adding…' : 'Add'}
          onPress={onAdd}
          disabled={isSaving || isAtLimit || !newValue.trim()}
        />
      </View>

      {error && (
        <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}

      <View style={settingsSharedStyles.chipRow}>
        {visibleItems.map((item) => {
          const isBuiltIn = builtInItems.includes(item);
          return (
            <Pressable
              key={item}
              disabled={isBuiltIn || isSaving}
              onPress={() => {
                if (!isBuiltIn) onRemove(item);
              }}
              accessibilityRole={isBuiltIn ? undefined : 'button'}
              accessibilityLabel={
                isBuiltIn ? item : `${removeLabelPrefix} ${item}`
              }
              style={({ pressed }) => [
                settingsSharedStyles.chip,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: theme.border,
                },
                pressed && !isBuiltIn && settingsSharedStyles.pressed,
              ]}>
              <ThemedText type="small">
                {isBuiltIn ? item : `${item} ×`}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {hasOverflow && (
        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.toggleBtn, pressed && settingsSharedStyles.pressed]}>
          <ThemedText type="label" themeColor="primary">
            {expanded ? 'Show less' : `Show more (${hiddenCount})`}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

type SettingsExpensesSectionProps = {
  categories: readonly string[];
  newCategoryInput: string;
  isSavingCategory: boolean;
  categoryError: string | null;
  onChangeNewCategory: (value: string) => void;
  onAddCategory: () => void;
  onRemoveCategory: (name: string) => void;
  paymentMethods: readonly string[];
  newPaymentMethodInput: string;
  isSavingPaymentMethod: boolean;
  paymentMethodError: string | null;
  onChangeNewPaymentMethod: (value: string) => void;
  onAddPaymentMethod: () => void;
  onRemovePaymentMethod: (name: string) => void;
  incomeCategories: readonly string[];
  newIncomeCategoryInput: string;
  isSavingIncomeCategory: boolean;
  incomeCategoryError: string | null;
  onChangeNewIncomeCategory: (value: string) => void;
  onAddIncomeCategory: () => void;
  onRemoveIncomeCategory: (name: string) => void;
};

/**
 * Custom expense category, income category, and payment method managers for Settings.
 */
export function SettingsExpensesSection({
  categories,
  newCategoryInput,
  isSavingCategory,
  categoryError,
  onChangeNewCategory,
  onAddCategory,
  onRemoveCategory,
  paymentMethods,
  newPaymentMethodInput,
  isSavingPaymentMethod,
  paymentMethodError,
  onChangeNewPaymentMethod,
  onAddPaymentMethod,
  onRemovePaymentMethod,
  incomeCategories,
  newIncomeCategoryInput,
  isSavingIncomeCategory,
  incomeCategoryError,
  onChangeNewIncomeCategory,
  onAddIncomeCategory,
  onRemoveIncomeCategory,
}: SettingsExpensesSectionProps) {
  return (
    <View style={settingsSharedStyles.section}>
      <Card style={settingsSharedStyles.group}>
        <CustomListEditorBlock
          title="Expense categories"
          subtitle="Available in Add Expense and Activity filter tabs"
          builtInItems={DEFAULT_EXPENSE_CATEGORIES}
          items={categories}
          maxTotal={MAX_TOTAL_CATEGORIES}
          newValue={newCategoryInput}
          isSaving={isSavingCategory}
          error={categoryError}
          placeholder="Add custom category"
          removeLabelPrefix="Remove custom category"
          onChangeNewValue={onChangeNewCategory}
          onAdd={onAddCategory}
          onRemove={onRemoveCategory}
        />

        <CustomListEditorBlock
          title="Income categories"
          subtitle="Available in the Add Income category dropdown"
          builtInItems={DEFAULT_INCOME_CATEGORIES}
          items={incomeCategories}
          maxTotal={MAX_TOTAL_INCOME_CATEGORIES}
          newValue={newIncomeCategoryInput}
          isSaving={isSavingIncomeCategory}
          error={incomeCategoryError}
          placeholder="Add custom income category"
          removeLabelPrefix="Remove custom income category"
          separated
          onChangeNewValue={onChangeNewIncomeCategory}
          onAdd={onAddIncomeCategory}
          onRemove={onRemoveIncomeCategory}
        />

        <CustomListEditorBlock
          title="Payment methods"
          subtitle="Available in the Add Expense payment method dropdown"
          builtInItems={DEFAULT_PAYMENT_METHODS}
          items={paymentMethods}
          maxTotal={MAX_TOTAL_PAYMENT_METHODS}
          newValue={newPaymentMethodInput}
          isSaving={isSavingPaymentMethod}
          error={paymentMethodError}
          placeholder="Add custom payment method"
          removeLabelPrefix="Remove custom payment method"
          separated
          onChangeNewValue={onChangeNewPaymentMethod}
          onAdd={onAddPaymentMethod}
          onRemove={onRemovePaymentMethod}
        />
      </Card>
    </View>
  );
}

type SettingsAboutSectionProps = {
  version: string;
  isCheckingUpdate?: boolean;
  onCheckUpdate: () => void;
  onOpenAbout: () => void;
};

/**
 * App version, GitHub APK update check, and local-only limitations section for Settings.
 */
export function SettingsAboutSection({
  version,
  isCheckingUpdate = false,
  onCheckUpdate,
  onOpenAbout,
}: SettingsAboutSectionProps) {
  return (
    <View style={settingsSharedStyles.section}>
      <Card style={settingsSharedStyles.group}>
        <SettingRow title="Version" icon="info" value={version} />
        <SettingRow
          title={isCheckingUpdate ? 'Checking for updates…' : 'Check for updates'}
          subtitle="Fetch the latest APK release from GitHub"
          icon="sync"
          separated
          disabled={isCheckingUpdate}
          onPress={onCheckUpdate}
        />
        <SettingRow
          title="Local data & limitations"
          subtitle="Offline SQLite storage, backup scope, and MVP limits"
          icon="settings"
          separated
          onPress={onOpenAbout}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  inlineAddRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inlineAddInput: { flex: 1 },
  toggleBtn: { alignSelf: 'flex-start', paddingVertical: 2 },
});

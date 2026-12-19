import { Pressable, StyleSheet, View } from 'react-native';

import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SectionHeader } from '@/components/ui/section-header';
import { Spacing } from '@/constants/theme';
import { DEFAULT_EXPENSE_CATEGORIES } from '@/database/repositories/category-preferences';
import { DEFAULT_PAYMENT_METHODS } from '@/database/repositories/payment-method-preferences';
import { useTheme } from '@/hooks/use-theme';

type CustomListBlockProps = {
  title: string;
  subtitle: string;
  builtInItems: readonly string[];
  items: readonly string[];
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

  return (
    <View
      style={[
        settingsSharedStyles.prefBlock,
        separated
          ? { borderTopColor: theme.border }
          : { borderTopWidth: 0 },
      ]}>
      <ThemedText type="smallBold">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {subtitle}
      </ThemedText>
      <View style={settingsSharedStyles.chipRow}>
        {items.map((item) => {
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
      <View style={styles.inlineAddRow}>
        <Input
          value={newValue}
          onChangeText={onChangeNewValue}
          editable={!isSaving}
          placeholder={placeholder}
          accessibilityLabel={placeholder}
          style={styles.inlineAddInput}
        />
        <Button
          label={isSaving ? 'Adding…' : 'Add'}
          variant="secondary"
          onPress={onAdd}
          disabled={isSaving || !newValue.trim()}
        />
      </View>
      {error && (
        <ThemedText type="small" themeColor="destructive" accessibilityRole="alert">
          {error}
        </ThemedText>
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
};

/**
 * Custom expense category and payment method managers for Settings.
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
}: SettingsExpensesSectionProps) {
  return (
    <View style={settingsSharedStyles.section}>
      <SectionHeader title="Expenses" />
      <Card style={settingsSharedStyles.group}>
        <CustomListEditorBlock
          title="Expense categories"
          subtitle="Available in Add Expense and History filter tabs"
          builtInItems={DEFAULT_EXPENSE_CATEGORIES}
          items={categories}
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
          title="Payment methods"
          subtitle="Available in the Add Expense payment method dropdown"
          builtInItems={DEFAULT_PAYMENT_METHODS}
          items={paymentMethods}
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
  onOpenAbout: () => void;
};

/**
 * App version and local-only limitations info section for Settings.
 */
export function SettingsAboutSection({
  version,
  onOpenAbout,
}: SettingsAboutSectionProps) {
  return (
    <View style={settingsSharedStyles.section}>
      <SectionHeader title="About" />
      <Card style={settingsSharedStyles.group}>
        <SettingRow title="Version" icon="info" value={version} />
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
  inlineAddRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  inlineAddInput: { flex: 1 },
});

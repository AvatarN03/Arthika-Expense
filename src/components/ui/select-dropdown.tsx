import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';
import { AppIcon, type AppIconName } from './app-icon';

export type SelectOption = {
  value: string;
  label: string;
  subtitle?: string;
  trailing?: string;
  icon?: AppIconName;
};

type SelectDropdownProps = {
  label: string;
  valueLabel: string | null;
  placeholder: string;
  icon?: AppIconName;
  options: readonly SelectOption[];
  selectedValue: string | null;
  disabled?: boolean;
  onSelect: (value: string) => void;
};

/** Modal-backed selector dropdown with optional icon, subtitle, and trailing metadata. */
export function SelectDropdown({
  label,
  valueLabel,
  placeholder,
  icon,
  options,
  selectedValue,
  disabled,
  onSelect,
}: SelectDropdownProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.fieldGroup}>
      {label ? <ThemedText type="label">{label}</ThemedText> : null}
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled || options.length === 0}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${valueLabel ?? placeholder}`}
        style={({ pressed }) => [
          styles.selectTrigger,
          {
            backgroundColor: theme.surface,
            borderColor: valueLabel ? theme.primary : theme.border,
          },
          pressed && styles.pressed,
          (disabled || options.length === 0) && styles.disabled,
        ]}>
        <View style={styles.selectTriggerLeft}>
          {icon && (
            <View style={[styles.selectIconBox, { backgroundColor: theme.backgroundSelected }]}>
              <AppIcon name={icon} size={15} colorKey="primary" />
            </View>
          )}
          <ThemedText
            type="smallBold"
            themeColor={valueLabel ? 'text' : 'textSecondary'}
            numberOfLines={1}>
            {valueLabel ?? placeholder}
          </ThemedText>
        </View>
        <AppIcon name="chevron-down" size={16} colorKey="primary" />
      </Pressable>

      <Modal
        visible={open}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setOpen(false)}>
        <Pressable
          style={[styles.dialogBackdrop, { backgroundColor: theme.scrim }]}
          onPress={() => setOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.dialogCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <ThemedText type="smallBold" style={styles.dialogTitle}>
              {label}
            </ThemedText>
            <ScrollView style={styles.dialogScroll} bounces={false}>
              {options.map((opt, index) => {
                const selected = selectedValue === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => {
                      onSelect(opt.value);
                      setOpen(false);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      styles.dialogOption,
                      index > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: theme.border,
                      },
                      selected && { backgroundColor: theme.backgroundSelected },
                      pressed && styles.pressed,
                    ]}>
                    <View style={styles.dialogOptionLeft}>
                      {opt.icon && (
                        <AppIcon
                          name={opt.icon}
                          size={16}
                          colorKey={selected ? 'primary' : 'textSecondary'}
                        />
                      )}
                      <View style={styles.dialogOptionText}>
                        <ThemedText
                          type={selected ? 'smallBold' : 'small'}
                          themeColor={selected ? 'primary' : 'text'}
                          numberOfLines={1}>
                          {opt.label}
                        </ThemedText>
                        {opt.subtitle && (
                          <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
                            {opt.subtitle}
                          </ThemedText>
                        )}
                      </View>
                    </View>
                    <View style={styles.dialogOptionRight}>
                      {opt.trailing && (
                        <ThemedText
                          type="smallBold"
                          themeColor={selected ? 'primary' : 'textSecondary'}
                          style={styles.tabularAmount}>
                          {opt.trailing}
                        </ThemedText>
                      )}
                      {selected && (
                        <View style={[styles.selectedDot, { backgroundColor: theme.primary }]} />
                      )}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { gap: Spacing.one + 2 },
  selectTrigger: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  selectTriggerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  selectIconBox: {
    width: 26,
    height: 26,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
  dialogBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 340,
    maxHeight: '70%',
    borderRadius: Radii.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dialogTitle: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  dialogScroll: {
    maxHeight: 320,
  },
  dialogOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 48,
    gap: Spacing.two,
  },
  dialogOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  dialogOptionText: {
    flex: 1,
    minWidth: 0,
  },
  dialogOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  selectedDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

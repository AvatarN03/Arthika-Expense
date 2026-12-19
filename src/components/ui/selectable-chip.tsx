import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';

type SelectableChipProps = {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  accessibilityRole?: 'button' | 'radio' | 'checkbox';
  accessibilityLabel?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * Consistent 44dp+ selectable pill chip for filters, preference options,
 * and form selectors across light and dark modes.
 */
export function SelectableChip({
  label,
  selected = false,
  disabled = false,
  accessibilityRole = 'button',
  accessibilityLabel,
  onPress,
  style,
}: SelectableChipProps) {
  const theme = useTheme();

  const accessibilityState =
    accessibilityRole === 'checkbox'
      ? { checked: selected, disabled }
      : { selected, disabled };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.primary : theme.backgroundElement,
          borderColor: selected ? theme.primary : theme.border,
        },
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}>
      <ThemedText
        type="small"
        themeColor={selected ? 'primaryForeground' : 'text'}
        numberOfLines={1}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
});

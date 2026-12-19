import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';

type ButtonProps = PressableProps & {
  label: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive';
};

export function Button({ label, variant = 'primary', style, disabled, accessibilityState, ...props }: ButtonProps) {
  const theme = useTheme();
  const backgroundColor =
    variant === 'primary'
      ? theme.primary
      : variant === 'destructive'
        ? theme.destructive
        : 'transparent';
  const labelColor =
    variant === 'primary'
      ? 'primaryForeground'
      : variant === 'destructive'
        ? 'destructiveForeground'
        : 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
      style={(state) => [
        styles.base,
        { backgroundColor },
        variant === 'secondary' && { borderColor: theme.border, borderWidth: 1 },
        variant === 'ghost' && styles.ghost,
        state.pressed && styles.pressed,
        disabled && styles.disabled,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}>
      <ThemedText
        type="smallBold"
        themeColor={labelColor}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghost: {
    paddingHorizontal: Spacing.two,
  },
  pressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.45,
  },
});

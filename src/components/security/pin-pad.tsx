import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import type { PinLength } from '@/domain/app-lock';
import { useTheme } from '@/hooks/use-theme';

type PinPadProps = {
  value: string;
  length: PinLength;
  disabled?: boolean;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
};

const KEY_ROWS: readonly (readonly ('1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '0' | 'clear' | 'backspace')[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['clear', '0', 'backspace'],
];

export function PinPad({
  value,
  length,
  disabled = false,
  onChange,
  onComplete,
}: PinPadProps) {
  const theme = useTheme();

  function handleDigit(digit: string) {
    if (disabled || value.length >= length) return;
    const next = `${value}${digit}`;
    onChange(next);
    if (next.length === length) {
      onComplete?.(next);
    }
  }

  function handleBackspace() {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  }

  function handleClear() {
    if (disabled || value.length === 0) return;
    onChange('');
  }

  return (
    <View style={styles.container}>
      <View
        style={styles.dotsRow}
        accessible
        accessibilityLabel={`${value.length} of ${length} digits entered`}>
        {Array.from({ length }, (_, index) => {
          const filled = index < value.length;
          return (
            <View
              key={index}
              style={[
                styles.dot,
                {
                  borderColor: filled ? theme.primary : theme.border,
                  backgroundColor: filled ? theme.primary : 'transparent',
                },
              ]}
            />
          );
        })}
      </View>

      <View style={styles.keypad}>
        {KEY_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keyRow}>
            {row.map((key) => {
              if (key === 'clear') {
                const clearDisabled = disabled || value.length === 0;
                return (
                  <Pressable
                    key={key}
                    onPress={handleClear}
                    disabled={clearDisabled}
                    accessibilityRole="button"
                    accessibilityLabel="Clear PIN"
                    style={({ pressed }) => [
                      styles.keyButton,
                      styles.utilityKey,
                      pressed && !clearDisabled && styles.pressed,
                      clearDisabled && styles.disabled,
                    ]}>
                    <ThemedText type="smallBold" themeColor="textSecondary">
                      Clear
                    </ThemedText>
                  </Pressable>
                );
              }

              if (key === 'backspace') {
                const backDisabled = disabled || value.length === 0;
                return (
                  <Pressable
                    key={key}
                    onPress={handleBackspace}
                    disabled={backDisabled}
                    accessibilityRole="button"
                    accessibilityLabel="Delete digit"
                    style={({ pressed }) => [
                      styles.keyButton,
                      styles.utilityKey,
                      pressed && !backDisabled && styles.pressed,
                      backDisabled && styles.disabled,
                    ]}>
                    <AppIcon name="backspace" size={20} colorKey="textSecondary" />
                  </Pressable>
                );
              }

              return (
                <Pressable
                  key={key}
                  onPress={() => handleDigit(key)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityLabel={`Digit ${key}`}
                  style={({ pressed }) => [
                    styles.keyButton,
                    {
                      backgroundColor: pressed ? theme.backgroundSelected : theme.surface,
                      borderColor: theme.border,
                    },
                    disabled && styles.disabled,
                  ]}>
                  <ThemedText type="heading">{key}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: Spacing.four,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    minHeight: 24,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: Radii.pill,
    borderWidth: 2,
  },
  keypad: {
    width: '100%',
    maxWidth: 280,
    gap: Spacing.two,
  },
  keyRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  keyButton: {
    flex: 1,
    minHeight: 56,
    borderRadius: Radii.medium,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityKey: {
    borderWidth: 0,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.45,
  },
});

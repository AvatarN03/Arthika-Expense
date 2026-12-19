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
  /** Optional left utility action on the bottom row (e.g., fingerprint unlock). */
  onBiometricPress?: () => void;
  biometricDisabled?: boolean;
};

const KEY_ROWS: readonly (readonly (
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '0'
  | 'left'
  | 'backspace'
)[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['left', '0', 'backspace'],
];

export function PinPad({
  value,
  length,
  disabled = false,
  onChange,
  onComplete,
  onBiometricPress,
  biometricDisabled = false,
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
        accessibilityLabel={`${value.length} digits entered`}>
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
              if (key === 'left') {
                if (onBiometricPress) {
                  return (
                    <Pressable
                      key={key}
                      onPress={onBiometricPress}
                      disabled={disabled || biometricDisabled}
                      accessibilityRole="button"
                      accessibilityLabel="Unlock with fingerprint"
                      style={({ pressed }) => [
                        styles.keyButton,
                        styles.utilityKey,
                        pressed && { backgroundColor: theme.backgroundElement },
                        (disabled || biometricDisabled) && styles.disabled,
                      ]}>
                      <AppIcon name="fingerprint" size={26} colorKey="primary" />
                    </Pressable>
                  );
                }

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
                    onLongPress={handleClear}
                    disabled={backDisabled}
                    accessibilityRole="button"
                    accessibilityLabel="Delete digit"
                    style={({ pressed }) => [
                      styles.keyButton,
                      styles.utilityKey,
                      pressed && !backDisabled && styles.pressed,
                      backDisabled && styles.disabled,
                    ]}>
                    <AppIcon name="backspace" size={22} colorKey="textSecondary" />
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
                      borderColor: pressed ? theme.primary : theme.border,
                    },
                    disabled && styles.disabled,
                  ]}>
                  <ThemedText type="subtitle" style={styles.digitText}>
                    {key}
                  </ThemedText>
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
    width: '100%',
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
    maxWidth: 296,
    gap: Spacing.two + 4,
  },
  keyRow: {
    width: '100%',
    flexDirection: 'row',
    gap: Spacing.two + 4,
  },
  keyButton: {
    flex: 1,
    height: 62,
    borderRadius: Radii.large,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityKey: {
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  digitText: {
    fontSize: 24,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.65,
  },
  disabled: {
    opacity: 0.4,
  },
});

import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import type { PinLength } from '@/domain/app-lock';
import { useTheme } from '@/hooks/use-theme';

type PinSlotsProps = {
  value: string;
  length: PinLength;
  disabled?: boolean;
};

export function PinSlots({ value, length, disabled = false }: PinSlotsProps) {
  const theme = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const isCompact = windowHeight < 600;
  const isVeryCompact = windowHeight < 460;

  const isSixDigit = length === 6;
  const slotSize = isVeryCompact
    ? isSixDigit
      ? 32
      : 36
    : isCompact
      ? isSixDigit
        ? 36
        : 42
      : isSixDigit
        ? 40
        : 48;
  const slotGap = isVeryCompact
    ? isSixDigit
      ? 6
      : Spacing.two
    : isCompact
      ? isSixDigit
        ? Spacing.two
        : Spacing.two + 2
      : isSixDigit
        ? Spacing.two
        : Spacing.two + 4;
  const slotRadius = slotSize <= 36 ? Radii.small : Radii.medium;
  const innerDotSize = isVeryCompact ? 8 : slotSize >= 44 ? 12 : 10;

  return (
    <View
      style={[styles.slotsRow, { gap: slotGap }]}
      accessible
      accessibilityLabel={`${value.length} of ${length} digits entered`}>
      {Array.from({ length }, (_, index) => {
        const filled = index < value.length;
        const isActive = index === value.length && !disabled;
        return (
          <View
            key={index}
            style={[
              styles.slot,
              {
                width: slotSize,
                height: slotSize,
                borderRadius: slotRadius,
                borderColor: filled || isActive ? theme.primary : theme.border,
                backgroundColor: filled ? theme.backgroundSelected : theme.surface,
              },
            ]}>
            {filled ? (
              <View
                style={[
                  styles.slotDot,
                  {
                    width: innerDotSize,
                    height: innerDotSize,
                    backgroundColor: theme.primary,
                  },
                ]}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

type PinPadProps = {
  value: string;
  length: PinLength;
  disabled?: boolean;
  /** Whether to render the rounded-square PIN slot row above the keypad. */
  showInput?: boolean;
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
  showInput = true,
  onChange,
  onComplete,
  onBiometricPress,
  biometricDisabled = false,
}: PinPadProps) {
  const theme = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const isCompact = windowHeight < 600;
  const isVeryCompact = windowHeight < 460;

  const keyHeight = isVeryCompact ? 40 : isCompact ? 48 : 62;
  const rowGap = isVeryCompact ? 6 : isCompact ? 8 : Spacing.two + 4;
  const containerGap = isVeryCompact
    ? Spacing.three
    : isCompact
      ? Spacing.four + Spacing.one
      : Spacing.five + Spacing.three;
  const digitFontSize = isVeryCompact ? 18 : isCompact ? 20 : 24;
  const digitLineHeight = isVeryCompact ? 22 : isCompact ? 24 : 28;
  const maxPadWidth = isVeryCompact ? 256 : 296;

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
    <View style={[styles.container, { gap: containerGap }]}>
      {showInput ? <PinSlots value={value} length={length} disabled={disabled} /> : null}

      <View style={[styles.keypad, { maxWidth: maxPadWidth, gap: rowGap }]}>
        {KEY_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={[styles.keyRow, { gap: rowGap }]}>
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
                        { height: keyHeight },
                        pressed && { backgroundColor: theme.backgroundElement },
                        (disabled || biometricDisabled) && styles.disabled,
                      ]}>
                      <AppIcon
                        name="fingerprint"
                        size={isVeryCompact ? 20 : isCompact ? 23 : 26}
                        colorKey="primary"
                      />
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
                      { height: keyHeight },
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
                      { height: keyHeight },
                      pressed && !backDisabled && styles.pressed,
                      backDisabled && styles.disabled,
                    ]}>
                    <AppIcon
                      name="backspace"
                      size={isVeryCompact ? 18 : 22}
                      colorKey="textSecondary"
                    />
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
                      height: keyHeight,
                      borderRadius: isVeryCompact ? Radii.medium : Radii.large,
                      backgroundColor: pressed ? theme.backgroundSelected : theme.surface,
                      borderColor: pressed ? theme.primary : theme.border,
                    },
                    disabled && styles.disabled,
                  ]}>
                  <ThemedText
                    type="subtitle"
                    style={[
                      styles.digitText,
                      { fontSize: digitFontSize, lineHeight: digitLineHeight },
                    ]}>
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
  slotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two + 4,
  },
  slot: {
    borderRadius: Radii.medium,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotDot: {
    borderRadius: Radii.pill,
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

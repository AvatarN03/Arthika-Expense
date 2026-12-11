import { StyleSheet, View } from 'react-native';

import { Fonts, Spacing, type ThemeColor } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { MASKED_AMOUNT } from '@/lib/money';

import { ThemedText } from '../themed-text';

type AmountDisplayProps = {
  amount: string;
  label?: string;
  masked?: boolean;
  size?: 'default' | 'compact' | 'hero';
  themeColor?: ThemeColor;
  labelColor?: ThemeColor;
};

export function AmountDisplay({
  amount,
  label,
  masked,
  size = 'default',
  themeColor = 'text',
  labelColor = 'textSecondary',
}: AmountDisplayProps) {
  const { isPrivacyEnabled } = usePrivacy();
  const isMasked = masked ?? isPrivacyEnabled;

  return (
    <View style={styles.container}>
      {label && (
        <ThemedText type="label" themeColor={labelColor}>
          {label}
        </ThemedText>
      )}
      <ThemedText
        type="amount"
        themeColor={themeColor}
        numberOfLines={size === 'hero' ? 1 : undefined}
        adjustsFontSizeToFit={size === 'hero'}
        style={[
          styles.amount,
          size === 'compact' && styles.compact,
          size === 'hero' && styles.hero,
        ]}
        accessibilityLabel={isMasked ? 'Amount hidden' : amount}>
        {isMasked ? MASKED_AMOUNT : amount}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
  },
  amount: {
    fontVariant: ['tabular-nums'],
  },
  compact: {
    fontSize: 24,
    lineHeight: 30,
  },
  hero: {
    fontFamily: Fonts.sans,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: 400,
    letterSpacing: -1.0,
  },
});

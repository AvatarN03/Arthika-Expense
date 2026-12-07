import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import { MASKED_AMOUNT } from '@/lib/money';

import { ThemedText } from '../themed-text';

type AmountDisplayProps = {
  amount: string;
  label?: string;
  masked?: boolean;
  size?: 'default' | 'compact';
};

export function AmountDisplay({ amount, label, masked, size = 'default' }: AmountDisplayProps) {
  const { isPrivacyEnabled } = usePrivacy();
  const isMasked = masked ?? isPrivacyEnabled;

  return (
    <View style={styles.container}>
      {label && (
        <ThemedText type="label" themeColor="textSecondary">
          {label}
        </ThemedText>
      )}
      <ThemedText
        type="amount"
        style={[styles.amount, size === 'compact' && styles.compact]}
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
});

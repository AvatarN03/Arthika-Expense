import { StyleSheet, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';
import { StatusBadge } from './status-badge';

type LowBalanceBannerProps = {
  message: string;
  badgeLabel?: string;
};

/** Compact warning banner displayed when a debit exceeds a source's tracked balance. */
export function LowBalanceBanner({
  message,
  badgeLabel = 'Low balance',
}: LowBalanceBannerProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: theme.backgroundElement, borderColor: theme.warning },
      ]}>
      <StatusBadge label={badgeLabel} tone="warning" />
      <ThemedText type="label" themeColor="warning" style={styles.text}>
        {message}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 2,
  },
  text: { flex: 1 },
});

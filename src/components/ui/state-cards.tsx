import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';
import { Button } from './button';
import { Card } from './card';

type LoadingCardProps = {
  message?: string;
};

/** Consistent loading card with themed spinner and status label. */
export function LoadingCard({ message = 'Loading…' }: LoadingCardProps) {
  const theme = useTheme();

  return (
    <Card style={styles.card}>
      <View style={styles.loadingRow}>
        <ActivityIndicator color={theme.primary} />
        <ThemedText type="small" themeColor="textSecondary">
          {message}
        </ThemedText>
      </View>
    </Card>
  );
}

type ErrorCardProps = {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** Consistent error card with accessible alert text and optional secondary action button. */
export function ErrorCard({
  message,
  actionLabel = 'Try again',
  onAction,
}: ErrorCardProps) {
  return (
    <Card style={styles.card}>
      <ThemedText themeColor="destructive" accessibilityRole="alert">
        {message}
      </ThemedText>
      {onAction && <Button label={actionLabel} variant="secondary" onPress={onAction} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});

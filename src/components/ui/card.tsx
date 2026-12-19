import { StyleSheet, type ViewProps } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedView } from '../themed-view';

type CardProps = ViewProps & {
  variant?: 'default' | 'hero' | 'subtle';
};

export function Card({ style, variant = 'default', ...props }: CardProps) {
  const theme = useTheme();

  return (
    <ThemedView
      type={variant === 'hero' || variant === 'subtle' ? 'backgroundElement' : 'surface'}
      style={[
        styles.card,
        {
          borderColor: variant === 'hero' ? theme.primary : theme.border,
          borderWidth: 1,
        },
        variant === 'hero' && styles.hero,
        style,
      ]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.medium,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  hero: {
    padding: Spacing.four,
  },
});

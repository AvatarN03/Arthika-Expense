import { StyleSheet, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import type { BreakdownSegment } from '@/domain/chart-data';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';
import { Card } from './card';

const LIGHT_SERIES = ['#087F5B', '#179E75', '#2FBF8B', '#B7791F', '#477267'] as const;
const DARK_SERIES = ['#2FBF8B', '#4FD1A1', '#7AE0BA', '#F6C453', '#9BE8C6'] as const;

type BreakdownBarChartProps = {
  title: string;
  subtitle?: string;
  segments: readonly BreakdownSegment[];
  currencyCode: string;
  emptyMessage?: string;
};

/**
 * Calm, multi-segment proportional bar chart + legend matching ARTHIKA's palette
 * and Privacy Mode masking across light and dark modes.
 */
export function BreakdownBarChart({
  title,
  subtitle,
  segments,
  currencyCode,
  emptyMessage = 'No data to chart yet.',
}: BreakdownBarChartProps) {
  const theme = useTheme();
  const scheme = useResolvedColorScheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const palette = scheme === 'dark' ? DARK_SERIES : LIGHT_SERIES;

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <ThemedText type="smallBold">{title}</ThemedText>
        {subtitle && (
          <ThemedText type="label" themeColor="textSecondary">
            {subtitle}
          </ThemedText>
        )}
      </View>

      {segments.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {emptyMessage}
        </ThemedText>
      ) : (
        <>
          <View style={[styles.stackedTrack, { backgroundColor: theme.backgroundElement }]}>
            {segments.map((segment) => {
              const color = palette[segment.colorIndex % palette.length];
              return (
                <View
                  key={segment.id}
                  style={[
                    styles.stackedSlice,
                    {
                      flexGrow: segment.valueMinor,
                      backgroundColor: color,
                    },
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.legend}>
            {segments.map((segment) => {
              const color = palette[segment.colorIndex % palette.length];
              return (
                <View key={segment.id} style={styles.legendRow}>
                  <View style={styles.legendLeft}>
                    <View style={[styles.swatch, { backgroundColor: color }]} />
                    <ThemedText type="small" numberOfLines={1} style={styles.legendLabel}>
                      {segment.label}
                    </ThemedText>
                  </View>
                  <View style={styles.legendRight}>
                    <ThemedText type="label" themeColor="textSecondary">
                      {segment.percentage}%
                    </ThemedText>
                    <ThemedText
                      type="smallBold"
                      style={styles.legendAmount}
                      accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                      {formatAmount(segment.valueMinor, currencyCode)}
                    </ThemedText>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  stackedTrack: {
    height: 12,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  stackedSlice: {
    height: '100%',
    minWidth: 4,
  },
  legend: {
    gap: Spacing.one,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 24,
  },
  legendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
    minWidth: 0,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: Radii.pill,
  },
  legendLabel: {
    flex: 1,
  },
  legendRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  legendAmount: {
    fontVariant: ['tabular-nums'],
  },
});

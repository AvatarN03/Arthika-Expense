import { StyleSheet, View } from 'react-native';

import { ChartSeriesColors, Radii, Spacing } from '@/constants/theme';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import type { BreakdownSegment } from '@/domain/chart-data';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from '../themed-text';
import { Card } from './card';

type BreakdownBarChartProps = {
  title: string;
  subtitle?: string;
  segments: readonly BreakdownSegment[];
  currencyCode: string;
  emptyMessage?: string;
};

/**
 * Compact horizontal stacked bar chart with legible legend rows, matching
 * ARTHIKA's palette and Privacy Mode masking across light and dark modes.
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
  const { isPrivacyEnabled, formatCompactAmount } = usePrivacy();
  const palette = ChartSeriesColors[scheme];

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
        <View style={styles.body}>
          <View style={[styles.stackedTrack, { backgroundColor: theme.backgroundElement }]}>
            {segments.map((segment) => {
              const color = palette[segment.colorIndex % palette.length];
              return (
                <View
                  key={segment.id}
                  style={[
                    styles.stackedSegment,
                    {
                      flex: Math.max(segment.valueMinor, 1),
                      backgroundColor: color,
                    },
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.legendList}>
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
                    <ThemedText
                      type="label"
                      themeColor="textSecondary"
                      style={styles.legendPercent}>
                      {`${segment.percentage}%`}
                    </ThemedText>
                    <ThemedText
                      type="smallBold"
                      style={styles.legendAmount}
                      accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                      {formatCompactAmount(segment.valueMinor, currencyCode)}
                    </ThemedText>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  body: {
    gap: Spacing.three,
  },
  stackedTrack: {
    height: 12,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  stackedSegment: {
    height: '100%',
    minWidth: 4,
  },
  legendList: {
    gap: Spacing.two,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  legendLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
    flexShrink: 0,
  },
  legendLabel: {
    flex: 1,
    minWidth: 0,
  },
  legendRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 0,
  },
  legendPercent: {
    fontVariant: ['tabular-nums'],
  },
  legendAmount: {
    fontVariant: ['tabular-nums'],
    minWidth: 52,
    textAlign: 'right',
  },
});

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
 * Calm vertical column bar chart matching ARTHIKA's palette and Privacy Mode
 * masking across light and dark modes.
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
  const palette = scheme === 'dark' ? DARK_SERIES : LIGHT_SERIES;
  const maxValueMinor = segments.reduce((max, item) => Math.max(max, item.valueMinor), 0);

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
        <View style={styles.chartWrap}>
          <View style={styles.plotArea}>
            <View
              pointerEvents="none"
              style={[styles.gridLineMid, { borderTopColor: theme.border }]}
            />
            <View style={[styles.columnsRow, { borderBottomColor: theme.border }]}>
              {segments.map((segment) => {
                const color = palette[segment.colorIndex % palette.length];
                const heightPct =
                  maxValueMinor > 0
                    ? Math.max(10, Math.round((segment.valueMinor / maxValueMinor) * 100))
                    : 10;
                return (
                  <View key={segment.id} style={styles.column}>
                    <ThemedText
                      type="label"
                      themeColor="textSecondary"
                      style={styles.barPercent}
                      numberOfLines={1}>
                      {`${segment.percentage}%`}
                    </ThemedText>
                    <View style={styles.barSlot}>
                      <View
                        style={[
                          styles.columnBar,
                          {
                            height: `${heightPct}%`,
                            backgroundColor: color,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          <View style={styles.labelsRow}>
            {segments.map((segment) => (
              <View key={segment.id} style={styles.labelCell}>
                <ThemedText type="label" numberOfLines={1} style={styles.columnLabel}>
                  {segment.label}
                </ThemedText>
                <ThemedText
                  type="label"
                  themeColor="textSecondary"
                  numberOfLines={1}
                  style={styles.columnAmount}
                  accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                  {formatCompactAmount(segment.valueMinor, currencyCode)}
                </ThemedText>
              </View>
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.small,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  chartWrap: {
    gap: Spacing.one,
  },
  plotArea: {
    position: 'relative',
    height: 112,
    justifyContent: 'flex-end',
  },
  gridLineMid: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    borderTopWidth: StyleSheet.hairlineWidth,
    opacity: 0.65,
  },
  columnsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    borderBottomWidth: 1,
    paddingTop: Spacing.one,
  },
  column: {
    flex: 1,
    maxWidth: 84,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  barPercent: {
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  barSlot: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  columnBar: {
    width: '100%',
    maxWidth: 36,
    minHeight: 8,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  labelsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingTop: 4,
  },
  labelCell: {
    flex: 1,
    maxWidth: 84,
    alignItems: 'center',
    gap: 1,
  },
  columnLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  columnAmount: {
    fontSize: 10,
    lineHeight: 13,
    fontVariant: ['tabular-nums'],
  },
});

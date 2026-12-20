import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { ChartSeriesColors, Radii, Spacing } from '@/constants/theme';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import { usePrivacy } from '@/contexts/privacy-context';
import type { BreakdownSegment } from '@/domain/chart-data';
import { useTheme } from '@/hooks/use-theme';

type DonutChartProps = {
  title: string;
  subtitle?: string;
  segments: readonly BreakdownSegment[];
  currencyCode: string;
  totalMinor: number;
  centerLabel?: string;
  size?: number;
  strokeWidth?: number;
  onPressSegment?: (segment: BreakdownSegment) => void;
};

type ArcSlice = {
  key: string;
  startDeg: number;
  sweepDeg: number;
  color: string;
};

function buildArcSlices(
  segments: readonly BreakdownSegment[],
  palette: readonly string[],
): ArcSlice[] {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.valueMinor), 0);
  if (total <= 0) return [];

  const slices: ArcSlice[] = [];
  let cursorDeg = 0;

  for (const segment of segments) {
    if (segment.valueMinor <= 0) continue;
    const rawSweep = (segment.valueMinor / total) * 360;
    const color = palette[segment.colorIndex % palette.length];
    let remaining = rawSweep;
    let part = 0;
    // Split arcs larger than 180deg into two <=180deg clipped semicircles.
    while (remaining > 0.01) {
      const sweep = Math.min(180, remaining);
      slices.push({
        key: `${segment.id}-${part}`,
        startDeg: cursorDeg,
        sweepDeg: sweep,
        color,
      });
      cursorDeg += sweep;
      remaining -= sweep;
      part += 1;
    }
  }
  return slices;
}

/**
 * Pure React Native circular donut chart (zero native SVG dependencies) with
 * center total readout and color-keyed legend.
 */
export function DonutChart({
  title,
  subtitle,
  segments,
  currencyCode,
  totalMinor,
  centerLabel = 'Total',
  size = 148,
  strokeWidth = 22,
  onPressSegment,
}: DonutChartProps) {
  const theme = useTheme();
  const scheme = useResolvedColorScheme();
  const { isPrivacyEnabled, formatCompactAmount } = usePrivacy();
  const palette = ChartSeriesColors[scheme];
  const half = size / 2;
  const innerSize = size - strokeWidth * 2;
  const slices = buildArcSlices(segments, palette);

  if (segments.length === 0 || totalMinor <= 0) {
    return null;
  }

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

      <View style={styles.content}>
        <View style={[styles.ringWrap, { width: size, height: size }]}>
          <View
            style={[
              styles.trackRing,
              {
                width: size,
                height: size,
                borderRadius: half,
                backgroundColor: theme.backgroundElement,
              },
            ]}
          />

          {slices.map((slice) => (
            <View
              key={slice.key}
              pointerEvents="none"
              style={[
                styles.clipHalf,
                {
                  width: size,
                  height: size,
                  transform: [{ rotate: `${slice.startDeg}deg` }],
                },
              ]}>
              <View
                style={[
                  styles.rightHalfWindow,
                  { left: half, width: half, height: size },
                ]}>
                <View
                  style={[
                    styles.innerRotate,
                    {
                      left: -half,
                      width: size,
                      height: size,
                      transform: [{ rotate: `${slice.sweepDeg - 180}deg` }],
                    },
                  ]}>
                  <View
                    style={[
                      styles.semicircleFill,
                      {
                        left: 0,
                        width: half,
                        height: size,
                        borderTopLeftRadius: half,
                        borderBottomLeftRadius: half,
                        backgroundColor: slice.color,
                      },
                    ]}
                  />
                </View>
              </View>
            </View>
          ))}

          <View
            style={[
              styles.centerHole,
              {
                width: innerSize,
                height: innerSize,
                borderRadius: innerSize / 2,
                backgroundColor: theme.surface,
              },
            ]}>
            <ThemedText type="label" themeColor="textSecondary" style={styles.centerLabel}>
              {centerLabel}
            </ThemedText>
            <ThemedText
              type="smallBold"
              style={styles.centerValue}
              numberOfLines={1}
              accessibilityLabel={isPrivacyEnabled ? 'Total hidden' : undefined}>
              {formatCompactAmount(totalMinor, currencyCode)}
            </ThemedText>
          </View>
        </View>

        <View style={styles.legend}>
          {segments.map((segment) => {
            const color = palette[segment.colorIndex % palette.length];
            const content = (
              <>
                <View style={[styles.swatch, { backgroundColor: color }]} />
                <ThemedText type="small" numberOfLines={1} style={styles.legendLabel}>
                  {segment.label}
                </ThemedText>
                <ThemedText
                  type="label"
                  themeColor="textSecondary"
                  style={styles.legendPct}>
                  {`${segment.percentage}%`}
                </ThemedText>
              </>
            );
            if (!onPressSegment) {
              return (
                <View key={segment.id} style={styles.legendRow}>
                  {content}
                </View>
              );
            }
            return (
              <Pressable
                key={segment.id}
                onPress={() => onPressSegment(segment)}
                accessibilityRole="button"
                accessibilityLabel={`View ${segment.label} in Activity`}
                style={({ pressed }) => [
                  styles.legendRow,
                  styles.legendRowInteractive,
                  pressed && { backgroundColor: theme.backgroundElement },
                ]}>
                {content}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  ringWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trackRing: {
    position: 'absolute',
  },
  clipHalf: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  rightHalfWindow: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
  innerRotate: {
    position: 'absolute',
    top: 0,
  },
  semicircleFill: {
    position: 'absolute',
    top: 0,
  },
  centerHole: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
  },
  centerLabel: {
    fontSize: 10,
    lineHeight: 13,
  },
  centerValue: {
    fontSize: 15,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  legend: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.two,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  legendRowInteractive: {
    paddingVertical: 4,
    paddingHorizontal: 6,
    marginHorizontal: -6,
    borderRadius: Radii.small,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: Radii.pill,
    flexShrink: 0,
  },
  legendLabel: {
    flex: 1,
    minWidth: 0,
  },
  legendPct: {
    fontVariant: ['tabular-nums'],
  },
});

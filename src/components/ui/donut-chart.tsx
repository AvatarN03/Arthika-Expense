import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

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

type RingSegment = {
  key: string;
  dashArray: string;
  dashOffset: number;
  color: string;
};

function buildRingSegments(
  segments: readonly BreakdownSegment[],
  palette: readonly string[],
  circumference: number,
): RingSegment[] {
  const positive = segments.filter((s) => s.valueMinor > 0);
  const total = positive.reduce((sum, s) => sum + s.valueMinor, 0);
  if (total <= 0) return [];

  const result: RingSegment[] = [];
  let cumulativeFraction = 0;

  for (let i = 0; i < positive.length; i += 1) {
    const segment = positive[i];
    const isLast = i === positive.length - 1;
    const fraction = isLast
      ? Math.max(0, 1 - cumulativeFraction)
      : segment.valueMinor / total;
    // Slight 0.5px overlap between adjacent slices prevents hairline anti-aliasing seams on Android.
    const arcLen =
      positive.length === 1
        ? circumference
        : Math.min(circumference, fraction * circumference + 0.5);
    const offset = -cumulativeFraction * circumference;
    result.push({
      key: segment.id,
      dashArray: `${arcLen} ${circumference}`,
      dashOffset: offset,
      color: palette[segment.colorIndex % palette.length],
    });
    cumulativeFraction += fraction;
  }
  return result;
}

/**
 * Circular SVG donut chart with exact circumference math so slices always close
 * a complete 360° ring cleanly across Android, iOS, and web.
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
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const innerSize = size - strokeWidth * 2;
  const ringSegments = buildRingSegments(segments, palette, circumference);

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
          <Svg width={size} height={size} style={styles.svgRing}>
            <Circle
              cx={half}
              cy={half}
              r={radius}
              stroke={theme.backgroundElement}
              strokeWidth={strokeWidth}
              fill="none"
            />
            {ringSegments.map((slice) => (
              <Circle
                key={slice.key}
                cx={half}
                cy={half}
                r={radius}
                stroke={slice.color}
                strokeWidth={strokeWidth}
                strokeDasharray={slice.dashArray}
                strokeDashoffset={slice.dashOffset}
                strokeLinecap="butt"
                rotation={-90}
                origin={`${half}, ${half}`}
                fill="none"
              />
            ))}
          </Svg>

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
  svgRing: {
    position: 'absolute',
    top: 0,
    left: 0,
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

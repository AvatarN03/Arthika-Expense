import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { SourceShortfall } from '@/domain/emi-commitments';
import { useTheme } from '@/hooks/use-theme';

type ShortfallWarningsCardProps = {
  shortfalls: readonly SourceShortfall[];
  sourceNameById: ReadonlyMap<string, string>;
  horizonDays: number;
  horizonEndDateLabel?: string;
};

/**
 * Surfaces per-source EMI shortfall warnings when a source's tracked balance
 * is lower than its combined unpaid EMI commitments within the horizon.
 */
export function ShortfallWarningsCard({
  shortfalls,
  sourceNameById,
  horizonDays,
  horizonEndDateLabel,
}: ShortfallWarningsCardProps) {
  const theme = useTheme();
  const { formatAmount } = usePrivacy();

  if (shortfalls.length === 0) {
    return null;
  }

  const horizonNote = horizonEndDateLabel
    ? `Next ${horizonDays} days (through ${horizonEndDateLabel})`
    : `Next ${horizonDays} days`;

  return (
    <Card
      style={[styles.card, { borderColor: theme.warning, borderWidth: 1 }]}
      accessibilityRole="summary"
    >
      <View style={styles.header}>
        <ThemedText type="smallBold" themeColor="warning" accessibilityRole="header">
          {shortfalls.length === 1
            ? '1 source has a potential shortfall'
            : `${shortfalls.length} sources have potential shortfalls`}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {horizonNote} · Tracked balance is less than upcoming EMIs.
        </ThemedText>
      </View>

      <View style={styles.list}>
        {shortfalls.map((shortfall) => {
          const sourceName =
            sourceNameById.get(shortfall.sourceId) ?? 'Archived or unknown source';
          const emiLabel =
            shortfall.unpaidOccurrenceCount === 1
              ? '1 EMI'
              : `${shortfall.unpaidOccurrenceCount} EMIs`;

          return (
            <View
              key={`${shortfall.sourceId}-${shortfall.currencyCode}`}
              style={[styles.row, { borderTopColor: theme.border }]}
            >
              <View style={styles.rowDetails}>
                <ThemedText type="smallBold">{sourceName}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Tracked {formatAmount(shortfall.trackedMinor, shortfall.currencyCode)} · {emiLabel}{' '}
                  ({formatAmount(shortfall.committedMinor, shortfall.currencyCode)})
                </ThemedText>
              </View>
              <ThemedText type="smallBold" themeColor="warning">
                Shortfall {formatAmount(shortfall.shortfallMinor, shortfall.currencyCode)}
              </ThemedText>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
  },
  header: {
    gap: Spacing.one,
  },
  list: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowDetails: {
    flex: 1,
    minWidth: 180,
    gap: Spacing.half,
  },
});

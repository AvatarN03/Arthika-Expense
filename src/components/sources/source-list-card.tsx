import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, IconBadge } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { MoneySource } from '@/database/repositories/money-sources';
import type { SourceBalance } from '@/domain/balance';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';

type SourceListCardProps = {
  sources: readonly MoneySource[];
  balanceById: ReadonlyMap<string, SourceBalance>;
  hiddenIds: ReadonlySet<string>;
  onOpenDetail: (id: string) => void;
  onOpenMenu: (id: string) => void;
};

/**
 * Grouped list card rendering money sources with tracked balances and per-row action menus.
 */
export function SourceListCard({
  sources,
  balanceById,
  hiddenIds,
  onOpenDetail,
  onOpenMenu,
}: SourceListCardProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();

  return (
    <Card style={styles.listCard}>
      {sources.map((source, index) => {
        const balanceMinor =
          balanceById.get(source.id)?.balanceMinor ?? source.openingBalanceMinor;
        const isHidden = hiddenIds.has(source.id);

        return (
          <View
            key={source.id}
            style={[
              styles.sourceRowWrap,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
              },
            ]}>
            <Pressable
              onPress={() => onOpenDetail(source.id)}
              accessibilityRole="button"
              accessibilityLabel={`Open details for ${source.name}`}
              style={({ pressed }) => [
                styles.sourceRowMain,
                pressed && { backgroundColor: theme.backgroundElement },
              ]}>
              <IconBadge
                name={source.type}
                size={36}
                colorKey={isHidden ? 'textSecondary' : 'primary'}
              />

              <View style={styles.sourceDetails}>
                <View style={styles.sourceTitleLine}>
                  <ThemedText
                    type="smallBold"
                    themeColor={isHidden ? 'textSecondary' : 'text'}
                    numberOfLines={1}>
                    {source.name}
                  </ThemedText>
                  {isHidden && !source.isArchived && (
                    <StatusBadge label="Hidden" tone="neutral" />
                  )}
                  {source.isArchived && <StatusBadge label="Archived" tone="neutral" />}
                </View>
                <ThemedText type="label" themeColor="textSecondary">
                  {SOURCE_TYPE_LABELS[source.type]}
                </ThemedText>
              </View>

              <ThemedText
                type="smallBold"
                themeColor={isHidden ? 'textSecondary' : 'text'}
                style={styles.tabularAmount}
                accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                {formatAmount(balanceMinor, source.currencyCode)}
              </ThemedText>
            </Pressable>

            {!source.isArchived && (
              <Pressable
                onPress={() => onOpenMenu(source.id)}
                accessibilityRole="button"
                accessibilityLabel={`Actions for ${source.name}`}
                style={({ pressed }) => [
                  styles.menuButton,
                  pressed && { backgroundColor: theme.backgroundElement },
                ]}>
                <AppIcon name="more" size={18} colorKey="textSecondary" />
              </Pressable>
            )}
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  listCard: {
    padding: 0,
    gap: 0,
    overflow: 'hidden',
  },
  sourceRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sourceRowMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    paddingVertical: Spacing.three,
  },
  sourceDetails: { flex: 1, minWidth: 0, gap: 2 },
  sourceTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
  menuButton: {
    width: 44,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

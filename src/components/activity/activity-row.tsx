import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { IconBadge } from '@/components/ui/app-icon';
import { StatusBadge } from '@/components/ui/status-badge';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { Transaction } from '@/database/repositories/transactions';
import {
  getTransactionAccentColor,
  TRANSACTION_TYPE_LABELS,
} from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';

type ActivityRowProps = {
  item: Transaction;
  currencyCode: string;
  transferMeta: string | null;
  sourceName?: string;
  showTransferDirectionSign: boolean;
  isFirst: boolean;
  isLast: boolean;
  onPress: () => void;
};

function rowTitle(item: Transaction): string {
  if (item.isVoided) {
    return `${item.description ?? TRANSACTION_TYPE_LABELS[item.type]} · Voided`;
  }
  if (item.type === 'adjustment') {
    const desc = item.description ?? '';
    if (desc === 'Reconciliation adjustment' || desc === '') {
      return 'Balance reconciliation';
    }
    if (desc.startsWith('Voided: ')) {
      return `Reversal: ${desc.slice('Voided: '.length)}`;
    }
    return desc;
  }
  return (
    item.description ??
    (item.type === 'expense'
      ? (item.category ?? 'Expense')
      : TRANSACTION_TYPE_LABELS[item.type])
  );
}

function rowSubtitle(
  item: Transaction,
  transferMeta: string | null,
  sourceName?: string,
): string {
  if (transferMeta) {
    return transferMeta;
  }
  if (item.type === 'adjustment') {
    return sourceName ? `Adjustment · ${sourceName}` : 'Adjustment';
  }
  const parts = [
    item.category ?? TRANSACTION_TYPE_LABELS[item.type],
    item.paymentMethod,
    sourceName,
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));
  return parts.join(' · ');
}

/**
 * Single virtualized transaction row rendered inside Activity's date-grouped SectionList card.
 */
export function ActivityRow({
  item,
  currencyCode,
  transferMeta,
  sourceName,
  showTransferDirectionSign,
  isFirst,
  isLast,
  onPress,
}: ActivityRowProps) {
  const theme = useTheme();
  const { isPrivacyEnabled, formatAmount, formatSignedAmount } = usePrivacy();

  const isCollapsedTransfer = item.type === 'transfer' && !showTransferDirectionSign;
  const amountColor = isCollapsedTransfer
    ? 'text'
    : item.direction === 'credit'
      ? 'positive'
      : 'destructive';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? theme.backgroundElement : theme.surface,
          borderColor: theme.border,
          borderTopWidth: isFirst ? 1 : 0,
          borderBottomWidth: isLast ? 1 : StyleSheet.hairlineWidth,
          borderTopLeftRadius: isFirst ? Radii.medium : 0,
          borderTopRightRadius: isFirst ? Radii.medium : 0,
          borderBottomLeftRadius: isLast ? Radii.medium : 0,
          borderBottomRightRadius: isLast ? Radii.medium : 0,
        },
      ]}>
      <View style={styles.rowLeft}>
        <IconBadge name={item.type} size={36} colorKey={getTransactionAccentColor(item)} />
        <View style={styles.rowDetails}>
          <View style={styles.rowTitleLine}>
            <ThemedText type="smallBold" numberOfLines={1} style={styles.rowTitleText}>
              {rowTitle(item)}
            </ThemedText>
            {item.isVoided && <StatusBadge label="Voided" tone="destructive" />}
          </View>
          <ThemedText type="label" themeColor="textSecondary" numberOfLines={1}>
            {rowSubtitle(item, transferMeta, sourceName)}
          </ThemedText>
        </View>
      </View>
      <ThemedText
        type="smallBold"
        themeColor={amountColor}
        style={styles.tabularAmount}
        accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
        {isCollapsedTransfer
          ? formatAmount(item.amountMinor, currencyCode)
          : formatSignedAmount(
              item.amountMinor,
              currencyCode,
              item.direction === 'debit' ? '−' : '+',
            )}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 60,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    flex: 1,
    minWidth: 0,
  },
  rowDetails: { flex: 1, minWidth: 0, gap: 2 },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  rowTitleText: {
    flexShrink: 1,
  },
  tabularAmount: { fontVariant: ['tabular-nums'] },
});

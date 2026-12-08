import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CashReconciliation } from '@/components/sources/cash-reconciliation';
import { UpdateBalance } from '@/components/sources/update-balance';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Radii, Spacing } from '@/constants/theme';
import { usePrivacy } from '@/contexts/privacy-context';
import type { MoneySource, MoneySourceType } from '@/database/repositories/money-sources';
import type { SourceBalance } from '@/domain/balance';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

type UpdateBalancePickerModalProps = {
  visible: boolean;
  sources: readonly MoneySource[];
  balanceById: ReadonlyMap<string, SourceBalance>;
  onClose: () => void;
  onUpdated: () => void;
  onOpenSources: () => void;
};

const SOURCE_TYPE_LABELS: Record<MoneySourceType, string> = {
  bank: 'Bank account',
  cash: 'Cash',
  wallet: 'Wallet',
};

/**
 * Direct source picker from Home that routes straight into CashReconciliation
 * (for cash sources) or UpdateBalance (for bank/wallet sources).
 */
export function UpdateBalancePickerModal({
  visible,
  sources,
  balanceById,
  onClose,
  onUpdated,
  onOpenSources,
}: UpdateBalancePickerModalProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { isPrivacyEnabled, formatAmount } = usePrivacy();
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  const selectedSource = selectedSourceId
    ? (sources.find((item) => item.id === selectedSourceId) ?? null)
    : null;

  function handleDismissAll() {
    setSelectedSourceId(null);
    onClose();
  }

  return (
    <Modal
      visible={visible}
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={handleDismissAll}>
      {selectedSource ? (
        selectedSource.type === 'cash' ? (
          <CashReconciliation
            sourceId={selectedSource.id}
            sourceName={selectedSource.name}
            currencyCode={selectedSource.currencyCode}
            balanceMinor={
              balanceById.get(selectedSource.id)?.balanceMinor ??
              selectedSource.openingBalanceMinor
            }
            onClose={handleDismissAll}
            onSaved={onUpdated}
          />
        ) : (
          <UpdateBalance
            sourceId={selectedSource.id}
            sourceName={selectedSource.name}
            currencyCode={selectedSource.currencyCode}
            balanceMinor={
              balanceById.get(selectedSource.id)?.balanceMinor ??
              selectedSource.openingBalanceMinor
            }
            onClose={handleDismissAll}
            onSaved={onUpdated}
          />
        )
      ) : (
        <ThemedView style={styles.screen}>
          <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <ScrollView contentContainerStyle={styles.content}>
              <View style={styles.header}>
                <View style={styles.headerText}>
                  <ThemedText type="heading">Update balance</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    Choose a source to compare and update its tracked balance.
                  </ThemedText>
                </View>
                <Pressable
                  onPress={handleDismissAll}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={({ pressed }) => [
                    styles.closeButton,
                    { backgroundColor: theme.backgroundElement },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText type="heading" themeColor="textSecondary">
                    ×
                  </ThemedText>
                </Pressable>
              </View>

              {sources.length === 0 ? (
                <Card style={styles.emptyCard}>
                  <EmptyState
                    title="No active sources"
                    description="Add a bank account, cash, or wallet first before updating balances."
                  />
                  <Button
                    label="Open Money sources"
                    onPress={() => {
                      handleDismissAll();
                      onOpenSources();
                    }}
                  />
                </Card>
              ) : (
                <Card style={styles.listCard}>
                  {sources.map((source, index) => {
                    const balanceMinor =
                      balanceById.get(source.id)?.balanceMinor ?? source.openingBalanceMinor;
                    return (
                      <Pressable
                        key={source.id}
                        onPress={() => setSelectedSourceId(source.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Update balance for ${source.name}`}
                        style={({ pressed }) => [
                          styles.sourceRow,
                          index < sources.length - 1 && {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: theme.border,
                          },
                          pressed && styles.pressed,
                        ]}>
                        <View style={styles.sourceDetails}>
                          <ThemedText type="smallBold">{source.name}</ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {SOURCE_TYPE_LABELS[source.type]} · {source.currencyCode}
                          </ThemedText>
                        </View>
                        <ThemedText
                          type="smallBold"
                          accessibilityLabel={isPrivacyEnabled ? 'Amount hidden' : undefined}>
                          {formatAmount(balanceMinor, source.currencyCode)}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </Card>
              )}
            </ScrollView>
          </SafeAreaView>
        </ThemedView>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    padding: Spacing.four,
    gap: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerText: {
    flex: 1,
    gap: Spacing.one,
  },
  closeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.medium,
  },
  pressed: { opacity: 0.72 },
  emptyCard: { gap: Spacing.three },
  listCard: { padding: 0, gap: 0 },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    minHeight: 60,
    padding: Spacing.three,
  },
  sourceDetails: {
    flex: 1,
    gap: Spacing.half,
  },
});

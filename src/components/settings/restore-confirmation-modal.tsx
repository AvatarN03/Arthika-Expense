import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Radii, Spacing } from '@/constants/theme';
import type { BackupSummary } from '@/domain/backup';
import { useTheme } from '@/hooks/use-theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

type RestoreConfirmationModalProps = {
  filename: string;
  summary: BackupSummary;
  isRestoring: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

function formatExportedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function RestoreConfirmationModal({
  filename,
  summary,
  isRestoring,
  error,
  onCancel,
  onConfirm,
}: RestoreConfirmationModalProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();

  const rows: { label: string; value: string }[] = [
    { label: 'File', value: filename },
    { label: 'Exported', value: formatExportedDate(summary.exportedAt) },
    { label: 'Money sources', value: String(summary.sourceCount) },
    { label: 'Transactions', value: String(summary.transactionCount) },
    { label: 'Reconciliations', value: String(summary.reconciliationCount) },
    { label: 'EMI schedules', value: String(summary.emiScheduleCount) },
    { label: 'EMI payments', value: String(summary.emiPaymentCount) },
  ];

  return (
    <Modal
      visible
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!isRestoring) onCancel();
      }}>
      <ThemedView style={styles.screen}>
        <SafeAreaView style={styles.screen}>
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <ThemedText type="heading">Restore backup</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Review this backup before replacing your local data.
                </ThemedText>
              </View>
              <Pressable
                onPress={onCancel}
                disabled={isRestoring}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [
                  styles.closeButton,
                  { backgroundColor: theme.backgroundElement },
                  pressed && !isRestoring && styles.pressed,
                  isRestoring && styles.disabled,
                ]}>
                <ThemedText type="heading" themeColor="textSecondary">
                  ×
                </ThemedText>
              </Pressable>
            </View>

            <Card style={[styles.warningCard, { borderColor: theme.warning, borderWidth: 1 }]}>
              <ThemedText type="smallBold" themeColor="warning" accessibilityRole="header">
                This will replace all existing local data
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                All current money sources, transactions, reconciliations, EMIs, and preferences on this device will be overwritten with the backup below. PIN, biometric, and auto-lock settings are preserved.
              </ThemedText>
            </Card>

            <Card style={styles.summaryCard}>
              {rows.map((row, index) => (
                <View
                  key={row.label}
                  style={[
                    styles.detailRow,
                    index < rows.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.border,
                    },
                  ]}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {row.label}
                  </ThemedText>
                  <ThemedText type="smallBold" style={styles.detailValue}>
                    {row.value}
                  </ThemedText>
                </View>
              ))}
            </Card>

            {error && (
              <ThemedText themeColor="destructive" accessibilityRole="alert">
                {error}
              </ThemedText>
            )}

            <View style={styles.actions}>
              <Pressable
                onPress={onConfirm}
                disabled={isRestoring}
                accessibilityRole="button"
                accessibilityState={{ disabled: isRestoring }}
                style={({ pressed }) => [
                  styles.confirmButton,
                  { backgroundColor: theme.destructive },
                  pressed && !isRestoring && styles.pressed,
                  isRestoring && styles.disabled,
                ]}>
                <ThemedText type="smallBold" themeColor="primaryForeground">
                  {isRestoring ? 'Restoring backup…' : 'Replace and restore'}
                </ThemedText>
              </Pressable>
              <Button
                label="Cancel"
                variant="secondary"
                disabled={isRestoring}
                onPress={onCancel}
              />
            </View>
          </ScrollView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    padding: Spacing.four,
    gap: Spacing.four,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerText: { flex: 1, gap: Spacing.one },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningCard: { gap: Spacing.one },
  summaryCard: { padding: 0, gap: 0 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.half,
  },
  detailValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  actions: { gap: Spacing.two },
  confirmButton: {
    minHeight: 48,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
});

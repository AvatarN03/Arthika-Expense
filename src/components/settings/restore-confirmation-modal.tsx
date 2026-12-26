import { Modal, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ModalFormScaffold } from '@/components/ui/modal-sheet';
import { Spacing } from '@/constants/theme';
import type { BackupSummary } from '@/domain/backup';
import { useTheme } from '@/hooks/use-theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { formatIsoDateTime } from '@/lib/date';

type RestoreConfirmationModalProps = {
  filename: string;
  summary: BackupSummary;
  isRestoring: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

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
    { label: 'Exported', value: formatIsoDateTime(summary.exportedAt) },
    { label: 'Money sources', value: String(summary.sourceCount) },
    { label: 'Transactions', value: String(summary.transactionCount) },
    { label: 'Reconciliations', value: String(summary.reconciliationCount) },
    { label: 'EMI schedules', value: String(summary.emiScheduleCount) },
    { label: 'EMI payments', value: String(summary.emiPaymentCount) },
    { label: 'Reminders', value: String(summary.reminderCount) },
  ];

  return (
    <Modal
      visible
      animationType={reducedMotion ? 'none' : 'slide'}
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!isRestoring) onCancel();
      }}>
      <ModalFormScaffold
        title="Restore backup"
        subtitle="Review this backup before replacing your local data."
        maxWidth={520}
        keyboardAvoiding={false}
        onClose={onCancel}
        closeDisabled={isRestoring}>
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
          <Button
            label={isRestoring ? 'Restoring backup…' : 'Replace and restore'}
            variant="destructive"
            disabled={isRestoring}
            onPress={onConfirm}
          />
          <Button
            label="Cancel"
            variant="secondary"
            disabled={isRestoring}
            onPress={onCancel}
          />
        </View>
      </ModalFormScaffold>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
});

import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import type { MoneySource } from '@/database/repositories/money-sources';
import { SOURCE_TYPE_LABELS } from '@/domain/transaction-presentation';
import { useTheme } from '@/hooks/use-theme';

type SourceActionMenuModalProps = {
  target: MoneySource | null;
  isHidden: boolean;
  isArchiving: boolean;
  onClose: () => void;
  onUpdateBalance: (id: string) => void;
  onEdit: (id: string) => void;
  onHistory: (id: string) => void;
  onToggleHide: (source: MoneySource) => void;
  onRequestArchive: (source: MoneySource) => void;
};

/**
 * Overflow action menu for a money source row.
 */
export function SourceActionMenuModal({
  target,
  isHidden,
  isArchiving,
  onClose,
  onUpdateBalance,
  onEdit,
  onHistory,
  onToggleHide,
  onRequestArchive,
}: SourceActionMenuModalProps) {
  const theme = useTheme();

  const actions = target
    ? [
        {
          key: 'update',
          label: target.type === 'cash' ? 'Count cash' : 'Update balance',
          tone: 'text' as const,
          onPress: () => {
            onClose();
            onUpdateBalance(target.id);
          },
        },
        {
          key: 'edit',
          label: 'Edit',
          tone: 'text' as const,
          onPress: () => {
            onClose();
            onEdit(target.id);
          },
        },
        {
          key: 'history',
          label: 'History',
          tone: 'text' as const,
          onPress: () => {
            onClose();
            onHistory(target.id);
          },
        },
        {
          key: 'hide',
          label: isHidden
            ? 'Show in overview & expenses'
            : 'Hide from overview & expenses',
          tone: 'text' as const,
          onPress: () => {
            onClose();
            onToggleHide(target);
          },
        },
        {
          key: 'archive',
          label: isArchiving ? 'Archiving…' : 'Archive',
          tone: 'destructive' as const,
          onPress: () => {
            onClose();
            onRequestArchive(target);
          },
        },
      ]
    : [];

  return (
    <Modal
      visible={target !== null}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable
        style={[styles.menuBackdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}>
        {target && (
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.menuCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}>
            <View style={[styles.menuHeader, { borderBottomColor: theme.border }]}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {target.name}
              </ThemedText>
              <ThemedText type="label" themeColor="textSecondary">
                {SOURCE_TYPE_LABELS[target.type]}
              </ThemedText>
            </View>

            {actions.map((action, index) => (
              <Pressable
                key={action.key}
                onPress={action.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.menuItem,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                  },
                  pressed && { backgroundColor: theme.backgroundElement },
                ]}>
                <ThemedText type="small" themeColor={action.tone}>
                  {action.label}
                </ThemedText>
              </Pressable>
            ))}
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menuBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  menuCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: Radii.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuHeader: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  menuItem: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
    justifyContent: 'center',
  },
});

import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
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
  onUnarchive: (source: MoneySource) => void;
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
  onUnarchive,
}: SourceActionMenuModalProps) {
  const theme = useTheme();

  const actions: {
    key: string;
    icon: AppIconName;
    label: string;
    tone: 'text' | 'primary' | 'destructive';
    onPress: () => void;
  }[] = target
    ? target.isArchived
      ? [
          {
            key: 'history',
            icon: 'list',
            label: 'History',
            tone: 'text',
            onPress: () => {
              onClose();
              onHistory(target.id);
            },
          },
          {
            key: 'unarchive',
            icon: 'sync',
            label: 'Unarchive',
            tone: 'primary',
            onPress: () => {
              onClose();
              onUnarchive(target);
            },
          },
        ]
      : [
        {
          key: 'update',
          icon: 'adjustment',
          label: target.type === 'cash' ? 'Count cash' : 'Reconcile balance',
          tone: 'text',
          onPress: () => {
            onClose();
            onUpdateBalance(target.id);
          },
        },
        {
          key: 'edit',
          icon: 'settings',
          label: 'Edit',
          tone: 'text',
          onPress: () => {
            onClose();
            onEdit(target.id);
          },
        },
        {
          key: 'history',
          icon: 'list',
          label: 'History',
          tone: 'text',
          onPress: () => {
            onClose();
            onHistory(target.id);
          },
        },
        {
          key: 'hide',
          icon: isHidden ? 'eye' : 'eye-off',
          label: isHidden ? 'Show' : 'Hide',
          tone: 'text',
          onPress: () => {
            onClose();
            onToggleHide(target);
          },
        },
        {
          key: 'archive',
          icon: 'close',
          label: isArchiving ? 'Archiving…' : 'Archive',
          tone: 'destructive',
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
            <View
              style={[
                styles.menuHeader,
                {
                  backgroundColor: theme.heroBackground,
                  borderBottomColor: theme.heroBorder,
                },
              ]}>
              <View
                style={[
                  styles.menuHeaderIcon,
                  { backgroundColor: 'rgba(255, 255, 255, 0.12)' },
                ]}>
                <AppIcon name={target.type} size={18} colorKey="heroText" />
              </View>
              <View style={styles.menuHeaderText}>
                <ThemedText
                  type="smallBold"
                  numberOfLines={1}
                  style={{ color: theme.heroText }}>
                  {target.name}
                </ThemedText>
                <ThemedText
                  type="label"
                  style={{ color: theme.heroTextSecondary }}>
                  {SOURCE_TYPE_LABELS[target.type]}
                </ThemedText>
              </View>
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
                <AppIcon
                  name={action.icon}
                  size={17}
                  colorKey={
                    action.tone === 'destructive'
                      ? 'destructive'
                      : action.tone === 'primary'
                        ? 'primary'
                        : 'textSecondary'
                  }
                />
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuHeaderIcon: {
    width: 34,
    height: 34,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  menuHeaderText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
  },
});

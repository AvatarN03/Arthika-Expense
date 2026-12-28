import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type SortMenuOption<T extends string> = {
  value: T;
  label: string;
};

type SortMenuModalProps<T extends string> = {
  visible: boolean;
  title: string;
  options: readonly SortMenuOption<T>[];
  selectedValue?: T;
  onSelect: (value: T) => void;
  onClose: () => void;
};

/** Compact modal menu for choosing a list sort order or quick action without crowding headers. */
export function SortMenuModal<T extends string>({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
}: SortMenuModalProps<T>) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <View
            style={[
              styles.header,
              {
                backgroundColor: theme.backgroundElement,
                borderBottomColor: theme.border,
              },
            ]}>
            <ThemedText type="smallBold">{title}</ThemedText>
          </View>
          {options.map((option, index) => {
            const hasSelection = selectedValue !== undefined;
            const selected = hasSelection && selectedValue === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  onSelect(option.value);
                  onClose();
                }}
                accessibilityRole={hasSelection ? 'radio' : 'button'}
                accessibilityState={hasSelection ? { selected } : undefined}
                style={({ pressed }) => [
                  styles.option,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                  },
                  selected && { backgroundColor: theme.backgroundSelected },
                  pressed && !selected && { backgroundColor: theme.backgroundElement },
                ]}>
                <ThemedText
                  type={selected || !hasSelection ? 'smallBold' : 'small'}
                  themeColor={selected ? 'primary' : 'text'}>
                  {option.label}
                </ThemedText>
                {selected && (
                  <View style={[styles.dot, { backgroundColor: theme.primary }]} />
                )}
              </Pressable>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderRadius: Radii.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

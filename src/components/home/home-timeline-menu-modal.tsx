import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { HOME_SNAPSHOT_TIMELINES, type HomeSnapshotTimeline } from '@/database/repositories/display-preferences';
import { HOME_SNAPSHOT_TIMELINE_LABELS } from '@/domain/chart-data';
import { useTheme } from '@/hooks/use-theme';

type HomeTimelineMenuModalProps = {
  visible: boolean;
  selectedTimeline: HomeSnapshotTimeline;
  onSelect: (timeline: HomeSnapshotTimeline) => void;
  onClose: () => void;
};

/**
 * Centered dialog modal to switch the Home Cash Flow timeline window.
 */
export function HomeTimelineMenuModal({
  visible,
  selectedTimeline,
  onSelect,
  onClose,
}: HomeTimelineMenuModalProps) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      <Pressable
        style={[styles.dropdownBackdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.dropdownCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          <ThemedText type="smallBold" style={styles.dropdownTitle}>
            Cash Flow Timeline
          </ThemedText>
          {HOME_SNAPSHOT_TIMELINES.map((option, index) => {
            const selected = selectedTimeline === option;
            return (
              <Pressable
                key={option}
                onPress={() => {
                  onClose();
                  if (selectedTimeline !== option) {
                    onSelect(option);
                  }
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.dropdownOption,
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                  },
                  selected && { backgroundColor: theme.backgroundSelected },
                  pressed && styles.pressed,
                ]}>
                <ThemedText
                  type={selected ? 'smallBold' : 'small'}
                  themeColor={selected ? 'primary' : 'text'}>
                  {HOME_SNAPSHOT_TIMELINE_LABELS[option]}
                </ThemedText>
                {selected && (
                  <View
                    style={[
                      styles.dropdownSelectedDot,
                      { backgroundColor: theme.primary },
                    ]}
                  />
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
  dropdownBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.four,
  },
  dropdownCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: Radii.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dropdownTitle: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    minHeight: 46,
  },
  dropdownSelectedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pressed: { opacity: 0.78 },
});

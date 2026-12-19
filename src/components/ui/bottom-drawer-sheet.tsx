import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

type BottomDrawerSheetProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  heightPct?: `${number}%`;
  closeDisabled?: boolean;
  onClose: () => void;
  children: ReactNode;
};

const DISMISS_DISTANCE = 90;
const DISMISS_VELOCITY = 0.55;

/**
 * Reusable bottom drawer sheet with interactive swipe-down-to-dismiss on the
 * top handle and header, matching ARTHIKA's modal styling.
 */
export function BottomDrawerSheet({
  visible,
  title,
  subtitle,
  heightPct = '66.67%',
  closeDisabled = false,
  onClose,
  children,
}: BottomDrawerSheetProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const [translateY] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      translateY.setValue(0);
    }
  }, [visible, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          !closeDisabled &&
          gesture.dy > 6 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) => {
          if (gesture.dy > 0) {
            translateY.setValue(gesture.dy);
          }
        },
        onPanResponderRelease: (_, gesture) => {
          if (
            !closeDisabled &&
            (gesture.dy >= DISMISS_DISTANCE || gesture.vy >= DISMISS_VELOCITY)
          ) {
            Animated.timing(translateY, {
              toValue: 500,
              duration: reducedMotion ? 0 : 180,
              easing: Easing.in(Easing.cubic),
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (finished) onClose();
            });
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 4,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        },
      }),
    [closeDisabled, onClose, reducedMotion, translateY],
  );

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType={reducedMotion ? 'none' : 'slide'}
      onRequestClose={() => {
        if (!closeDisabled) onClose();
      }}>
      <View style={[styles.backdrop, { backgroundColor: theme.scrim }]}>
        <Pressable
          style={styles.scrim}
          onPress={() => {
            if (!closeDisabled) onClose();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Close ${title}`}
        />
        <Animated.View
          style={[
            styles.sheet,
            {
              height: heightPct,
              backgroundColor: theme.background,
              transform: [{ translateY }],
            },
          ]}>
          <SafeAreaView edges={['bottom']} style={styles.sheetInner}>
            <View {...panResponder.panHandlers}>
              <View style={styles.handleWrap}>
                <View style={[styles.handle, { backgroundColor: theme.border }]} />
              </View>

              <View style={[styles.header, { borderBottomColor: theme.border }]}>
                <View style={styles.headerText}>
                  <ThemedText type="subtitle">{title}</ThemedText>
                  {subtitle && (
                    <ThemedText type="small" themeColor="textSecondary">
                      {subtitle}
                    </ThemedText>
                  )}
                </View>
                <Pressable
                  onPress={() => {
                    if (!closeDisabled) onClose();
                  }}
                  disabled={closeDisabled}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={8}
                  style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
                  <AppIcon name="close" size={18} colorKey="textSecondary" />
                </Pressable>
              </View>
            </View>

            {children}
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    flex: 1,
  },
  sheet: {
    width: '100%',
    borderTopLeftRadius: Radii.large,
    borderTopRightRadius: Radii.large,
    overflow: 'hidden',
  },
  sheetInner: {
    flex: 1,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: Spacing.two + 2,
    paddingBottom: Spacing.two,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: Radii.pill,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
});

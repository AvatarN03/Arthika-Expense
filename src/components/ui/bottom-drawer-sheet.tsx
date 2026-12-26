import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  useWindowDimensions,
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
  maxHeightPct?: `${number}%`;
  closeDisabled?: boolean;
  onClose: () => void;
  children: ReactNode;
};

const DISMISS_DISTANCE = 95;
const DISMISS_VELOCITY = 0.55;
const EXPAND_VELOCITY = 0.45;
const DEFAULT_MAX_PCT = 92;

function parsePercent(pct: `${number}%`, fallback: number): number {
  const num = Number.parseFloat(pct.replace('%', ''));
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(98, Math.max(25, num));
}

function springSheetTo(
  sheetHeight: Animated.Value,
  targetHeight: number,
  reducedMotion: boolean,
  onDone?: () => void,
) {
  if (reducedMotion) {
    sheetHeight.setValue(targetHeight);
    onDone?.();
    return;
  }
  Animated.spring(sheetHeight, {
    toValue: targetHeight,
    useNativeDriver: false,
    damping: 26,
    stiffness: 260,
    mass: 0.9,
  }).start(({ finished }) => {
    if (finished) onDone?.();
  });
}

function closeSheetWithTiming(
  sheetHeight: Animated.Value,
  reducedMotion: boolean,
  onClose: () => void,
) {
  if (reducedMotion) {
    onClose();
    return;
  }
  Animated.timing(sheetHeight, {
    toValue: 0,
    duration: 180,
    easing: Easing.in(Easing.cubic),
    useNativeDriver: false,
  }).start(({ finished }) => {
    if (finished) onClose();
  });
}

type DragTracker = {
  currentHeight: number;
  dragStartHeight: number;
};

function createDragResponder(params: {
  captureOnStart: boolean;
  sheetHeight: Animated.Value;
  tracker: DragTracker;
  baseHeight: number;
  expandedHeight: number;
  closeDisabled: boolean;
  reducedMotion: boolean;
  onClose: () => void;
}) {
  const {
    captureOnStart,
    sheetHeight,
    tracker,
    baseHeight,
    expandedHeight,
    closeDisabled,
    reducedMotion,
    onClose,
  } = params;

  return PanResponder.create({
    onStartShouldSetPanResponder: () => captureOnStart && !closeDisabled,
    onMoveShouldSetPanResponder: (_, gesture) =>
      !closeDisabled &&
      Math.abs(gesture.dy) > 4 &&
      Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderGrant: () => {
      sheetHeight.stopAnimation((value) => {
        tracker.currentHeight = value;
        tracker.dragStartHeight = value;
      });
    },
    onPanResponderMove: (_, gesture) => {
      const nextHeight = tracker.dragStartHeight - gesture.dy;
      const clamped = Math.max(0, Math.min(expandedHeight, nextHeight));
      sheetHeight.setValue(clamped);
    },
    onPanResponderRelease: (_, gesture) => {
      if (closeDisabled) {
        springSheetTo(sheetHeight, baseHeight, reducedMotion);
        return;
      }
      const finalHeight = Math.max(
        0,
        Math.min(expandedHeight, tracker.dragStartHeight - gesture.dy),
      );
      const midHeight = (baseHeight + expandedHeight) / 2;

      if (
        finalHeight <= baseHeight - DISMISS_DISTANCE ||
        (gesture.vy >= DISMISS_VELOCITY && tracker.dragStartHeight <= baseHeight + 24)
      ) {
        closeSheetWithTiming(sheetHeight, reducedMotion, onClose);
        return;
      }

      if (gesture.vy >= DISMISS_VELOCITY && finalHeight > baseHeight) {
        springSheetTo(sheetHeight, baseHeight, reducedMotion);
        return;
      }

      if (
        expandedHeight > baseHeight + 12 &&
        (finalHeight >= midHeight || gesture.vy <= -EXPAND_VELOCITY)
      ) {
        springSheetTo(sheetHeight, expandedHeight, reducedMotion);
        return;
      }

      springSheetTo(sheetHeight, baseHeight, reducedMotion);
    },
    onPanResponderTerminate: () => {
      const midHeight = (baseHeight + expandedHeight) / 2;
      springSheetTo(
        sheetHeight,
        tracker.currentHeight >= midHeight ? expandedHeight : baseHeight,
        reducedMotion,
      );
    },
  });
}

/**
 * Reusable bottom drawer sheet with a top grab handle and two-way dragging:
 * drag up to expand height, drag down to lower height, or swipe further down to dismiss.
 */
export function BottomDrawerSheet({
  visible,
  title,
  subtitle,
  heightPct = '66.67%',
  maxHeightPct = `${DEFAULT_MAX_PCT}%`,
  closeDisabled = false,
  onClose,
  children,
}: BottomDrawerSheetProps) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();

  const basePct = parsePercent(heightPct, 66.67);
  const maxPct = Math.max(basePct, parsePercent(maxHeightPct, DEFAULT_MAX_PCT));
  const baseHeight = Math.round((windowHeight * basePct) / 100);
  const expandedHeight = Math.round((windowHeight * maxPct) / 100);

  const [sheetHeight] = useState(() => new Animated.Value(baseHeight));

  const { handlePanResponder, headerPanResponder, setCurrentHeight, resetHeight } = useMemo(() => {
    const tracker: DragTracker = {
      currentHeight: baseHeight,
      dragStartHeight: baseHeight,
    };
    const shared = {
      sheetHeight,
      tracker,
      baseHeight,
      expandedHeight,
      closeDisabled,
      reducedMotion,
      onClose,
    };
    return {
      handlePanResponder: createDragResponder({ ...shared, captureOnStart: true }),
      headerPanResponder: createDragResponder({ ...shared, captureOnStart: false }),
      setCurrentHeight: (next: number) => {
        tracker.currentHeight = next;
      },
      resetHeight: (next: number) => {
        tracker.currentHeight = next;
        tracker.dragStartHeight = next;
      },
    };
  }, [baseHeight, expandedHeight, closeDisabled, reducedMotion, onClose, sheetHeight]);

  useEffect(() => {
    const id = sheetHeight.addListener(({ value }) => {
      setCurrentHeight(value);
    });
    return () => {
      sheetHeight.removeListener(id);
    };
  }, [sheetHeight, setCurrentHeight]);

  useEffect(() => {
    if (visible) {
      sheetHeight.setValue(baseHeight);
      resetHeight(baseHeight);
    }
  }, [visible, baseHeight, sheetHeight, resetHeight]);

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
              height: sheetHeight,
              backgroundColor: theme.background,
            },
          ]}>
          <SafeAreaView edges={['bottom']} style={styles.sheetInner}>
            <View
              {...handlePanResponder.panHandlers}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel="Resize sheet handle"
              accessibilityHint="Drag up to expand, drag down to lower or close"
              style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: theme.border }]} />
            </View>

            <View
              {...headerPanResponder.panHandlers}
              style={[styles.header, { borderBottomColor: theme.border }]}>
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
    paddingTop: Spacing.two + 4,
    paddingBottom: Spacing.two + 2,
  },
  handle: {
    width: 44,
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

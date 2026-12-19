import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

export type ToastTone = 'positive' | 'destructive' | 'info';

type ToastMessage = {
  id: number;
  text: string;
  tone: ToastTone;
};

type ToastContextValue = {
  showToast: (text: string, tone?: ToastTone) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_DURATION_MS = 2600;

export function ToastProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [anim] = useState(() => new Animated.Value(0));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.timing(anim, {
      toValue: 0,
      duration: reducedMotion ? 0 : 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setToast(null);
    });
  }, [anim, reducedMotion]);

  const showToast = useCallback(
    (text: string, tone: ToastTone = 'positive') => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      idRef.current += 1;
      setToast({ id: idRef.current, text, tone });
      anim.setValue(reducedMotion ? 1 : 0);
      if (!reducedMotion) {
        Animated.timing(anim, {
          toValue: 1,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      }
      timerRef.current = setTimeout(dismiss, TOAST_DURATION_MS);
    },
    [anim, dismiss, reducedMotion],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast]);

  const accentColor =
    toast?.tone === 'destructive'
      ? theme.destructive
      : toast?.tone === 'info'
        ? theme.info
        : theme.positive;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <View
          pointerEvents="none"
          style={[
            styles.host,
            { bottom: Math.max(insets.bottom, Spacing.three) + Spacing.three },
          ]}>
          <Animated.View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              {
                backgroundColor: theme.surface,
                borderColor: accentColor,
                shadowColor: theme.shadow,
                opacity: anim,
                transform: [
                  {
                    translateY: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [16, 0],
                    }),
                  },
                ],
              },
            ]}>
            <View style={[styles.dot, { backgroundColor: accentColor }]} />
            <ThemedText type="smallBold" style={styles.text} numberOfLines={2}>
              {toast.text}
            </ThemedText>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider.');
  }
  return ctx;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    alignItems: 'center',
    zIndex: 1000,
  },
  toast: {
    maxWidth: 420,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: Radii.medium,
    borderWidth: 1,
    elevation: 6,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: Radii.pill,
    flexShrink: 0,
  },
  text: {
    flex: 1,
  },
});

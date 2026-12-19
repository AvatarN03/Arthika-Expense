import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

const TRACK_WIDTH = 136;
const PILL_WIDTH = 52;

/**
 * Branded ARTHIKA startup loader with a calm emerald pulse and sliding progress pill,
 * displayed while local storage and privacy/security contexts initialize.
 */
export function AppStartupLoader() {
  const theme = useTheme();
  const scheme = useResolvedColorScheme();
  const reducedMotion = useReducedMotion();

  const [pulseAnim] = useState(() => new Animated.Value(0));
  const [slideAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reducedMotion) {
      pulseAnim.setValue(0.5);
      slideAnim.setValue(0.5);
      return;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 950,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    const slideLoop = Animated.loop(
      Animated.timing(slideAnim, {
        toValue: 1,
        duration: 1150,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    );

    pulseLoop.start();
    slideLoop.start();

    return () => {
      pulseLoop.stop();
      slideLoop.stop();
    };
  }, [pulseAnim, slideAnim, reducedMotion]);

  const logoScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.035],
  });
  const logoOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1],
  });
  const pillTranslateX = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-PILL_WIDTH, TRACK_WIDTH],
  });

  return (
    <ThemedView
      style={styles.screen}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading ARTHIKA"
      accessibilityLiveRegion="polite">
      <View style={styles.center}>
        <Animated.View
          style={[
            styles.logoWrap,
            {
              transform: [{ scale: logoScale }],
              opacity: logoOpacity,
            },
          ]}>
          <Image
            source={
              scheme === 'dark'
                ? require('@/assets/images/arthika-logo-horizontal-reversed.png')
                : require('@/assets/images/arthika-logo-horizontal-color.png')
            }
            contentFit="contain"
            style={styles.logo}
            accessibilityLabel="ARTHIKA"
          />
        </Animated.View>

        <View style={[styles.track, { backgroundColor: theme.border }]}>
          <Animated.View
            style={[
              styles.pill,
              {
                backgroundColor: theme.primary,
                transform: [{ translateX: pillTranslateX }],
              },
            ]}
          />
        </View>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  center: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 196,
    height: 48,
  },
  track: {
    width: TRACK_WIDTH,
    height: 4,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  pill: {
    width: PILL_WIDTH,
    height: '100%',
    borderRadius: Radii.pill,
  },
});

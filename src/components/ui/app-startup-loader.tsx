import { useContext, useEffect, useId, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { ThemedView } from '@/components/themed-view';
import { Colors, FontFamilies, Spacing } from '@/constants/theme';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

// glow: [colour, peak opacity] for the deep, middle and light pools.
const PALETTE = {
  light: {
    bg: Colors.light.background,
    ink: Colors.light.heroBackground,
    muted: Colors.light.textSecondary,
    coin: '#4FD1A1',
    bars: [Colors.light.heroBackground, Colors.light.primary, '#0E9F6E', '#4FD1A1'],
    right: '#0E9F6E',
    glow: [
      [Colors.light.primary, 0.48],
      ['#0E9F6E', 0.32],
      ['#4FD1A1', 0.38],
    ],
  },
  dark: {
    bg: Colors.dark.background,
    ink: '#E6F4EC',
    muted: Colors.dark.textSecondary,
    coin: '#9BE8C6',
    bars: [Colors.dark.primary, '#2FBF8B', '#9BE8C6', '#E6F4EC'],
    right: '#2FBF8B',
    glow: [
      [Colors.light.primary, 0.48],
      ['#0E9F6E', 0.26],
      ['#2FBF8B', 0.16],
    ],
  },
} as const;

const BAR_HEIGHTS = [40, 60, 50, 84];
const COIN = 26;
const COIN_GLYPH_STROKE = Colors.light.heroBackground;
const HOPS = [0, 1, 2, 3, 2, 1]; // bar the coin leaves on each hop; loops back to 0
const CYCLE_MS = HOPS.length * 420;
const DRIFT_MS = 6000;
const ENTER_MS = 900;

const T = Array.from({ length: 97 }, (_, i) => i / 96);
const coinLeft = (bar: number) => bar * 28 + 9 - COIN / 2;
const coinTop = (bar: number) => 120 - BAR_HEIGHTS[bar] - COIN;
const FRAMES = T.map((t) => {
  const step = t * HOPS.length;
  const hop = Math.floor(step) % HOPS.length;
  const u = step % 1;
  const from = HOPS[hop];
  const to = HOPS[(hop + 1) % HOPS.length];
  const press = u < 0.25 ? Math.sin((Math.PI * u) / 0.25) : 0; // resting on the bar
  const f = Math.max(0, (u - 0.25) / 0.75); // in the air
  return {
    from,
    press,
    x: coinLeft(from) + (coinLeft(to) - coinLeft(from)) * f,
    y:
      coinTop(from) +
      (coinTop(to) - coinTop(from)) * f -
      96 * f * (1 - f) +
      press * (BAR_HEIGHTS[from] * 0.08 + COIN * 0.06),
  };
});
const COIN_X = FRAMES.map((f) => f.x);
const COIN_Y = FRAMES.map((f) => f.y);
const COIN_SX = FRAMES.map((f) => 1 + 0.12 * f.press);
const COIN_SY = FRAMES.map((f) => 1 - 0.12 * f.press);
// Each bar gives a little under the coin's weight.
const BAR_SCALES = BAR_HEIGHTS.map((_, i) =>
  FRAMES.map((f) => (f.from === i ? 1 - 0.08 * f.press : 1)),
);

// Soft pools of colour with different widths and heights (fractions of the screen).
const POOLS = [
  { id: 'deep', x: 0.05, rx: 0.8, ry: 0.38, phase: 0 },
  { id: 'mid', x: 0.98, rx: 0.65, ry: 0.27, phase: 0.33 },
  { id: 'light', x: 0.55, rx: 0.48, ry: 0.17, phase: 0.66 },
] as const;
const FALLOFF = [
  [0, 1],
  [0.35, 0.75],
  [0.65, 0.35],
  [0.85, 0.09],
  [1, 0],
] as const;
const DRIFT = POOLS.map(({ phase }) => ({
  x: T.map((t) => 18 * Math.cos(2 * Math.PI * (t + phase))),
  y: T.map((t) => 14 * Math.sin(2 * Math.PI * (t + phase))),
}));

// Linear-to-cubic-out curve so a resumed mount continues the glow rise cleanly.
const ENTER_T = Array.from({ length: 17 }, (_, i) => i / 16);
const ENTER_OPACITY = ENTER_T.map((t) => 0.35 + 0.65 * (1 - Math.pow(1 - t, 3)));
const ENTER_TRANSLATE_Y = ENTER_T.map((t) => 60 * Math.pow(1 - t, 3));

// Shared across DatabaseProvider → AppLockProvider → PrivacyProvider mounts
// so the coin hop, pool drift, and glow rise continue without jumping back to 0.
let startupEpochMs: number | null = null;

/** Resets the shared startup animation epoch so an unlock transition plays from the start. */
export function resetStartupLoaderEpoch() {
  startupEpochMs = Date.now();
}

function startLoopedFromPhase(
  value: Animated.Value,
  durationMs: number,
  phase: number,
  isCancelled: () => boolean,
): () => void {
  const normalized = ((phase % 1) + 1) % 1;
  value.setValue(normalized);

  let activeLoop: Animated.CompositeAnimation | null = null;
  let initialRun: Animated.CompositeAnimation | null = null;

  const makeTiming = (duration: number) =>
    Animated.timing(value, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });

  const remainingMs = Math.max(16, (1 - normalized) * durationMs);
  initialRun = makeTiming(remainingMs);
  initialRun.start(({ finished }) => {
    if (!finished || isCancelled()) return;
    value.setValue(0);
    activeLoop = Animated.loop(makeTiming(durationMs));
    activeLoop.start();
  });

  return () => {
    initialRun?.stop();
    activeLoop?.stop();
  };
}

/**
 * Branded ARTHIKA startup loader featuring softly drifting emerald glow pools,
 * the geometric A monogram, and a hopping rupee coin over rising bars while
 * local storage, app lock, and privacy preferences initialize.
 */
export function AppStartupLoader({ caption = 'Loading your expenses' }: { caption?: string }) {
  const c = PALETTE[useResolvedColorScheme() === 'dark' ? 'dark' : 'light'];
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext);
  const rawId = useId();
  const idPrefix = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const [clock] = useState(() => new Animated.Value(0));
  const [drift] = useState(() => new Animated.Value(0));
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reducedMotion) {
      clock.setValue(0);
      drift.setValue(0);
      enter.setValue(1);
      return undefined;
    }

    const now = Date.now();
    if (startupEpochMs === null) {
      startupEpochMs = now;
    }
    const elapsed = Math.max(0, now - startupEpochMs);

    let cancelled = false;
    const isCancelled = () => cancelled;

    const stopClock = startLoopedFromPhase(clock, CYCLE_MS, elapsed / CYCLE_MS, isCancelled);
    const stopDrift = startLoopedFromPhase(drift, DRIFT_MS, elapsed / DRIFT_MS, isCancelled);

    let enterAnimation: Animated.CompositeAnimation | null = null;
    const enterProgress = Math.min(1, elapsed / ENTER_MS);
    enter.setValue(enterProgress);
    if (enterProgress < 1) {
      enterAnimation = Animated.timing(enter, {
        toValue: 1,
        duration: Math.max(16, ENTER_MS - elapsed),
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      });
      enterAnimation.start();
    }

    return () => {
      cancelled = true;
      stopClock();
      stopDrift();
      enterAnimation?.stop();
    };
  }, [clock, drift, enter, reducedMotion]);

  const track = (outputRange: number[]) => clock.interpolate({ inputRange: T, outputRange });
  const logoTop = Math.max(64, (insets?.top ?? 0) + Spacing.four, height * 0.09);

  return (
    <ThemedView
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading ARTHIKA"
      accessibilityLiveRegion="polite"
      style={[styles.root, { backgroundColor: c.bg }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: enter.interpolate({ inputRange: ENTER_T, outputRange: ENTER_OPACITY }),
            transform: [
              {
                translateY: enter.interpolate({
                  inputRange: ENTER_T,
                  outputRange: ENTER_TRANSLATE_Y,
                }),
              },
            ],
          },
        ]}>
        {POOLS.map((pool, i) => {
          const gradientId = `${idPrefix}-pool-${pool.id}`;
          return (
            <Animated.View
              key={pool.id}
              style={{
                position: 'absolute',
                left: width * (pool.x - pool.rx),
                bottom: -height * pool.ry,
                width: width * pool.rx * 2,
                height: height * pool.ry * 2,
                transform: [
                  { translateX: drift.interpolate({ inputRange: T, outputRange: DRIFT[i].x }) },
                  { translateY: drift.interpolate({ inputRange: T, outputRange: DRIFT[i].y }) },
                ],
              }}>
              <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                <Defs>
                  <RadialGradient id={gradientId} cx="50%" cy="50%" r="50%">
                    {FALLOFF.map(([offset, strength]) => (
                      <Stop
                        key={offset}
                        offset={offset}
                        stopColor={c.glow[i][0]}
                        stopOpacity={strength * c.glow[i][1]}
                      />
                    ))}
                  </RadialGradient>
                </Defs>
                <Circle cx={50} cy={50} r={50} fill={`url(#${gradientId})`} />
              </Svg>
            </Animated.View>
          );
        })}
      </Animated.View>

      <View style={[styles.logo, { top: logoTop }]}>
        <Svg width={44} height={40} viewBox="11 14 78 72">
          <Path d="M35 14H49L25 86H11Z" fill={c.ink} />
          <Path d="M51 14H65L89 86H75Z" fill={c.right} />
          <Circle cx={50} cy={64} r={9} fill={c.coin} />
        </Svg>
      </View>

      <View style={styles.scene}>
        <View style={styles.bars}>
          {BAR_HEIGHTS.map((barHeight, i) => (
            <Animated.View
              key={barHeight}
              style={{
                height: barHeight,
                transformOrigin: 'bottom',
                transform: [{ scaleY: track(BAR_SCALES[i]) }],
              }}>
              <Svg width={18} height={barHeight}>
                <Rect width={18} height={barHeight} rx={5} fill={c.bars[i]} />
              </Svg>
            </Animated.View>
          ))}
        </View>

        <Animated.View
          style={[
            styles.coin,
            {
              transform: [
                { translateX: track(COIN_X) },
                { translateY: track(COIN_Y) },
                { scaleX: track(COIN_SX) },
                { scaleY: track(COIN_SY) },
              ],
            },
          ]}>
          <Svg width={COIN} height={COIN} viewBox="0 0 30 30">
            <Circle cx={15} cy={15} r={15} fill={c.coin} />
            <Path
              d="M10 9H20M10 13H20M13 9C19 9 19 17 13 17H10L17 23"
              fill="none"
              stroke={COIN_GLYPH_STROKE}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      </View>

      <Text maxFontSizeMultiplier={1.2} style={[styles.wordmark, { color: c.ink }]}>
        ARTHIKA
      </Text>
      <Text maxFontSizeMultiplier={1.2} style={[styles.caption, { color: c.muted }]}>
        {caption}
      </Text>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: {
    position: 'absolute',
  },
  scene: {
    width: 102,
    height: 120,
    justifyContent: 'flex-end',
  },
  coin: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  wordmark: {
    marginTop: 28,
    paddingLeft: 7, // balances the trailing letterSpacing
    fontFamily: FontFamilies.semibold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: 7,
  },
  caption: {
    marginTop: 8,
    fontFamily: FontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
  },
});

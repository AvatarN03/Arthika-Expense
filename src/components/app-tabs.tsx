import { router, Tabs, usePathname } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { AddExpenseForm } from '@/components/expenses/add-expense-form';
import { ThemedText } from '@/components/themed-text';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { BottomDrawerSheet } from '@/components/ui/bottom-drawer-sheet';
import { Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { useDatabase } from '@/database/database-provider';
import { createMoneySourceRepository } from '@/database/repositories/money-sources';
import { createSourceVisibilityRepository } from '@/database/repositories/source-visibility';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';
import {
  consumePendingQuickAddExpense,
  hasPendingQuickAddExpense,
  subscribeQuickAddExpense,
} from '@/lib/quick-add-intent';

type PrimaryRouteName = 'index' | 'sources' | 'activity' | 'due';

const PRIMARY_TABS: readonly {
  name: PrimaryRouteName;
  href: '/' | '/sources' | '/activity' | '/due';
  label: string;
  icon: AppIconName;
}[] = [
    { name: 'index', href: '/', label: 'Home', icon: 'home' },
    { name: 'sources', href: '/sources', label: 'Sources', icon: 'bank' },
    { name: 'activity', href: '/activity', label: 'Activity', icon: 'list' },
    { name: 'due', href: '/due', label: 'Due', icon: 'calendar' },
  ];

const SWIPE_DISTANCE_THRESHOLD = 48;
const SWIPE_VELOCITY_THRESHOLD = 320;

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

type TabItemProps = {
  tab: (typeof PRIMARY_TABS)[number];
  isFocused: boolean;
  reducedMotion: boolean;
  onPress: () => void;
};

function TabBarItem({ tab, isFocused, reducedMotion, onPress }: TabItemProps) {
  const theme = useTheme();
  const [progress] = useState(() => new Animated.Value(isFocused ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: isFocused ? 1 : 0,
      duration: reducedMotion ? 0 : 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [isFocused, progress, reducedMotion]);

  const labelOpacity = progress;
  const labelMaxHeight = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 18],
  });
  const labelMarginTop = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 2],
  });
  const labelTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [4, 0],
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={tab.label}
      style={({ pressed }) => [styles.tabButton, pressed && styles.pressed]}>
      <View
        style={[
          styles.iconPill,
          isFocused && { backgroundColor: theme.backgroundSelected },
        ]}>
        <AppIcon
          name={tab.icon}
          size={21}
          colorKey={isFocused ? 'primary' : 'textSecondary'}
        />
      </View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.labelWrap,
          {
            opacity: labelOpacity,
            maxHeight: labelMaxHeight,
            marginTop: labelMarginTop,
            transform: [{ translateY: labelTranslateY }],
          },
        ]}>
        <ThemedText
          type="label"
          themeColor="primary"
          style={styles.tabLabel}
          numberOfLines={1}>
          {tab.label}
        </ThemedText>
      </Animated.View>
    </Pressable>
  );
}

function FloatingCenterAddButton({
  reducedMotion,
  onPress,
}: {
  reducedMotion: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const [pressScale] = useState(() => new Animated.Value(1));

  function handlePressIn() {
    if (reducedMotion) return;
    Animated.spring(pressScale, {
      toValue: 0.9,
      useNativeDriver: true,
      speed: 28,
      bounciness: 6,
    }).start();
  }

  function handlePressOut() {
    if (reducedMotion) return;
    Animated.spring(pressScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 10,
    }).start();
  }

  return (
    <View style={styles.centerSlot}>
      <Animated.View
        style={[
          styles.centerButtonWrap,
          { transform: [{ scale: pressScale }] },
        ]}>
        <Pressable
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          accessibilityRole="button"
          accessibilityLabel="Add expense"
          accessibilityHint="Opens the Add Expense modal"
          style={[
            styles.centerButton,
            {
              backgroundColor: theme.primary,
              borderColor: theme.background,
              shadowColor: theme.shadow,
            },
          ]}>
          <AppIcon name="add" size={26} colorKey="primaryForeground" />
        </Pressable>
      </Animated.View>
    </View>
  );
}

function ArthikaTabBar({
  state,
  emitter,
  navigateToTab,
  reducedMotion,
  onPressAddExpense,
}: TabBarProps & { reducedMotion: boolean; onPressAddExpense: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const activeRouteName = state.routes[state.index]?.name;

  function renderTabButton(tab: (typeof PRIMARY_TABS)[number]) {
    const route = state.routes.find((item) => item.name === tab.name);
    if (!route) return null;
    const isFocused = activeRouteName === tab.name;

    function handlePress() {
      const event = emitter.emit({
        type: 'tabPress',
        target: route!.key,
        canPreventDefault: true,
      });
      if (!isFocused && !event.defaultPrevented) {
        navigateToTab(route!.key);
      }
    }

    return (
      <TabBarItem
        key={tab.name}
        tab={tab}
        isFocused={isFocused}
        reducedMotion={reducedMotion}
        onPress={handlePress}
      />
    );
  }

  return (
    <View
      style={[
        styles.tabBar,
        {
          backgroundColor: theme.background,
          borderTopColor: theme.border,
          paddingBottom: Math.max(insets.bottom, Spacing.two),
        },
      ]}>
      {PRIMARY_TABS.slice(0, 2).map(renderTabButton)}

      <FloatingCenterAddButton
        reducedMotion={reducedMotion}
        onPress={onPressAddExpense}
      />

      {PRIMARY_TABS.slice(2).map(renderTabButton)}
    </View>
  );
}

export default function AppTabs() {
  const theme = useTheme();
  const pathname = usePathname();
  const client = useDatabase();
  const sourceRepository = useMemo(() => createMoneySourceRepository(client), [client]);
  const sourceVisibilityRepository = useMemo(
    () => createSourceVisibilityRepository(client),
    [client],
  );
  const [isAddExpenseVisible, setAddExpenseVisible] = useState(() =>
    hasPendingQuickAddExpense(),
  );
  const hasAutoOpenedRef = useRef(false);
  const reducedMotion = useReducedMotion();
  const { notifyDataChanged } = useAppPreferences();

  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (consumePendingQuickAddExpense()) {
      hasAutoOpenedRef.current = true;
      return;
    }
    if (hasAutoOpenedRef.current) return;
    hasAutoOpenedRef.current = true;
    let active = true;
    Promise.all([
      sourceRepository.list(),
      sourceVisibilityRepository.listHiddenIds(),
    ])
      .then(([rawList, hiddenIds]) => {
        if (!active) return;
        const hiddenSet = new Set(hiddenIds);
        if (rawList.some((item) => !hiddenSet.has(item.id))) {
          setAddExpenseVisible(true);
        }
      })
      .catch(() => {
        // Leave the user on Home if checking sources fails at startup.
      });
    return () => {
      active = false;
    };
  }, [sourceRepository, sourceVisibilityRepository]);

  useEffect(() => {
    return subscribeQuickAddExpense(() => {
      if (!consumePendingQuickAddExpense()) return;
      const onPrimaryTab = PRIMARY_TABS.some((tab) => tab.href === pathnameRef.current);
      if (!onPrimaryTab) {
        router.navigate('/');
      }
      setAddExpenseVisible(true);
    });
  }, []);

  const currentTabIndex = PRIMARY_TABS.findIndex((tab) => tab.href === pathname);
  const isPrimaryTab = currentTabIndex !== -1;

  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(isPrimaryTab)
        .activeOffsetX([-28, 28])
        .failOffsetY([-12, 12])
        .runOnJS(true)
        .onEnd((event) => {
          if (currentTabIndex === -1) return;
          const movedLeft =
            event.translationX <= -SWIPE_DISTANCE_THRESHOLD ||
            event.velocityX <= -SWIPE_VELOCITY_THRESHOLD;
          const movedRight =
            event.translationX >= SWIPE_DISTANCE_THRESHOLD ||
            event.velocityX >= SWIPE_VELOCITY_THRESHOLD;

          if (movedLeft && currentTabIndex < PRIMARY_TABS.length - 1) {
            router.navigate(PRIMARY_TABS[currentTabIndex + 1].href);
          } else if (movedRight && currentTabIndex > 0) {
            router.navigate(PRIMARY_TABS[currentTabIndex - 1].href);
          }
        }),
    [currentTabIndex, isPrimaryTab],
  );

  function handleCloseAddExpense() {
    setAddExpenseVisible(false);
  }

  // DatabaseProvider gates startup, so tabs only mount on the initialized client.
  return (
    <View style={[styles.shell, { backgroundColor: theme.background }]}>
      <AppHeader />
      <GestureDetector gesture={swipeGesture}>
        <View style={styles.tabsContainer}>
          <Tabs
            screenOptions={{
              headerShown: false,
              animation: reducedMotion ? 'none' : 'shift',
            }}
            tabBar={(props) => (
              <ArthikaTabBar
                {...props}
                reducedMotion={reducedMotion}
                onPressAddExpense={() => setAddExpenseVisible(true)}
              />
            )}>
            <Tabs.Screen name="index" options={{ title: 'Home' }} />
            <Tabs.Screen name="sources" options={{ title: 'Sources' }} />
            <Tabs.Screen name="activity" options={{ title: 'Activity' }} />
            <Tabs.Screen name="due" options={{ title: 'Due' }} />
          </Tabs>
        </View>
      </GestureDetector>

      <BottomDrawerSheet
        visible={isAddExpenseVisible}
        title="Add expense"
        heightPct="64%"
        onClose={handleCloseAddExpense}>
        {isAddExpenseVisible && (
          <AddExpenseForm
            onClose={handleCloseAddExpense}
            onSaved={notifyDataChanged}
          />
        )}
      </BottomDrawerSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
  },
  tabsContainer: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.one,
    paddingHorizontal: Spacing.one,
    overflow: 'visible',
  },
  tabButton: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPill: {
    width: 56,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelWrap: {
    overflow: 'hidden',
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 12,
    lineHeight: 16,
  },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    position: 'relative',
  },
  centerButtonWrap: {
    marginTop: -26,
  },
  centerButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    overflow: 'hidden',
    borderWidth: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.24,
    shadowRadius: 6,
  },
  pressed: {
    opacity: 0.78,
  },
});

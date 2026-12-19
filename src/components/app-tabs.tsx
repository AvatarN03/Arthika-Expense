import { router, Tabs, usePathname } from 'expo-router';
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { AddExpenseForm } from '@/components/expenses/add-expense-form';
import { AddIncomeForm } from '@/components/expenses/add-income-form';
import { ThemedText } from '@/components/themed-text';
import { TransferForm } from '@/components/transfers/transfer-form';
import { AppIcon, type AppIconName } from '@/components/ui/app-icon';
import { Radii, Spacing } from '@/constants/theme';
import { useAppPreferences } from '@/contexts/app-preferences-context';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { useTheme } from '@/hooks/use-theme';

type PrimaryRouteName = 'index' | 'sources' | 'activity' | 'emis';
type QuickEntryMode = 'expense' | 'income' | 'transfer';

const QUICK_ENTRY_MODES: readonly { key: QuickEntryMode; label: string }[] = [
  { key: 'expense', label: 'Expense' },
  { key: 'income', label: 'Income' },
  { key: 'transfer', label: 'Transfer' },
];

const PRIMARY_TABS: readonly {
  name: PrimaryRouteName;
  href: '/' | '/sources' | '/activity' | '/emis';
  label: string;
  icon: AppIconName;
}[] = [
  { name: 'index', href: '/', label: 'Home', icon: 'home' },
  { name: 'sources', href: '/sources', label: 'Sources', icon: 'bank' },
  { name: 'activity', href: '/activity', label: 'Activity', icon: 'list' },
  { name: 'emis', href: '/emis', label: 'EMIs', icon: 'calendar' },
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

      <View style={styles.centerSlot}>
        <Pressable
          onPress={onPressAddExpense}
          accessibilityRole="button"
          accessibilityLabel="Add expense"
          accessibilityHint="Opens the Add Expense modal"
          style={({ pressed }) => [
            styles.centerButton,
            {
              backgroundColor: theme.primary,
              borderColor: theme.background,
              shadowColor: theme.shadow,
            },
            pressed && styles.pressed,
          ]}>
          <AppIcon name="add" size={24} colorKey="primaryForeground" />
        </Pressable>
      </View>

      {PRIMARY_TABS.slice(2).map(renderTabButton)}
    </View>
  );
}

export default function AppTabs() {
  const theme = useTheme();
  const pathname = usePathname();
  const [isAddExpenseVisible, setAddExpenseVisible] = useState(false);
  const [entryMode, setEntryMode] = useState<QuickEntryMode>('expense');
  const reducedMotion = useReducedMotion();
  const { notifyDataChanged } = useAppPreferences();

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
    setEntryMode('expense');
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
            <Tabs.Screen name="emis" options={{ title: 'EMIs' }} />
          </Tabs>
        </View>
      </GestureDetector>

      <Modal
        visible={isAddExpenseVisible}
        transparent
        statusBarTranslucent
        animationType={reducedMotion ? 'none' : 'slide'}
        onRequestClose={handleCloseAddExpense}>
        {isAddExpenseVisible && (
          <View style={[styles.sheetBackdrop, { backgroundColor: theme.scrim }]}>
            <Pressable
              style={styles.sheetScrim}
              onPress={handleCloseAddExpense}
              accessibilityRole="button"
              accessibilityLabel="Close Add Expense sheet"
            />
            <View
              style={[
                styles.sheetContainer,
                { backgroundColor: theme.background },
              ]}>
              <View
                style={[
                  styles.sheetModeBar,
                  { borderBottomColor: theme.border },
                ]}>
                <View
                  style={[
                    styles.segmentedTrack,
                    { backgroundColor: theme.backgroundElement },
                  ]}>
                  {QUICK_ENTRY_MODES.map((mode) => {
                    const active = entryMode === mode.key;
                    return (
                      <Pressable
                        key={mode.key}
                        onPress={() => setEntryMode(mode.key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.segmentedOption,
                          active && {
                            backgroundColor: theme.surface,
                            shadowColor: theme.shadow,
                          },
                        ]}>
                        <ThemedText
                          type={active ? 'smallBold' : 'small'}
                          themeColor={
                            active
                              ? mode.key === 'income'
                                ? 'positive'
                                : mode.key === 'expense'
                                  ? 'destructive'
                                  : 'primary'
                              : 'textSecondary'
                          }>
                          {mode.label}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable
                  onPress={handleCloseAddExpense}
                  accessibilityRole="button"
                  accessibilityLabel="Close sheet"
                  hitSlop={8}
                  style={({ pressed }) => [styles.sheetCloseBtn, pressed && styles.pressed]}>
                  <AppIcon name="close" size={18} colorKey="textSecondary" />
                </Pressable>
              </View>

              {entryMode === 'expense' ? (
                <AddExpenseForm
                  onClose={handleCloseAddExpense}
                  onSaved={notifyDataChanged}
                />
              ) : entryMode === 'income' ? (
                <AddIncomeForm
                  onClose={handleCloseAddExpense}
                  onSaved={notifyDataChanged}
                />
              ) : (
                <TransferForm
                  onClose={handleCloseAddExpense}
                  onSaved={() => {
                    notifyDataChanged();
                    handleCloseAddExpense();
                  }}
                />
              )}
            </View>
          </View>
        )}
      </Modal>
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
  },
  centerButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    overflow: 'hidden',
    borderWidth: 3,
    marginTop: -12,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  pressed: {
    opacity: 0.78,
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetScrim: {
    flex: 1,
  },
  sheetContainer: {
    height: '86%',
    width: '100%',
    borderTopLeftRadius: Radii.large,
    borderTopRightRadius: Radii.large,
    overflow: 'hidden',
  },
  sheetModeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  segmentedTrack: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: Radii.medium,
    padding: 3,
    gap: 2,
  },
  segmentedOption: {
    flex: 1,
    minHeight: 36,
    borderRadius: Radii.small + 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

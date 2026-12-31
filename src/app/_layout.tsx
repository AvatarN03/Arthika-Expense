import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as Linking from 'expo-linking';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppUpdateChecker } from '@/components/app-update-checker';
import { ThemedView } from '@/components/themed-view';
import { ToastProvider } from '@/components/ui/toast';
import { Colors } from '@/constants/theme';
import { AppLockProvider } from '@/contexts/app-lock-context';
import { AppPreferencesProvider, useAppPreferences } from '@/contexts/app-preferences-context';
import { PrivacyProvider } from '@/contexts/privacy-context';
import { DatabaseProvider } from '@/database/database-provider';
import {
  isQuickAddExpenseUrl,
  requestQuickAddExpense,
} from '@/lib/quick-add-intent';

void SplashScreen.preventAutoHideAsync();

function ThemedAppShell() {
  const { resolvedColorScheme } = useAppPreferences();
  const palette = Colors[resolvedColorScheme];
  const baseNavTheme = resolvedColorScheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseNavTheme,
    colors: {
      ...baseNavTheme.colors,
      background: palette.background,
      card: palette.surface,
      border: palette.border,
      primary: palette.primary,
      text: palette.text,
    },
  };

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.background).catch(() => {});
  }, [palette.background]);

  useEffect(() => {
    let active = true;
    void Linking.getInitialURL()
      .then((url) => {
        if (active && isQuickAddExpenseUrl(url)) {
          requestQuickAddExpense();
        }
      })
      .catch(() => {});

    const subscription = Linking.addEventListener('url', (event) => {
      if (isQuickAddExpenseUrl(event.url)) {
        requestQuickAddExpense();
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={resolvedColorScheme === 'dark' ? 'light' : 'dark'} />
      <AppLockProvider>
        <PrivacyProvider>
          <ToastProvider>
            <ThemedView style={styles.container}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: palette.background },
                }}>
                <Stack.Screen
                  name="(tabs)"
                  options={{
                    freezeOnBlur: true,
                  }}
                />
                <Stack.Screen
                  name="settings"
                  options={{
                    presentation: 'card',
                    animation: 'slide_from_right',
                    gestureEnabled: true,
                    fullScreenGestureEnabled: true,
                    contentStyle: { backgroundColor: palette.background },
                  }}
                />
              </Stack>
              <AppUpdateChecker />
            </ThemedView>
          </ToastProvider>
        </PrivacyProvider>
      </AppLockProvider>
    </ThemeProvider>
  );
}

export default function TabLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <DatabaseProvider>
        <AppPreferencesProvider>
          <ThemedAppShell />
        </AppPreferencesProvider>
      </DatabaseProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

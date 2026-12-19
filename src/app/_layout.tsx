import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { AppLockProvider } from '@/contexts/app-lock-context';
import { AppPreferencesProvider, useAppPreferences } from '@/contexts/app-preferences-context';
import { PrivacyProvider } from '@/contexts/privacy-context';
import { DatabaseProvider } from '@/database/database-provider';

void SplashScreen.preventAutoHideAsync();

function ThemedAppShell() {
  const { resolvedColorScheme } = useAppPreferences();

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(Colors[resolvedColorScheme].background).catch(() => {});
  }, [resolvedColorScheme]);

  return (
    <ThemeProvider value={resolvedColorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style={resolvedColorScheme === 'dark' ? 'light' : 'dark'} />
      <AppLockProvider>
        <PrivacyProvider>
          <ThemedView style={styles.container}>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="settings" />
            </Stack>
          </ThemedView>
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

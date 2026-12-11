import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import AppTabs from '@/components/app-tabs';
import { ThemedView } from '@/components/themed-view';
import { AppLockProvider } from '@/contexts/app-lock-context';
import { AppPreferencesProvider, useAppPreferences } from '@/contexts/app-preferences-context';
import { PrivacyProvider } from '@/contexts/privacy-context';
import { DatabaseProvider } from '@/database/database-provider';

function ThemedAppShell() {
  const { resolvedColorScheme } = useAppPreferences();

  return (
    <ThemeProvider value={resolvedColorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style={resolvedColorScheme === 'dark' ? 'light' : 'dark'} />
      <AppLockProvider>
        <PrivacyProvider>
          <ThemedView style={styles.container}>
            <AppTabs />
          </ThemedView>
        </PrivacyProvider>
      </AppLockProvider>
    </ThemeProvider>
  );
}

export default function TabLayout() {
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

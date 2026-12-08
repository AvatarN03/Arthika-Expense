import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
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
    <DatabaseProvider>
      <AppPreferencesProvider>
        <ThemedAppShell />
      </AppPreferencesProvider>
    </DatabaseProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Expo's web NativeTabs menu floats above the content instead of reserving space.
    // Keep it clear of screen headers; the native bottom-tab layout is unchanged.
    paddingTop: Platform.OS === 'web' ? Spacing.six + Spacing.three : 0,
  },
});

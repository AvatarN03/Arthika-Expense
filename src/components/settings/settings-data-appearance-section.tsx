import { View } from 'react-native';

import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { SelectableChip } from '@/components/ui/selectable-chip';
import {
  COMMON_CURRENCIES,
  HOME_SNAPSHOT_TIMELINES,
  THEME_PREFERENCES,
  type HomeSnapshotTimeline,
  type ThemePreference,
} from '@/database/repositories/display-preferences';
import { HOME_SNAPSHOT_TIMELINE_LABELS } from '@/domain/chart-data';
import { useTheme } from '@/hooks/use-theme';

const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const THEME_SUBTITLES: Record<ThemePreference, string> = {
  system: 'Matches your device light or dark appearance',
  light: 'Always uses light appearance',
  dark: 'Always uses dark appearance',
};

type SettingsDataSectionProps = {
  isBusy: boolean;
  isExporting: boolean;
  isPicking: boolean;
  feedback: { tone: 'positive' | 'destructive'; text: string } | null;
  onExport: () => void;
  onRestore: () => void;
};

/**
 * JSON backup export and restore controls for Settings.
 */
export function SettingsDataSection({
  isBusy,
  isExporting,
  isPicking,
  feedback,
  onExport,
  onRestore,
}: SettingsDataSectionProps) {
  return (
    <View style={settingsSharedStyles.section}>
      <SectionHeader title="Data" />
      <Card style={settingsSharedStyles.group}>
        <SettingRow
          title="Backup"
          subtitle="Export your local data as a JSON file"
          disabled={isBusy}
          value={isExporting ? 'Exporting…' : undefined}
          onPress={onExport}
        />
        <SettingRow
          title="Restore"
          subtitle="Replace local data from a backup file"
          separated
          disabled={isBusy}
          value={isPicking ? 'Reading…' : undefined}
          onPress={onRestore}
        />
        {feedback && (
          <ThemedText
            type="small"
            themeColor={feedback.tone}
            style={settingsSharedStyles.feedbackText}
            accessibilityRole="alert">
            {feedback.text}
          </ThemedText>
        )}
        <ThemedText
          type="small"
          themeColor="textSecondary"
          style={settingsSharedStyles.caveatText}>
          Backups are unencrypted JSON files stored or shared where you choose. PIN,
          biometric, and auto-lock settings are never exported.
        </ThemedText>
      </Card>
    </View>
  );
}

type SettingsAppearanceSectionProps = {
  themePreference: ThemePreference;
  defaultCurrency: string;
  homeSnapshotTimeline: HomeSnapshotTimeline;
  isUpdatingTheme: boolean;
  isUpdatingCurrency: boolean;
  isUpdatingTimeline: boolean;
  error: string | null;
  onSelectTheme: (next: ThemePreference) => void;
  onSelectCurrency: (next: string) => void;
  onSelectHomeTimeline: (next: HomeSnapshotTimeline) => void;
};

/**
 * Theme, default currency, and Home Cash Flow period controls for Settings.
 */
export function SettingsAppearanceSection({
  themePreference,
  defaultCurrency,
  homeSnapshotTimeline,
  isUpdatingTheme,
  isUpdatingCurrency,
  isUpdatingTimeline,
  error,
  onSelectTheme,
  onSelectCurrency,
  onSelectHomeTimeline,
}: SettingsAppearanceSectionProps) {
  const theme = useTheme();
  const currencyOptions = COMMON_CURRENCIES.includes(
    defaultCurrency as (typeof COMMON_CURRENCIES)[number],
  )
    ? COMMON_CURRENCIES
    : [defaultCurrency, ...COMMON_CURRENCIES];

  return (
    <View style={settingsSharedStyles.section}>
      <SectionHeader title="Appearance" />
      <Card style={settingsSharedStyles.group}>
        <View style={[settingsSharedStyles.prefBlock, { borderTopWidth: 0 }]}>
          <ThemedText type="smallBold">Theme</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {THEME_SUBTITLES[themePreference]}
          </ThemedText>
          <View style={settingsSharedStyles.chipRow}>
            {THEME_PREFERENCES.map((option) => (
              <SelectableChip
                key={option}
                label={THEME_LABELS[option]}
                selected={themePreference === option}
                disabled={isUpdatingTheme}
                accessibilityRole="radio"
                onPress={() => onSelectTheme(option)}
              />
            ))}
          </View>
        </View>

        <View
          style={[settingsSharedStyles.prefBlock, { borderTopColor: theme.border }]}>
          <ThemedText type="smallBold">Default currency</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Used when adding sources or showing empty-state previews
          </ThemedText>
          <View style={settingsSharedStyles.chipRow}>
            {currencyOptions.map((code) => (
              <SelectableChip
                key={code}
                label={code}
                selected={defaultCurrency === code}
                disabled={isUpdatingCurrency}
                accessibilityRole="radio"
                onPress={() => onSelectCurrency(code)}
              />
            ))}
          </View>
        </View>

        <View
          style={[settingsSharedStyles.prefBlock, { borderTopColor: theme.border }]}>
          <ThemedText type="smallBold">Home cash flow timeline</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Period shown in the Home Cash Flow graph
          </ThemedText>
          <View style={settingsSharedStyles.chipRow}>
            {HOME_SNAPSHOT_TIMELINES.map((option) => (
              <SelectableChip
                key={option}
                label={HOME_SNAPSHOT_TIMELINE_LABELS[option]}
                selected={homeSnapshotTimeline === option}
                disabled={isUpdatingTimeline}
                accessibilityRole="radio"
                onPress={() => onSelectHomeTimeline(option)}
              />
            ))}
          </View>
        </View>

        {error && (
          <ThemedText
            type="small"
            themeColor="destructive"
            style={settingsSharedStyles.feedbackText}
            accessibilityRole="alert">
            {error}
          </ThemedText>
        )}
      </Card>
    </View>
  );
}

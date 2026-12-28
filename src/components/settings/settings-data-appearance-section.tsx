import { Pressable, StyleSheet, Switch, View } from 'react-native';

import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { SelectDropdown } from '@/components/ui/select-dropdown';
import { SelectableChip } from '@/components/ui/selectable-chip';
import { Radii, Spacing } from '@/constants/theme';
import {
  COMMON_CURRENCIES,
  HOME_SNAPSHOT_TIMELINES,
  THEME_PREFERENCES,
  type HomeSnapshotTimeline,
  type ThemePreference,
} from '@/database/repositories/display-preferences';
import { HOME_SNAPSHOT_TIMELINE_LABELS } from '@/domain/chart-data';
import { useTheme } from '@/hooks/use-theme';
import { getCurrencyInfo } from '@/lib/money';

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
  isExportingCsv: boolean;
  isPicking: boolean;
  feedback: { tone: 'positive' | 'destructive'; text: string } | null;
  onExport: () => void;
  onExportCsv: () => void;
  onRestore: () => void;
};

/**
 * JSON backup export, CSV export, and restore controls for Settings.
 */
export function SettingsDataSection({
  isBusy,
  isExporting,
  isExportingCsv,
  isPicking,
  feedback,
  onExport,
  onExportCsv,
  onRestore,
}: SettingsDataSectionProps) {
  const theme = useTheme();

  return (
    <View style={settingsSharedStyles.section}>
      <Card style={settingsSharedStyles.group}>
        <SettingRow
          icon="sync"
          title="Backup (JSON)"
          subtitle="Export local data as a JSON file"
          trailing={
            <Pressable
              onPress={onExport}
              disabled={isBusy}
              accessibilityRole="button"
              accessibilityLabel="Export JSON backup"
              style={({ pressed }) => [
                styles.exportButton,
                { backgroundColor: theme.primary },
                isBusy && styles.disabled,
                pressed && !isBusy && styles.pressed,
              ]}>
              <ThemedText type="smallBold" themeColor="primaryForeground">
                {isExporting ? 'Exporting…' : 'Export'}
              </ThemedText>
            </Pressable>
          }
        />
        <SettingRow
          icon="chart"
          title="Export CSV"
          subtitle="Export transactions for Excel or Sheets"
          separated
          trailing={
            <Pressable
              onPress={onExportCsv}
              disabled={isBusy}
              accessibilityRole="button"
              accessibilityLabel="Export CSV transactions"
              style={({ pressed }) => [
                styles.exportButton,
                { backgroundColor: theme.primary },
                isBusy && styles.disabled,
                pressed && !isBusy && styles.pressed,
              ]}>
              <ThemedText type="smallBold" themeColor="primaryForeground">
                {isExportingCsv ? 'Exporting…' : 'Export'}
              </ThemedText>
            </Pressable>
          }
        />
        <SettingRow
          icon="arrow-right"
          title="Restore"
          subtitle="Replace local data from a backup file"
          separated
          disabled={isBusy}
          trailing={
            <View style={styles.restoreTrailing}>
              {isPicking && (
                <ThemedText type="label" themeColor="textSecondary">
                  Reading…
                </ThemedText>
              )}
              <AppIcon name="chevron-right" size={16} colorKey="textSecondary" />
            </View>
          }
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
      </Card>

      <ThemedText
        type="label"
        themeColor="textSecondary"
        style={styles.footnote}>
        Backups are unencrypted JSON files stored or shared where you choose. PIN,
        biometric, and auto-lock settings are never exported.
      </ThemedText>
    </View>
  );
}

type SettingsAppearanceSectionProps = {
  themePreference: ThemePreference;
  defaultCurrency: string;
  homeSnapshotTimeline: HomeSnapshotTimeline;
  showHiddenSources: boolean;
  isUpdatingTheme: boolean;
  isUpdatingCurrency: boolean;
  isUpdatingTimeline: boolean;
  isUpdatingShowHidden?: boolean;
  error: string | null;
  onSelectTheme: (next: ThemePreference) => void;
  onSelectCurrency: (next: string) => void;
  onSelectHomeTimeline: (next: HomeSnapshotTimeline) => void;
  onToggleShowHiddenSources: (next: boolean) => void;
};

/**
 * Theme, default currency, Home Cash Flow period, and hidden-source visibility controls for Settings.
 */
export function SettingsAppearanceSection({
  themePreference,
  defaultCurrency,
  homeSnapshotTimeline,
  showHiddenSources,
  isUpdatingTheme,
  isUpdatingCurrency,
  isUpdatingTimeline,
  isUpdatingShowHidden = false,
  error,
  onSelectTheme,
  onSelectCurrency,
  onSelectHomeTimeline,
  onToggleShowHiddenSources,
}: SettingsAppearanceSectionProps) {
  const theme = useTheme();
  const currencyOptions = COMMON_CURRENCIES.includes(
    defaultCurrency as (typeof COMMON_CURRENCIES)[number],
  )
    ? COMMON_CURRENCIES
    : [defaultCurrency, ...COMMON_CURRENCIES];

  return (
    <View style={settingsSharedStyles.section}>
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
          <SelectDropdown
            label="Default currency"
            valueLabel={(() => {
              const info = getCurrencyInfo(defaultCurrency);
              return info.country
                ? `${info.symbol} ${info.code} — ${info.name} (${info.country})`
                : info.code;
            })()}
            placeholder="Select currency"
            selectedValue={defaultCurrency}
            disabled={isUpdatingCurrency}
            options={currencyOptions.map((code) => {
              const info = getCurrencyInfo(code);
              return {
                value: code,
                label: `${info.code} — ${info.name}`,
                subtitle: info.country || undefined,
                trailing: info.symbol,
              };
            })}
            onSelect={onSelectCurrency}
          />
        </View>

        <View
          style={[settingsSharedStyles.prefBlock, { borderTopColor: theme.border }]}>
          <SelectDropdown
            label="Home cash flow timeline"
            valueLabel={HOME_SNAPSHOT_TIMELINE_LABELS[homeSnapshotTimeline]}
            placeholder="Select timeline"
            selectedValue={homeSnapshotTimeline}
            disabled={isUpdatingTimeline}
            options={HOME_SNAPSHOT_TIMELINES.map((option) => ({
              value: option,
              label: HOME_SNAPSHOT_TIMELINE_LABELS[option],
            }))}
            onSelect={(value) => onSelectHomeTimeline(value as HomeSnapshotTimeline)}
          />
        </View>

        <SettingRow
          icon="eye"
          title="Show hidden sources"
          subtitle="Display hidden money sources on the Sources tab"
          separated
          trailing={
            <Switch
              value={showHiddenSources}
              disabled={isUpdatingShowHidden}
              onValueChange={onToggleShowHiddenSources}
              accessibilityLabel="Show hidden sources in Sources tab"
              trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
              thumbColor={theme.switchThumb}
            />
          }
        />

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

const styles = StyleSheet.create({
  exportButton: {
    minHeight: 36,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  footnote: {
    paddingHorizontal: Spacing.one,
    lineHeight: 18,
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.45 },
});

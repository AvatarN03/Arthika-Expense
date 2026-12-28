import { Pressable, StyleSheet, Switch, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { AppIcon } from '@/components/ui/app-icon';
import { Card } from '@/components/ui/card';
import { SelectDropdown } from '@/components/ui/select-dropdown';
import { Radii, Spacing } from '@/constants/theme';
import {
  COMMON_CURRENCIES,
  HOME_SNAPSHOT_TIMELINES,
  type HomeSnapshotTimeline,
  type ThemePreference,
} from '@/database/repositories/display-preferences';
import { useResolvedColorScheme } from '@/contexts/app-preferences-context';
import { HOME_SNAPSHOT_TIMELINE_LABELS } from '@/domain/chart-data';
import { useTheme } from '@/hooks/use-theme';
import { getCurrencyInfo } from '@/lib/money';

type VisibleThemeOption = 'light' | 'dark';

const VISIBLE_THEMES: readonly VisibleThemeOption[] = ['light', 'dark'];

const THEME_LABELS: Record<VisibleThemeOption, string> = {
  light: 'Light',
  dark: 'Dark',
};

const THEME_SUBTITLES: Record<VisibleThemeOption, string> = {
  light: 'Always uses light appearance',
  dark: 'Always uses dark appearance',
};

function ThemePreviewIllustration({ mode }: { mode: VisibleThemeOption }) {
  const isDark = mode === 'dark';
  const bg = isDark ? '#0A0E0C' : '#F4F6F5';
  const card = isDark ? '#121816' : '#FFFFFF';
  const border = isDark ? '#1E2824' : '#DCE3DF';
  const hero = isDark ? '#10261F' : '#0F3D2E';
  const accent = isDark ? '#18B57E' : '#077352';
  const muted = isDark ? '#3A4A43' : '#C8D3CD';
  const softText = isDark ? '#8F9E97' : '#9AA9A1';
  const heroLine = isDark ? '#9CC7B6' : '#B8DFCE';

  return (
    <Svg width="100%" height={78} viewBox="0 0 128 78" preserveAspectRatio="xMidYMid slice">
      {/* Screen backdrop */}
      <Rect x={0} y={0} width={128} height={78} rx={8} fill={bg} />
      <Rect x={0.5} y={0.5} width={127} height={77} rx={7.5} fill="none" stroke={border} strokeWidth={1} />

      {/* Header bar */}
      <Rect x={10} y={8} width={28} height={4} rx={2} fill={accent} opacity={0.9} />
      <Circle cx={108} cy={10} r={3} fill={muted} />
      <Circle cx={116} cy={10} r={3} fill={muted} />

      {/* Hero balance card */}
      <Rect x={10} y={18} width={108} height={24} rx={5} fill={hero} />
      <Rect x={16} y={23} width={26} height={3} rx={1.5} fill={heroLine} opacity={0.7} />
      <Rect x={16} y={29} width={44} height={6} rx={2} fill="#FFFFFF" opacity={0.95} />
      <Rect x={92} y={24} width={18} height={8} rx={4} fill={accent} opacity={0.85} />

      {/* Activity card & mini rows */}
      <Rect x={10} y={47} width={108} height={21} rx={5} fill={card} stroke={border} strokeWidth={0.8} />
      <Circle cx={20} cy={54} r={3.5} fill={accent} opacity={0.28} />
      <Rect x={28} y={52.5} width={38} height={3} rx={1.5} fill={softText} opacity={0.85} />
      <Rect x={92} y={52.5} width={19} height={3} rx={1.5} fill={accent} opacity={0.85} />

      <Circle cx={20} cy={62} r={3.5} fill={muted} opacity={0.75} />
      <Rect x={28} y={60.5} width={30} height={3} rx={1.5} fill={softText} opacity={0.55} />
      <Rect x={96} y={60.5} width={15} height={3} rx={1.5} fill={muted} opacity={0.8} />
    </Svg>
  );
}

function ThemeModeIcon({
  mode,
  color,
}: {
  mode: VisibleThemeOption;
  color: string;
}) {
  if (mode === 'light') {
    return (
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={4} stroke={color} strokeWidth={2} />
        <Path
          d="M12 2.5V5M12 19V21.5M4.93 4.93L6.7 6.7M17.3 17.3L19.07 19.07M2.5 12H5M19 12H21.5M4.93 19.07L6.7 17.3M17.3 6.7L19.07 4.93"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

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
  const resolvedScheme = useResolvedColorScheme();
  const activeThemeMode: VisibleThemeOption =
    themePreference === 'light' || themePreference === 'dark'
      ? themePreference
      : resolvedScheme;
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
            {THEME_SUBTITLES[activeThemeMode]}
          </ThemedText>
          <View style={styles.themeToggleRow}>
            {VISIBLE_THEMES.map((option) => {
              const selected = activeThemeMode === option;
              const iconColor = selected ? theme.primary : theme.textSecondary;
              return (
                <Pressable
                  key={option}
                  onPress={() => onSelectTheme(option)}
                  disabled={isUpdatingTheme}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: isUpdatingTheme }}
                  accessibilityLabel={`${THEME_LABELS[option]} theme`}
                  style={({ pressed }) => [
                    styles.themeCard,
                    {
                      backgroundColor: selected
                        ? theme.backgroundSelected
                        : theme.surface,
                      borderColor: selected ? theme.primary : theme.border,
                      borderWidth: selected ? 2 : 1,
                    },
                    isUpdatingTheme && styles.disabled,
                    pressed && !isUpdatingTheme && styles.pressed,
                  ]}>
                  <View style={styles.themePreviewWrap}>
                    <ThemePreviewIllustration mode={option} />
                  </View>
                  <View style={styles.themeCardFooter}>
                    <View style={styles.themeLabelRow}>
                      <ThemeModeIcon mode={option} color={iconColor} />
                      <ThemedText
                        type={selected ? 'smallBold' : 'small'}
                        themeColor={selected ? 'primary' : 'text'}>
                        {THEME_LABELS[option]}
                      </ThemedText>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        { borderColor: selected ? theme.primary : theme.border },
                      ]}>
                      {selected && (
                        <View
                          style={[
                            styles.radioInner,
                            { backgroundColor: theme.primary },
                          ]}
                        />
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            })}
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
  themeToggleRow: {
    flexDirection: 'row',
    gap: Spacing.two + 2,
    paddingTop: Spacing.one,
  },
  themeCard: {
    flex: 1,
    borderRadius: Radii.medium,
    padding: Spacing.one + 2,
    gap: Spacing.two,
    overflow: 'hidden',
  },
  themePreviewWrap: {
    width: '100%',
    borderRadius: Radii.small,
    overflow: 'hidden',
  },
  themeCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.one,
    paddingBottom: 2,
  },
  themeLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  radioOuter: {
    width: 16,
    height: 16,
    borderRadius: Radii.pill,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: Radii.pill,
  },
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

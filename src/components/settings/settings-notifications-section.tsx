import { Switch, View } from 'react-native';

import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { SelectDropdown } from '@/components/ui/select-dropdown';
import {
  ALLOWED_REMINDER_MINUTES,
  type ReminderPreferences,
} from '@/database/repositories/reminder-preferences';
import { useTheme } from '@/hooks/use-theme';
import type { NotificationPermissionState } from '@/services/notifications';

const PERMISSION_STATUS_LABELS: Record<NotificationPermissionState, string> = {
  granted: 'Allowed',
  denied: 'Denied',
  undetermined: 'Not asked',
  unsupported: 'Mobile only',
};

const REMINDER_TIMING_OPTIONS: readonly {
  value: string;
  label: string;
  days: number[];
}[] = [
  { value: '0', label: 'Due day', days: [0] },
  { value: '1', label: '1 day before', days: [1] },
  { value: '3', label: '3 days before', days: [3] },
  { value: '1,0', label: '1 day before & due day', days: [1, 0] },
  { value: '3,1,0', label: '3 days, 1 day & due day', days: [3, 1, 0] },
];

function serializeLeadDays(days: readonly number[]): string {
  return [...days].sort((a, b) => b - a).join(',');
}

function formatReminderTime(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  const displayMinute = String(minute).padStart(2, '0');
  return `${displayHour}:${displayMinute} ${period}`;
}

const PREFERRED_TIME_OPTIONS: readonly {
  value: string;
  label: string;
  hour: number;
  minute: number;
}[] = Array.from({ length: 18 }, (_, index) => index + 6).flatMap((hour) =>
  ALLOWED_REMINDER_MINUTES.map((minute) => ({
    value: `${hour}:${minute}`,
    label: formatReminderTime(hour, minute),
    hour,
    minute,
  })),
);

type SettingsNotificationsSectionProps = {
  reminderPrefs: ReminderPreferences;
  isSavingPrefs: boolean;
  prefsError: string | null;
  notificationStatus: NotificationPermissionState | null;
  notificationFeedback: string | null;
  isTestingNotification: boolean;
  onUpdatePrefs: (patch: Partial<ReminderPreferences>) => void;
  onTestNotification: () => void;
};

/**
 * Payment reminders, shortfall alerts, and local notification test controls for Settings.
 */
export function SettingsNotificationsSection({
  reminderPrefs,
  isSavingPrefs,
  prefsError,
  notificationStatus,
  notificationFeedback,
  isTestingNotification,
  onUpdatePrefs,
  onTestNotification,
}: SettingsNotificationsSectionProps) {
  const theme = useTheme();
  const leadDaysKey = serializeLeadDays(reminderPrefs.emiLeadDays);
  const selectedTimingLabel =
    REMINDER_TIMING_OPTIONS.find((opt) => opt.value === leadDaysKey)?.label ??
    (reminderPrefs.emiLeadDays.length > 0
      ? reminderPrefs.emiLeadDays
          .map((d) => (d === 0 ? 'Due day' : `${d}d before`))
          .join(', ')
      : 'None');

  return (
    <View style={settingsSharedStyles.section}>
      <Card style={settingsSharedStyles.group}>
        <SettingRow
          title="Payment reminders"
          subtitle="Remind before scheduled payments are due"
          trailing={
            <Switch
              value={reminderPrefs.emiRemindersEnabled}
              onValueChange={(value) => onUpdatePrefs({ emiRemindersEnabled: value })}
              disabled={isSavingPrefs}
              trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
              thumbColor={theme.switchThumb}
              accessibilityLabel="Payment reminders"
            />
          }
        />

        <View
          style={[settingsSharedStyles.prefBlock, { borderTopColor: theme.border }]}>
          <SelectDropdown
            label="Reminder timing"
            valueLabel={selectedTimingLabel}
            placeholder="Select timing"
            selectedValue={leadDaysKey}
            disabled={!reminderPrefs.emiRemindersEnabled || isSavingPrefs}
            options={REMINDER_TIMING_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
            onSelect={(value) => {
              const match = REMINDER_TIMING_OPTIONS.find((opt) => opt.value === value);
              if (match) {
                onUpdatePrefs({ emiLeadDays: match.days });
              }
            }}
          />
        </View>

        <View
          style={[settingsSharedStyles.prefBlock, { borderTopColor: theme.border }]}>
          <SelectDropdown
            label="Preferred time"
            valueLabel={formatReminderTime(
              reminderPrefs.reminderHour,
              reminderPrefs.reminderMinute ?? 0,
            )}
            placeholder="Select time"
            selectedValue={`${reminderPrefs.reminderHour}:${reminderPrefs.reminderMinute ?? 0}`}
            disabled={!reminderPrefs.emiRemindersEnabled || isSavingPrefs}
            options={PREFERRED_TIME_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
            onSelect={(value) => {
              const match = PREFERRED_TIME_OPTIONS.find((opt) => opt.value === value);
              if (match) {
                onUpdatePrefs({
                  reminderHour: match.hour,
                  reminderMinute: match.minute,
                });
              }
            }}
          />
        </View>

        <SettingRow
          title="Shortfall alerts"
          subtitle="Warn when tracked funds may not cover upcoming EMIs"
          separated
          trailing={
            <Switch
              value={reminderPrefs.shortfallAlertsEnabled}
              onValueChange={(value) =>
                onUpdatePrefs({ shortfallAlertsEnabled: value })
              }
              disabled={isSavingPrefs}
              trackColor={{ false: theme.switchTrackOff, true: theme.primary }}
              thumbColor={theme.switchThumb}
              accessibilityLabel="Shortfall alerts"
            />
          }
        />

        <SettingRow
          title="Test local notification"
          subtitle="Verify device permission and 2-second alert"
          separated
          disabled={isTestingNotification}
          value={
            isTestingNotification
              ? 'Sending…'
              : notificationStatus
                ? PERMISSION_STATUS_LABELS[notificationStatus]
                : undefined
          }
          onPress={onTestNotification}
        />
        {prefsError && (
          <ThemedText
            type="small"
            themeColor="destructive"
            style={settingsSharedStyles.feedbackText}
            accessibilityRole="alert">
            {prefsError}
          </ThemedText>
        )}
        {notificationFeedback && (
          <ThemedText
            type="small"
            themeColor={
              notificationStatus === 'granted'
                ? 'positive'
                : notificationStatus === 'denied'
                  ? 'warning'
                  : 'textSecondary'
            }
            style={settingsSharedStyles.feedbackText}
            accessibilityRole="alert">
            {notificationFeedback}
          </ThemedText>
        )}
      </Card>
    </View>
  );
}

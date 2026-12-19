import { Switch, View } from 'react-native';

import {
  SettingRow,
  settingsSharedStyles,
} from '@/components/settings/setting-row';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { SectionHeader } from '@/components/ui/section-header';
import { SelectableChip } from '@/components/ui/selectable-chip';
import {
  ALLOWED_EMI_LEAD_DAYS,
  ALLOWED_REMINDER_HOURS,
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

const LEAD_DAY_LABELS: Record<number, string> = {
  3: '3 days before',
  1: '1 day before',
  0: 'Due day',
};

function formatReminderHour(hour: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:00 ${period}`;
}

type SettingsNotificationsSectionProps = {
  reminderPrefs: ReminderPreferences;
  isSavingPrefs: boolean;
  prefsError: string | null;
  notificationStatus: NotificationPermissionState | null;
  notificationFeedback: string | null;
  isTestingNotification: boolean;
  onUpdatePrefs: (patch: Partial<ReminderPreferences>) => void;
  onToggleLeadDay: (day: number) => void;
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
  onToggleLeadDay,
  onTestNotification,
}: SettingsNotificationsSectionProps) {
  const theme = useTheme();

  return (
    <View style={settingsSharedStyles.section}>
      <SectionHeader title="Notifications" />
      <Card style={settingsSharedStyles.group}>
        <SettingRow
          title="Payment reminders"
          subtitle="Remind before EMIs are due"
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
          <ThemedText type="smallBold">Reminder timing</ThemedText>
          <View style={settingsSharedStyles.chipRow}>
            {ALLOWED_EMI_LEAD_DAYS.map((day) => (
              <SelectableChip
                key={day}
                label={LEAD_DAY_LABELS[day] ?? `${day}d before`}
                selected={reminderPrefs.emiLeadDays.includes(day)}
                disabled={!reminderPrefs.emiRemindersEnabled || isSavingPrefs}
                accessibilityRole="checkbox"
                onPress={() => onToggleLeadDay(day)}
              />
            ))}
          </View>
        </View>

        <View
          style={[settingsSharedStyles.prefBlock, { borderTopColor: theme.border }]}>
          <ThemedText type="smallBold">Preferred time</ThemedText>
          <View style={settingsSharedStyles.chipRow}>
            {ALLOWED_REMINDER_HOURS.map((hour) => (
              <SelectableChip
                key={hour}
                label={formatReminderHour(hour)}
                selected={reminderPrefs.reminderHour === hour}
                disabled={!reminderPrefs.emiRemindersEnabled || isSavingPrefs}
                accessibilityRole="radio"
                onPress={() => onUpdatePrefs({ reminderHour: hour })}
              />
            ))}
          </View>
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
        <ThemedText
          type="small"
          themeColor="textSecondary"
          style={settingsSharedStyles.caveatText}>
          Local reminders depend on device permission and OS scheduling, and cannot
          observe bank activity or unrecorded deductions.
        </ThemedText>
      </Card>
    </View>
  );
}

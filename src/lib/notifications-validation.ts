import {
  AndroidImportance,
  PermissionStatus,
  SchedulableTriggerInputTypes,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import {
  NOTIFICATION_CHANNEL_ID,
  checkNotificationCapability,
  validateAndTriggerTestNotification,
  type NotificationAdapter,
  type NotificationSupportStatus,
  type NotificationValidationResult,
} from './notifications-validation-core';

export {
  NOTIFICATION_CHANNEL_ID,
  type NotificationSupportStatus,
  type NotificationValidationResult,
};

let handlerConfigured = false;

function mapPermissionStatus(
  status: PermissionStatus,
): Exclude<NotificationSupportStatus, 'unsupported'> {
  if (status === PermissionStatus.GRANTED) return 'granted';
  if (status === PermissionStatus.DENIED) return 'denied';
  return 'undetermined';
}

function configureForegroundHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      // Android requires shouldPlaySound: true for foreground drop-down banners.
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  handlerConfigured = true;
}

async function ensureAndroidReminderChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
    name: 'Payment reminders',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#087F5B',
  });
}

function createNativeAdapter(): NotificationAdapter {
  return {
    platform: Platform.OS,
    configureForegroundHandler,
    ensureAndroidChannel: ensureAndroidReminderChannel,
    async getPermissionStatus() {
      const response = await getPermissionsAsync();
      return mapPermissionStatus(response.status);
    },
    async requestPermissionStatus() {
      const response = await requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowSound: true,
          allowBadge: false,
        },
      });
      return mapPermissionStatus(response.status);
    },
    scheduleTestNotification() {
      return scheduleNotificationAsync({
        content: {
          title: 'ARTHIKA test reminder',
          body: 'Local notifications are working on this device.',
        },
        trigger: {
          type: SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 2,
          repeats: false,
          ...(Platform.OS === 'android' ? { channelId: NOTIFICATION_CHANNEL_ID } : {}),
        },
      });
    },
  };
}

/**
 * Checks platform support and current permission status for local notifications
 * without prompting the user.
 */
export function checkLocalNotificationSupport(): Promise<NotificationValidationResult> {
  return checkNotificationCapability(createNativeAdapter());
}

/**
 * Requests local notification permissions if needed and schedules a 2-second
 * test notification on supported native platforms.
 */
export function sendTestLocalNotification(): Promise<NotificationValidationResult> {
  return validateAndTriggerTestNotification(createNativeAdapter());
}

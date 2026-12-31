import {
  AndroidImportance,
  PermissionStatus,
  SchedulableTriggerInputTypes,
  cancelAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';

import {
  NOTIFICATION_CHANNEL_ID,
  buildNotificationIdentifier,
  createNotificationService,
  type NotificationPermissionDetails,
  type NotificationPermissionState,
  type NotificationPlatformAdapter,
  type ScheduleAtInput,
  type ScheduleInSecondsInput,
  type ScheduleResult,
  type ScheduledNotificationSummary,
  type TestNotificationResult,
} from './notifications-core';

export {
  NOTIFICATION_CHANNEL_ID,
  buildNotificationIdentifier,
  type NotificationPermissionDetails,
  type NotificationPermissionState,
  type ScheduleAtInput,
  type ScheduleInSecondsInput,
  type ScheduleResult,
  type ScheduledNotificationSummary,
  type TestNotificationResult,
};

let handlerConfigured = false;
let androidChannelReady = false;
let androidChannelInitPromise: Promise<void> | null = null;

function mapPermissionStatus(
  status: PermissionStatus,
): Exclude<NotificationPermissionState, 'unsupported'> {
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
  if (Platform.OS !== 'android' || androidChannelReady) return;
  if (!androidChannelInitPromise) {
    androidChannelInitPromise = (async () => {
      try {
        await setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
          name: 'Payment reminders',
          importance: AndroidImportance.HIGH,
        });
        androidChannelReady = true;
      } catch (cause: unknown) {
        // Some Expo Go Android builds throw inside ExpoNotificationChannelManager;
        // expo-notifications automatically uses its fallback channel when omitted.
        const message = cause instanceof Error ? cause.message : String(cause);
        if (!message.includes('ExpoNotificationChannelManager')) {
          console.warn('Unable to configure Android notification channel:', cause);
        }
      }
    })();
  }
  return androidChannelInitPromise;
}

function createExpoNotificationAdapter(): NotificationPlatformAdapter {
  return {
    platform: Platform.OS,
    configureForegroundHandler,
    ensureAndroidChannel: ensureAndroidReminderChannel,
    async getPermissionStatus() {
      const response = await getPermissionsAsync();
      return mapPermissionStatus(response.status);
    },
    async getPermissionDetails() {
      const response = await getPermissionsAsync();
      return {
        status: mapPermissionStatus(response.status),
        canAskAgain: response.canAskAgain ?? response.status === PermissionStatus.UNDETERMINED,
      };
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
    scheduleDateNotification({ identifier, content, triggerAt }) {
      return scheduleNotificationAsync({
        identifier,
        content: {
          title: content.title,
          body: content.body,
          ...(content.data !== undefined ? { data: content.data } : {}),
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: triggerAt,
          ...(Platform.OS === 'android' && androidChannelReady
            ? { channelId: NOTIFICATION_CHANNEL_ID }
            : {}),
        },
      });
    },
    scheduleIntervalNotification({ identifier, content, seconds }) {
      return scheduleNotificationAsync({
        identifier,
        content: {
          title: content.title,
          body: content.body,
          ...(content.data !== undefined ? { data: content.data } : {}),
        },
        trigger: {
          type: SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds,
          repeats: false,
          ...(Platform.OS === 'android' && androidChannelReady
            ? { channelId: NOTIFICATION_CHANNEL_ID }
            : {}),
        },
      });
    },
    cancelScheduledNotification(identifier) {
      return cancelScheduledNotificationAsync(identifier);
    },
    cancelAllScheduledNotifications() {
      return cancelAllScheduledNotificationsAsync();
    },
    async getAllScheduledNotifications() {
      const requests = await getAllScheduledNotificationsAsync();
      return requests.map((request) => ({
        identifier: request.identifier,
        title: request.content.title ?? null,
        body: request.content.body ?? null,
        data:
          request.content.data && typeof request.content.data === 'object'
            ? (request.content.data as Record<string, unknown>)
            : undefined,
      }));
    },
  };
}

/**
 * Central local-notification service instance for the app.
 * Screens and domain/sync workflows should call this rather than `expo-notifications` directly.
 */
export const notificationService = createNotificationService(createExpoNotificationAdapter());

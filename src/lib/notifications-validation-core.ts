/**
 * Pure platform-capability and permission validation flow for local
 * notifications. Kept free of React Native / Expo runtime imports so it can be
 * verified deterministically under Node tests.
 */

export const NOTIFICATION_CHANNEL_ID = 'reminders';

export type NotificationPlatform = 'android' | 'ios' | 'web' | string;

export type NotificationSupportStatus =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unsupported';

export type NotificationValidationResult = {
  supported: boolean;
  permissionStatus: NotificationSupportStatus;
  scheduledId?: string;
  message: string;
};

export type NotificationAdapter = {
  platform: NotificationPlatform;
  configureForegroundHandler: () => void;
  ensureAndroidChannel: () => Promise<void>;
  getPermissionStatus: () => Promise<Exclude<NotificationSupportStatus, 'unsupported'>>;
  requestPermissionStatus: () => Promise<Exclude<NotificationSupportStatus, 'unsupported'>>;
  scheduleTestNotification: () => Promise<string>;
};

const WEB_UNSUPPORTED_MESSAGE =
  'Local notifications are not supported on web. Test on Android or iOS.';

/**
 * Checks whether local notifications are supported on the current platform
 * and returns the current permission state without prompting the user.
 */
export async function checkNotificationCapability(
  adapter: Pick<
    NotificationAdapter,
    'platform' | 'ensureAndroidChannel' | 'getPermissionStatus'
  >,
): Promise<NotificationValidationResult> {
  if (adapter.platform === 'web') {
    return {
      supported: false,
      permissionStatus: 'unsupported',
      message: WEB_UNSUPPORTED_MESSAGE,
    };
  }

  if (adapter.platform === 'android') {
    await adapter.ensureAndroidChannel();
  }

  const permissionStatus = await adapter.getPermissionStatus();
  const message =
    permissionStatus === 'granted'
      ? 'Local notifications are permitted on this device.'
      : permissionStatus === 'denied'
        ? 'Notification permission is denied. Enable it in device settings.'
        : 'Notification permission has not been requested yet.';

  return {
    supported: true,
    permissionStatus,
    message,
  };
}

/**
 * Configures the foreground handler and Android channel, requests notification
 * permission if needed, and schedules a 2-second test notification.
 */
export async function validateAndTriggerTestNotification(
  adapter: NotificationAdapter,
): Promise<NotificationValidationResult> {
  if (adapter.platform === 'web') {
    return {
      supported: false,
      permissionStatus: 'unsupported',
      message: WEB_UNSUPPORTED_MESSAGE,
    };
  }

  adapter.configureForegroundHandler();

  // Android 13+ requires at least one notification channel before requesting permission.
  if (adapter.platform === 'android') {
    await adapter.ensureAndroidChannel();
  }

  let permissionStatus = await adapter.getPermissionStatus();
  if (permissionStatus !== 'granted') {
    permissionStatus = await adapter.requestPermissionStatus();
  }

  if (permissionStatus !== 'granted') {
    return {
      supported: true,
      permissionStatus,
      message:
        'Notification permission was not granted. Enable notifications in device settings to test reminders.',
    };
  }

  const scheduledId = await adapter.scheduleTestNotification();
  return {
    supported: true,
    permissionStatus: 'granted',
    scheduledId,
    message: 'Test notification scheduled for 2 seconds from now.',
  };
}

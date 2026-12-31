/**
 * Central local-notification service core.
 *
 * Pure coordination layer with an injected platform adapter so scheduling,
 * deduplication, permission checks, and prefix-based cancellation are
 * deterministic and unit-testable under Node without native Expo dependencies.
 */

export const NOTIFICATION_CHANNEL_ID = 'reminders';

export type NotificationPermissionState =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unsupported';

export type NotificationPermissionDetails = {
  status: NotificationPermissionState;
  canAskAgain: boolean;
};

export type NotificationContentPayload = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

export type ScheduledNotificationSummary = {
  identifier: string;
  title: string | null;
  body: string | null;
  data?: Record<string, unknown>;
};

export type ScheduleAtInput = {
  identifier: string;
  content: NotificationContentPayload;
  triggerAt: Date;
  now?: Date;
};

export type ScheduleInSecondsInput = {
  identifier: string;
  content: NotificationContentPayload;
  seconds: number;
};

export type ScheduleResult = {
  scheduled: boolean;
  identifier?: string;
  permissionStatus: NotificationPermissionState;
  reason?: 'unsupported' | 'permission-denied' | 'past-trigger';
};

export type TestNotificationResult = {
  supported: boolean;
  permissionStatus: NotificationPermissionState;
  scheduledId?: string;
  message: string;
};

export type NotificationPlatformAdapter = {
  platform: string;
  configureForegroundHandler: () => void;
  ensureAndroidChannel: () => Promise<void>;
  getPermissionStatus: () => Promise<Exclude<NotificationPermissionState, 'unsupported'>>;
  getPermissionDetails?: () => Promise<{
    status: Exclude<NotificationPermissionState, 'unsupported'>;
    canAskAgain: boolean;
  }>;
  requestPermissionStatus: () => Promise<Exclude<NotificationPermissionState, 'unsupported'>>;
  scheduleDateNotification: (input: {
    identifier: string;
    content: NotificationContentPayload;
    triggerAt: Date;
  }) => Promise<string>;
  scheduleIntervalNotification: (input: {
    identifier: string;
    content: NotificationContentPayload;
    seconds: number;
  }) => Promise<string>;
  cancelScheduledNotification: (identifier: string) => Promise<void>;
  cancelAllScheduledNotifications: () => Promise<void>;
  getAllScheduledNotifications: () => Promise<ScheduledNotificationSummary[]>;
};

const WEB_UNSUPPORTED_MESSAGE =
  'Local notifications are not supported on web. Test on Android or iOS.';

function assertNonEmptyText(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} is required.`);
  }
  return value.trim();
}

function normalizeContent(content: NotificationContentPayload): NotificationContentPayload {
  if (!content || typeof content !== 'object') {
    throw new Error('Notification content is required.');
  }
  return {
    title: assertNonEmptyText(content.title, 'Notification title'),
    body: assertNonEmptyText(content.body, 'Notification body'),
    ...(content.data !== undefined ? { data: content.data } : {}),
  };
}

/**
 * Builds a deterministic notification identifier from non-empty segments so
 * repeated scheduling replaces or deduplicates the same logical reminder.
 */
export function buildNotificationIdentifier(...parts: string[]): string {
  if (parts.length === 0) {
    throw new Error('At least one identifier segment is required.');
  }
  return parts.map((part, index) => assertNonEmptyText(part, `Identifier segment ${index + 1}`)).join(':');
}

export function createNotificationService(adapter: NotificationPlatformAdapter) {
  function isSupported(): boolean {
    return adapter.platform !== 'web';
  }

  async function ensureReady(): Promise<NotificationPermissionState> {
    if (!isSupported()) {
      return 'unsupported';
    }
    adapter.configureForegroundHandler();
    // Android 13+ requires a notification channel before permission queries/prompts.
    if (adapter.platform === 'android') {
      await adapter.ensureAndroidChannel();
    }
    return adapter.getPermissionStatus();
  }

  async function getPermissionStatus(): Promise<NotificationPermissionState> {
    return ensureReady();
  }

  async function getPermissionDetails(): Promise<NotificationPermissionDetails> {
    if (!isSupported()) {
      return { status: 'unsupported', canAskAgain: false };
    }
    adapter.configureForegroundHandler();
    if (adapter.platform === 'android') {
      await adapter.ensureAndroidChannel();
    }
    if (adapter.getPermissionDetails) {
      return adapter.getPermissionDetails();
    }
    const status = await adapter.getPermissionStatus();
    return { status, canAskAgain: status === 'undetermined' };
  }

  async function requestPermissions(): Promise<NotificationPermissionState> {
    const current = await getPermissionDetails();
    if (current.status === 'unsupported' || current.status === 'granted') {
      return current.status;
    }
    if (!current.canAskAgain && current.status === 'denied') {
      return current.status;
    }
    return adapter.requestPermissionStatus();
  }

  async function scheduleAt(input: ScheduleAtInput): Promise<ScheduleResult> {
    const identifier = assertNonEmptyText(input.identifier, 'Notification identifier');
    const content = normalizeContent(input.content);
    if (!(input.triggerAt instanceof Date) || Number.isNaN(input.triggerAt.getTime())) {
      throw new Error('triggerAt must be a valid Date.');
    }
    const now = input.now ?? new Date();
    if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
      throw new Error('now must be a valid Date.');
    }

    const permissionStatus = await ensureReady();
    if (permissionStatus === 'unsupported') {
      return { scheduled: false, permissionStatus, reason: 'unsupported' };
    }
    if (input.triggerAt.getTime() <= now.getTime()) {
      return { scheduled: false, permissionStatus, reason: 'past-trigger' };
    }
    if (permissionStatus !== 'granted') {
      return { scheduled: false, permissionStatus, reason: 'permission-denied' };
    }

    const scheduledId = await adapter.scheduleDateNotification({
      identifier,
      content,
      triggerAt: input.triggerAt,
    });
    return { scheduled: true, identifier: scheduledId, permissionStatus: 'granted' };
  }

  async function scheduleInSeconds(input: ScheduleInSecondsInput): Promise<ScheduleResult> {
    const identifier = assertNonEmptyText(input.identifier, 'Notification identifier');
    const content = normalizeContent(input.content);
    if (typeof input.seconds !== 'number' || !Number.isFinite(input.seconds) || input.seconds <= 0) {
      throw new Error('seconds must be a positive finite number.');
    }

    const permissionStatus = await ensureReady();
    if (permissionStatus === 'unsupported') {
      return { scheduled: false, permissionStatus, reason: 'unsupported' };
    }
    if (permissionStatus !== 'granted') {
      return { scheduled: false, permissionStatus, reason: 'permission-denied' };
    }

    const scheduledId = await adapter.scheduleIntervalNotification({
      identifier,
      content,
      seconds: input.seconds,
    });
    return { scheduled: true, identifier: scheduledId, permissionStatus: 'granted' };
  }

  async function sendTestNotification(): Promise<TestNotificationResult> {
    if (!isSupported()) {
      return {
        supported: false,
        permissionStatus: 'unsupported',
        message: WEB_UNSUPPORTED_MESSAGE,
      };
    }

    const permissionStatus = await requestPermissions();
    if (permissionStatus !== 'granted') {
      return {
        supported: true,
        permissionStatus,
        message:
          'Notification permission was not granted. Enable notifications in device settings to test reminders.',
      };
    }

    const result = await scheduleInSeconds({
      identifier: buildNotificationIdentifier('arthika', 'test', 'reminder'),
      content: {
        title: 'ARTHIKA test reminder',
        body: 'Local notifications are working on this device.',
      },
      seconds: 2,
    });

    return {
      supported: true,
      permissionStatus: result.permissionStatus,
      scheduledId: result.identifier,
      message: 'Test notification scheduled for 2 seconds from now.',
    };
  }

  async function cancelById(identifier: string): Promise<void> {
    const normalizedId = assertNonEmptyText(identifier, 'Notification identifier');
    if (!isSupported()) return;
    await adapter.cancelScheduledNotification(normalizedId);
  }

  async function cancelByPrefix(prefix: string): Promise<number> {
    const normalizedPrefix = assertNonEmptyText(prefix, 'Notification identifier prefix');
    if (!isSupported()) return 0;

    const scheduled = await adapter.getAllScheduledNotifications();
    const matching = scheduled.filter((item) => item.identifier.startsWith(normalizedPrefix));
    await Promise.all(matching.map((item) => adapter.cancelScheduledNotification(item.identifier)));
    return matching.length;
  }

  async function cancelAll(): Promise<void> {
    if (!isSupported()) return;
    await adapter.cancelAllScheduledNotifications();
  }

  async function listScheduled(prefix?: string): Promise<ScheduledNotificationSummary[]> {
    if (!isSupported()) return [];
    const normalizedPrefix = prefix === undefined ? undefined : assertNonEmptyText(prefix, 'Prefix');
    const scheduled = await adapter.getAllScheduledNotifications();
    const filtered = normalizedPrefix
      ? scheduled.filter((item) => item.identifier.startsWith(normalizedPrefix))
      : scheduled;
    return [...filtered].sort((a, b) =>
      a.identifier < b.identifier ? -1 : a.identifier > b.identifier ? 1 : 0,
    );
  }

  return {
    isSupported,
    ensureReady,
    getPermissionStatus,
    getPermissionDetails,
    requestPermissions,
    scheduleAt,
    scheduleInSeconds,
    sendTestNotification,
    cancelById,
    cancelByPrefix,
    cancelAll,
    listScheduled,
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;

export type ReconcilableNotification = {
  identifier: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  triggerAt: Date;
};

export type ReconcileNotificationsResult = {
  supported: boolean;
  permissionStatus: NotificationPermissionState;
  plannedCount: number;
  scheduledCount: number;
  cancelledCount: number;
};

/**
 * Shared prefix-scoped reconciliation: prunes stale scheduled notifications
 * matching `prefix` even if permission was later revoked, and schedules
 * current ones deterministically when permission is granted.
 */
export async function reconcileNotificationsForPrefix(params: {
  prefix: string;
  planned: readonly ReconcilableNotification[];
  service: NotificationService;
  now?: Date;
}): Promise<ReconcileNotificationsResult> {
  const { prefix, planned, service, now } = params;

  if (!service.isSupported()) {
    return {
      supported: false,
      permissionStatus: 'unsupported',
      plannedCount: 0,
      scheduledCount: 0,
      cancelledCount: 0,
    };
  }

  const existing = await service.listScheduled(prefix);
  const plannedIds = new Set(planned.map((item) => item.identifier));

  let cancelledCount = 0;
  for (const item of existing) {
    if (!plannedIds.has(item.identifier)) {
      await service.cancelById(item.identifier);
      cancelledCount += 1;
    }
  }

  const permissionStatus = await service.getPermissionStatus();
  if (permissionStatus !== 'granted') {
    return {
      supported: true,
      permissionStatus,
      plannedCount: planned.length,
      scheduledCount: 0,
      cancelledCount,
    };
  }

  let scheduledCount = 0;
  for (const item of planned) {
    const result = await service.scheduleAt({
      identifier: item.identifier,
      content: {
        title: item.title,
        body: item.body,
        data: item.data,
      },
      triggerAt: item.triggerAt,
      now,
    });
    if (result.scheduled) {
      scheduledCount += 1;
    }
  }

  return {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: planned.length,
    scheduledCount,
    cancelledCount,
  };
}

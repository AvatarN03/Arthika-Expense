import { notificationService } from './notifications';
import type { NotificationService } from './notifications-core';
import {
  syncShortfallAlertsFromDataWithService,
  syncShortfallRemindersWithService,
  type SyncShortfallAlertsFromDataInput as CoreFromDataInput,
  type SyncShortfallRemindersInput as CoreSyncInput,
  type SyncShortfallRemindersResult,
} from './shortfall-reminders-core';

export type { SyncShortfallRemindersResult };

export type SyncShortfallRemindersInput = Omit<CoreSyncInput, 'service'> & {
  service?: NotificationService;
};

export type SyncShortfallAlertsFromDataInput = Omit<CoreFromDataInput, 'service'> & {
  service?: NotificationService;
};

/**
 * Reconciles `shortfall:` local notifications for precomputed shortfalls.
 */
export function syncShortfallReminders(
  input: SyncShortfallRemindersInput,
): Promise<SyncShortfallRemindersResult> {
  return syncShortfallRemindersWithService({
    ...input,
    service: input.service ?? notificationService,
  });
}

/**
 * Computes current 30-day per-source shortfalls and reconciles `shortfall:`
 * local notifications through the central `notificationService`.
 */
export function syncShortfallAlertsFromData(
  input: SyncShortfallAlertsFromDataInput,
): Promise<SyncShortfallRemindersResult> {
  return syncShortfallAlertsFromDataWithService({
    ...input,
    service: input.service ?? notificationService,
  });
}

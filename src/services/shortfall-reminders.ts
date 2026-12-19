import { notificationService } from './notifications';
import type { NotificationService } from './notifications-core';
import {
  syncShortfallAlertsFromDataWithService,
  type SyncShortfallAlertsFromDataInput as CoreFromDataInput,
  type SyncShortfallRemindersResult,
} from './shortfall-reminders-core';

export type { SyncShortfallRemindersResult };

export type SyncShortfallAlertsFromDataInput = Omit<CoreFromDataInput, 'service'> & {
  service?: NotificationService;
};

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

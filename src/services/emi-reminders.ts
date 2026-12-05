import type { PlanEmiRemindersInput } from '../domain/emi-reminders';
import {
  cancelEmiOccurrenceRemindersWithService,
  cancelEmiScheduleRemindersWithService,
  rescheduleEmiScheduleWithService,
  syncEmiRemindersWithService,
  type RescheduleEmiScheduleInput as CoreRescheduleInput,
  type SyncEmiRemindersResult,
} from './emi-reminders-core';
import { notificationService } from './notifications';
import type { NotificationService } from './notifications-core';

export type { SyncEmiRemindersResult };

export type SyncEmiRemindersInput = PlanEmiRemindersInput & {
  enabled?: boolean;
  service?: NotificationService;
};

export type RescheduleEmiScheduleInput = Omit<CoreRescheduleInput, 'service'> & {
  service?: NotificationService;
};

/**
 * Synchronizes all scheduled OS EMI reminders with the current active schedules
 * and recorded payments using the central `notificationService`.
 */
export function syncEmiReminders(
  input: SyncEmiRemindersInput,
): Promise<SyncEmiRemindersResult> {
  return syncEmiRemindersWithService({
    ...input,
    service: input.service ?? notificationService,
  });
}

/**
 * Cancels all scheduled reminders for a single EMI schedule.
 */
export function cancelEmiScheduleReminders(
  scheduleId: string,
  service: NotificationService = notificationService,
): Promise<number> {
  return cancelEmiScheduleRemindersWithService(scheduleId, service);
}

/**
 * Cancels all scheduled reminders for a single EMI occurrence.
 */
export function cancelEmiOccurrenceReminders(
  scheduleId: string,
  occurrenceNumber: number,
  service: NotificationService = notificationService,
): Promise<number> {
  return cancelEmiOccurrenceRemindersWithService(scheduleId, occurrenceNumber, service);
}

/**
 * Reschedules or cancels reminders for one edited, created, or resumed EMI schedule.
 */
export function rescheduleEmiSchedule(
  input: RescheduleEmiScheduleInput,
): Promise<SyncEmiRemindersResult> {
  return rescheduleEmiScheduleWithService({
    ...input,
    service: input.service ?? notificationService,
  });
}

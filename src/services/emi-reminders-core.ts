import {
  EMI_REMINDER_PREFIX,
  emiOccurrencePrefix,
  emiSchedulePrefix,
  planEmiReminders,
  type PlanEmiRemindersInput,
  type ReminderSchedule,
} from '../domain/emi-reminders';
import {
  reconcileNotificationsForPrefix,
  type NotificationService,
  type ReconcileNotificationsResult,
} from './notifications-core';

export type SyncEmiRemindersInput = PlanEmiRemindersInput & {
  enabled?: boolean;
  service: NotificationService;
};

export type RescheduleEmiScheduleInput = Omit<
  PlanEmiRemindersInput,
  'schedules' | 'sourceNameById'
> & {
  enabled?: boolean;
  schedule: ReminderSchedule;
  sourceName?: string;
  service: NotificationService;
};

export type SyncEmiRemindersResult = ReconcileNotificationsResult;

/**
 * Pure coordination for synchronizing all planned EMI reminders against an
 * injected NotificationService (kept free of Expo/RN imports for Node tests).
 */
export function syncEmiRemindersWithService(
  input: SyncEmiRemindersInput,
): Promise<SyncEmiRemindersResult> {
  const enabled = input.enabled ?? true;
  const planned = enabled && input.service.isSupported() ? planEmiReminders(input) : [];
  return reconcileNotificationsForPrefix({
    prefix: EMI_REMINDER_PREFIX,
    planned,
    service: input.service,
    now: input.now,
  });
}

/**
 * Cancels all scheduled reminders belonging to a single EMI schedule (e.g., on
 * pause, completion, or deletion).
 */
export function cancelEmiScheduleRemindersWithService(
  scheduleId: string,
  service: NotificationService,
): Promise<number> {
  return service.cancelByPrefix(emiSchedulePrefix(scheduleId));
}

/**
 * Cancels all scheduled reminders belonging to a single EMI occurrence (e.g.,
 * immediately after an instalment is marked paid).
 */
export function cancelEmiOccurrenceRemindersWithService(
  scheduleId: string,
  occurrenceNumber: number,
  service: NotificationService,
): Promise<number> {
  return service.cancelByPrefix(emiOccurrencePrefix(scheduleId, occurrenceNumber));
}

/**
 * Reconciles reminders for a single EMI schedule after creation, editing, or
 * status change (active schedules reschedule; paused/completed cancel all).
 */
export function rescheduleEmiScheduleWithService(
  input: RescheduleEmiScheduleInput,
): Promise<SyncEmiRemindersResult> {
  const { schedule, sourceName, service, enabled = true, ...rest } = input;
  const prefix = emiSchedulePrefix(schedule.id);
  const planned =
    enabled && service.isSupported()
      ? planEmiReminders({
          ...rest,
          schedules: [schedule],
          sourceNameById: sourceName ? { [schedule.id]: sourceName } : undefined,
        })
      : [];

  return reconcileNotificationsForPrefix({
    prefix,
    planned,
    service,
    now: input.now,
  });
}

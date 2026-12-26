import type { PersonalReminder } from '@/database/repositories/reminders';
import { formatMinor } from '@/lib/money';
import { notificationService } from '@/services/notifications';
import {
  reconcileNotificationsForPrefix,
  type ReconcilableNotification,
} from '@/services/notifications-core';

export const PERSONAL_REMINDER_PREFIX = 'personal:';

function parseLocalDueTrigger(dueDate: string, reminderHour: number): Date {
  const [yearStr, monthStr, dayStr] = dueDate.split('-');
  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10) - 1;
  const day = Number.parseInt(dayStr, 10);
  const hour = Math.max(0, Math.min(23, Math.trunc(reminderHour)));
  return new Date(year, month, day, hour, 0, 0, 0);
}

/**
 * Reconciles local notifications for open personal Collect / Pay reminders
 * without touching `emi:` or `shortfall:` notification identifiers.
 */
export async function syncPersonalReminders(input: {
  reminders: readonly PersonalReminder[];
  reminderHour: number;
  redactAmounts: boolean;
  now?: Date;
}): Promise<void> {
  if (!notificationService.isSupported()) return;
  const now = input.now ?? new Date();
  const planned: ReconcilableNotification[] = [];

  for (const item of input.reminders) {
    if (item.status !== 'open' || !item.notifyEnabled) continue;
    const triggerAt = parseLocalDueTrigger(item.dueDate, input.reminderHour);
    if (triggerAt.getTime() <= now.getTime()) continue;

    const actionWord = item.direction === 'collect' ? 'Collect' : 'Pay';
    const amountPart =
      !input.redactAmounts && item.amountMinor !== null
        ? ` (${formatMinor(item.amountMinor, item.currencyCode)})`
        : '';

    planned.push({
      identifier: `${PERSONAL_REMINDER_PREFIX}${item.id}`,
      title: `${actionWord}: ${item.title}`,
      body: input.redactAmounts
        ? 'Reminder due today in ARTHIKA.'
        : `Reminder due today${amountPart}.`,
      triggerAt,
      data: { type: 'personal-reminder', reminderId: item.id },
    });
  }

  await reconcileNotificationsForPrefix({
    prefix: PERSONAL_REMINDER_PREFIX,
    planned,
    service: notificationService,
    now,
  });
}

export async function cancelPersonalReminderNotification(id: string): Promise<void> {
  if (!notificationService.isSupported()) return;
  await notificationService.cancelById(`${PERSONAL_REMINDER_PREFIX}${id}`);
}

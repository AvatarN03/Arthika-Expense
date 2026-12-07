require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  DEFAULT_EMI_REMINDER_OFFSETS_DAYS,
  emiOccurrencePrefix,
  emiReminderIdentifier,
  emiSchedulePrefix,
  planEmiReminders,
} = require('../src/domain/emi-reminders.ts');
const { createNotificationService } = require('../src/services/notifications-core.ts');
const {
  cancelEmiOccurrenceRemindersWithService,
  cancelEmiScheduleRemindersWithService,
  rescheduleEmiScheduleWithService,
  syncEmiRemindersWithService: syncEmiReminders,
} = require('../src/services/emi-reminders-core.ts');

function makeSchedule(overrides = {}) {
  return {
    id: 'emi-1',
    name: 'Laptop EMI',
    sourceId: 'src-hdfc',
    amountMinor: 250000,
    currencyCode: 'INR',
    frequency: 'monthly',
    startDate: '2026-12-15',
    totalOccurrences: 3,
    status: 'active',
    ...overrides,
  };
}

function createMemoryNotificationService(overrides = {}) {
  const scheduled = new Map();
  const adapter = {
    platform: 'android',
    configureForegroundHandler() {},
    async ensureAndroidChannel() {},
    async getPermissionStatus() {
      return 'granted';
    },
    async requestPermissionStatus() {
      return 'granted';
    },
    async scheduleDateNotification(input) {
      scheduled.set(input.identifier, {
        identifier: input.identifier,
        title: input.content.title,
        body: input.content.body,
        data: input.content.data,
        triggerAt: input.triggerAt,
      });
      return input.identifier;
    },
    async scheduleIntervalNotification(input) {
      return input.identifier;
    },
    async cancelScheduledNotification(identifier) {
      scheduled.delete(identifier);
    },
    async cancelAllScheduledNotifications() {
      scheduled.clear();
    },
    async getAllScheduledNotifications() {
      return [...scheduled.values()].map((item) => ({
        identifier: item.identifier,
        title: item.title,
        body: item.body,
        data: item.data,
      }));
    },
    ...overrides,
  };
  return { service: createNotificationService(adapter), scheduled };
}

test('emiReminderIdentifier builds deterministic emi:-prefixed keys', () => {
  assert.equal(emiReminderIdentifier('sched-1', 2, 3), 'emi:sched-1:2:d3');
  assert.throws(() => emiReminderIdentifier(' ', 1, 0), /Schedule ID/);
  assert.throws(() => emiReminderIdentifier('s1', 0, 0), /positive integer/);
  assert.throws(() => emiReminderIdentifier('s1', 1, -1), /non-negative integer/);
});

test('planEmiReminders generates 3d, 1d, and due-date reminders for active schedules', () => {
  assert.deepEqual([...DEFAULT_EMI_REMINDER_OFFSETS_DAYS], [3, 1, 0]);

  const now = new Date(2026, 11, 5, 8, 0, 0, 0); // Dec 5, 2026 08:00 local
  const reminders = planEmiReminders({
    schedules: [makeSchedule({ startDate: '2026-12-10', totalOccurrences: 1 })],
    sourceNameById: new Map([['src-hdfc', 'HDFC Savings']]),
    now,
    horizonDays: 30,
  });

  assert.equal(reminders.length, 3);
  assert.deepEqual(
    reminders.map((r) => ({
      id: r.identifier,
      reminderDate: r.reminderDate,
      offsetDays: r.offsetDays,
      title: r.title,
    })),
    [
      {
        id: 'emi:emi-1:1:d3',
        reminderDate: '2026-12-07',
        offsetDays: 3,
        title: 'EMI due in 3 days: Laptop EMI',
      },
      {
        id: 'emi:emi-1:1:d1',
        reminderDate: '2026-12-09',
        offsetDays: 1,
        title: 'EMI due tomorrow: Laptop EMI',
      },
      {
        id: 'emi:emi-1:1:d0',
        reminderDate: '2026-12-10',
        offsetDays: 0,
        title: 'EMI due today: Laptop EMI',
      },
    ],
  );
  assert.equal(reminders[0].body.includes('from HDFC Savings'), true);
  assert.equal(reminders[0].triggerAt.getHours(), 9);
  assert.equal(reminders[0].triggerAt.getMinutes(), 0);
});

test('planEmiReminders excludes paid, skipped, paused, completed, and past triggers', () => {
  const now = new Date(2026, 11, 10, 10, 0, 0, 0); // Dec 10, 2026 10:00 (after 09:00)
  const reminders = planEmiReminders({
    schedules: [
      makeSchedule({ id: 'active-1', startDate: '2026-12-10', totalOccurrences: 2 }), // Dec 10 (all past), Jan 10 (future)
      makeSchedule({ id: 'paused-1', startDate: '2026-12-20', status: 'paused' }),
      makeSchedule({ id: 'done-1', startDate: '2026-12-20', status: 'completed' }),
    ],
    paidOccurrences: [{ scheduleId: 'active-1', occurrenceNumber: 2 }],
    now,
    horizonDays: 60,
  });

  // Occurrence 1 (Dec 10) has all reminders <= Dec 10 09:00 < now (Dec 10 10:00);
  // Occurrence 2 (Jan 10) is paid; paused/completed are ignored.
  assert.equal(reminders.length, 0);
});

test('planEmiReminders omits past lead reminders while keeping future ones for an imminent due date', () => {
  const now = new Date(2026, 11, 9, 10, 0, 0, 0); // Dec 9, 2026 10:00
  const reminders = planEmiReminders({
    schedules: [makeSchedule({ id: 'emi-soon', startDate: '2026-12-10', totalOccurrences: 1 })],
    now,
    horizonDays: 30,
  });

  // Dec 7 (3d before) & Dec 9 09:00 (1d before) are in the past; Dec 10 09:00 (due day) remains.
  assert.deepEqual(
    reminders.map((r) => r.identifier),
    ['emi:emi-soon:1:d0'],
  );
});

test('syncEmiReminders schedules idempotently and prunes stale emi: notifications without touching non-emi ones', async () => {
  const { service, scheduled } = createMemoryNotificationService();
  // Pre-seed a non-EMI notification plus a stale EMI notification
  scheduled.set('shortfall:src-1', { identifier: 'shortfall:src-1', title: 'Shortfall', body: 'Warn' });
  scheduled.set('emi:old:1:d3', { identifier: 'emi:old:1:d3', title: 'Old', body: 'Stale' });

  const now = new Date(2026, 11, 5, 8, 0, 0, 0);
  const first = await syncEmiReminders({
    schedules: [makeSchedule({ id: 'emi-1', startDate: '2026-12-10', totalOccurrences: 1 })],
    now,
    horizonDays: 30,
    service,
  });

  assert.deepEqual(first, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 3,
    scheduledCount: 3,
    cancelledCount: 1,
  });
  assert.equal(scheduled.has('shortfall:src-1'), true);
  assert.equal(scheduled.has('emi:old:1:d3'), false);
  assert.equal(scheduled.size, 4); // 3 emi + 1 shortfall

  // Re-running sync with identical state creates zero duplicates and cancels zero
  const second = await syncEmiReminders({
    schedules: [makeSchedule({ id: 'emi-1', startDate: '2026-12-10', totalOccurrences: 1 })],
    now,
    horizonDays: 30,
    service,
  });
  assert.deepEqual(second, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 3,
    scheduledCount: 3,
    cancelledCount: 0,
  });
  assert.equal(scheduled.size, 4);
});

test('syncEmiReminders handles web and denied permissions safely without scheduling', async () => {
  const webService = createMemoryNotificationService({ platform: 'web' }).service;
  const webResult = await syncEmiReminders({
    schedules: [makeSchedule({ startDate: '2026-12-10', totalOccurrences: 1 })],
    now: new Date(2026, 11, 5, 8, 0, 0, 0),
    service: webService,
  });
  assert.deepEqual(webResult, {
    supported: false,
    permissionStatus: 'unsupported',
    plannedCount: 0,
    scheduledCount: 0,
    cancelledCount: 0,
  });

  const deniedService = createMemoryNotificationService({
    async getPermissionStatus() {
      return 'denied';
    },
  }).service;
  const deniedResult = await syncEmiReminders({
    schedules: [makeSchedule({ startDate: '2026-12-10', totalOccurrences: 1 })],
    now: new Date(2026, 11, 5, 8, 0, 0, 0),
    service: deniedService,
  });
  assert.deepEqual(deniedResult, {
    supported: true,
    permissionStatus: 'denied',
    plannedCount: 3,
    scheduledCount: 0,
    cancelledCount: 0,
  });
});

test('emiSchedulePrefix and emiOccurrencePrefix validate and format prefixes', () => {
  assert.equal(emiSchedulePrefix('sched-9'), 'emi:sched-9:');
  assert.equal(emiOccurrencePrefix('sched-9', 2), 'emi:sched-9:2:');
  assert.throws(() => emiSchedulePrefix(' '), /Schedule ID/);
  assert.throws(() => emiOccurrencePrefix('sched-9', 0), /positive integer/);
});

test('cancelEmiOccurrenceRemindersWithService cancels only the paid occurrence', async () => {
  const { service, scheduled } = createMemoryNotificationService();
  const now = new Date(2026, 11, 5, 8, 0, 0, 0);

  // Two weekly occurrences: Dec 10 (#1) and Dec 17 (#2) -> 6 reminders total
  await syncEmiReminders({
    schedules: [
      makeSchedule({
        id: 'emi-w',
        frequency: 'weekly',
        startDate: '2026-12-10',
        totalOccurrences: 2,
      }),
    ],
    now,
    horizonDays: 30,
    service,
  });
  assert.equal(scheduled.size, 6);

  const cancelled = await cancelEmiOccurrenceRemindersWithService('emi-w', 1, service);
  assert.equal(cancelled, 3);
  assert.deepEqual(
    [...scheduled.keys()].sort(),
    ['emi:emi-w:2:d0', 'emi:emi-w:2:d1', 'emi:emi-w:2:d3'],
  );
});

test('rescheduleEmiScheduleWithService handles edit, pause, resume, complete without touching other schedules', async () => {
  const { service, scheduled } = createMemoryNotificationService();
  const now = new Date(2026, 11, 5, 8, 0, 0, 0);

  const otherSchedule = makeSchedule({
    id: 'emi-other',
    name: 'Bike EMI',
    startDate: '2026-12-12',
    totalOccurrences: 1,
  });
  const targetSchedule = makeSchedule({
    id: 'emi-target',
    name: 'Phone EMI',
    frequency: 'weekly',
    startDate: '2026-12-10',
    totalOccurrences: 2,
    amountMinor: 100000,
  });

  await syncEmiReminders({
    schedules: [otherSchedule, targetSchedule],
    now,
    horizonDays: 30,
    service,
  });
  assert.equal(scheduled.size, 9); // 3 (other) + 6 (target)

  // Edit: update name/amount and reduce totalOccurrences from 2 to 1
  const edited = await rescheduleEmiScheduleWithService({
    schedule: { ...targetSchedule, name: 'Phone EMI Updated', amountMinor: 150000, totalOccurrences: 1 },
    sourceName: 'HDFC Savings',
    now,
    horizonDays: 30,
    service,
  });
  assert.deepEqual(edited, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 3,
    scheduledCount: 3,
    cancelledCount: 3, // occurrence #2 reminders pruned
  });
  assert.equal(scheduled.get('emi:emi-target:1:d0').title, 'EMI due today: Phone EMI Updated');
  assert.equal(scheduled.has('emi:emi-other:1:d0'), true);

  // Pause: cancels all remaining reminders for emi-target while keeping emi-other
  const paused = await rescheduleEmiScheduleWithService({
    schedule: { ...targetSchedule, totalOccurrences: 1, status: 'paused' },
    now,
    horizonDays: 30,
    service,
  });
  assert.deepEqual(paused, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 0,
    scheduledCount: 0,
    cancelledCount: 3,
  });
  assert.equal(scheduled.size, 3);
  assert.equal(scheduled.has('emi:emi-other:1:d0'), true);

  // Resume (active again), with occurrence #1 already paid and totalOccurrences = 2
  const resumed = await rescheduleEmiScheduleWithService({
    schedule: { ...targetSchedule, totalOccurrences: 2, status: 'active' },
    paidOccurrences: [{ scheduleId: 'emi-target', occurrenceNumber: 1 }],
    now,
    horizonDays: 30,
    service,
  });
  assert.deepEqual(resumed, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 3,
    scheduledCount: 3,
    cancelledCount: 0,
  });
  assert.equal(scheduled.has('emi:emi-target:1:d0'), false);
  assert.equal(scheduled.has('emi:emi-target:2:d0'), true);

  // Complete via direct schedule cancel helper
  const completedCancelled = await cancelEmiScheduleRemindersWithService('emi-target', service);
  assert.equal(completedCancelled, 3);
  assert.deepEqual(
    [...scheduled.keys()].sort(),
    ['emi:emi-other:1:d0', 'emi:emi-other:1:d1', 'emi:emi-other:1:d3'],
  );
});

test('syncEmiReminders still prunes stale reminders if permission was later denied', async () => {
  let permission = 'granted';
  const { service, scheduled } = createMemoryNotificationService({
    async getPermissionStatus() {
      return permission;
    },
  });
  const now = new Date(2026, 11, 5, 8, 0, 0, 0);

  await syncEmiReminders({
    schedules: [makeSchedule({ id: 'emi-1', startDate: '2026-12-10', totalOccurrences: 1 })],
    now,
    horizonDays: 30,
    service,
  });
  assert.equal(scheduled.size, 3);

  permission = 'denied';
  const afterPause = await rescheduleEmiScheduleWithService({
    schedule: makeSchedule({ id: 'emi-1', startDate: '2026-12-10', totalOccurrences: 1, status: 'paused' }),
    now,
    horizonDays: 30,
    service,
  });
  assert.deepEqual(afterPause, {
    supported: true,
    permissionStatus: 'denied',
    plannedCount: 0,
    scheduledCount: 0,
    cancelledCount: 3,
  });
  assert.equal(scheduled.size, 0);
});

test('syncEmiReminders respects custom leadDays/reminderHour and cancels all emi: reminders when disabled', async () => {
  const { service, scheduled } = createMemoryNotificationService();
  const now = new Date(2026, 11, 5, 8, 0, 0, 0);

  // Preserve a non-EMI notification to verify disabled toggle only clears emi: reminders.
  scheduled.set('shortfall:src-1', {
    identifier: 'shortfall:src-1',
    title: 'Shortfall',
    body: 'Warn',
  });

  const enabledRes = await syncEmiReminders({
    schedules: [makeSchedule({ id: 'emi-pref', startDate: '2026-12-10', totalOccurrences: 1 })],
    now,
    horizonDays: 30,
    enabled: true,
    leadDays: [1, 0],
    reminderHour: 18,
    service,
  });

  assert.deepEqual(enabledRes, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 2,
    scheduledCount: 2,
    cancelledCount: 0,
  });
  assert.equal(scheduled.get('emi:emi-pref:1:d1').triggerAt.getHours(), 18);
  assert.equal(scheduled.has('emi:emi-pref:1:d3'), false);

  const disabledRes = await syncEmiReminders({
    schedules: [makeSchedule({ id: 'emi-pref', startDate: '2026-12-10', totalOccurrences: 1 })],
    now,
    horizonDays: 30,
    enabled: false,
    leadDays: [1, 0],
    reminderHour: 18,
    service,
  });

  assert.deepEqual(disabledRes, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 0,
    scheduledCount: 0,
    cancelledCount: 2,
  });
  assert.equal(scheduled.size, 1);
  assert.equal(scheduled.has('shortfall:src-1'), true);
});

test('planEmiReminders and syncEmiReminders redact amounts when redactAmounts is true', async () => {
  const { service, scheduled } = createMemoryNotificationService();
  const now = new Date(2026, 11, 5, 8, 0, 0, 0);

  await syncEmiReminders({
    schedules: [
      makeSchedule({
        id: 'emi-redacted',
        name: 'Laptop EMI',
        startDate: '2026-12-08',
        totalOccurrences: 1,
        amountMinor: 1250000,
      }),
    ],
    sourceNameById: new Map([['src-1', 'HDFC Savings']]),
    now,
    horizonDays: 30,
    redactAmounts: true,
    service,
  });

  const dueToday = scheduled.get('emi:emi-redacted:1:d0');
  const dueTomorrow = scheduled.get('emi:emi-redacted:1:d1');
  const dueIn3 = scheduled.get('emi:emi-redacted:1:d3');

  assert.equal(dueToday.title, 'EMI due today: Laptop EMI');
  assert.equal(dueToday.body, 'Due today. Open ARTHIKA to view amount.');
  assert.equal(dueTomorrow.body, 'Due tomorrow (2026-12-08). Open ARTHIKA to view amount.');
  assert.equal(dueIn3.body, 'Due on 2026-12-08. Open ARTHIKA to view amount.');

  for (const item of [dueToday, dueTomorrow, dueIn3]) {
    assert.equal(/12,?500|₹|INR|HDFC/.test(item.body), false);
    assert.equal(JSON.stringify(item.data).includes('1250000'), false);
  }
});

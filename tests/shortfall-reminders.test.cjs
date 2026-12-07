require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  nextShortfallTriggerAt,
  planShortfallReminders,
  shortfallReminderIdentifier,
} = require('../src/domain/shortfall-reminders.ts');
const { createNotificationService } = require('../src/services/notifications-core.ts');
const {
  syncShortfallAlertsFromDataWithService,
  syncShortfallRemindersWithService,
} = require('../src/services/shortfall-reminders-core.ts');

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

test('shortfallReminderIdentifier builds deterministic shortfall:-prefixed keys', () => {
  assert.equal(shortfallReminderIdentifier('src-hdfc', 'INR'), 'shortfall:src-hdfc:INR');
  assert.throws(() => shortfallReminderIdentifier(' ', 'INR'), /Source ID/);
  assert.throws(() => shortfallReminderIdentifier('src-1', 'inr'), /three uppercase letters/);
});

test('nextShortfallTriggerAt picks today if before reminderHour and tomorrow if at or after', () => {
  const morning = new Date(2026, 11, 5, 8, 30, 0, 0);
  const triggerSameDay = nextShortfallTriggerAt(morning, 9);
  assert.equal(triggerSameDay.getFullYear(), 2026);
  assert.equal(triggerSameDay.getMonth(), 11);
  assert.equal(triggerSameDay.getDate(), 5);
  assert.equal(triggerSameDay.getHours(), 9);

  const evening = new Date(2026, 11, 5, 18, 0, 0, 0);
  const triggerNextDay = nextShortfallTriggerAt(evening, 18);
  assert.equal(triggerNextDay.getDate(), 6);
  assert.equal(triggerNextDay.getHours(), 18);
});

test('planShortfallReminders formats source name, tracked balance, shortfall, and horizon', () => {
  const now = new Date(2026, 11, 5, 8, 0, 0, 0);
  const planned = planShortfallReminders({
    shortfalls: [
      {
        sourceId: 'src-hdfc',
        currencyCode: 'INR',
        trackedMinor: 150000,
        committedMinor: 200000,
        shortfallMinor: 50000,
        unpaidOccurrenceCount: 1,
      },
    ],
    sourceNameById: new Map([['src-hdfc', 'HDFC Savings']]),
    now,
    horizonDays: 30,
    reminderHour: 9,
  });

  assert.equal(planned.length, 1);
  assert.equal(planned[0].identifier, 'shortfall:src-hdfc:INR');
  assert.equal(planned[0].title, 'Potential shortfall: HDFC Savings');
  assert.equal(planned[0].body.includes('30-day horizon'), true);
  assert.equal(planned[0].triggerAt.getDate(), 5);
  assert.equal(planned[0].triggerAt.getHours(), 9);
});

test('syncShortfallAlertsFromDataWithService schedules shortfalls and prunes resolved or disabled alerts without touching emi:', async () => {
  const { service, scheduled } = createMemoryNotificationService();
  scheduled.set('emi:sched-1:1:d3', {
    identifier: 'emi:sched-1:1:d3',
    title: 'EMI',
    body: 'Due soon',
  });

  const now = new Date(2026, 11, 5, 8, 0, 0, 0);
  const sources = [
    { id: 'src-hdfc', name: 'HDFC Savings', currencyCode: 'INR', openingBalanceMinor: 150000 },
  ];
  const schedules = [
    {
      id: 'emi-1',
      sourceId: 'src-hdfc',
      amountMinor: 200000,
      currencyCode: 'INR',
      frequency: 'monthly',
      startDate: '2026-12-10',
      totalOccurrences: 1,
      status: 'active',
    },
  ];

  // Disabled by default -> schedules nothing, leaves emi: untouched
  const disabledRes = await syncShortfallAlertsFromDataWithService({
    sources,
    ledgerEntries: [],
    schedules,
    paidOccurrences: [],
    enabled: false,
    now,
    service,
  });
  assert.deepEqual(disabledRes, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 0,
    scheduledCount: 0,
    cancelledCount: 0,
  });
  assert.equal(scheduled.size, 1);

  // Enabled with shortfall -> schedules shortfall:src-hdfc:INR
  const enabledRes = await syncShortfallAlertsFromDataWithService({
    sources,
    ledgerEntries: [],
    schedules,
    paidOccurrences: [],
    enabled: true,
    reminderHour: 9,
    now,
    service,
  });
  assert.deepEqual(enabledRes, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 1,
    scheduledCount: 1,
    cancelledCount: 0,
  });
  assert.equal(scheduled.has('shortfall:src-hdfc:INR'), true);
  assert.equal(scheduled.has('emi:sched-1:1:d3'), true);

  // Shortfall resolved (funds added via credit adjustment) -> prunes shortfall alert
  const resolvedRes = await syncShortfallAlertsFromDataWithService({
    sources,
    ledgerEntries: [{ sourceId: 'src-hdfc', direction: 'credit', amountMinor: 100000 }],
    schedules,
    paidOccurrences: [],
    enabled: true,
    reminderHour: 9,
    now,
    service,
  });
  assert.deepEqual(resolvedRes, {
    supported: true,
    permissionStatus: 'granted',
    plannedCount: 0,
    scheduledCount: 0,
    cancelledCount: 1,
  });
  assert.equal(scheduled.has('shortfall:src-hdfc:INR'), false);
  assert.equal(scheduled.has('emi:sched-1:1:d3'), true);
});

test('syncShortfallRemindersWithService handles web and denied permissions safely', async () => {
  const webRes = await syncShortfallRemindersWithService({
    shortfalls: [],
    enabled: true,
    service: createMemoryNotificationService({ platform: 'web' }).service,
  });
  assert.deepEqual(webRes, {
    supported: false,
    permissionStatus: 'unsupported',
    plannedCount: 0,
    scheduledCount: 0,
    cancelledCount: 0,
  });

  const deniedRes = await syncShortfallRemindersWithService({
    shortfalls: [
      {
        sourceId: 'src-1',
        currencyCode: 'INR',
        trackedMinor: 0,
        committedMinor: 50000,
        shortfallMinor: 50000,
        unpaidOccurrenceCount: 1,
      },
    ],
    enabled: true,
    now: new Date(2026, 11, 5, 8, 0, 0, 0),
    service: createMemoryNotificationService({
      async getPermissionStatus() {
        return 'denied';
      },
    }).service,
  });
  assert.deepEqual(deniedRes, {
    supported: true,
    permissionStatus: 'denied',
    plannedCount: 1,
    scheduledCount: 0,
    cancelledCount: 0,
  });
});

test('planShortfallReminders and syncShortfallAlertsFromDataWithService redact amounts when redactAmounts is true', async () => {
  const { service, scheduled } = createMemoryNotificationService();
  const now = new Date(2026, 11, 5, 8, 0, 0, 0);

  await syncShortfallAlertsFromDataWithService({
    sources: [{ id: 'src-hdfc', name: 'HDFC Savings', openingBalanceMinor: 150000, currencyCode: 'INR' }],
    ledgerEntries: [],
    schedules: [
      {
        id: 'sched-1',
        sourceId: 'src-hdfc',
        amountMinor: 200000,
        currencyCode: 'INR',
        frequency: 'monthly',
        startDate: '2026-12-10',
        totalOccurrences: 1,
        status: 'active',
      },
    ],
    paidOccurrences: [],
    enabled: true,
    reminderHour: 9,
    redactAmounts: true,
    now,
    service,
  });

  const alert = scheduled.get('shortfall:src-hdfc:INR');
  assert.ok(alert);
  assert.equal(alert.title, 'Potential shortfall: HDFC Savings');
  assert.equal(
    alert.body,
    'Tracked balance may not cover upcoming EMIs (30-day horizon). Open ARTHIKA to view amounts.',
  );
  assert.equal(/1,?500|2,?000|500|₹|INR/.test(alert.body), false);
  assert.equal('shortfallMinor' in alert.data, false);
});

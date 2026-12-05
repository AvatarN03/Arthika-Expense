require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  buildNotificationIdentifier,
  createNotificationService,
} = require('../src/services/notifications-core.ts');

function createMemoryAdapter(overrides = {}) {
  const calls = [];
  const scheduled = new Map();

  const adapter = {
    platform: 'android',
    configureForegroundHandler() {
      calls.push('configureForegroundHandler');
    },
    async ensureAndroidChannel() {
      calls.push('ensureAndroidChannel');
    },
    async getPermissionStatus() {
      calls.push('getPermissionStatus');
      return 'granted';
    },
    async requestPermissionStatus() {
      calls.push('requestPermissionStatus');
      return 'granted';
    },
    async scheduleDateNotification(input) {
      calls.push(['scheduleDateNotification', input.identifier]);
      scheduled.set(input.identifier, {
        identifier: input.identifier,
        title: input.content.title,
        body: input.content.body,
        data: input.content.data,
      });
      return input.identifier;
    },
    async scheduleIntervalNotification(input) {
      calls.push(['scheduleIntervalNotification', input.identifier, input.seconds]);
      scheduled.set(input.identifier, {
        identifier: input.identifier,
        title: input.content.title,
        body: input.content.body,
        data: input.content.data,
      });
      return input.identifier;
    },
    async cancelScheduledNotification(identifier) {
      calls.push(['cancelScheduledNotification', identifier]);
      scheduled.delete(identifier);
    },
    async cancelAllScheduledNotifications() {
      calls.push('cancelAllScheduledNotifications');
      scheduled.clear();
    },
    async getAllScheduledNotifications() {
      calls.push('getAllScheduledNotifications');
      return [...scheduled.values()];
    },
    ...overrides,
  };

  return { adapter, calls, scheduled };
}

test('buildNotificationIdentifier joins trimmed segments deterministically', () => {
  assert.equal(buildNotificationIdentifier(' emi ', 'sched-1', '3', 'd1'), 'emi:sched-1:3:d1');
  assert.throws(() => buildNotificationIdentifier(), /At least one identifier segment/);
  assert.throws(() => buildNotificationIdentifier('emi', '   '), /Identifier segment 2/);
});

test('web platform returns unsupported and skips all native adapter calls', async () => {
  const { adapter, calls } = createMemoryAdapter({ platform: 'web' });
  const service = createNotificationService(adapter);

  assert.equal(service.isSupported(), false);
  assert.equal(await service.getPermissionStatus(), 'unsupported');
  assert.equal(await service.requestPermissions(), 'unsupported');

  const dateRes = await service.scheduleAt({
    identifier: 'emi:1:1:d0',
    content: { title: 'Due', body: 'Pay EMI' },
    triggerAt: new Date('2027-01-01T09:00:00Z'),
    now: new Date('2026-12-01T09:00:00Z'),
  });
  assert.deepEqual(dateRes, {
    scheduled: false,
    permissionStatus: 'unsupported',
    reason: 'unsupported',
  });

  const testRes = await service.sendTestNotification();
  assert.equal(testRes.supported, false);
  assert.equal(testRes.permissionStatus, 'unsupported');
  assert.equal(await service.cancelByPrefix('emi:'), 0);
  assert.deepEqual(await service.listScheduled(), []);
  await service.cancelById('emi:1:1:d0');
  await service.cancelAll();
  assert.deepEqual(calls, []);
});

test('ensureReady configures foreground handler and Android channel before reading status', async () => {
  const { adapter, calls } = createMemoryAdapter({
    platform: 'android',
    async getPermissionStatus() {
      calls.push('getPermissionStatus');
      return 'undetermined';
    },
  });
  const service = createNotificationService(adapter);

  const status = await service.getPermissionStatus();
  assert.equal(status, 'undetermined');
  assert.deepEqual(calls, [
    'configureForegroundHandler',
    'ensureAndroidChannel',
    'getPermissionStatus',
  ]);
});

test('scheduleAt rejects past trigger dates and schedules future dates with deterministic IDs', async () => {
  const { adapter, scheduled } = createMemoryAdapter();
  const service = createNotificationService(adapter);
  const now = new Date('2026-12-05T10:00:00Z');

  const past = await service.scheduleAt({
    identifier: 'emi:1:1:d3',
    content: { title: 'EMI due', body: 'Pay soon' },
    triggerAt: new Date('2026-12-05T10:00:00Z'),
    now,
  });
  assert.deepEqual(past, {
    scheduled: false,
    permissionStatus: 'granted',
    reason: 'past-trigger',
  });

  const future = await service.scheduleAt({
    identifier: 'emi:1:1:d1',
    content: { title: 'EMI due tomorrow', body: '₹2,000 from HDFC', data: { scheduleId: '1' } },
    triggerAt: new Date('2026-12-06T09:00:00Z'),
    now,
  });
  assert.deepEqual(future, {
    scheduled: true,
    identifier: 'emi:1:1:d1',
    permissionStatus: 'granted',
  });

  // Re-scheduling with the same identifier replaces instead of duplicating.
  await service.scheduleAt({
    identifier: 'emi:1:1:d1',
    content: { title: 'EMI due tomorrow (updated)', body: '₹2,500 from HDFC' },
    triggerAt: new Date('2026-12-06T09:00:00Z'),
    now,
  });

  const listed = await service.listScheduled();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].title, 'EMI due tomorrow (updated)');
  assert.equal(scheduled.size, 1);
});

test('scheduleAt and scheduleInSeconds refuse to schedule when permission is denied', async () => {
  const { adapter, scheduled } = createMemoryAdapter({
    async getPermissionStatus() {
      return 'denied';
    },
  });
  const service = createNotificationService(adapter);

  const dateRes = await service.scheduleAt({
    identifier: 'emi:1:1:d0',
    content: { title: 'Due', body: 'Pay' },
    triggerAt: new Date('2026-12-10T09:00:00Z'),
    now: new Date('2026-12-05T09:00:00Z'),
  });
  assert.deepEqual(dateRes, {
    scheduled: false,
    permissionStatus: 'denied',
    reason: 'permission-denied',
  });

  const intervalRes = await service.scheduleInSeconds({
    identifier: 'test:1',
    content: { title: 'Test', body: 'Body' },
    seconds: 2,
  });
  assert.deepEqual(intervalRes, {
    scheduled: false,
    permissionStatus: 'denied',
    reason: 'permission-denied',
  });
  assert.equal(scheduled.size, 0);
});

test('sendTestNotification prompts when undetermined and schedules when granted', async () => {
  let currentStatus = 'undetermined';
  const { adapter, calls, scheduled } = createMemoryAdapter({
    async getPermissionStatus() {
      calls.push('getPermissionStatus');
      return currentStatus;
    },
    async requestPermissionStatus() {
      calls.push('requestPermissionStatus');
      currentStatus = 'granted';
      return currentStatus;
    },
  });
  const service = createNotificationService(adapter);

  const result = await service.sendTestNotification();
  assert.equal(result.supported, true);
  assert.equal(result.permissionStatus, 'granted');
  assert.equal(result.scheduledId, 'arthika:test:reminder');
  assert.equal(scheduled.has('arthika:test:reminder'), true);
});

test('cancelByPrefix, cancelById, cancelAll, and listScheduled manage subsets cleanly', async () => {
  const { adapter } = createMemoryAdapter();
  const service = createNotificationService(adapter);
  const now = new Date('2026-12-05T08:00:00Z');
  const triggerAt = new Date('2026-12-10T09:00:00Z');

  await service.scheduleAt({
    identifier: 'emi:sched-a:1:d3',
    content: { title: 'A1', body: 'Body' },
    triggerAt,
    now,
  });
  await service.scheduleAt({
    identifier: 'emi:sched-a:1:d1',
    content: { title: 'A2', body: 'Body' },
    triggerAt,
    now,
  });
  await service.scheduleAt({
    identifier: 'emi:sched-b:1:d0',
    content: { title: 'B1', body: 'Body' },
    triggerAt,
    now,
  });
  await service.scheduleAt({
    identifier: 'shortfall:src-1',
    content: { title: 'S1', body: 'Body' },
    triggerAt,
    now,
  });

  const emiAOnly = await service.listScheduled('emi:sched-a:');
  assert.deepEqual(
    emiAOnly.map((item) => item.identifier),
    ['emi:sched-a:1:d1', 'emi:sched-a:1:d3'],
  );

  const cancelledCount = await service.cancelByPrefix('emi:sched-a:');
  assert.equal(cancelledCount, 2);
  assert.deepEqual(
    (await service.listScheduled()).map((item) => item.identifier),
    ['emi:sched-b:1:d0', 'shortfall:src-1'],
  );

  await service.cancelById('shortfall:src-1');
  assert.deepEqual(
    (await service.listScheduled()).map((item) => item.identifier),
    ['emi:sched-b:1:d0'],
  );

  await service.cancelAll();
  assert.deepEqual(await service.listScheduled(), []);
});

test('validates required inputs for scheduling and cancellation', async () => {
  const { adapter } = createMemoryAdapter();
  const service = createNotificationService(adapter);

  await assert.rejects(
    () =>
      service.scheduleAt({
        identifier: '   ',
        content: { title: 'T', body: 'B' },
        triggerAt: new Date('2026-12-10T09:00:00Z'),
      }),
    /Notification identifier is required/,
  );
  await assert.rejects(
    () =>
      service.scheduleAt({
        identifier: 'ok',
        content: { title: '', body: 'B' },
        triggerAt: new Date('2026-12-10T09:00:00Z'),
      }),
    /Notification title is required/,
  );
  await assert.rejects(
    () =>
      service.scheduleInSeconds({
        identifier: 'ok',
        content: { title: 'T', body: 'B' },
        seconds: 0,
      }),
    /positive finite number/,
  );
  await assert.rejects(() => service.cancelByPrefix(' '), /prefix is required/);
});

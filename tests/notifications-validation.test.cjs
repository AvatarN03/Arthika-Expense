require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  checkNotificationCapability,
  validateAndTriggerTestNotification,
} = require('../src/lib/notifications-validation-core.ts');

function createMockAdapter(overrides = {}) {
  const calls = [];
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
    async scheduleTestNotification() {
      calls.push('scheduleTestNotification');
      return 'notif-1';
    },
    ...overrides,
  };
  return { adapter, calls };
}

test('checkNotificationCapability returns unsupported on web without calling native APIs', async () => {
  const { adapter, calls } = createMockAdapter({ platform: 'web' });
  const result = await checkNotificationCapability(adapter);

  assert.equal(result.supported, false);
  assert.equal(result.permissionStatus, 'unsupported');
  assert.deepEqual(calls, []);
});

test('checkNotificationCapability sets up Android channel before reading status', async () => {
  const { adapter, calls } = createMockAdapter({
    platform: 'android',
    async getPermissionStatus() {
      calls.push('getPermissionStatus');
      return 'undetermined';
    },
  });
  const result = await checkNotificationCapability(adapter);

  assert.equal(result.supported, true);
  assert.equal(result.permissionStatus, 'undetermined');
  assert.deepEqual(calls, ['ensureAndroidChannel', 'getPermissionStatus']);
});

test('validateAndTriggerTestNotification returns unsupported on web', async () => {
  const { adapter, calls } = createMockAdapter({ platform: 'web' });
  const result = await validateAndTriggerTestNotification(adapter);

  assert.equal(result.supported, false);
  assert.equal(result.permissionStatus, 'unsupported');
  assert.equal(result.scheduledId, undefined);
  assert.deepEqual(calls, []);
});

test('validateAndTriggerTestNotification requests permission when undetermined and schedules on grant', async () => {
  const { adapter, calls } = createMockAdapter({
    platform: 'android',
    async getPermissionStatus() {
      calls.push('getPermissionStatus');
      return 'undetermined';
    },
    async requestPermissionStatus() {
      calls.push('requestPermissionStatus');
      return 'granted';
    },
  });

  const result = await validateAndTriggerTestNotification(adapter);

  assert.equal(result.supported, true);
  assert.equal(result.permissionStatus, 'granted');
  assert.equal(result.scheduledId, 'notif-1');
  assert.deepEqual(calls, [
    'configureForegroundHandler',
    'ensureAndroidChannel',
    'getPermissionStatus',
    'requestPermissionStatus',
    'scheduleTestNotification',
  ]);
});

test('validateAndTriggerTestNotification does not schedule when permission is denied', async () => {
  const { adapter, calls } = createMockAdapter({
    platform: 'ios',
    async getPermissionStatus() {
      calls.push('getPermissionStatus');
      return 'denied';
    },
    async requestPermissionStatus() {
      calls.push('requestPermissionStatus');
      return 'denied';
    },
  });

  const result = await validateAndTriggerTestNotification(adapter);

  assert.equal(result.supported, true);
  assert.equal(result.permissionStatus, 'denied');
  assert.equal(result.scheduledId, undefined);
  assert.deepEqual(calls, [
    'configureForegroundHandler',
    'getPermissionStatus',
    'requestPermissionStatus',
  ]);
});

test('validateAndTriggerTestNotification skips prompting when already granted', async () => {
  const { adapter, calls } = createMockAdapter({ platform: 'android' });
  const result = await validateAndTriggerTestNotification(adapter);

  assert.equal(result.supported, true);
  assert.equal(result.permissionStatus, 'granted');
  assert.equal(result.scheduledId, 'notif-1');
  assert.deepEqual(calls, [
    'configureForegroundHandler',
    'ensureAndroidChannel',
    'getPermissionStatus',
    'scheduleTestNotification',
  ]);
});

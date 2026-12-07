require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const { createBiometricsService } = require('../src/services/biometrics-core.ts');

function createAdapter(overrides = {}) {
  return {
    isPlatformSupported: () => true,
    hasHardware: async () => true,
    isEnrolled: async () => true,
    supportedAuthenticationTypes: async () => [1],
    authenticate: async () => ({ success: true }),
    ...overrides,
  };
}

test('web platform reports unsupported and never prompts native biometrics', async () => {
  let called = false;
  const service = createBiometricsService(
    createAdapter({
      isPlatformSupported: () => false,
      hasHardware: async () => {
        called = true;
        return true;
      },
      authenticate: async () => {
        called = true;
        return { success: true };
      },
    }),
  );

  const status = await service.getStatus();
  assert.deepEqual(status, {
    supported: false,
    enrolled: false,
    available: false,
    types: [],
    label: 'Mobile only',
  });
  const outcome = await service.authenticate();
  assert.equal(outcome.status, 'unavailable');
  assert.equal(called, false);
});

test('missing hardware and unenrolled biometrics are handled gracefully', async () => {
  const noHardware = createBiometricsService(
    createAdapter({ hasHardware: async () => false }),
  );
  assert.equal((await noHardware.getStatus()).available, false);
  assert.equal((await noHardware.authenticate()).status, 'unavailable');

  const notEnrolled = createBiometricsService(
    createAdapter({ isEnrolled: async () => false, supportedAuthenticationTypes: async () => [] }),
  );
  const status = await notEnrolled.getStatus();
  assert.equal(status.supported, true);
  assert.equal(status.enrolled, false);
  assert.equal(status.available, false);
  assert.match(status.label, /Not set up/i);

  const outcome = await notEnrolled.authenticate();
  assert.equal(outcome.status, 'unavailable');
  assert.match(outcome.message, /PIN/i);
});

test('supported biometric types map to clear labels and authenticate cleanly', async () => {
  let receivedOptions = null;
  const service = createBiometricsService(
    createAdapter({
      supportedAuthenticationTypes: async () => [1, 2],
      authenticate: async (options) => {
        receivedOptions = options;
        return { success: true };
      },
    }),
  );

  const status = await service.getStatus();
  assert.equal(status.available, true);
  assert.deepEqual(status.types, ['fingerprint', 'facial']);
  assert.equal(status.label, 'Face or fingerprint unlock');

  const outcome = await service.authenticate('Unlock ARTHIKA');
  assert.deepEqual(outcome, { status: 'success' });
  assert.deepEqual(receivedOptions, {
    promptMessage: 'Unlock ARTHIKA',
    cancelLabel: 'Use PIN',
    disableDeviceFallback: true,
  });
});

test('cancelled, locked-out, and failing prompts fall back safely without throwing', async () => {
  const cancelled = createBiometricsService(
    createAdapter({
      authenticate: async () => ({ success: false, error: 'user_cancel' }),
    }),
  );
  assert.deepEqual(await cancelled.authenticate(), { status: 'cancelled' });

  const fallback = createBiometricsService(
    createAdapter({
      authenticate: async () => ({ success: false, error: 'user_fallback' }),
    }),
  );
  assert.deepEqual(await fallback.authenticate(), { status: 'cancelled' });

  const lockedOut = createBiometricsService(
    createAdapter({
      authenticate: async () => ({ success: false, error: 'lockout' }),
    }),
  );
  const lockoutOutcome = await lockedOut.authenticate();
  assert.equal(lockoutOutcome.status, 'failed');
  assert.match(lockoutOutcome.message, /PIN/i);

  const threw = createBiometricsService(
    createAdapter({
      authenticate: async () => {
        throw new Error('Native error');
      },
    }),
  );
  const threwOutcome = await threw.authenticate();
  assert.equal(threwOutcome.status, 'failed');
  assert.match(threwOutcome.message, /PIN/i);
});

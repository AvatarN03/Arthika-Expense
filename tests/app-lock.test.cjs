require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const { test } = require('node:test');

const {
  AUTO_LOCK_POLICIES,
  createPinCredential,
  DEFAULT_AUTO_LOCK_POLICY,
  parseAutoLockPolicy,
  parseStoredPinCredential,
  shouldLockOnResume,
  validatePinFormat,
  verifyPinCredential,
} = require('../src/domain/app-lock.ts');
const {
  AUTO_LOCK_STORAGE_KEY,
  BIOMETRICS_STORAGE_KEY,
  createPinStorageService,
  PIN_STORAGE_KEY,
} = require('../src/services/pin-storage-core.ts');

const testCrypto = {
  async getRandomBytes(byteCount) {
    return new Uint8Array(nodeCrypto.randomBytes(byteCount));
  },
  async sha256Hex(input) {
    return nodeCrypto.createHash('sha256').update(input, 'utf8').digest('hex');
  },
};

function createMemoryStore(available = true) {
  const data = new Map();
  return {
    data,
    store: {
      async isAvailable() {
        return available;
      },
      async getItem(key) {
        return data.get(key) ?? null;
      },
      async setItem(key, value) {
        data.set(key, value);
      },
      async deleteItem(key) {
        data.delete(key);
      },
    },
  };
}

test('validatePinFormat accepts 4- and 6-digit numeric PINs and rejects others', () => {
  assert.equal(validatePinFormat('0429'), '0429');
  assert.equal(validatePinFormat('123456'), '123456');
  assert.equal(validatePinFormat('0000', 4), '0000');

  for (const invalid of ['', '123', '12345', '1234567', '12ab', ' 1234', '1234 ', null, 1234]) {
    assert.throws(() => validatePinFormat(invalid));
  }
  assert.throws(() => validatePinFormat('123456', 4), /4 digits/);
});

test('createPinCredential hashes with unique salts and never stores plain-text PIN', async () => {
  const first = await createPinCredential('2580', testCrypto, { iterations: 20 });
  const second = await createPinCredential('2580', testCrypto, { iterations: 20 });

  assert.notEqual(first.saltHex, second.saltHex);
  assert.notEqual(first.hashHex, second.hashHex);
  assert.equal(JSON.stringify(first).includes('2580'), false);

  assert.equal(await verifyPinCredential('2580', first, testCrypto), true);
  assert.equal(await verifyPinCredential('2581', first, testCrypto), false);
  assert.equal(await verifyPinCredential('258000', first, testCrypto), false);
  assert.equal(await verifyPinCredential('abcd', first, testCrypto), false);
});

test('parseStoredPinCredential validates serialized credentials and ignores malformed data', async () => {
  const credential = await createPinCredential('135790', testCrypto, { iterations: 10 });
  const parsed = parseStoredPinCredential(JSON.stringify(credential));
  assert.deepEqual(parsed, credential);

  assert.equal(parseStoredPinCredential(null), null);
  assert.equal(parseStoredPinCredential('not-json'), null);
  assert.equal(parseStoredPinCredential(JSON.stringify({ ...credential, version: 2 })), null);
  assert.equal(parseStoredPinCredential(JSON.stringify({ ...credential, pinLength: 5 })), null);
  assert.equal(parseStoredPinCredential(JSON.stringify({ ...credential, saltHex: 'abcd' })), null);
});

test('pinStorageService handles setup, verify, change, and disable lifecycle', async () => {
  const { data, store } = createMemoryStore(true);
  const service = createPinStorageService({ store, crypto: testCrypto });

  assert.deepEqual(await service.getStatus(), {
    supported: true,
    hasPin: false,
    pinLength: null,
    biometricsEnabled: false,
    autoLockPolicy: DEFAULT_AUTO_LOCK_POLICY,
  });

  await assert.rejects(() => service.setBiometricsEnabled(true), /Set up an app lock PIN/);
  await assert.rejects(() => service.setAutoLockPolicy('30s'), /Set up an app lock PIN/);

  await service.setupPin('4826');
  assert.deepEqual(await service.getStatus(), {
    supported: true,
    hasPin: true,
    pinLength: 4,
    biometricsEnabled: false,
    autoLockPolicy: '5m',
  });
  assert.equal(await service.setBiometricsEnabled(true), true);
  assert.equal(await service.setAutoLockPolicy('30s'), '30s');
  assert.equal((await service.getStatus()).biometricsEnabled, true);
  assert.equal((await service.getStatus()).autoLockPolicy, '30s');
  assert.equal(data.get(BIOMETRICS_STORAGE_KEY), '1');
  assert.equal(data.get(AUTO_LOCK_STORAGE_KEY), '30s');

  assert.equal(data.get(PIN_STORAGE_KEY).includes('4826'), false);
  assert.equal(await service.verifyPin('4826'), true);
  assert.equal(await service.verifyPin('0000'), false);

  await assert.rejects(() => service.changePin('9999', '123456'), /Current PIN is incorrect/);
  assert.equal(await service.verifyPin('4826'), true);

  await service.changePin('4826', '918273');
  assert.deepEqual(await service.getStatus(), {
    supported: true,
    hasPin: true,
    pinLength: 6,
    biometricsEnabled: true,
    autoLockPolicy: '30s',
  });
  assert.equal(await service.verifyPin('4826'), false);
  assert.equal(await service.verifyPin('918273'), true);

  await assert.rejects(() => service.disablePin('000000'), /Current PIN is incorrect/);
  await service.disablePin('918273');
  assert.deepEqual(await service.getStatus(), {
    supported: true,
    hasPin: false,
    pinLength: null,
    biometricsEnabled: false,
    autoLockPolicy: DEFAULT_AUTO_LOCK_POLICY,
  });
  assert.equal(data.has(PIN_STORAGE_KEY), false);
  assert.equal(data.has(BIOMETRICS_STORAGE_KEY), false);
  assert.equal(data.has(AUTO_LOCK_STORAGE_KEY), false);
});

test('pinStorageService refuses operations gracefully when secure storage is unavailable', async () => {
  const { store } = createMemoryStore(false);
  const service = createPinStorageService({ store, crypto: testCrypto });

  assert.deepEqual(await service.getStatus(), {
    supported: false,
    hasPin: false,
    pinLength: null,
    biometricsEnabled: false,
    autoLockPolicy: DEFAULT_AUTO_LOCK_POLICY,
  });
  await assert.rejects(() => service.setupPin('1234'), /only available on mobile/);
  await assert.rejects(() => service.verifyPin('1234'), /only available on mobile/);
});

test('shouldLockOnResume and parseAutoLockPolicy enforce all timeout rules', () => {
  for (const policy of AUTO_LOCK_POLICIES) {
    assert.equal(parseAutoLockPolicy(policy), policy);
  }
  assert.equal(parseAutoLockPolicy('10m'), DEFAULT_AUTO_LOCK_POLICY);
  assert.equal(parseAutoLockPolicy(null), DEFAULT_AUTO_LOCK_POLICY);

  // No PIN configured never locks
  assert.equal(
    shouldLockOnResume({
      hasPin: false,
      isLocked: false,
      policy: 'immediately',
      backgroundedAtMs: 1_000,
      resumedAtMs: 500_000,
    }),
    false,
  );

  // Immediately locks even after 0ms
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: 'immediately',
      backgroundedAtMs: 1_000,
      resumedAtMs: 1_000,
    }),
    true,
  );

  // 30s, 1m, 5m thresholds
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: '30s',
      backgroundedAtMs: 1_000,
      resumedAtMs: 30_999,
    }),
    false,
  );
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: '30s',
      backgroundedAtMs: 1_000,
      resumedAtMs: 31_000,
    }),
    true,
  );
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: '1m',
      backgroundedAtMs: 1_000,
      resumedAtMs: 60_999,
    }),
    false,
  );
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: '1m',
      backgroundedAtMs: 1_000,
      resumedAtMs: 61_000,
    }),
    true,
  );
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: '5m',
      backgroundedAtMs: 1_000,
      resumedAtMs: 300_999,
    }),
    false,
  );
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: '5m',
      backgroundedAtMs: 1_000,
      resumedAtMs: 301_000,
    }),
    true,
  );

  // Clock jump backwards fails closed
  assert.equal(
    shouldLockOnResume({
      hasPin: true,
      isLocked: false,
      policy: '5m',
      backgroundedAtMs: 10_000,
      resumedAtMs: 9_000,
    }),
    true,
  );
});

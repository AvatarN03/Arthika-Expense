require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { connect } = require('./sqlite-helper.cjs');
const { initializeDatabase } = require('../src/database/initialize.ts');
const {
  createPaymentMethodPreferencesRepository,
  DEFAULT_PAYMENT_METHODS,
} = require('../src/database/repositories/payment-method-preferences.ts');

test('payment method preferences return defaults and reject duplicate or blank names', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createPaymentMethodPreferencesRepository(client);
    assert.deepEqual(await repo.listAll(), [...DEFAULT_PAYMENT_METHODS]);
    assert.deepEqual(await repo.listCustom(), []);

    await assert.rejects(() => repo.addCustom('  '), /payment method name/i);
    await assert.rejects(() => repo.addCustom('upi'), /built-in/i);

    const updated = await repo.addCustom('NetBanking');
    assert.deepEqual(updated, ['UPI', 'Card', 'Cash', 'Bank transfer', 'NetBanking']);
    await assert.rejects(() => repo.addCustom('netbanking'), /already exists/i);
  } finally {
    await client.close();
  }
});

test('custom payment methods persist across database reopen and can be removed', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arthika-payment-methods-'));
  const dbPath = path.join(dir, 'arthika.db');

  let client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createPaymentMethodPreferencesRepository(client);
    await repo.addCustom('Corporate Card');
  } finally {
    await client.close();
  }

  client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createPaymentMethodPreferencesRepository(client);
    assert.deepEqual(await repo.listCustom(), ['Corporate Card']);
    const afterRemove = await repo.removeCustom('corporate card');
    assert.deepEqual(afterRemove, [...DEFAULT_PAYMENT_METHODS]);
  } finally {
    await client.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

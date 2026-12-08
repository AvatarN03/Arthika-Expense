require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { connect } = require('./sqlite-helper.cjs');
const { initializeDatabase } = require('../src/database/initialize.ts');
const { migrateDatabase, migrations } = require('../src/database/migrations/index.ts');
const {
  createCategoryPreferencesRepository,
  DEFAULT_EXPENSE_CATEGORIES,
} = require('../src/database/repositories/category-preferences.ts');
const { createMoneySourceRepository } = require('../src/database/repositories/money-sources.ts');
const { createTransactionRepository } = require('../src/database/repositories/transactions.ts');

test('category preferences return defaults and reject duplicate or blank names', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createCategoryPreferencesRepository(client);
    assert.deepEqual(await repo.listAll(), [...DEFAULT_EXPENSE_CATEGORIES]);
    assert.deepEqual(await repo.listCustom(), []);

    await assert.rejects(() => repo.addCustom('  '), /category name/i);
    await assert.rejects(() => repo.addCustom('food'), /built-in/i);

    const updated = await repo.addCustom('Health');
    assert.deepEqual(updated, ['Food', 'Transport', 'Bills', 'Shopping', 'Health', 'Other']);
    await assert.rejects(() => repo.addCustom('health'), /already exists/i);
  } finally {
    await client.close();
  }
});

test('custom categories and expense category/paymentMethod persist across reopen and v8 upgrade', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arthika-categories-'));
  const dbPath = path.join(dir, 'arthika.db');

  let client = connect(dbPath);
  try {
    // Seed an existing v8 database with one source and one transaction before upgrading to v9.
    await migrateDatabase(client, migrations.slice(0, 8));
    await client.withSession(async (db) => {
      await db.runAsync(
        `INSERT INTO money_sources (id, name, type, opening_balance_minor, currency_code, is_archived, created_at, updated_at)
         VALUES ('s1', 'Bank', 'bank', 100000, 'INR', 0, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')`,
      );
      await db.runAsync(
        `INSERT INTO transactions (id, type, direction, amount_minor, source_id, description, payment_method, occurred_at, created_at, updated_at)
         VALUES ('t-old', 'expense', 'debit', 5000, 's1', 'Legacy coffee', 'Cash', '2026-12-02T10:00:00.000Z', '2026-12-02T10:00:00.000Z', '2026-12-02T10:00:00.000Z')`,
      );
    });

    await initializeDatabase(client, { enableWAL: false });
    const categoryRepo = createCategoryPreferencesRepository(client);
    const txRepo = createTransactionRepository(client);

    await categoryRepo.addCustom('Subscriptions');
    const created = await txRepo.createExpense({
      sourceId: 's1',
      amountMinor: 9900,
      occurredAt: '2026-12-05T12:00:00.000Z',
      category: 'Subscriptions',
      description: 'Cloud storage',
      paymentMethod: 'UPI',
    });

    assert.equal(created.category, 'Subscriptions');
    assert.equal(created.paymentMethod, 'UPI');
    const legacy = await txRepo.getById('t-old');
    assert.equal(legacy.category, null);
    assert.equal(legacy.description, 'Legacy coffee');

    const filtered = await txRepo.list({ category: 'Subscriptions' });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, created.id);
  } finally {
    await client.close();
  }

  client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const categoryRepo = createCategoryPreferencesRepository(client);
    const sourceRepo = createMoneySourceRepository(client);
    assert.deepEqual(await categoryRepo.listCustom(), ['Subscriptions']);
    assert.equal((await sourceRepo.list()).length, 1);
  } finally {
    await client.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

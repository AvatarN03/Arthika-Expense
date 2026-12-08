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
  createReminderPreferencesRepository,
  DEFAULT_REMINDER_PREFERENCES,
} = require('../src/database/repositories/reminder-preferences.ts');

test('reminder preferences repository returns defaults before any row is saved', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createReminderPreferencesRepository(client);
    assert.deepEqual(await repo.get(), DEFAULT_REMINDER_PREFERENCES);
  } finally {
    await client.close();
  }
});

test('reminder preferences persist partial updates, validation, and survive close/reopen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arthika-prefs-'));
  const dbPath = path.join(dir, 'arthika.db');

  let client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createReminderPreferencesRepository(client);

    const updated = await repo.save({
      emiRemindersEnabled: false,
      emiLeadDays: [0, 3, 3],
      reminderHour: 18,
      shortfallAlertsEnabled: true,
    });
    assert.deepEqual(updated, {
      emiRemindersEnabled: false,
      emiLeadDays: [3, 0],
      reminderHour: 18,
      shortfallAlertsEnabled: true,
    });

    // Partial update preserves untouched fields
    const partial = await repo.save({ emiRemindersEnabled: true });
    assert.deepEqual(partial, {
      emiRemindersEnabled: true,
      emiLeadDays: [3, 0],
      reminderHour: 18,
      shortfallAlertsEnabled: true,
    });

    await assert.rejects(() => repo.save({ reminderHour: 24 }), /0 to 23/);
    await assert.rejects(() => repo.save({ emiLeadDays: [-1] }), /0 to 30/);
    await assert.rejects(
      () => repo.save({ emiRemindersEnabled: 'yes' }),
      /boolean/,
    );
  } finally {
    await client.close();
  }

  client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createReminderPreferencesRepository(client);
    assert.deepEqual(await repo.get(), {
      emiRemindersEnabled: true,
      emiLeadDays: [3, 0],
      reminderHour: 18,
      shortfallAlertsEnabled: true,
    });
  } finally {
    await client.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('version 7 database upgrades cleanly to version 8 app_settings without losing data', async () => {
  const client = connect();
  try {
    await migrateDatabase(client, migrations.slice(0, 7));
    await client.withSession((db) =>
      db.runAsync(
        `INSERT INTO money_sources (id, name, type, opening_balance_minor, currency_code, is_archived, created_at, updated_at)
         VALUES ('s1', 'Cash', 'cash', 50000, 'INR', 0, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
      ),
    );

    await initializeDatabase(client, { enableWAL: false });
    const version = await client.withSession((db) =>
      db.getFirstAsync('PRAGMA user_version'),
    );
    assert.equal(version.user_version, 9);

    const repo = createReminderPreferencesRepository(client);
    assert.deepEqual(await repo.get(), DEFAULT_REMINDER_PREFERENCES);
    await repo.save({ reminderHour: 20 });
    assert.equal((await repo.get()).reminderHour, 20);

    const source = await client.withSession((db) =>
      db.getFirstAsync("SELECT name FROM money_sources WHERE id = 's1'"),
    );
    assert.equal(source.name, 'Cash');
  } finally {
    await client.close();
  }
});

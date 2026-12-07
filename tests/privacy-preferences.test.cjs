require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { connect } = require('./sqlite-helper.cjs');
const { initializeDatabase } = require('../src/database/initialize.ts');
const {
  createPrivacyPreferencesRepository,
  DEFAULT_PRIVACY_ENABLED,
  KEY_PRIVACY_ENABLED,
} = require('../src/database/repositories/privacy-preferences.ts');
const {
  createReminderPreferencesRepository,
} = require('../src/database/repositories/reminder-preferences.ts');

test('privacy preferences repository defaults to false before any row is saved', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createPrivacyPreferencesRepository(client);
    assert.equal(await repo.get(), DEFAULT_PRIVACY_ENABLED);
    assert.equal(await repo.get(), false);
  } finally {
    await client.close();
  }
});

test('privacy preference persists across close/reopen and rejects non-boolean values', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arthika-privacy-'));
  const dbPath = path.join(dir, 'arthika.db');

  let client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createPrivacyPreferencesRepository(client);

    assert.equal(await repo.setEnabled(true), true);
    assert.equal(await repo.get(), true);
    await assert.rejects(() => repo.setEnabled('true'), /boolean/);
    assert.equal(await repo.get(), true);
  } finally {
    await client.close();
  }

  // Reopen fresh connection to simulate app restart with Privacy Mode ON.
  client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createPrivacyPreferencesRepository(client);
    assert.equal(await repo.get(), true);

    assert.equal(await repo.setEnabled(false), false);
    assert.equal(await repo.get(), false);
  } finally {
    await client.close();
  }

  // Reopen again after turning Privacy Mode OFF.
  client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createPrivacyPreferencesRepository(client);
    assert.equal(await repo.get(), false);
  } finally {
    await client.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('privacy preference and reminder preferences coexist in app_settings without clobbering', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const privacyRepo = createPrivacyPreferencesRepository(client);
    const reminderRepo = createReminderPreferencesRepository(client);

    await privacyRepo.setEnabled(true);
    await reminderRepo.save({ reminderHour: 20, shortfallAlertsEnabled: true });

    assert.equal(await privacyRepo.get(), true);
    assert.equal((await reminderRepo.get()).reminderHour, 20);
    assert.equal((await reminderRepo.get()).shortfallAlertsEnabled, true);

    // Malformed value falls back safely to default without crashing.
    await client.withSession((session) =>
      session.runAsync(
        "UPDATE app_settings SET value = 'invalid' WHERE key = ?",
        KEY_PRIVACY_ENABLED,
      ),
    );
    assert.equal(await privacyRepo.get(), DEFAULT_PRIVACY_ENABLED);
  } finally {
    await client.close();
  }
});

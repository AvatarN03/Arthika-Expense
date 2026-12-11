require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { connect } = require('./sqlite-helper.cjs');
const { initializeDatabase } = require('../src/database/initialize.ts');
const {
  createDisplayPreferencesRepository,
  DEFAULT_DISPLAY_PREFERENCES,
  KEY_DEFAULT_CURRENCY,
  KEY_HOME_SNAPSHOT_TIMELINE,
  KEY_THEME_PREFERENCE,
  normalizeCurrencyCode,
  normalizeHomeSnapshotTimeline,
  normalizeThemePreference,
} = require('../src/database/repositories/display-preferences.ts');
const {
  createPrivacyPreferencesRepository,
} = require('../src/database/repositories/privacy-preferences.ts');

test('display preferences default to system theme and INR currency', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const repo = createDisplayPreferencesRepository(client);
    assert.deepEqual(await repo.get(), DEFAULT_DISPLAY_PREFERENCES);
  } finally {
    await client.close();
  }
});

test('theme and currency preferences validate, persist across reopen, and leave other settings untouched', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arthika-display-prefs-'));
  const dbPath = path.join(dir, 'arthika.db');

  let client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const displayRepo = createDisplayPreferencesRepository(client);
    const privacyRepo = createPrivacyPreferencesRepository(client);

    await privacyRepo.setEnabled(true);
    assert.equal(await displayRepo.setTheme('dark'), 'dark');
    assert.equal(await displayRepo.setDefaultCurrency(' usd '), 'USD');
    assert.equal(await displayRepo.setHomeSnapshotTimeline('last_month'), 'last_month');
    assert.deepEqual(await displayRepo.get(), {
      theme: 'dark',
      defaultCurrency: 'USD',
      homeSnapshotTimeline: 'last_month',
    });

    await assert.rejects(() => displayRepo.setTheme('sepia'), /system, light, or dark/);
    await assert.rejects(() => displayRepo.setDefaultCurrency('RUPEE'), /three uppercase letters/);
    await assert.rejects(
      () => displayRepo.setHomeSnapshotTimeline('2y'),
      /7d, month, last_month, 3m, 6m, 1y, or all/,
    );
    assert.throws(() => normalizeThemePreference(123), /system, light, or dark/);
    assert.throws(() => normalizeCurrencyCode('us'), /three uppercase letters/);
    assert.throws(
      () => normalizeHomeSnapshotTimeline(null),
      /7d, month, last_month, 3m, 6m, 1y, or all/,
    );
    assert.equal(await privacyRepo.get(), true);
  } finally {
    await client.close();
  }

  client = connect(dbPath);
  try {
    await initializeDatabase(client, { enableWAL: false });
    const displayRepo = createDisplayPreferencesRepository(client);
    assert.deepEqual(await displayRepo.get(), {
      theme: 'dark',
      defaultCurrency: 'USD',
      homeSnapshotTimeline: 'last_month',
    });

    const rows = await client.withSession((s) =>
      s.getAllAsync(
        'SELECT key, value FROM app_settings WHERE key IN (?, ?, ?) ORDER BY key',
        KEY_DEFAULT_CURRENCY,
        KEY_HOME_SNAPSHOT_TIMELINE,
        KEY_THEME_PREFERENCE,
      ),
    );
    assert.deepEqual(
      rows.map((row) => ({ key: row.key, value: row.value })),
      [
        { key: KEY_DEFAULT_CURRENCY, value: 'USD' },
        { key: KEY_HOME_SNAPSHOT_TIMELINE, value: 'last_month' },
        { key: KEY_THEME_PREFERENCE, value: 'dark' },
      ],
    );

    assert.equal(await displayRepo.setTheme('light'), 'light');
    assert.equal(await displayRepo.setDefaultCurrency('eur'), 'EUR');
    assert.equal(await displayRepo.setHomeSnapshotTimeline('all'), 'all');
  } finally {
    await client.close();
  }
});

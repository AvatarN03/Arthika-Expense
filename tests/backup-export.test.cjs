require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { connect } = require('./sqlite-helper.cjs');
const { initializeDatabase } = require('../src/database/initialize.ts');
const { createBackupRepository } = require('../src/database/repositories/backup.ts');
const { createEmiScheduleRepository } = require('../src/database/repositories/emi-schedules.ts');
const { createMoneySourceRepository } = require('../src/database/repositories/money-sources.ts');
const { createPrivacyPreferencesRepository } = require('../src/database/repositories/privacy-preferences.ts');
const { createReconciliationRepository } = require('../src/database/repositories/reconciliations.ts');
const { createReminderPreferencesRepository } = require('../src/database/repositories/reminder-preferences.ts');
const { createTransactionRepository } = require('../src/database/repositories/transactions.ts');
const {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  parseAndValidateBackup,
  SUPPORTED_BACKUP_SCHEMA_VERSION,
} = require('../src/domain/backup.ts');
const {
  buildBackupFilename,
  createBackupExportService,
} = require('../src/services/backup-export-core.ts');

test('backup repository exports all tables atomically, excludes secret keys, and passes validation', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const sourceRepo = createMoneySourceRepository(client);
    const txRepo = createTransactionRepository(client);
    const recRepo = createReconciliationRepository(client);
    const emiRepo = createEmiScheduleRepository(client);
    const privacyRepo = createPrivacyPreferencesRepository(client);
    const reminderRepo = createReminderPreferencesRepository(client);
    const backupRepo = createBackupRepository(client);

    const bank = await sourceRepo.create({
      name: 'HDFC Bank',
      type: 'bank',
      openingBalanceMinor: 500000,
      currencyCode: 'INR',
    });
    const cash = await sourceRepo.create({
      name: 'Cash Wallet',
      type: 'cash',
      openingBalanceMinor: 20000,
      currencyCode: 'INR',
    });

    await txRepo.createExpense({
      sourceId: bank.id,
      amountMinor: 15000,
      occurredAt: '2026-12-01T10:00:00.000Z',
      description: 'Groceries',
      paymentMethod: 'UPI',
    });
    await txRepo.createTransfer({
      sourceId: bank.id,
      toSourceId: cash.id,
      amountMinor: 5000,
      occurredAt: '2026-12-02T10:00:00.000Z',
      description: 'ATM',
    });
    await recRepo.create({
      sourceId: cash.id,
      previousBalanceMinor: 25000,
      enteredBalanceMinor: 24500,
      currencyCode: 'INR',
      occurredAt: '2026-12-03T10:00:00.000Z',
      reason: 'Cash count',
    });
    const schedule = await emiRepo.create({
      name: 'Phone EMI',
      amountMinor: 10000,
      currencyCode: 'INR',
      sourceId: bank.id,
      frequency: 'monthly',
      startDate: '2026-12-05',
      totalOccurrences: 3,
    });
    await txRepo.createEmiPayment({
      scheduleId: schedule.id,
      occurrenceNumber: 1,
      amountMinor: 10000,
      occurredAt: '2026-12-05T09:00:00.000Z',
      description: 'EMI: Phone EMI',
    });

    await privacyRepo.setEnabled(true);
    await reminderRepo.save({ reminderHour: 20 });

    // Even if a disallowed security key ever existed in app_settings, export strips it.
    await client.withSession((db) =>
      db.runAsync(
        `INSERT INTO app_settings (key, value, updated_at)
         VALUES ('security.pin_hash', 'never-export', '2026-12-01T00:00:00.000Z')`,
      ),
    );

    const doc = await backupRepo.exportDocument({
      exportedAt: '2026-12-08T12:00:00.000Z',
    });

    assert.equal(doc.format, BACKUP_FORMAT);
    assert.equal(doc.formatVersion, BACKUP_FORMAT_VERSION);
    assert.equal(doc.schemaVersion, SUPPORTED_BACKUP_SCHEMA_VERSION);
    assert.equal(doc.data.moneySources.length, 2);
    assert.equal(doc.data.transactions.length, 5); // 1 expense + 2 transfer + 1 rec adj + 1 emi expense
    assert.equal(doc.data.reconciliations.length, 1);
    assert.equal(doc.data.emiSchedules.length, 1);
    assert.equal(doc.data.emiPayments.length, 1);
    assert.equal(
      doc.data.appSettings.some((item) => item.key === 'security.pin_hash'),
      false,
    );
    assert.equal(
      doc.data.appSettings.some((item) => item.key === 'privacy.enabled' && item.value === '1'),
      true,
    );

    const reparsed = parseAndValidateBackup(JSON.stringify(doc));
    assert.deepEqual(reparsed, doc);
  } finally {
    await client.close();
  }
});

test('backup export service routes cleanly across mobile share, unavailable share, and web download', async () => {
  const client = connect();
  let doc;
  try {
    await initializeDatabase(client, { enableWAL: false });
    doc = await createBackupRepository(client).exportDocument({
      exportedAt: '2026-12-08T12:00:00.000Z',
    });
  } finally {
    await client.close();
  }

  const fixedNow = new Date('2026-12-08T15:30:00.000Z');
  assert.equal(buildBackupFilename(fixedNow), 'arthika-backup-2026-12-08.json');

  let sharedUri = null;
  const mobileService = createBackupExportService({
    platform: 'android',
    async writeCacheFile(filename) {
      return `file:///cache/${filename}`;
    },
    async isSharingAvailable() {
      return true;
    },
    async shareFile(uri) {
      sharedUri = uri;
    },
    async downloadWebFile() {
      throw new Error('Should not download on mobile');
    },
  });
  const mobileRes = await mobileService.exportBackup(doc, fixedNow);
  assert.equal(mobileRes.method, 'share');
  assert.equal(sharedUri, 'file:///cache/arthika-backup-2026-12-08.json');

  const noShareService = createBackupExportService({
    platform: 'ios',
    async writeCacheFile(filename) {
      return `file:///cache/${filename}`;
    },
    async isSharingAvailable() {
      return false;
    },
    async shareFile() {
      throw new Error('Should not share when unavailable');
    },
    async downloadWebFile() {},
  });
  const noShareRes = await noShareService.exportBackup(doc, fixedNow);
  assert.equal(noShareRes.method, 'file');

  let downloaded = null;
  const webService = createBackupExportService({
    platform: 'web',
    async writeCacheFile() {
      throw new Error('Should not write cache file on web');
    },
    async isSharingAvailable() {
      return false;
    },
    async shareFile() {},
    async downloadWebFile(filename, contents) {
      downloaded = { filename, contents };
    },
  });
  const webRes = await webService.exportBackup(doc, fixedNow);
  assert.equal(webRes.method, 'download');
  assert.equal(downloaded.filename, 'arthika-backup-2026-12-08.json');
  assert.deepEqual(parseAndValidateBackup(downloaded.contents), doc);
});

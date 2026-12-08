require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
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
const { calculateTrackedBalances } = require('../src/domain/balance.ts');
const { createBackupImportService } = require('../src/services/backup-import-core.ts');

test('restoreDocument replaces existing data atomically and survives close/reopen', async () => {
  const sourceClient = connect();
  let exportedJson;
  try {
    await initializeDatabase(sourceClient, { enableWAL: false });
    const sourceRepo = createMoneySourceRepository(sourceClient);
    const txRepo = createTransactionRepository(sourceClient);
    const recRepo = createReconciliationRepository(sourceClient);
    const emiRepo = createEmiScheduleRepository(sourceClient);
    const privacyRepo = createPrivacyPreferencesRepository(sourceClient);
    const reminderRepo = createReminderPreferencesRepository(sourceClient);

    const bank = await sourceRepo.create({
      name: 'ICICI',
      type: 'bank',
      openingBalanceMinor: 1000000,
      currencyCode: 'INR',
    });
    const cash = await sourceRepo.create({
      name: 'Cash',
      type: 'cash',
      openingBalanceMinor: 50000,
      currencyCode: 'INR',
    });
    const exp = await txRepo.createExpense({
      sourceId: bank.id,
      amountMinor: 25000,
      occurredAt: '2026-12-01T10:00:00.000Z',
      category: 'Food',
      description: 'Groceries',
      paymentMethod: 'UPI',
    });
    await txRepo.voidTransaction(exp.id, 'Duplicate');
    await txRepo.createTransfer({
      sourceId: bank.id,
      toSourceId: cash.id,
      amountMinor: 30000,
      occurredAt: '2026-12-02T10:00:00.000Z',
      description: 'ATM',
    });
    await recRepo.create({
      sourceId: cash.id,
      previousBalanceMinor: 80000,
      enteredBalanceMinor: 79000,
      currencyCode: 'INR',
      occurredAt: '2026-12-03T10:00:00.000Z',
      reason: 'Counted',
    });
    const emi = await emiRepo.create({
      name: 'Bike EMI',
      amountMinor: 150000,
      currencyCode: 'INR',
      sourceId: bank.id,
      frequency: 'monthly',
      startDate: '2026-12-05',
      totalOccurrences: 12,
    });
    await txRepo.createEmiPayment({
      scheduleId: emi.id,
      occurrenceNumber: 1,
      amountMinor: 150000,
      occurredAt: '2026-12-05T09:00:00.000Z',
      description: 'EMI: Bike EMI',
    });
    await privacyRepo.setEnabled(true);
    await reminderRepo.save({ reminderHour: 20, shortfallAlertsEnabled: true });

    const doc = await createBackupRepository(sourceClient).exportDocument({
      exportedAt: '2026-12-08T12:00:00.000Z',
    });
    exportedJson = JSON.stringify(doc);
  } finally {
    await sourceClient.close();
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arthika-restore-'));
  const dbPath = path.join(dir, 'arthika.db');
  let targetClient = connect(dbPath);
  try {
    await initializeDatabase(targetClient, { enableWAL: false });
    // Pre-populate target DB with unrelated data that must be replaced cleanly.
    const oldSource = await createMoneySourceRepository(targetClient).create({
      name: 'Old Wallet',
      type: 'wallet',
      openingBalanceMinor: 99900,
      currencyCode: 'USD',
    });
    await createTransactionRepository(targetClient).createExpense({
      sourceId: oldSource.id,
      amountMinor: 1000,
      occurredAt: '2026-11-01T10:00:00.000Z',
      description: 'Should be wiped',
    });

    const summary = await createBackupRepository(targetClient).restoreDocument(exportedJson);
    assert.deepEqual(summary, {
      exportedAt: '2026-12-08T12:00:00.000Z',
      schemaVersion: 9,
      sourceCount: 2,
      transactionCount: 6, // 1 voided expense + 1 void reversal + 2 transfer + 1 rec adj + 1 emi expense
      reconciliationCount: 1,
      emiScheduleCount: 1,
      emiPaymentCount: 1,
      settingCount: 5, // privacy.enabled + 4 reminder settings
    });
  } finally {
    await targetClient.close();
  }

  // Reopen target DB from disk and verify restored state & balances.
  targetClient = connect(dbPath);
  try {
    await initializeDatabase(targetClient, { enableWAL: false });
    const sources = await createMoneySourceRepository(targetClient).list();
    const entries = await createTransactionRepository(targetClient).listLedgerEntries();
    const balances = calculateTrackedBalances(sources, entries);

    assert.equal(sources.length, 2);
    assert.equal(sources.some((s) => s.name === 'Old Wallet'), false);
    assert.deepEqual(balances.totals, [{ currencyCode: 'INR', totalMinor: 899000 }]);
    assert.equal(await createPrivacyPreferencesRepository(targetClient).get(), true);
    assert.equal((await createReminderPreferencesRepository(targetClient).get()).reminderHour, 20);
    assert.equal(
      (await createEmiScheduleRepository(targetClient).list()).length,
      1,
    );
  } finally {
    await targetClient.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('restoreDocument rejects invalid payloads and rolls back cleanly on mid-restore failure', async () => {
  const client = connect();
  try {
    await initializeDatabase(client, { enableWAL: false });
    const sourceRepo = createMoneySourceRepository(client);
    const existing = await sourceRepo.create({
      name: 'Keep Me',
      type: 'cash',
      openingBalanceMinor: 50000,
      currencyCode: 'INR',
    });

    const backupRepo = createBackupRepository(client);
    await assert.rejects(() => backupRepo.restoreDocument('{not-json'), /not valid JSON/);

    // Construct a backup whose schemaVersion is valid for parser (8) but exceeds a
    // forced SQLite runtime failure (triggering rollback after DELETE).
    const validDoc = await backupRepo.exportDocument({
      exportedAt: '2026-12-08T12:00:00.000Z',
    });
    // Force an INSERT failure after DELETE by adding a temporary CHECK trigger on money_sources.
    await client.withSession((db) =>
      db.execAsync(`
        CREATE TRIGGER fail_restore_insert BEFORE INSERT ON money_sources
        BEGIN
          SELECT RAISE(ABORT, 'simulated insert failure');
        END;
      `),
    );

    await assert.rejects(() => backupRepo.restoreDocument(validDoc), /simulated insert failure/);

    // Original data must still be completely intact after rollback.
    const sourcesAfter = await sourceRepo.list();
    assert.equal(sourcesAfter.length, 1);
    assert.equal(sourcesAfter[0].id, existing.id);
    assert.equal(sourcesAfter[0].name, 'Keep Me');
  } finally {
    await client.close();
  }
});

test('backupImportService handles cancel, invalid files, and valid mobile/web selections', async () => {
  const client = connect();
  let validJson;
  try {
    await initializeDatabase(client, { enableWAL: false });
    await createMoneySourceRepository(client).create({
      name: 'Bank',
      type: 'bank',
      openingBalanceMinor: 10000,
      currencyCode: 'INR',
    });
    validJson = JSON.stringify(
      await createBackupRepository(client).exportDocument({
        exportedAt: '2026-12-08T12:00:00.000Z',
      }),
    );
  } finally {
    await client.close();
  }

  const canceledService = createBackupImportService({
    platform: 'android',
    async pickNativeFile() {
      return { canceled: true };
    },
    async pickWebFile() {
      throw new Error('Unexpected web call');
    },
  });
  assert.deepEqual(await canceledService.pickAndValidateBackup(), { canceled: true });

  const invalidService = createBackupImportService({
    platform: 'ios',
    async pickNativeFile() {
      return { canceled: false, filename: 'bad.json', contents: '{"format":"wrong"}' };
    },
    async pickWebFile() {
      return { canceled: true };
    },
  });
  await assert.rejects(
    () => invalidService.pickAndValidateBackup(),
    /Unsupported backup file format/,
  );

  const webService = createBackupImportService({
    platform: 'web',
    async pickNativeFile() {
      throw new Error('Unexpected native call');
    },
    async pickWebFile() {
      return {
        canceled: false,
        filename: 'arthika-backup-2026-12-08.json',
        contents: validJson,
      };
    },
  });
  const selected = await webService.pickAndValidateBackup();
  assert.equal(selected.canceled, false);
  assert.equal(selected.filename, 'arthika-backup-2026-12-08.json');
  assert.equal(selected.summary.sourceCount, 1);
});

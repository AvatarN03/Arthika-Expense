require('./register-typescript.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  createBackupDocument,
  isBlockedBackupSettingKey,
  parseAndValidateBackup,
  RESTORE_POLICY,
  serializeBackupDocument,
  SUPPORTED_BACKUP_SCHEMA_VERSION,
} = require('../src/domain/backup.ts');

function sampleBackupData() {
  const ts = '2026-12-01T10:00:00.000Z';
  return {
    moneySources: [
      {
        id: 'src-bank',
        name: 'HDFC Savings',
        type: 'bank',
        openingBalanceMinor: 500000,
        currencyCode: 'INR',
        isArchived: false,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'src-cash',
        name: 'Wallet Cash',
        type: 'cash',
        openingBalanceMinor: 15000,
        currencyCode: 'INR',
        isArchived: false,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    transactions: [
      {
        id: 'tx-exp-1',
        type: 'expense',
        direction: 'debit',
        amountMinor: 25000,
        sourceId: 'src-bank',
        category: 'Bills',
        description: 'Laptop EMI',
        paymentMethod: 'UPI',
        occurredAt: ts,
        isVoided: false,
        transferId: null,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'tx-tr-out',
        type: 'transfer',
        direction: 'debit',
        amountMinor: 10000,
        sourceId: 'src-bank',
        category: null,
        description: 'ATM withdrawal',
        paymentMethod: null,
        occurredAt: ts,
        isVoided: false,
        transferId: 'tx-tr-out',
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'tx-tr-in',
        type: 'transfer',
        direction: 'credit',
        amountMinor: 10000,
        sourceId: 'src-cash',
        category: null,
        description: 'ATM withdrawal',
        paymentMethod: null,
        occurredAt: ts,
        isVoided: false,
        transferId: 'tx-tr-out',
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'tx-adj-1',
        type: 'adjustment',
        direction: 'credit',
        amountMinor: 500,
        sourceId: 'src-cash',
        category: null,
        description: 'Found change',
        paymentMethod: null,
        occurredAt: ts,
        isVoided: false,
        transferId: null,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    reconciliations: [
      {
        id: 'rec-1',
        sourceId: 'src-cash',
        previousBalanceMinor: 25000,
        enteredBalanceMinor: 25500,
        differenceMinor: 500,
        currencyCode: 'INR',
        reason: 'Counted wallet',
        adjustmentTransactionId: 'tx-adj-1',
        createdAt: ts,
      },
    ],
    emiSchedules: [
      {
        id: 'emi-1',
        name: 'Laptop EMI',
        amountMinor: 25000,
        currencyCode: 'INR',
        sourceId: 'src-bank',
        frequency: 'monthly',
        startDate: '2026-12-01',
        totalOccurrences: 6,
        status: 'active',
        notes: null,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    emiPayments: [
      {
        id: 'pay-1',
        scheduleId: 'emi-1',
        occurrenceNumber: 1,
        transactionId: 'tx-exp-1',
        createdAt: ts,
      },
    ],
    appSettings: [
      {
        key: 'privacy.enabled',
        value: '1',
        updatedAt: ts,
      },
      {
        key: 'reminders.emi_enabled',
        value: '1',
        updatedAt: ts,
      },
    ],
  };
}

test('createBackupDocument, serializeBackupDocument, and parseAndValidateBackup round-trip cleanly', () => {
  assert.equal(RESTORE_POLICY, 'replace-all');
  const doc = createBackupDocument({
    exportedAt: '2026-12-08T00:00:00.000Z',
    data: sampleBackupData(),
  });

  assert.equal(doc.format, BACKUP_FORMAT);
  assert.equal(doc.formatVersion, BACKUP_FORMAT_VERSION);
  assert.equal(doc.schemaVersion, SUPPORTED_BACKUP_SCHEMA_VERSION);

  const json = serializeBackupDocument(doc);
  const parsed = parseAndValidateBackup(json);
  assert.deepEqual(parsed, doc);

  // Older v8 backups omitted transaction.category; parsing should default it to null.
  const legacyV8 = JSON.parse(json);
  legacyV8.schemaVersion = 8;
  delete legacyV8.data.transactions[0].category;
  const parsedLegacy = parseAndValidateBackup(JSON.stringify(legacyV8));
  assert.equal(parsedLegacy.data.transactions[0].category, null);
});

test('secret and security keys are stripped on export and rejected on import', () => {
  const data = sampleBackupData();
  data.appSettings.push(
    { key: 'security.pin_hash', value: 'secret', updatedAt: '2026-12-01T10:00:00.000Z' },
    { key: 'app_lock.biometrics', value: '1', updatedAt: '2026-12-01T10:00:00.000Z' },
  );

  assert.equal(isBlockedBackupSettingKey('security.pin_hash'), true);
  assert.equal(isBlockedBackupSettingKey('privacy.enabled'), false);

  const exported = createBackupDocument({
    exportedAt: '2026-12-08T00:00:00.000Z',
    data,
  });
  assert.equal(exported.data.appSettings.length, 2);

  const tampered = JSON.parse(serializeBackupDocument(exported));
  tampered.data.appSettings.push({
    key: 'pin.salt',
    value: 'abc',
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
  assert.throws(() => parseAndValidateBackup(JSON.stringify(tampered)), /not permitted/);
});

test('parseAndValidateBackup rejects invalid JSON, format, and newer versions', () => {
  const valid = createBackupDocument({
    exportedAt: '2026-12-08T00:00:00.000Z',
    data: sampleBackupData(),
  });

  assert.throws(() => parseAndValidateBackup(''), /empty/);
  assert.throws(() => parseAndValidateBackup('{bad json'), /not valid JSON/);
  assert.throws(
    () => parseAndValidateBackup(JSON.stringify({ ...valid, format: 'other' })),
    /Unsupported backup file format/,
  );
  assert.throws(
    () => parseAndValidateBackup(JSON.stringify({ ...valid, formatVersion: 2 })),
    /Unsupported backup format version/,
  );
  assert.throws(
    () => parseAndValidateBackup(JSON.stringify({ ...valid, schemaVersion: 99 })),
    /newer than supported version/,
  );
});

test('validateBackupDocument rejects relational, pairing, and constraint violations', () => {
  const makeRaw = () =>
    JSON.parse(
      serializeBackupDocument(
        createBackupDocument({
          exportedAt: '2026-12-08T00:00:00.000Z',
          data: sampleBackupData(),
        }),
      ),
    );

  // Missing source reference
  const missingSource = makeRaw();
  missingSource.data.transactions[0].sourceId = 'missing';
  assert.throws(() => parseAndValidateBackup(JSON.stringify(missingSource)), /missing source/);

  // Broken transfer (missing pair row)
  const halfTransfer = makeRaw();
  halfTransfer.data.transactions = halfTransfer.data.transactions.filter(
    (t) => t.id !== 'tx-tr-in',
  );
  assert.throws(() => parseAndValidateBackup(JSON.stringify(halfTransfer)), /exactly 2 rows/);

  // Transfer with mismatched amounts
  const unevenTransfer = makeRaw();
  unevenTransfer.data.transactions[2].amountMinor = 9999;
  assert.throws(() => parseAndValidateBackup(JSON.stringify(unevenTransfer)), /equal amounts/);

  // Expense with credit direction
  const creditExpense = makeRaw();
  creditExpense.data.transactions[0].direction = 'credit';
  assert.throws(() => parseAndValidateBackup(JSON.stringify(creditExpense)), /direction 'debit'/);

  // Reconciliation difference mismatch
  const badDiff = makeRaw();
  badDiff.data.reconciliations[0].differenceMinor = 999;
  assert.throws(() => parseAndValidateBackup(JSON.stringify(badDiff)), /differenceMinor/);

  // Invalid calendar date on EMI schedule
  const badDate = makeRaw();
  badDate.data.emiSchedules[0].startDate = '2026-02-30';
  assert.throws(() => parseAndValidateBackup(JSON.stringify(badDate)), /calendar date/);

  // Duplicate EMI occurrence payment
  const dupPayment = makeRaw();
  dupPayment.data.emiPayments.push({
    ...dupPayment.data.emiPayments[0],
    id: 'pay-2',
  });
  assert.throws(
    () => parseAndValidateBackup(JSON.stringify(dupPayment)),
    /Duplicate EMI payment/,
  );
});

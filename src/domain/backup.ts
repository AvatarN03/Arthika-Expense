/**
 * Pure versioned backup format and validator for ARTHIKA.
 *
 * Defines the portable JSON backup document (`arthika-backup` v1), secret-key
 * filtering rules, and strict validation (shape, field constraints, and
 * referential integrity) with zero React, Expo, or SQLite dependencies.
 */

export const BACKUP_FORMAT = 'arthika-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const SUPPORTED_BACKUP_SCHEMA_VERSION = 12;
export const RESTORE_POLICY = 'replace-all' as const;

export type BackupMoneySourceType = 'bank' | 'cash' | 'wallet' | 'card';
export type BackupTransactionType = 'expense' | 'income' | 'transfer' | 'adjustment';
export type BackupTransactionDirection = 'debit' | 'credit';
export type BackupEmiFrequency = 'monthly' | 'weekly' | 'quarterly';
export type BackupEmiStatus = 'active' | 'paused' | 'completed';
export type BackupReminderDirection = 'collect' | 'pay';
export type BackupReminderStatus = 'open' | 'settled';

export type BackupMoneySource = {
  id: string;
  name: string;
  type: BackupMoneySourceType;
  openingBalanceMinor: number;
  currencyCode: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BackupTransaction = {
  id: string;
  type: BackupTransactionType;
  direction: BackupTransactionDirection;
  amountMinor: number;
  sourceId: string;
  category?: string | null;
  description: string | null;
  paymentMethod: string | null;
  occurredAt: string;
  isVoided: boolean;
  transferId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BackupReconciliation = {
  id: string;
  sourceId: string;
  previousBalanceMinor: number;
  enteredBalanceMinor: number;
  differenceMinor: number;
  currencyCode: string;
  reason: string | null;
  adjustmentTransactionId: string | null;
  createdAt: string;
};

export type BackupEmiSchedule = {
  id: string;
  name: string;
  amountMinor: number;
  currencyCode: string;
  sourceId: string;
  frequency: BackupEmiFrequency;
  startDate: string;
  totalOccurrences: number | null;
  status: BackupEmiStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BackupEmiPayment = {
  id: string;
  scheduleId: string;
  occurrenceNumber: number;
  transactionId: string;
  createdAt: string;
};

export type BackupAppSetting = {
  key: string;
  value: string;
  updatedAt: string;
};

export type BackupReminder = {
  id: string;
  title: string;
  direction: BackupReminderDirection;
  amountMinor: number | null;
  currencyCode: string;
  dueDate: string;
  notes: string | null;
  notifyEnabled: boolean;
  status: BackupReminderStatus;
  settledAt: string | null;
  settledTransactionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BackupDataV1 = {
  moneySources: BackupMoneySource[];
  transactions: BackupTransaction[];
  reconciliations: BackupReconciliation[];
  emiSchedules: BackupEmiSchedule[];
  emiPayments: BackupEmiPayment[];
  appSettings: BackupAppSetting[];
  reminders?: BackupReminder[];
};

export type BackupDocumentV1 = {
  format: typeof BACKUP_FORMAT;
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  schemaVersion: number;
  exportedAt: string;
  data: BackupDataV1;
};

export type BackupSummary = {
  exportedAt: string;
  schemaVersion: number;
  sourceCount: number;
  transactionCount: number;
  reconciliationCount: number;
  emiScheduleCount: number;
  emiPaymentCount: number;
  settingCount: number;
  reminderCount: number;
};

const BLOCKED_SETTING_KEY_PATTERN =
  /(^|[._-])(pin|secret|passcode|password|salt|hash|biometric|biometrics|auth|security|auto_lock|autolock)([._-]|$)/i;

const SOURCE_TYPES = new Set<string>(['bank', 'cash', 'wallet', 'card']);
const TRANSACTION_TYPES = new Set<string>(['expense', 'income', 'transfer', 'adjustment']);
const TRANSACTION_DIRECTIONS = new Set<string>(['debit', 'credit']);
const EMI_FREQUENCIES = new Set<string>(['monthly', 'weekly', 'quarterly']);
const EMI_STATUSES = new Set<string>(['active', 'paused', 'completed']);
const REMINDER_DIRECTIONS = new Set<string>(['collect', 'pay']);
const REMINDER_STATUSES = new Set<string>(['open', 'settled']);

/**
 * Returns true if an `app_settings` key is reserved for security/authentication
 * material and must never be exported or imported in a portable backup.
 */
export function isBlockedBackupSettingKey(key: string): boolean {
  return BLOCKED_SETTING_KEY_PATTERN.test(key.trim());
}

/**
 * Filters out any disallowed security/secret keys from an `app_settings` list.
 */
export function sanitizeAppSettingsForBackup(
  settings: readonly BackupAppSetting[],
): BackupAppSetting[] {
  return settings
    .filter((entry) => !isBlockedBackupSettingKey(entry.key))
    .map((entry) => ({ ...entry }));
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function asArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }
  return value;
}

function assertNonEmptyText(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || value.includes('\0')) {
    throw new Error(`${label} must be a non-empty string.`);
  }
  return value;
}

function assertOptionalText(value: unknown, label: string): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || !value.trim() || value.includes('\0')) {
    throw new Error(`${label} must be null or a non-empty string.`);
  }
  return value;
}

function assertBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}

function assertSafeInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer.`);
  }
  return value;
}

function assertPositiveSafeInteger(value: unknown, label: string): number {
  const num = assertSafeInteger(value, label);
  if (num < 1) {
    throw new Error(`${label} must be a positive safe integer.`);
  }
  return num;
}

function assertCurrencyCode(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
    throw new Error(`${label} must be three uppercase letters.`);
  }
  return value;
}

function assertUtcIsoTimestamp(value: unknown, label: string): string {
  if (
    typeof value !== 'string' ||
    value.length !== 24 ||
    !value.endsWith('Z') ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new Error(`${label} must be a 24-character UTC ISO timestamp.`);
  }
  return value;
}

function assertIsoTimestamp(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || Number.isNaN(Date.parse(value))) {
    throw new Error(`${label} must be a valid ISO timestamp.`);
  }
  return value;
}

function assertYyyyMmDdDate(value: unknown, label: string): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} must be a valid YYYY-MM-DD date.`);
  }
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() + 1 !== m ||
    parsed.getUTCDate() !== d
  ) {
    throw new Error(`${label} must be a valid calendar date.`);
  }
  return value;
}

function validateMoneySource(raw: unknown, index: number): BackupMoneySource {
  const label = `moneySources[${index}]`;
  const rec = asRecord(raw, label);
  const type = assertNonEmptyText(rec.type, `${label}.type`);
  if (!SOURCE_TYPES.has(type)) {
    throw new Error(`${label}.type is invalid.`);
  }
  return {
    id: assertNonEmptyText(rec.id, `${label}.id`),
    name: assertNonEmptyText(rec.name, `${label}.name`),
    type: type as BackupMoneySourceType,
    openingBalanceMinor: assertSafeInteger(
      rec.openingBalanceMinor,
      `${label}.openingBalanceMinor`,
    ),
    currencyCode: assertCurrencyCode(rec.currencyCode, `${label}.currencyCode`),
    isArchived: assertBoolean(rec.isArchived, `${label}.isArchived`),
    createdAt: assertIsoTimestamp(rec.createdAt, `${label}.createdAt`),
    updatedAt: assertIsoTimestamp(rec.updatedAt, `${label}.updatedAt`),
  };
}

function validateTransaction(raw: unknown, index: number): BackupTransaction {
  const label = `transactions[${index}]`;
  const rec = asRecord(raw, label);
  const type = assertNonEmptyText(rec.type, `${label}.type`);
  if (!TRANSACTION_TYPES.has(type)) {
    throw new Error(`${label}.type is invalid.`);
  }
  const direction = assertNonEmptyText(rec.direction, `${label}.direction`);
  if (!TRANSACTION_DIRECTIONS.has(direction)) {
    throw new Error(`${label}.direction is invalid.`);
  }
  if (type === 'expense' && direction !== 'debit') {
    throw new Error(`${label} expense must have direction 'debit'.`);
  }
  const transferId = assertOptionalText(rec.transferId, `${label}.transferId`);
  if (type === 'transfer' && transferId === null) {
    throw new Error(`${label} transfer must include a transferId.`);
  }
  return {
    id: assertNonEmptyText(rec.id, `${label}.id`),
    type: type as BackupTransactionType,
    direction: direction as BackupTransactionDirection,
    amountMinor: assertPositiveSafeInteger(rec.amountMinor, `${label}.amountMinor`),
    sourceId: assertNonEmptyText(rec.sourceId, `${label}.sourceId`),
    category:
      rec.category === undefined ? null : assertOptionalText(rec.category, `${label}.category`),
    description: assertOptionalText(rec.description, `${label}.description`),
    paymentMethod: assertOptionalText(rec.paymentMethod, `${label}.paymentMethod`),
    occurredAt: assertUtcIsoTimestamp(rec.occurredAt, `${label}.occurredAt`),
    isVoided: assertBoolean(rec.isVoided, `${label}.isVoided`),
    transferId,
    createdAt: assertUtcIsoTimestamp(rec.createdAt, `${label}.createdAt`),
    updatedAt: assertUtcIsoTimestamp(rec.updatedAt, `${label}.updatedAt`),
  };
}

function validateReconciliation(raw: unknown, index: number): BackupReconciliation {
  const label = `reconciliations[${index}]`;
  const rec = asRecord(raw, label);
  const previousBalanceMinor = assertSafeInteger(
    rec.previousBalanceMinor,
    `${label}.previousBalanceMinor`,
  );
  const enteredBalanceMinor = assertSafeInteger(
    rec.enteredBalanceMinor,
    `${label}.enteredBalanceMinor`,
  );
  const differenceMinor = assertSafeInteger(rec.differenceMinor, `${label}.differenceMinor`);
  if (enteredBalanceMinor - previousBalanceMinor !== differenceMinor) {
    throw new Error(`${label}.differenceMinor does not match entered minus previous balance.`);
  }
  const adjustmentTransactionId = assertOptionalText(
    rec.adjustmentTransactionId,
    `${label}.adjustmentTransactionId`,
  );
  if (differenceMinor === 0 && adjustmentTransactionId !== null) {
    throw new Error(`${label} cannot link an adjustment when differenceMinor is zero.`);
  }
  return {
    id: assertNonEmptyText(rec.id, `${label}.id`),
    sourceId: assertNonEmptyText(rec.sourceId, `${label}.sourceId`),
    previousBalanceMinor,
    enteredBalanceMinor,
    differenceMinor,
    currencyCode: assertCurrencyCode(rec.currencyCode, `${label}.currencyCode`),
    reason: assertOptionalText(rec.reason, `${label}.reason`),
    adjustmentTransactionId,
    createdAt: assertUtcIsoTimestamp(rec.createdAt, `${label}.createdAt`),
  };
}

function validateEmiSchedule(raw: unknown, index: number): BackupEmiSchedule {
  const label = `emiSchedules[${index}]`;
  const rec = asRecord(raw, label);
  const frequency = assertNonEmptyText(rec.frequency, `${label}.frequency`);
  if (!EMI_FREQUENCIES.has(frequency)) {
    throw new Error(`${label}.frequency is invalid.`);
  }
  const status = assertNonEmptyText(rec.status, `${label}.status`);
  if (!EMI_STATUSES.has(status)) {
    throw new Error(`${label}.status is invalid.`);
  }
  const totalOccurrences =
    rec.totalOccurrences === null
      ? null
      : assertPositiveSafeInteger(rec.totalOccurrences, `${label}.totalOccurrences`);

  return {
    id: assertNonEmptyText(rec.id, `${label}.id`),
    name: assertNonEmptyText(rec.name, `${label}.name`),
    amountMinor: assertPositiveSafeInteger(rec.amountMinor, `${label}.amountMinor`),
    currencyCode: assertCurrencyCode(rec.currencyCode, `${label}.currencyCode`),
    sourceId: assertNonEmptyText(rec.sourceId, `${label}.sourceId`),
    frequency: frequency as BackupEmiFrequency,
    startDate: assertYyyyMmDdDate(rec.startDate, `${label}.startDate`),
    totalOccurrences,
    status: status as BackupEmiStatus,
    notes: assertOptionalText(rec.notes, `${label}.notes`),
    createdAt: assertUtcIsoTimestamp(rec.createdAt, `${label}.createdAt`),
    updatedAt: assertUtcIsoTimestamp(rec.updatedAt, `${label}.updatedAt`),
  };
}

function validateEmiPayment(raw: unknown, index: number): BackupEmiPayment {
  const label = `emiPayments[${index}]`;
  const rec = asRecord(raw, label);
  return {
    id: assertNonEmptyText(rec.id, `${label}.id`),
    scheduleId: assertNonEmptyText(rec.scheduleId, `${label}.scheduleId`),
    occurrenceNumber: assertPositiveSafeInteger(
      rec.occurrenceNumber,
      `${label}.occurrenceNumber`,
    ),
    transactionId: assertNonEmptyText(rec.transactionId, `${label}.transactionId`),
    createdAt: assertUtcIsoTimestamp(rec.createdAt, `${label}.createdAt`),
  };
}

function validateAppSetting(raw: unknown, index: number): BackupAppSetting {
  const label = `appSettings[${index}]`;
  const rec = asRecord(raw, label);
  const key = assertNonEmptyText(rec.key, `${label}.key`);
  if (isBlockedBackupSettingKey(key)) {
    throw new Error(`${label}.key '${key}' is not permitted in backups.`);
  }
  if (typeof rec.value !== 'string' || rec.value.includes('\0')) {
    throw new Error(`${label}.value must be a string.`);
  }
  return {
    key,
    value: rec.value,
    updatedAt: assertUtcIsoTimestamp(rec.updatedAt, `${label}.updatedAt`),
  };
}

function validateReminder(raw: unknown, index: number): BackupReminder {
  const label = `reminders[${index}]`;
  const rec = asRecord(raw, label);
  const direction = assertNonEmptyText(rec.direction, `${label}.direction`);
  if (!REMINDER_DIRECTIONS.has(direction)) {
    throw new Error(`${label}.direction '${direction}' is invalid.`);
  }
  const status = assertNonEmptyText(rec.status, `${label}.status`);
  if (!REMINDER_STATUSES.has(status)) {
    throw new Error(`${label}.status '${status}' is invalid.`);
  }
  const amountMinor =
    rec.amountMinor === null || rec.amountMinor === undefined
      ? null
      : assertPositiveSafeInteger(rec.amountMinor, `${label}.amountMinor`);
  const settledAt =
    rec.settledAt === null || rec.settledAt === undefined
      ? null
      : assertUtcIsoTimestamp(rec.settledAt, `${label}.settledAt`);
  const settledTransactionId = assertOptionalText(
    rec.settledTransactionId,
    `${label}.settledTransactionId`,
  );
  if (typeof rec.notifyEnabled !== 'boolean') {
    throw new Error(`${label}.notifyEnabled must be a boolean.`);
  }

  return {
    id: assertNonEmptyText(rec.id, `${label}.id`),
    title: assertNonEmptyText(rec.title, `${label}.title`),
    direction: direction as BackupReminderDirection,
    amountMinor,
    currencyCode: assertCurrencyCode(rec.currencyCode, `${label}.currencyCode`),
    dueDate: assertYyyyMmDdDate(rec.dueDate, `${label}.dueDate`),
    notes: assertOptionalText(rec.notes, `${label}.notes`),
    notifyEnabled: rec.notifyEnabled,
    status: status as BackupReminderStatus,
    settledAt,
    settledTransactionId,
    createdAt: assertUtcIsoTimestamp(rec.createdAt, `${label}.createdAt`),
    updatedAt: assertUtcIsoTimestamp(rec.updatedAt, `${label}.updatedAt`),
  };
}

function collectUniqueIds<T extends { id: string }>(items: readonly T[], label: string): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (ids.has(item.id)) {
      throw new Error(`Duplicate id '${item.id}' in ${label}.`);
    }
    ids.add(item.id);
  }
  return ids;
}

/**
 * Validates an untrusted backup payload (object or parsed JSON) for format,
 * schema version compatibility, field constraints, secret exclusion, and
 * cross-table relational integrity.
 */
export function validateBackupDocument(input: unknown): BackupDocumentV1 {
  const root = asRecord(input, 'Backup document');
  if (root.format !== BACKUP_FORMAT) {
    throw new Error('Unsupported backup file format.');
  }
  if (root.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new Error(`Unsupported backup format version: ${String(root.formatVersion)}.`);
  }

  const schemaVersion = assertPositiveSafeInteger(root.schemaVersion, 'schemaVersion');
  if (schemaVersion > SUPPORTED_BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Backup schema version ${schemaVersion} is newer than supported version ${SUPPORTED_BACKUP_SCHEMA_VERSION}.`,
    );
  }

  const exportedAt = assertUtcIsoTimestamp(root.exportedAt, 'exportedAt');
  const rawData = asRecord(root.data, 'Backup data');

  const moneySources = asArray(rawData.moneySources, 'data.moneySources').map(validateMoneySource);
  const transactions = asArray(rawData.transactions, 'data.transactions').map(validateTransaction);
  const reconciliations = asArray(rawData.reconciliations, 'data.reconciliations').map(
    validateReconciliation,
  );
  const emiSchedules = asArray(rawData.emiSchedules, 'data.emiSchedules').map(validateEmiSchedule);
  const emiPayments = asArray(rawData.emiPayments, 'data.emiPayments').map(validateEmiPayment);
  const appSettings = asArray(rawData.appSettings, 'data.appSettings').map(validateAppSetting);
  const reminders =
    rawData.reminders === undefined
      ? []
      : asArray(rawData.reminders, 'data.reminders').map(validateReminder);

  const sourceIds = collectUniqueIds(moneySources, 'moneySources');
  const transactionIds = collectUniqueIds(transactions, 'transactions');
  collectUniqueIds(reconciliations, 'reconciliations');
  const scheduleIds = collectUniqueIds(emiSchedules, 'emiSchedules');
  collectUniqueIds(emiPayments, 'emiPayments');
  collectUniqueIds(reminders, 'reminders');

  const settingKeys = new Set<string>();
  for (const setting of appSettings) {
    if (settingKeys.has(setting.key)) {
      throw new Error(`Duplicate key '${setting.key}' in appSettings.`);
    }
    settingKeys.add(setting.key);
  }

  const transferGroups = new Map<string, BackupTransaction[]>();
  for (const tx of transactions) {
    if (!sourceIds.has(tx.sourceId)) {
      throw new Error(`Transaction '${tx.id}' references missing source '${tx.sourceId}'.`);
    }
    if (tx.type === 'transfer' && tx.transferId !== null) {
      const group = transferGroups.get(tx.transferId) ?? [];
      group.push(tx);
      transferGroups.set(tx.transferId, group);
    }
  }

  for (const [transferId, rows] of transferGroups) {
    if (rows.length !== 2) {
      throw new Error(`Transfer '${transferId}' must have exactly 2 rows.`);
    }
    const [first, second] = rows;
    if (first.direction === second.direction) {
      throw new Error(`Transfer '${transferId}' must pair one debit and one credit.`);
    }
    if (first.amountMinor !== second.amountMinor) {
      throw new Error(`Transfer '${transferId}' rows must have equal amounts.`);
    }
    if (first.sourceId === second.sourceId) {
      throw new Error(`Transfer '${transferId}' must reference two distinct sources.`);
    }
  }

  for (const rec of reconciliations) {
    if (!sourceIds.has(rec.sourceId)) {
      throw new Error(`Reconciliation '${rec.id}' references missing source '${rec.sourceId}'.`);
    }
    if (rec.adjustmentTransactionId !== null && !transactionIds.has(rec.adjustmentTransactionId)) {
      throw new Error(
        `Reconciliation '${rec.id}' references missing adjustment transaction '${rec.adjustmentTransactionId}'.`,
      );
    }
  }

  for (const schedule of emiSchedules) {
    if (!sourceIds.has(schedule.sourceId)) {
      throw new Error(
        `EMI schedule '${schedule.id}' references missing source '${schedule.sourceId}'.`,
      );
    }
  }

  const paidOccurrenceKeys = new Set<string>();
  for (const payment of emiPayments) {
    if (!scheduleIds.has(payment.scheduleId)) {
      throw new Error(
        `EMI payment '${payment.id}' references missing schedule '${payment.scheduleId}'.`,
      );
    }
    if (!transactionIds.has(payment.transactionId)) {
      throw new Error(
        `EMI payment '${payment.id}' references missing transaction '${payment.transactionId}'.`,
      );
    }
    const key = `${payment.scheduleId}\0${payment.occurrenceNumber}`;
    if (paidOccurrenceKeys.has(key)) {
      throw new Error(
        `Duplicate EMI payment for schedule '${payment.scheduleId}' occurrence ${payment.occurrenceNumber}.`,
      );
    }
    paidOccurrenceKeys.add(key);
  }

  for (const reminder of reminders) {
    if (
      reminder.settledTransactionId !== null &&
      !transactionIds.has(reminder.settledTransactionId)
    ) {
      throw new Error(
        `Reminder '${reminder.id}' references missing transaction '${reminder.settledTransactionId}'.`,
      );
    }
  }

  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion,
    exportedAt,
    data: {
      moneySources,
      transactions,
      reconciliations,
      emiSchedules,
      emiPayments,
      appSettings,
      reminders,
    },
  };
}

/**
 * Parses a raw JSON string and validates it as a `BackupDocumentV1`.
 */
export function parseAndValidateBackup(rawJson: string): BackupDocumentV1 {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    throw new Error('Backup file is empty.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  return validateBackupDocument(parsed);
}

/**
 * Builds and validates a `BackupDocumentV1` envelope ready for serialization.
 */
export function createBackupDocument(input: {
  schemaVersion?: number;
  exportedAt?: string;
  data: BackupDataV1;
}): BackupDocumentV1 {
  return validateBackupDocument({
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: input.schemaVersion ?? SUPPORTED_BACKUP_SCHEMA_VERSION,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    data: {
      ...input.data,
      appSettings: sanitizeAppSettingsForBackup(input.data.appSettings),
    },
  });
}

export function serializeBackupDocument(doc: BackupDocumentV1): string {
  const validated = validateBackupDocument(doc);
  return JSON.stringify(validated, null, 2);
}

export function summarizeBackupDocument(doc: BackupDocumentV1): BackupSummary {
  return {
    exportedAt: doc.exportedAt,
    schemaVersion: doc.schemaVersion,
    sourceCount: doc.data.moneySources.length,
    transactionCount: doc.data.transactions.length,
    reconciliationCount: doc.data.reconciliations.length,
    emiScheduleCount: doc.data.emiSchedules.length,
    emiPaymentCount: doc.data.emiPayments.length,
    settingCount: doc.data.appSettings.length,
    reminderCount: doc.data.reminders?.length ?? 0,
  };
}

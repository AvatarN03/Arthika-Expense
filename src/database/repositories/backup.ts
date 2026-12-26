import {
  createBackupDocument,
  parseAndValidateBackup,
  sanitizeAppSettingsForBackup,
  summarizeBackupDocument,
  validateBackupDocument,
  type BackupAppSetting,
  type BackupDocumentV1,
  type BackupEmiFrequency,
  type BackupEmiPayment,
  type BackupEmiSchedule,
  type BackupEmiStatus,
  type BackupMoneySource,
  type BackupMoneySourceType,
  type BackupReconciliation,
  type BackupReminder,
  type BackupReminderDirection,
  type BackupReminderStatus,
  type BackupSummary,
  type BackupTransaction,
  type BackupTransactionDirection,
  type BackupTransactionType,
} from '../../domain/backup';
import type { DatabaseClient } from '../client';

type RawSourceRow = {
  id: string;
  name: string;
  type: BackupMoneySourceType;
  opening_balance_minor: number;
  currency_code: string;
  is_archived: number;
  created_at: string;
  updated_at: string;
};

type RawTransactionRow = {
  id: string;
  type: BackupTransactionType;
  direction: BackupTransactionDirection;
  amount_minor: number;
  source_id: string;
  category: string | null;
  description: string | null;
  payment_method: string | null;
  occurred_at: string;
  is_voided: number;
  transfer_id: string | null;
  created_at: string;
  updated_at: string;
};

type RawReconciliationRow = {
  id: string;
  source_id: string;
  previous_balance_minor: number;
  entered_balance_minor: number;
  difference_minor: number;
  currency_code: string;
  reason: string | null;
  adjustment_transaction_id: string | null;
  created_at: string;
};

type RawEmiScheduleRow = {
  id: string;
  name: string;
  amount_minor: number;
  currency_code: string;
  source_id: string;
  frequency: BackupEmiFrequency;
  start_date: string;
  total_occurrences: number | null;
  status: BackupEmiStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type RawEmiPaymentRow = {
  id: string;
  schedule_id: string;
  occurrence_number: number;
  transaction_id: string;
  created_at: string;
};

type RawAppSettingRow = {
  key: string;
  value: string;
  updated_at: string;
};

type RawReminderRow = {
  id: string;
  title: string;
  direction: BackupReminderDirection;
  amount_minor: number | null;
  currency_code: string;
  due_date: string;
  notes: string | null;
  notify_enabled: number;
  status: BackupReminderStatus;
  settled_at: string | null;
  settled_transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * Reads and validates full local database snapshots for backup export.
 */
export function createBackupRepository(client: DatabaseClient) {
  return {
    exportDocument(options?: { exportedAt?: string }): Promise<BackupDocumentV1> {
      return client.transaction(async (session) => {
        const versionRow = await session.getFirstAsync<{ user_version: number }>(
          'PRAGMA user_version',
        );
        const schemaVersion = versionRow?.user_version;
        if (
          schemaVersion === undefined ||
          !Number.isSafeInteger(schemaVersion) ||
          schemaVersion < 1
        ) {
          throw new Error('Unable to read database schema version for backup.');
        }

        const [
          sourceRows,
          transactionRows,
          reconciliationRows,
          emiScheduleRows,
          emiPaymentRows,
          appSettingRows,
          reminderRows,
        ] = await Promise.all([
          session.getAllAsync<RawSourceRow>(
            `SELECT id, name, type, opening_balance_minor, currency_code, is_archived, created_at, updated_at
             FROM money_sources
             ORDER BY created_at ASC, id ASC`,
          ),
          session.getAllAsync<RawTransactionRow>(
            `SELECT id, type, direction, amount_minor, source_id, category, description,
                    payment_method, occurred_at, is_voided, transfer_id, created_at, updated_at
             FROM transactions
             ORDER BY occurred_at ASC, created_at ASC, id ASC`,
          ),
          session.getAllAsync<RawReconciliationRow>(
            `SELECT id, source_id, previous_balance_minor, entered_balance_minor, difference_minor,
                    currency_code, reason, adjustment_transaction_id, created_at
             FROM reconciliations
             ORDER BY created_at ASC, id ASC`,
          ),
          session.getAllAsync<RawEmiScheduleRow>(
            `SELECT id, name, amount_minor, currency_code, source_id, frequency, start_date,
                    total_occurrences, status, notes, created_at, updated_at
             FROM emi_schedules
             ORDER BY created_at ASC, id ASC`,
          ),
          session.getAllAsync<RawEmiPaymentRow>(
            `SELECT id, schedule_id, occurrence_number, transaction_id, created_at
             FROM emi_payments
             ORDER BY created_at ASC, id ASC`,
          ),
          session.getAllAsync<RawAppSettingRow>(
            `SELECT key, value, updated_at
             FROM app_settings
             ORDER BY key ASC`,
          ),
          schemaVersion >= 12
            ? session.getAllAsync<RawReminderRow>(
                `SELECT id, title, direction, amount_minor, currency_code, due_date, notes,
                        notify_enabled, status, settled_at, settled_transaction_id, created_at, updated_at
                 FROM reminders
                 ORDER BY created_at ASC, id ASC`,
              )
            : Promise.resolve([] as RawReminderRow[]),
        ]);

        const moneySources: BackupMoneySource[] = sourceRows.map((row) => ({
          id: row.id,
          name: row.name,
          type: row.type,
          openingBalanceMinor: row.opening_balance_minor,
          currencyCode: row.currency_code,
          isArchived: row.is_archived === 1,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }));

        const transactions: BackupTransaction[] = transactionRows.map((row) => ({
          id: row.id,
          type: row.type,
          direction: row.direction,
          amountMinor: row.amount_minor,
          sourceId: row.source_id,
          category: row.category ?? null,
          description: row.description,
          paymentMethod: row.payment_method,
          occurredAt: row.occurred_at,
          isVoided: row.is_voided === 1,
          transferId: row.transfer_id,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }));

        const reconciliations: BackupReconciliation[] = reconciliationRows.map((row) => ({
          id: row.id,
          sourceId: row.source_id,
          previousBalanceMinor: row.previous_balance_minor,
          enteredBalanceMinor: row.entered_balance_minor,
          differenceMinor: row.difference_minor,
          currencyCode: row.currency_code,
          reason: row.reason,
          adjustmentTransactionId: row.adjustment_transaction_id,
          createdAt: row.created_at,
        }));

        const emiSchedules: BackupEmiSchedule[] = emiScheduleRows.map((row) => ({
          id: row.id,
          name: row.name,
          amountMinor: row.amount_minor,
          currencyCode: row.currency_code,
          sourceId: row.source_id,
          frequency: row.frequency,
          startDate: row.start_date,
          totalOccurrences: row.total_occurrences,
          status: row.status,
          notes: row.notes,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }));

        const emiPayments: BackupEmiPayment[] = emiPaymentRows.map((row) => ({
          id: row.id,
          scheduleId: row.schedule_id,
          occurrenceNumber: row.occurrence_number,
          transactionId: row.transaction_id,
          createdAt: row.created_at,
        }));

        const appSettings: BackupAppSetting[] = appSettingRows.map((row) => ({
          key: row.key,
          value: row.value,
          updatedAt: row.updated_at,
        }));

        const reminders: BackupReminder[] = reminderRows.map((row) => ({
          id: row.id,
          title: row.title,
          direction: row.direction,
          amountMinor: row.amount_minor ?? null,
          currencyCode: row.currency_code,
          dueDate: row.due_date,
          notes: row.notes ?? null,
          notifyEnabled: row.notify_enabled === 1,
          status: row.status,
          settledAt: row.settled_at ?? null,
          settledTransactionId: row.settled_transaction_id ?? null,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }));

        return createBackupDocument({
          schemaVersion,
          exportedAt: options?.exportedAt,
          data: {
            moneySources,
            transactions,
            reconciliations,
            emiSchedules,
            emiPayments,
            appSettings,
            reminders,
          },
        });
      });
    },

    /**
     * Validates a backup document (or raw JSON string) and replaces all local
     * SQLite data inside one atomic transaction. SecureStore secrets (PIN,
     * biometrics, auto-lock) are never modified.
     */
    async restoreDocument(input: BackupDocumentV1 | string): Promise<BackupSummary> {
      const doc =
        typeof input === 'string'
          ? parseAndValidateBackup(input)
          : validateBackupDocument(input);

      return client.transaction(async (session) => {
        const versionRow = await session.getFirstAsync<{ user_version: number }>(
          'PRAGMA user_version',
        );
        const liveVersion = versionRow?.user_version;
        if (
          liveVersion === undefined ||
          !Number.isSafeInteger(liveVersion) ||
          liveVersion < 1
        ) {
          throw new Error('Unable to read database schema version for restore.');
        }
        if (doc.schemaVersion > liveVersion) {
          throw new Error(
            `Backup schema version ${doc.schemaVersion} is newer than this database version (${liveVersion}).`,
          );
        }

        // Delete children before parents to satisfy RESTRICT foreign keys.
        if (liveVersion >= 12) {
          await session.runAsync('DELETE FROM reminders');
        }
        await session.runAsync('DELETE FROM emi_payments');
        await session.runAsync('DELETE FROM emi_schedules');
        await session.runAsync('DELETE FROM reconciliations');
        await session.runAsync('DELETE FROM transactions');
        await session.runAsync('DELETE FROM money_sources');
        await session.runAsync('DELETE FROM app_settings');

        // Insert parents before children in foreign-key order.
        for (const source of doc.data.moneySources) {
          await session.runAsync(
            `INSERT INTO money_sources
               (id, name, type, opening_balance_minor, currency_code, is_archived, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            source.id,
            source.name,
            source.type,
            source.openingBalanceMinor,
            source.currencyCode,
            source.isArchived ? 1 : 0,
            source.createdAt,
            source.updatedAt,
          );
        }

        for (const tx of doc.data.transactions) {
          await session.runAsync(
            `INSERT INTO transactions
               (id, type, direction, amount_minor, source_id, category, description, payment_method,
                occurred_at, created_at, updated_at, is_voided, transfer_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            tx.id,
            tx.type,
            tx.direction,
            tx.amountMinor,
            tx.sourceId,
            tx.category ?? null,
            tx.description,
            tx.paymentMethod,
            tx.occurredAt,
            tx.createdAt,
            tx.updatedAt,
            tx.isVoided ? 1 : 0,
            tx.transferId,
          );
        }

        for (const rec of doc.data.reconciliations) {
          await session.runAsync(
            `INSERT INTO reconciliations
               (id, source_id, previous_balance_minor, entered_balance_minor, difference_minor,
                currency_code, reason, adjustment_transaction_id, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            rec.id,
            rec.sourceId,
            rec.previousBalanceMinor,
            rec.enteredBalanceMinor,
            rec.differenceMinor,
            rec.currencyCode,
            rec.reason,
            rec.adjustmentTransactionId,
            rec.createdAt,
          );
        }

        for (const schedule of doc.data.emiSchedules) {
          await session.runAsync(
            `INSERT INTO emi_schedules
               (id, name, amount_minor, currency_code, source_id, frequency, start_date,
                total_occurrences, status, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            schedule.id,
            schedule.name,
            schedule.amountMinor,
            schedule.currencyCode,
            schedule.sourceId,
            schedule.frequency,
            schedule.startDate,
            schedule.totalOccurrences,
            schedule.status,
            schedule.notes,
            schedule.createdAt,
            schedule.updatedAt,
          );
        }

        for (const payment of doc.data.emiPayments) {
          await session.runAsync(
            `INSERT INTO emi_payments
               (id, schedule_id, occurrence_number, transaction_id, created_at)
             VALUES (?, ?, ?, ?, ?)`,
            payment.id,
            payment.scheduleId,
            payment.occurrenceNumber,
            payment.transactionId,
            payment.createdAt,
          );
        }

        const safeSettings = sanitizeAppSettingsForBackup(doc.data.appSettings);
        for (const setting of safeSettings) {
          await session.runAsync(
            `INSERT INTO app_settings (key, value, updated_at)
             VALUES (?, ?, ?)`,
            setting.key,
            setting.value,
            setting.updatedAt,
          );
        }

        if (liveVersion >= 12) {
          for (const reminder of doc.data.reminders ?? []) {
            await session.runAsync(
              `INSERT INTO reminders
                 (id, title, direction, amount_minor, currency_code, due_date, notes,
                  notify_enabled, status, settled_at, settled_transaction_id, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              reminder.id,
              reminder.title,
              reminder.direction,
              reminder.amountMinor,
              reminder.currencyCode,
              reminder.dueDate,
              reminder.notes,
              reminder.notifyEnabled ? 1 : 0,
              reminder.status,
              reminder.settledAt,
              reminder.settledTransactionId,
              reminder.createdAt,
              reminder.updatedAt,
            );
          }
        }

        return summarizeBackupDocument(doc);
      });
    },
  };
}

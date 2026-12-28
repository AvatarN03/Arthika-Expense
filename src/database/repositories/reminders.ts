import { buildVoidCorrection } from '../../domain/correction';
import { assertValidYyyyMmDd } from '../../lib/date';
import {
  assertCurrencyCode,
  normalizeOptionalText,
  normalizePositiveAmount,
  normalizeRequiredText,
} from '../../lib/validation';
import type { DatabaseClient } from '../client';

export type PersonalReminderDirection = 'collect' | 'pay';
export type PersonalReminderStatus = 'open' | 'settled';

export type PersonalReminder = {
  id: string;
  title: string;
  direction: PersonalReminderDirection;
  amountMinor: number | null;
  currencyCode: string;
  dueDate: string;
  notes: string | null;
  notifyEnabled: boolean;
  status: PersonalReminderStatus;
  settledAt: string | null;
  settledTransactionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreatePersonalReminder = {
  title: string;
  direction: PersonalReminderDirection;
  amountMinor?: number | null;
  currencyCode: string;
  dueDate: string;
  notes?: string | null;
  notifyEnabled?: boolean;
};

export type UpdatePersonalReminder = {
  title: string;
  direction: PersonalReminderDirection;
  amountMinor?: number | null;
  currencyCode: string;
  dueDate: string;
  notes?: string | null;
  notifyEnabled?: boolean;
};

type ReminderRow = {
  id: string;
  title: string;
  direction: PersonalReminderDirection;
  amount_minor: number | null;
  currency_code: string;
  due_date: string;
  notes: string | null;
  notify_enabled: number;
  status: PersonalReminderStatus;
  settled_at: string | null;
  settled_transaction_id: string | null;
  created_at: string;
  updated_at: string;
};

const columns = [
  'id',
  'title',
  'direction',
  'amount_minor',
  'currency_code',
  'due_date',
  'notes',
  'notify_enabled',
  'status',
  'settled_at',
  'settled_transaction_id',
  'created_at',
  'updated_at',
].join(', ');

function fromRow(row: ReminderRow): PersonalReminder {
  return {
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
  };
}

function normalizeDirection(direction: string): PersonalReminderDirection {
  if (direction !== 'collect' && direction !== 'pay') {
    throw new Error('Reminder direction must be collect or pay.');
  }
  return direction;
}

function normalizeFields(input: CreatePersonalReminder | UpdatePersonalReminder) {
  const title = normalizeRequiredText(input.title, 'Reminder title');
  const direction = normalizeDirection(input.direction);
  const amountMinor =
    input.amountMinor === undefined || input.amountMinor === null
      ? null
      : normalizePositiveAmount(input.amountMinor, 'Reminder amount');
  assertCurrencyCode(input.currencyCode);
  assertValidYyyyMmDd(input.dueDate, 'Due date');
  const notes = normalizeOptionalText(input.notes, 'Notes');
  const notifyEnabled = input.notifyEnabled ?? true;
  return {
    title,
    direction,
    amountMinor,
    currencyCode: input.currencyCode,
    dueDate: input.dueDate,
    notes,
    notifyEnabled,
  };
}

/** SQLite repository for one-time personal Collect / Pay reminders. */
export function createReminderRepository(client: DatabaseClient) {
  return {
    async list(options?: {
      status?: PersonalReminderStatus;
      direction?: PersonalReminderDirection;
    }): Promise<PersonalReminder[]> {
      const conditions: string[] = [];
      const params: string[] = [];
      if (options?.status) {
        conditions.push('status = ?');
        params.push(options.status);
      }
      if (options?.direction) {
        conditions.push('direction = ?');
        params.push(normalizeDirection(options.direction));
      }
      const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
      const rows = await client.withSession((session) =>
        session.getAllAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders${where}
           ORDER BY status ASC, due_date ASC, created_at DESC, id DESC`,
          ...params,
        ),
      );
      return rows.map(fromRow);
    },

    async getById(id: string): Promise<PersonalReminder | null> {
      const normalizedId = normalizeRequiredText(id, 'Reminder ID');
      const row = await client.withSession((session) =>
        session.getFirstAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders WHERE id = ?`,
          normalizedId,
        ),
      );
      return row ? fromRow(row) : null;
    },

    async create(input: CreatePersonalReminder): Promise<PersonalReminder> {
      const fields = normalizeFields(input);
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const result = await session.runAsync(
          `INSERT INTO reminders
             (title, direction, amount_minor, currency_code, due_date, notes,
              notify_enabled, status, settled_at, settled_transaction_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'open', NULL, NULL, ?, ?)`,
          fields.title,
          fields.direction,
          fields.amountMinor,
          fields.currencyCode,
          fields.dueDate,
          fields.notes,
          fields.notifyEnabled ? 1 : 0,
          timestamp,
          timestamp,
        );
        const row = await session.getFirstAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders WHERE rowid = ?`,
          result.lastInsertRowId,
        );
        if (!row) throw new Error('Unable to read the created reminder.');
        return fromRow(row);
      });
    },

    async update(id: string, input: UpdatePersonalReminder): Promise<PersonalReminder> {
      const normalizedId = normalizeRequiredText(id, 'Reminder ID');
      const fields = normalizeFields(input);
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const result = await session.runAsync(
          `UPDATE reminders
           SET title = ?, direction = ?, amount_minor = ?, currency_code = ?,
               due_date = ?, notes = ?, notify_enabled = ?, updated_at = ?
           WHERE id = ?`,
          fields.title,
          fields.direction,
          fields.amountMinor,
          fields.currencyCode,
          fields.dueDate,
          fields.notes,
          fields.notifyEnabled ? 1 : 0,
          timestamp,
          normalizedId,
        );
        if (result.changes !== 1) throw new Error('Reminder not found.');
        const row = await session.getFirstAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders WHERE id = ?`,
          normalizedId,
        );
        if (!row) throw new Error('Unable to read the updated reminder.');
        return fromRow(row);
      });
    },

    /**
     * Marks a reminder settled. Optionally records a matching income (for
     * `collect`) or expense (for `pay`) transaction inside the same SQLite
     * transaction when `recordSourceId` is provided.
     */
    async markSettled(
      id: string,
      options?: { recordSourceId?: string | null },
    ): Promise<PersonalReminder> {
      const normalizedId = normalizeRequiredText(id, 'Reminder ID');
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const existing = await session.getFirstAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders WHERE id = ?`,
          normalizedId,
        );
        if (!existing) throw new Error('Reminder not found.');
        if (existing.status === 'settled') {
          throw new Error('This reminder is already settled.');
        }

        let linkedTransactionId: string | null = null;
        if (options?.recordSourceId) {
          if (existing.amount_minor === null || existing.amount_minor <= 0) {
            throw new Error('Add an amount before logging this reminder as a transaction.');
          }
          const sourceId = normalizeRequiredText(options.recordSourceId, 'Source ID');
          const source = await session.getFirstAsync<{ id: string; currency_code: string }>(
            'SELECT id, currency_code FROM money_sources WHERE id = ? AND is_archived = 0',
            sourceId,
          );
          if (!source) throw new Error('The selected money source is unavailable.');
          if (source.currency_code !== existing.currency_code) {
            throw new Error(
              `Cannot log a ${existing.currency_code} reminder into a ${source.currency_code} source. Choose a ${existing.currency_code} source.`,
            );
          }

          const txType = existing.direction === 'collect' ? 'income' : 'expense';
          const txDirection = existing.direction === 'collect' ? 'credit' : 'debit';
          const txResult = await session.runAsync(
            `INSERT INTO transactions
               (type, direction, amount_minor, source_id, category, description,
                payment_method, occurred_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
            txType,
            txDirection,
            existing.amount_minor,
            sourceId,
            existing.direction === 'collect' ? 'Refund' : 'Other',
            existing.direction === 'collect'
              ? `Collected: ${existing.title}`
              : `Paid: ${existing.title}`,
            timestamp,
            timestamp,
            timestamp,
          );
          const createdTx = await session.getFirstAsync<{ id: string }>(
            'SELECT id FROM transactions WHERE rowid = ?',
            txResult.lastInsertRowId,
          );
          linkedTransactionId = createdTx?.id ?? null;
        }

        await session.runAsync(
          `UPDATE reminders
           SET status = 'settled', settled_at = ?, settled_transaction_id = ?, updated_at = ?
           WHERE id = ?`,
          timestamp,
          linkedTransactionId,
          timestamp,
          normalizedId,
        );
        const updated = await session.getFirstAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders WHERE id = ?`,
          normalizedId,
        );
        if (!updated) throw new Error('Unable to read the settled reminder.');
        return fromRow(updated);
      });
    },

    async reopen(
      id: string,
      options?: { reverseLinkedTransaction?: boolean },
    ): Promise<PersonalReminder> {
      const normalizedId = normalizeRequiredText(id, 'Reminder ID');
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const existing = await session.getFirstAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders WHERE id = ?`,
          normalizedId,
        );
        if (!existing) throw new Error('Reminder not found.');

        if (options?.reverseLinkedTransaction && existing.settled_transaction_id) {
          const txRow = await session.getFirstAsync<{
            id: string;
            type: 'expense' | 'income' | 'transfer' | 'adjustment';
            direction: 'debit' | 'credit';
            amount_minor: number;
            source_id: string;
            is_voided: number;
            description: string | null;
          }>(
            `SELECT id, type, direction, amount_minor, source_id, is_voided, description
             FROM transactions WHERE id = ?`,
            existing.settled_transaction_id,
          );
          if (txRow && txRow.is_voided === 0) {
            const correction = buildVoidCorrection(
              {
                id: txRow.id,
                type: txRow.type,
                direction: txRow.direction,
                amountMinor: txRow.amount_minor,
                isVoided: false,
                description: txRow.description,
              },
              'Reminder reopened',
            );
            await session.runAsync(
              'UPDATE transactions SET is_voided = 1, updated_at = ? WHERE id = ?',
              timestamp,
              txRow.id,
            );
            await session.runAsync(
              `INSERT INTO transactions
                 (type, direction, amount_minor, source_id, category, description,
                  payment_method, occurred_at, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              'adjustment',
              correction.reversalDirection,
              correction.amountMinor,
              txRow.source_id,
              null,
              `Reversal: ${correction.reason}`,
              null,
              timestamp,
              timestamp,
              timestamp,
            );
          }
        }

        await session.runAsync(
          `UPDATE reminders
           SET status = 'open', settled_at = NULL, settled_transaction_id = NULL, updated_at = ?
           WHERE id = ?`,
          timestamp,
          normalizedId,
        );
        const updated = await session.getFirstAsync<ReminderRow>(
          `SELECT ${columns} FROM reminders WHERE id = ?`,
          normalizedId,
        );
        if (!updated) throw new Error('Unable to read the reopened reminder.');
        return fromRow(updated);
      });
    },

    async remove(id: string): Promise<void> {
      const normalizedId = normalizeRequiredText(id, 'Reminder ID');
      await client.transaction(async (session) => {
        await session.runAsync('DELETE FROM reminders WHERE id = ?', normalizedId);
      });
    },
  };
}

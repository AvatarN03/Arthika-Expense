import { UNCATEGORIZED_FILTER_KEY } from '../../domain/activity-filter';
import { buildVoidCorrection } from '../../domain/correction';
import { validateExpense } from '../../domain/expense';
import { transferLedgerEffects, validateTransfer } from '../../domain/transfer';
import {
  normalizeIsoInstant,
  normalizeOptionalText,
  normalizePositiveAmount,
  normalizeRequiredText,
} from '../../lib/validation';
import type { DatabaseClient, DatabaseSession } from '../client';

export type TransactionType = 'expense' | 'income' | 'transfer' | 'adjustment';
export type TransactionDirection = 'debit' | 'credit';

export type Transaction = {
  id: string;
  type: TransactionType;
  direction: TransactionDirection;
  amountMinor: number;
  sourceId: string;
  category: string | null;
  description: string | null;
  paymentMethod: string | null;
  occurredAt: string;
  isVoided: boolean;
  transferId: string | null;
  createdAt: string;
  updatedAt: string;
};

type BaseCreateTransaction = {
  amountMinor: number;
  sourceId: string;
  occurredAt: string;
};

export type CreateExpense = BaseCreateTransaction & {
  category?: string | null;
  description?: string | null;
  paymentMethod?: string | null;
};

export type CreateIncome = BaseCreateTransaction & {
  category?: string | null;
  description?: string | null;
  paymentMethod?: string | null;
};

export type CreateAdjustment = BaseCreateTransaction & {
  direction: TransactionDirection;
  description: string;
};

export type CreateTransfer = BaseCreateTransaction & {
  toSourceId: string;
  description?: string | null;
};

export type UpdateTransactionMetadata = {
  description?: string | null;
  category?: string | null;
  paymentMethod?: string | null;
};

/**
 * A recorded EMI instalment payment: which occurrence of which schedule was
 * paid, and the expense transaction that settled it. The expense row is created
 * as part of the same atomic write, so the link always references a settled debit.
 */
export type EmiPayment = {
  id: string;
  scheduleId: string;
  occurrenceNumber: number;
  transactionId: string;
  createdAt: string;
};

export type CreateEmiPayment = {
  scheduleId: string;
  occurrenceNumber: number;
  amountMinor: number;
  occurredAt: string;
  description?: string | null;
};

export type ListTransactionOptions = {
  sourceId?: string;
  type?: TransactionType;
  category?: string;
  limit?: number;
};

export type ListTransactionsByRangeOptions = {
  fromIso?: string;
  toIso?: string;
  type?: TransactionType;
  sourceId?: string;
  category?: string;
  query?: string;
  includeVoided?: boolean;
  limit?: number;
  offset?: number;
};

export type TransactionLedgerEntry = {
  sourceId: string;
  direction: TransactionDirection;
  amountMinor: number;
};

type TransactionRow = {
  id: string;
  type: TransactionType;
  direction: TransactionDirection;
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

type LedgerRow = {
  source_id: string;
  direction: TransactionDirection;
  amount_minor: number;
};

type EmiPaymentRow = {
  id: string;
  schedule_id: string;
  occurrence_number: number;
  transaction_id: string;
  created_at: string;
};

type NormalizedTransaction = {
  type: 'expense' | 'income' | 'adjustment';
  direction: TransactionDirection;
  amountMinor: number;
  sourceId: string;
  category: string | null;
  description: string | null;
  paymentMethod: string | null;
  occurredAt: string;
};

const columns = [
  'id', 'type', 'direction', 'amount_minor', 'source_id', 'category', 'description',
  'payment_method', 'occurred_at', 'is_voided', 'transfer_id', 'created_at', 'updated_at',
].join(', ');

function fromRow(row: TransactionRow): Transaction {
  return {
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
    transferId: row.transfer_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isAutomaticReversal(transaction: Transaction): boolean {
  if (transaction.type !== 'adjustment') return false;
  const desc = transaction.description ?? '';
  return desc.startsWith('Voided: ') || desc.startsWith('Reversal: ');
}

function escapeSqlLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function normalizeOccurrenceNumber(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error('EMI occurrence number must be a positive safe integer.');
  }
  return value;
}

function normalizeBase(input: BaseCreateTransaction) {
  return {
    amountMinor: normalizePositiveAmount(input.amountMinor, 'Transaction amount'),
    sourceId: normalizeRequiredText(input.sourceId, 'Source ID'),
    occurredAt: normalizeIsoInstant(input.occurredAt, 'Transaction time'),
  };
}

const emiPaymentColumns = [
  'id', 'schedule_id', 'occurrence_number', 'transaction_id', 'created_at',
].join(', ');

function fromEmiPayment(row: EmiPaymentRow): EmiPayment {
  return {
    id: row.id,
    scheduleId: row.schedule_id,
    occurrenceNumber: row.occurrence_number,
    transactionId: row.transaction_id,
    createdAt: row.created_at,
  };
}

async function find(session: DatabaseSession, id: string): Promise<Transaction | null> {
  const row = await session.getFirstAsync<TransactionRow>(
    `SELECT ${columns} FROM transactions WHERE id = ?`, id,
  );
  return row ? fromRow(row) : null;
}

async function insert(
  client: DatabaseClient,
  input: NormalizedTransaction,
): Promise<Transaction> {
  return client.transaction(async (session) => {
    const source = await session.getFirstAsync<{ id: string }>(
      'SELECT id FROM money_sources WHERE id = ? AND is_archived = 0', input.sourceId,
    );
    if (!source) throw new Error('The selected money source is unavailable.');

    const timestamp = new Date().toISOString();
    const result = await session.runAsync(
      `INSERT INTO transactions
        (type, direction, amount_minor, source_id, category, description, payment_method,
         occurred_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.type, input.direction, input.amountMinor, input.sourceId,
      input.category, input.description, input.paymentMethod, input.occurredAt,
      timestamp, timestamp,
    );
    const row = await session.getFirstAsync<TransactionRow>(
      `SELECT ${columns} FROM transactions WHERE rowid = ?`, result.lastInsertRowId,
    );
    if (!row) throw new Error('Unable to read the created transaction.');
    return fromRow(row);
  });
}

/** Ledger write and query repository enforcing domain invariants and void-and-reverse history. */
export function createTransactionRepository(client: DatabaseClient) {
  return {
    createExpense(input: CreateExpense): Promise<Transaction> {
      const expense = validateExpense(input);
      return insert(client, {
        type: 'expense',
        direction: 'debit',
        amountMinor: expense.amountMinor,
        sourceId: expense.sourceId,
        category: expense.category,
        description: expense.description,
        paymentMethod: expense.paymentMethod,
        occurredAt: expense.occurredAt,
      });
    },

    createIncome(input: CreateIncome): Promise<Transaction> {
      const income = validateExpense(input);
      return insert(client, {
        type: 'income',
        direction: 'credit',
        amountMinor: income.amountMinor,
        sourceId: income.sourceId,
        category: income.category,
        description: income.description,
        paymentMethod: income.paymentMethod,
        occurredAt: income.occurredAt,
      });
    },

    createAdjustment(input: CreateAdjustment): Promise<Transaction> {
      const base = normalizeBase(input);
      if (input.direction !== 'debit' && input.direction !== 'credit') {
        throw new Error('Adjustment direction must be debit or credit.');
      }
      return insert(client, {
        ...base,
        type: 'adjustment',
        direction: input.direction,
        category: null,
        description: normalizeRequiredText(input.description, 'Adjustment explanation'),
        paymentMethod: null,
      });
    },

    /**
     * Persists both sides of a transfer as two transaction rows (one debit, one
     * credit) in a single queued transaction. Both rows share a `transfer_id`
     * linking them, so either both exist or neither does.
     */
    async createTransfer(input: CreateTransfer): Promise<Transaction[]> {
      const transfer = validateTransfer({
        fromSourceId: input.sourceId,
        toSourceId: input.toSourceId,
        amountMinor: input.amountMinor,
        occurredAt: input.occurredAt,
      });
      const description = normalizeOptionalText(input.description, 'Description');
      return client.transaction(async (session) => {
        const debitEffect = transferLedgerEffects(transfer).debit;
        const creditEffect = transferLedgerEffects(transfer).credit;

        const sources = await session.getAllAsync<{ id: string; currency_code: string }>(
          'SELECT id, currency_code FROM money_sources WHERE id IN (?, ?) AND is_archived = 0',
          transfer.fromSourceId, transfer.toSourceId,
        );
        const fromSource = sources.find((s) => s.id === transfer.fromSourceId);
        const toSource = sources.find((s) => s.id === transfer.toSourceId);
        if (!fromSource || !toSource) {
          throw new Error('Both transfer sources must be available and not archived.');
        }
        if (fromSource.currency_code !== toSource.currency_code) {
          throw new Error(
            `Cannot transfer directly between ${fromSource.currency_code} and ${toSource.currency_code}. Choose sources with the same currency.`,
          );
        }

        const timestamp = new Date().toISOString();
        const insertSide = async (effect: { sourceId: string; direction: TransactionDirection }) => {
          const result = await session.runAsync(
            `INSERT INTO transactions
              (type, direction, amount_minor, source_id, description, payment_method,
               occurred_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            'transfer', effect.direction, transfer.amountMinor, effect.sourceId,
            description, null, transfer.occurredAt, timestamp, timestamp,
          );
          return result.lastInsertRowId;
        };

        const debitRowId = await insertSide(debitEffect);
        const creditRowId = await insertSide(creditEffect);

        // Link both rows to the same transfer_id (the debit row's own id).
        const debitRow = await session.getFirstAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions WHERE rowid = ?`, debitRowId,
        );
        if (!debitRow) throw new Error('Unable to read the transfer debit row.');
        const transferId = debitRow.id;
        await session.runAsync(
          'UPDATE transactions SET transfer_id = ? WHERE rowid IN (?, ?)',
          transferId, debitRowId, creditRowId,
        );

        const rows = await session.getAllAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions WHERE rowid IN (?, ?)`, debitRowId, creditRowId,
        );
        return rows.map(fromRow);
      });
    },

    /**
     * Records an EMI instalment payment as an expense transaction plus its
     * payment link, in a single queued transaction. Either both rows exist or
     * neither does; the unique (schedule_id, occurrence_number) index is the
     * final guard against double-posting the same instalment.
     */
    async createEmiPayment(input: CreateEmiPayment): Promise<{
      payment: EmiPayment;
      transaction: Transaction;
    }> {
      const normalizedOccurrenceNumber = normalizeOccurrenceNumber(input.occurrenceNumber);
      const normalizedAmountMinor = normalizePositiveAmount(input.amountMinor, 'Transaction amount');
      const occurredAt = normalizeIsoInstant(input.occurredAt, 'Transaction time');
      const description = normalizeOptionalText(input.description, 'Description');

      return client.transaction(async (session) => {
        const existing = await session.getFirstAsync<{ id: string }>(
          'SELECT id FROM emi_payments WHERE schedule_id = ? AND occurrence_number = ?',
          input.scheduleId, normalizedOccurrenceNumber,
        );
        if (existing) throw new Error('This EMI instalment is already paid.');

        const schedule = await session.getFirstAsync<{ source_id: string }>(
          'SELECT source_id FROM emi_schedules WHERE id = ?',
          input.scheduleId,
        );
        if (!schedule) throw new Error('The selected EMI schedule is unavailable.');
        const sourceId = schedule.source_id;
        const source = await session.getFirstAsync<{ id: string }>(
          'SELECT id FROM money_sources WHERE id = ? AND is_archived = 0',
          sourceId,
        );
        if (!source) throw new Error('The selected money source is unavailable.');

        const timestamp = new Date().toISOString();
        const expenseResult = await session.runAsync(
          `INSERT INTO transactions
            (type, direction, amount_minor, source_id, category, description, payment_method,
             occurred_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          'expense', 'debit', normalizedAmountMinor, sourceId,
          'EMI', description, null, occurredAt, timestamp, timestamp,
        );
        const expenseRow = await session.getFirstAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions WHERE rowid = ?`, expenseResult.lastInsertRowId,
        );
        if (!expenseRow) throw new Error('Unable to read the created transaction.');

        const paymentResult = await session.runAsync(
          `INSERT INTO emi_payments
             (schedule_id, occurrence_number, transaction_id, created_at)
            VALUES (?, ?, ?, ?)`,
          input.scheduleId, normalizedOccurrenceNumber, expenseRow.id, timestamp,
        );
        const paymentRow = await session.getFirstAsync<EmiPaymentRow>(
          `SELECT ${emiPaymentColumns} FROM emi_payments WHERE rowid = ?`,
          paymentResult.lastInsertRowId,
        );
        if (!paymentRow) throw new Error('Unable to read the EMI payment.');

        return {
          payment: fromEmiPayment(paymentRow),
          transaction: fromRow(expenseRow),
        };
      });
    },

    getById(id: string): Promise<Transaction | null> {
      return client.withSession((session) => find(session, id));
    },

    /**
     * Lists the EMI payments recorded for one schedule, newest first. The
     * screen uses this to derive which occurrences have been paid.
     */
    async listEmiPayments(scheduleId: string): Promise<EmiPayment[]> {
      const normalizedScheduleId = normalizeRequiredText(scheduleId, 'EMI schedule ID');
      return client.withSession(async (session) => {
        const rows = await session.getAllAsync<EmiPaymentRow>(
          `SELECT ${emiPaymentColumns} FROM emi_payments WHERE schedule_id = ?
           ORDER BY created_at DESC, id DESC`,
          normalizedScheduleId,
        );
        return rows.map(fromEmiPayment);
      });
    },

    /**
     * Undoes a recorded EMI instalment payment atomically: removes the
     * `emi_payments` link so the occurrence becomes unpaid again, marks the
     * linked expense voided, and creates a reversing credit adjustment.
     */
    async undoEmiPayment(input: {
      scheduleId: string;
      occurrenceNumber: number;
    }): Promise<void> {
      const normalizedScheduleId = normalizeRequiredText(input.scheduleId, 'Schedule ID');
      const normalizedOccurrence = normalizeOccurrenceNumber(input.occurrenceNumber);
      return client.transaction(async (session) => {
        const payment = await session.getFirstAsync<EmiPaymentRow>(
          `SELECT ${emiPaymentColumns} FROM emi_payments
           WHERE schedule_id = ? AND occurrence_number = ?`,
          normalizedScheduleId,
          normalizedOccurrence,
        );
        if (!payment) {
          throw new Error('This EMI instalment is not marked as paid.');
        }

        await session.runAsync(
          'DELETE FROM emi_payments WHERE id = ?',
          payment.id,
        );

        const txRow = await session.getFirstAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions WHERE id = ?`,
          payment.transaction_id,
        );
        if (!txRow) return;
        const original = fromRow(txRow);
        if (original.isVoided) return;

        const correction = buildVoidCorrection(original, 'EMI marked unpaid');
        const timestamp = new Date().toISOString();
        await session.runAsync(
          'UPDATE transactions SET is_voided = 1, updated_at = ? WHERE id = ?',
          timestamp,
          original.id,
        );
        await session.runAsync(
          `INSERT INTO transactions
            (type, direction, amount_minor, source_id, category, description,
             payment_method, occurred_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          'adjustment',
          correction.reversalDirection,
          correction.amountMinor,
          original.sourceId,
          null,
          `Reversal: ${correction.reason}`,
          null,
          timestamp,
          timestamp,
          timestamp,
        );
      });
    },

    /**
     * Lists all recorded EMI payments across schedules, newest first.
     */
    async listAllEmiPayments(): Promise<EmiPayment[]> {
      return client.withSession(async (session) => {
        const rows = await session.getAllAsync<EmiPaymentRow>(
          `SELECT ${emiPaymentColumns} FROM emi_payments
           ORDER BY created_at DESC, id DESC`,
        );
        return rows.map(fromEmiPayment);
      });
    },

    /**
     * Updates non-financial metadata on an active, non-reversal transaction.
     * Financial fields (`amount_minor`, `source_id`, `type`, `direction`,
     * `occurred_at`) remain immutable; use void-and-reverse to change them.
     * For transfers, both paired legs are updated atomically.
     */
    async updateMetadata(
      id: string,
      input: UpdateTransactionMetadata,
    ): Promise<Transaction> {
      const normalizedId = normalizeRequiredText(id, 'Transaction ID');
      return client.transaction(async (session) => {
        const original = await find(session, normalizedId);
        if (!original) {
          throw new Error('The selected transaction is unavailable.');
        }
        if (original.isVoided) {
          throw new Error('Voided transactions cannot be edited.');
        }
        if (isAutomaticReversal(original)) {
          throw new Error('Reversal entries cannot be edited.');
        }

        const nextDescription =
          input.description !== undefined
            ? normalizeOptionalText(input.description, 'Description')
            : original.description;
        if (original.type === 'adjustment' && nextDescription === null) {
          throw new Error('Adjustment note cannot be blank.');
        }

        const supportsCategoryAndMethod =
          original.type === 'expense' || original.type === 'income';
        const nextCategory = supportsCategoryAndMethod
          ? input.category !== undefined
            ? normalizeOptionalText(input.category, 'Category')
            : original.category
          : original.category;
        const nextPaymentMethod = supportsCategoryAndMethod
          ? input.paymentMethod !== undefined
            ? normalizeOptionalText(input.paymentMethod, 'Payment method')
            : original.paymentMethod
          : original.paymentMethod;

        const timestamp = new Date().toISOString();
        if (original.type === 'transfer' && original.transferId) {
          await session.runAsync(
            `UPDATE transactions
             SET description = ?, updated_at = ?
             WHERE transfer_id = ? AND is_voided = 0`,
            nextDescription,
            timestamp,
            original.transferId,
          );
        } else {
          await session.runAsync(
            `UPDATE transactions
             SET description = ?, category = ?, payment_method = ?, updated_at = ?
             WHERE id = ?`,
            nextDescription,
            nextCategory,
            nextPaymentMethod,
            timestamp,
            normalizedId,
          );
        }

        const updated = await find(session, normalizedId);
        if (!updated) throw new Error('Unable to read the updated transaction.');
        return updated;
      });
    },

    /**
     * Voids a transaction and creates an equal-and-opposite reversing entry in
     * the same queued transaction. For transfers, both paired legs sharing
     * `transfer_id` are voided and reversed atomically so total balance stays
     * net-zero. The originals are retained for the audit trail.
     */
    async voidTransaction(id: string, reason?: string | null): Promise<{
      voided: Transaction;
      reversal: Transaction;
      pairedVoided?: Transaction;
      pairedReversal?: Transaction;
    }> {
      const normalizedId = normalizeRequiredText(id, 'Transaction ID');
      return client.transaction(async (session) => {
        const row = await session.getFirstAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions WHERE id = ?`, normalizedId,
        );
        if (!row) throw new Error('The selected transaction is unavailable.');
        const original = fromRow(row);
        if (original.isVoided) {
          throw new Error('This transaction is already voided.');
        }
        const isTransfer = original.type === 'transfer';
        let pairedOriginal: Transaction | null = null;
        if (isTransfer) {
          if (!original.transferId) {
            throw new Error('Transfer pair is incomplete and cannot be voided safely.');
          }
          const pairedRow = await session.getFirstAsync<TransactionRow>(
            `SELECT ${columns} FROM transactions
             WHERE transfer_id = ? AND id != ? AND is_voided = 0`,
            original.transferId,
            normalizedId,
          );
          if (!pairedRow) {
            throw new Error('Transfer pair is incomplete and cannot be voided safely.');
          }
          pairedOriginal = fromRow(pairedRow);
        }

        const correction = buildVoidCorrection(
          {
            id: original.id,
            type: original.type,
            direction: original.direction,
            amountMinor: original.amountMinor,
            isVoided: original.isVoided,
            description: original.description,
          },
          reason,
          { allowTransferLeg: isTransfer },
        );

        const timestamp = new Date().toISOString();
        const updated = await session.runAsync(
          'UPDATE transactions SET is_voided = 1, updated_at = ? WHERE id = ? AND is_voided = 0',
          timestamp, normalizedId,
        );
        if (updated.changes !== 1) throw new Error('This transaction is already voided.');

        const reversalResult = await session.runAsync(
          `INSERT INTO transactions
            (type, direction, amount_minor, source_id, description, payment_method,
             occurred_at, created_at, updated_at, is_voided)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          'adjustment', correction.reversalDirection, correction.amountMinor,
          original.sourceId,
          `Voided: ${correction.reason}`,
          null, original.occurredAt, timestamp, timestamp,
        );
        const reversalRow = await session.getFirstAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions WHERE rowid = ?`, reversalResult.lastInsertRowId,
        );
        if (!reversalRow) throw new Error('Unable to read the reversing entry.');

        const voidedRow = await session.getFirstAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions WHERE id = ?`, normalizedId,
        );
        if (!voidedRow) throw new Error('Unable to read the voided transaction.');

        // Keep EMI payment and reminder links consistent when voiding from Activity.
        await session.runAsync(
          'DELETE FROM emi_payments WHERE transaction_id = ?',
          normalizedId,
        );
        await session.runAsync(
          `UPDATE reminders
           SET settled_transaction_id = NULL, updated_at = ?
           WHERE settled_transaction_id = ?`,
          timestamp,
          normalizedId,
        );

        let pairedVoided: Transaction | undefined;
        let pairedReversal: Transaction | undefined;
        if (pairedOriginal) {
          const pairedCorrection = buildVoidCorrection(
            {
              id: pairedOriginal.id,
              type: pairedOriginal.type,
              direction: pairedOriginal.direction,
              amountMinor: pairedOriginal.amountMinor,
              isVoided: pairedOriginal.isVoided,
              description: pairedOriginal.description,
            },
            reason,
            { allowTransferLeg: true },
          );
          const pairedUpdated = await session.runAsync(
            'UPDATE transactions SET is_voided = 1, updated_at = ? WHERE id = ? AND is_voided = 0',
            timestamp,
            pairedOriginal.id,
          );
          if (pairedUpdated.changes !== 1) {
            throw new Error('Transfer pair is incomplete and cannot be voided safely.');
          }
          const pairedReversalResult = await session.runAsync(
            `INSERT INTO transactions
              (type, direction, amount_minor, source_id, description, payment_method,
               occurred_at, created_at, updated_at, is_voided)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
            'adjustment',
            pairedCorrection.reversalDirection,
            pairedCorrection.amountMinor,
            pairedOriginal.sourceId,
            `Voided: ${pairedCorrection.reason}`,
            null,
            pairedOriginal.occurredAt,
            timestamp,
            timestamp,
          );
          const pairedReversalRow = await session.getFirstAsync<TransactionRow>(
            `SELECT ${columns} FROM transactions WHERE rowid = ?`,
            pairedReversalResult.lastInsertRowId,
          );
          const pairedVoidedRow = await session.getFirstAsync<TransactionRow>(
            `SELECT ${columns} FROM transactions WHERE id = ?`,
            pairedOriginal.id,
          );
          if (pairedVoidedRow) pairedVoided = fromRow(pairedVoidedRow);
          if (pairedReversalRow) pairedReversal = fromRow(pairedReversalRow);
        }

        return {
          voided: fromRow(voidedRow),
          reversal: fromRow(reversalRow),
          ...(pairedVoided ? { pairedVoided } : {}),
          ...(pairedReversal ? { pairedReversal } : {}),
        };
      });
    },

    /**
     * Minimal source/direction/amount projection for balance calculation.
     * This is not the activity list and deliberately has no UI row limit.
     */
    listLedgerEntries(): Promise<TransactionLedgerEntry[]> {
      return client.withSession(async (session) => {
        const rows = await session.getAllAsync<LedgerRow>(
          'SELECT source_id, direction, amount_minor FROM transactions',
        );
        return rows.map((row) => ({
          sourceId: row.source_id,
          direction: row.direction,
          amountMinor: row.amount_minor,
        }));
      });
    },

    async list(options: ListTransactionOptions = {}): Promise<Transaction[]> {
      const limit = options.limit ?? 50;
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        throw new Error('Transaction list limit must be an integer from 1 to 100.');
      }
      const conditions: string[] = [];
      const parameters: (string | number)[] = [];
      if (options.sourceId !== undefined) {
        conditions.push('source_id = ?');
        parameters.push(normalizeRequiredText(options.sourceId, 'Source ID'));
      }
      if (options.type !== undefined) {
        if (!['expense', 'income', 'transfer', 'adjustment'].includes(options.type)) {
          throw new Error('Transaction type is invalid.');
        }
        conditions.push('type = ?');
        parameters.push(options.type);
      }
      if (options.category !== undefined) {
        conditions.push('category = ?');
        parameters.push(normalizeRequiredText(options.category, 'Category'));
      }
      const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
      const rows = await client.withSession((session) => session.getAllAsync<TransactionRow>(
        `SELECT ${columns} FROM transactions${where}
         ORDER BY occurred_at DESC, created_at DESC, id DESC LIMIT ?`,
        ...parameters, limit,
      ));
      return rows.map(fromRow);
    },

    async listByDateRange(options: ListTransactionsByRangeOptions = {}): Promise<Transaction[]> {
      const conditions: string[] = [];
      const parameters: (string | number)[] = [];
      if (options.fromIso !== undefined) {
        conditions.push('occurred_at >= ?');
        parameters.push(normalizeIsoInstant(options.fromIso, 'Transaction time'));
      }
      if (options.toIso !== undefined) {
        conditions.push('occurred_at < ?');
        parameters.push(normalizeIsoInstant(options.toIso, 'Transaction time'));
      }
      if (options.sourceId !== undefined) {
        conditions.push('source_id = ?');
        parameters.push(normalizeRequiredText(options.sourceId, 'Source ID'));
      }
      if (options.type !== undefined) {
        if (!['expense', 'income', 'transfer', 'adjustment'].includes(options.type)) {
          throw new Error('Transaction type is invalid.');
        }
        conditions.push('type = ?');
        parameters.push(options.type);
      }
      if (options.category !== undefined) {
        const normalizedCategory = normalizeRequiredText(options.category, 'Category');
        if (normalizedCategory === UNCATEGORIZED_FILTER_KEY) {
          conditions.push("type = 'expense' AND category IS NULL");
        } else {
          conditions.push('LOWER(category) = LOWER(?)');
          parameters.push(normalizedCategory);
        }
      }
      if (options.query !== undefined) {
        const normalizedQuery = options.query.trim().toLowerCase();
        if (normalizedQuery) {
          const pattern = `%${escapeSqlLike(normalizedQuery)}%`;
          conditions.push(
            `(LOWER(COALESCE(description, '')) LIKE ? ESCAPE '\\'
              OR LOWER(COALESCE(category, '')) LIKE ? ESCAPE '\\'
              OR LOWER(COALESCE(payment_method, '')) LIKE ? ESCAPE '\\'
              OR LOWER(type) LIKE ? ESCAPE '\\'
              OR EXISTS (
                SELECT 1 FROM money_sources ms
                WHERE ms.id = transactions.source_id
                  AND LOWER(ms.name) LIKE ? ESCAPE '\\'
              )
              OR printf('%.2f', amount_minor / 100.0) LIKE ? ESCAPE '\\'
              OR CAST(amount_minor / 100.0 AS TEXT) LIKE ? ESCAPE '\\')`,
          );
          parameters.push(
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
          );
        }
      }
      if (options.includeVoided === false) {
        conditions.push('is_voided = 0');
      }
      let paginationSql = '';
      if (options.limit !== undefined) {
        if (!Number.isSafeInteger(options.limit) || options.limit < 1 || options.limit > 200) {
          throw new Error('Transaction list limit must be an integer from 1 to 200.');
        }
        paginationSql += ' LIMIT ?';
        parameters.push(options.limit);
        if (options.offset !== undefined) {
          if (!Number.isSafeInteger(options.offset) || options.offset < 0) {
            throw new Error('Transaction list offset must be a non-negative integer.');
          }
          paginationSql += ' OFFSET ?';
          parameters.push(options.offset);
        }
      }
      const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
      const rows = await client.withSession((session) =>
        session.getAllAsync<TransactionRow>(
          `SELECT ${columns} FROM transactions${where}
           ORDER BY occurred_at DESC, created_at DESC, id DESC${paginationSql}`,
          ...parameters,
        ),
      );
      return rows.map(fromRow);
    },
  };
}

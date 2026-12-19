import type { DatabaseSession } from '../client';

/**
 * Expands the `transactions.type` CHECK constraint to include first-class
 * `'income'` entries (`direction = 'credit'`).
 *
 * Uses table recreation with `legacy_alter_table = ON` so existing foreign keys
 * from `reconciliations` and `emi_payments` remain bound to `transactions(id)`.
 */
export async function addIncomeTransactionType(session: DatabaseSession): Promise<void> {
  await session.execAsync(`
    PRAGMA legacy_alter_table = ON;
    ALTER TABLE transactions RENAME TO transactions_old;

    CREATE TABLE transactions (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
      type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'transfer', 'adjustment')),
      direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
      amount_minor INTEGER NOT NULL CHECK (
        typeof(amount_minor) = 'integer'
        AND amount_minor BETWEEN 1 AND 9007199254740991
      ),
      source_id TEXT NOT NULL REFERENCES money_sources(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
      description TEXT CHECK (
        description IS NULL
        OR (length(trim(description)) > 0 AND instr(description, char(0)) = 0)
      ),
      payment_method TEXT CHECK (
        payment_method IS NULL
        OR (length(trim(payment_method)) > 0 AND instr(payment_method, char(0)) = 0)
      ),
      occurred_at TEXT NOT NULL CHECK (
        length(occurred_at) = 24
        AND substr(occurred_at, 24, 1) = 'Z'
        AND julianday(occurred_at) IS NOT NULL
      ),
      created_at TEXT NOT NULL CHECK (
        length(created_at) = 24
        AND substr(created_at, 24, 1) = 'Z'
        AND julianday(created_at) IS NOT NULL
      ),
      updated_at TEXT NOT NULL CHECK (
        length(updated_at) = 24
        AND substr(updated_at, 24, 1) = 'Z'
        AND julianday(updated_at) IS NOT NULL
      ),
      is_voided INTEGER NOT NULL DEFAULT 0 CHECK (is_voided IN (0, 1)),
      transfer_id TEXT CHECK (
        transfer_id IS NULL
        OR (length(trim(transfer_id)) > 0 AND instr(transfer_id, char(0)) = 0)
      ),
      category TEXT CHECK (
        category IS NULL
        OR (length(trim(category)) > 0 AND instr(category, char(0)) = 0)
      ),
      CHECK (type <> 'expense' OR direction = 'debit'),
      CHECK (type <> 'income' OR direction = 'credit')
    );

    INSERT INTO transactions (
      id, type, direction, amount_minor, source_id, description, payment_method,
      occurred_at, created_at, updated_at, is_voided, transfer_id, category
    )
    SELECT
      id, type, direction, amount_minor, source_id, description, payment_method,
      occurred_at, created_at, updated_at, is_voided, transfer_id, category
    FROM transactions_old;

    DROP TABLE transactions_old;

    CREATE INDEX transactions_source_occurred
      ON transactions(source_id, occurred_at DESC, id DESC);
    CREATE INDEX transactions_type_occurred
      ON transactions(type, occurred_at DESC, id DESC);
    CREATE INDEX transactions_transfer_id
      ON transactions(transfer_id);
    CREATE INDEX transactions_category_occurred
      ON transactions(category, occurred_at DESC, id DESC);

    PRAGMA legacy_alter_table = OFF;
  `);
}

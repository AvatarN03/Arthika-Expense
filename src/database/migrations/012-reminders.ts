import type { DatabaseSession } from '../client';

/**
 * Adds the `reminders` table for one-time personal Collect / Pay reminders
 * displayed alongside recurring EMIs on the unified **Due** tab.
 */
export async function createRemindersTable(session: DatabaseSession): Promise<void> {
  await session.execAsync(`
    CREATE TABLE reminders (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
      title TEXT NOT NULL CHECK (length(trim(title)) > 0 AND instr(title, char(0)) = 0),
      direction TEXT NOT NULL CHECK (direction IN ('collect', 'pay')),
      amount_minor INTEGER CHECK (
        amount_minor IS NULL
        OR (typeof(amount_minor) = 'integer' AND amount_minor BETWEEN 1 AND 9007199254740991)
      ),
      currency_code TEXT NOT NULL CHECK (
        length(currency_code) = 3 AND currency_code NOT GLOB '*[^A-Z]*'
      ),
      due_date TEXT NOT NULL CHECK (
        length(due_date) = 10
        AND due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
      ),
      notes TEXT CHECK (
        notes IS NULL
        OR (length(trim(notes)) > 0 AND instr(notes, char(0)) = 0)
      ),
      notify_enabled INTEGER NOT NULL DEFAULT 1 CHECK (notify_enabled IN (0, 1)),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled')),
      settled_at TEXT CHECK (
        settled_at IS NULL
        OR (length(settled_at) = 24 AND substr(settled_at, 24, 1) = 'Z' AND julianday(settled_at) IS NOT NULL)
      ),
      settled_transaction_id TEXT REFERENCES transactions(id) ON UPDATE RESTRICT ON DELETE SET NULL,
      created_at TEXT NOT NULL CHECK (
        length(created_at) = 24 AND substr(created_at, 24, 1) = 'Z' AND julianday(created_at) IS NOT NULL
      ),
      updated_at TEXT NOT NULL CHECK (
        length(updated_at) = 24 AND substr(updated_at, 24, 1) = 'Z' AND julianday(updated_at) IS NOT NULL
      )
    );
    CREATE INDEX reminders_status_due
      ON reminders(status, due_date ASC, id ASC);
  `);
}

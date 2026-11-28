import type { DatabaseSession } from '../client';

export async function createEmiPayments(session: DatabaseSession): Promise<void> {
  // Records an EMI instalment payment: the expense transaction it produced is
  // linked from here. One payment per (schedule, occurrence) is enforced by a
  // unique index; the expense row itself is created in the same atomic write.
  await session.execAsync(`
    CREATE TABLE emi_payments (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
      schedule_id TEXT NOT NULL REFERENCES emi_schedules(id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      occurrence_number INTEGER NOT NULL CHECK (
        typeof(occurrence_number) = 'integer' AND occurrence_number > 0
      ),
      transaction_id TEXT NOT NULL REFERENCES transactions(id)
        ON UPDATE RESTRICT ON DELETE RESTRICT,
      created_at TEXT NOT NULL CHECK (
        length(created_at) = 24
        AND substr(created_at, 24, 1) = 'Z'
        AND julianday(created_at) IS NOT NULL
      )
    );
    CREATE UNIQUE INDEX emi_payments_schedule_occurrence
      ON emi_payments(schedule_id, occurrence_number);
    CREATE INDEX emi_payments_transaction
      ON emi_payments(transaction_id);
  `);
}

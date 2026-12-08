import type { DatabaseSession } from '../client';

export async function addExpenseCategory(session: DatabaseSession): Promise<void> {
  await session.execAsync(`
    ALTER TABLE transactions ADD COLUMN category TEXT CHECK (
      category IS NULL
      OR (length(trim(category)) > 0 AND instr(category, char(0)) = 0)
    );
    CREATE INDEX transactions_category_occurred
      ON transactions(category, occurred_at DESC, id DESC);
  `);
}

import type { DatabaseSession } from '../client';

/**
 * Expands the `money_sources.type` CHECK constraint to include `'card'`
 * (credit card sources). Uses `legacy_alter_table = ON` so existing foreign
 * keys from `transactions`, `reconciliations`, and `emi_schedules` stay bound
 * to `money_sources(id)`.
 */
export async function addCardMoneySourceType(session: DatabaseSession): Promise<void> {
  await session.execAsync(`
    PRAGMA legacy_alter_table = ON;
    ALTER TABLE money_sources RENAME TO money_sources_old;

    CREATE TABLE money_sources (
      id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
      name TEXT NOT NULL CHECK (length(trim(name)) > 0),
      type TEXT NOT NULL CHECK (type IN ('bank', 'cash', 'wallet', 'card')),
      opening_balance_minor INTEGER NOT NULL CHECK (
        typeof(opening_balance_minor) = 'integer'
        AND opening_balance_minor BETWEEN -9007199254740991 AND 9007199254740991
      ),
      currency_code TEXT NOT NULL CHECK (
        length(currency_code) = 3 AND currency_code NOT GLOB '*[^A-Z]*'
      ),
      is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    INSERT INTO money_sources (
      id, name, type, opening_balance_minor, currency_code, is_archived, created_at, updated_at
    )
    SELECT
      id, name, type, opening_balance_minor, currency_code, is_archived, created_at, updated_at
    FROM money_sources_old;

    DROP TABLE money_sources_old;

    CREATE INDEX money_sources_active_created
      ON money_sources(is_archived, created_at, id);

    PRAGMA legacy_alter_table = OFF;
  `);
}

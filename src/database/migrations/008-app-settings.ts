import type { DatabaseSession } from '../client';

export async function createAppSettings(session: DatabaseSession): Promise<void> {
  await session.execAsync(`
    CREATE TABLE app_settings (
      key TEXT PRIMARY KEY NOT NULL CHECK (length(trim(key)) > 0),
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL CHECK (
        length(updated_at) = 24
        AND substr(updated_at, 24, 1) = 'Z'
        AND julianday(updated_at) IS NOT NULL
      )
    );
  `);
}

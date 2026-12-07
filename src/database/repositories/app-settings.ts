import type { DatabaseSession } from '../client';

export type AppSettingRow = {
  key: string;
  value: string;
};

export function normalizeBooleanSetting(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}

export function parseBooleanSetting(raw: string | undefined, fallback: boolean): boolean {
  if (raw === '1') return true;
  if (raw === '0') return false;
  return fallback;
}

export async function readAppSetting(
  session: DatabaseSession,
  key: string,
): Promise<string | undefined> {
  const row = await session.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    key,
  );
  return row?.value;
}

export async function upsertAppSetting(
  session: DatabaseSession,
  key: string,
  value: string,
  timestamp: string,
): Promise<void> {
  await session.runAsync(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    key,
    value,
    timestamp,
  );
}

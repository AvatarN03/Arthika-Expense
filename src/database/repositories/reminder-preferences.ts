import type { DatabaseClient, DatabaseSession } from '../client';

export const ALLOWED_EMI_LEAD_DAYS = [3, 1, 0] as const;
export const ALLOWED_REMINDER_HOURS = [8, 9, 18, 20] as const;

export type ReminderPreferences = {
  emiRemindersEnabled: boolean;
  emiLeadDays: number[];
  reminderHour: number;
  shortfallAlertsEnabled: boolean;
};

export const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  emiRemindersEnabled: true,
  emiLeadDays: [3, 1, 0],
  reminderHour: 9,
  shortfallAlertsEnabled: false,
};

const KEY_EMI_ENABLED = 'reminders.emi_enabled';
const KEY_EMI_LEAD_DAYS = 'reminders.emi_lead_days';
const KEY_REMINDER_HOUR = 'reminders.hour';
const KEY_SHORTFALL_ENABLED = 'reminders.shortfall_enabled';

type SettingRow = {
  key: string;
  value: string;
};

function normalizeBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}

function normalizeReminderHour(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 23) {
    throw new Error('Reminder hour must be an integer from 0 to 23.');
  }
  return value;
}

function normalizeLeadDays(value: unknown): number[] {
  if (!Array.isArray(value)) {
    throw new Error('EMI reminder lead days must be an array.');
  }
  const unique = new Set<number>();
  for (const entry of value) {
    if (
      typeof entry !== 'number' ||
      !Number.isSafeInteger(entry) ||
      entry < 0 ||
      entry > 30
    ) {
      throw new Error('Each reminder lead day must be an integer from 0 to 30.');
    }
    unique.add(entry);
  }
  return [...unique].sort((a, b) => b - a);
}

function parseBooleanRow(raw: string | undefined, fallback: boolean): boolean {
  if (raw === '1') return true;
  if (raw === '0') return false;
  return fallback;
}

function parseHourRow(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 23) {
    return fallback;
  }
  return parsed;
}

function parseLeadDaysRow(raw: string | undefined, fallback: number[]): number[] {
  if (raw === undefined) return [...fallback];
  try {
    const parsed: unknown = JSON.parse(raw);
    return normalizeLeadDays(parsed);
  } catch {
    return [...fallback];
  }
}

async function readPreferencesInSession(session: DatabaseSession): Promise<ReminderPreferences> {
  const rows = await session.getAllAsync<SettingRow>(
    "SELECT key, value FROM app_settings WHERE key LIKE 'reminders.%'",
  );
  const map = new Map(rows.map((row) => [row.key, row.value]));

  return {
    emiRemindersEnabled: parseBooleanRow(
      map.get(KEY_EMI_ENABLED),
      DEFAULT_REMINDER_PREFERENCES.emiRemindersEnabled,
    ),
    emiLeadDays: parseLeadDaysRow(
      map.get(KEY_EMI_LEAD_DAYS),
      DEFAULT_REMINDER_PREFERENCES.emiLeadDays,
    ),
    reminderHour: parseHourRow(
      map.get(KEY_REMINDER_HOUR),
      DEFAULT_REMINDER_PREFERENCES.reminderHour,
    ),
    shortfallAlertsEnabled: parseBooleanRow(
      map.get(KEY_SHORTFALL_ENABLED),
      DEFAULT_REMINDER_PREFERENCES.shortfallAlertsEnabled,
    ),
  };
}

async function upsertSetting(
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

/**
 * Persists notification reminder preferences in the `app_settings` table.
 */
export function createReminderPreferencesRepository(client: DatabaseClient) {
  return {
    get(): Promise<ReminderPreferences> {
      return client.withSession((session) => readPreferencesInSession(session));
    },

    async save(patch: Partial<ReminderPreferences>): Promise<ReminderPreferences> {
      if (!patch || typeof patch !== 'object') {
        throw new Error('Preferences update must be an object.');
      }

      return client.transaction(async (session) => {
        const current = await readPreferencesInSession(session);
        const next: ReminderPreferences = {
          emiRemindersEnabled:
            patch.emiRemindersEnabled !== undefined
              ? normalizeBoolean(patch.emiRemindersEnabled, 'EMI reminders enabled')
              : current.emiRemindersEnabled,
          emiLeadDays:
            patch.emiLeadDays !== undefined
              ? normalizeLeadDays(patch.emiLeadDays)
              : current.emiLeadDays,
          reminderHour:
            patch.reminderHour !== undefined
              ? normalizeReminderHour(patch.reminderHour)
              : current.reminderHour,
          shortfallAlertsEnabled:
            patch.shortfallAlertsEnabled !== undefined
              ? normalizeBoolean(patch.shortfallAlertsEnabled, 'Shortfall alerts enabled')
              : current.shortfallAlertsEnabled,
        };

        const timestamp = new Date().toISOString();
        await upsertSetting(
          session,
          KEY_EMI_ENABLED,
          next.emiRemindersEnabled ? '1' : '0',
          timestamp,
        );
        await upsertSetting(
          session,
          KEY_EMI_LEAD_DAYS,
          JSON.stringify(next.emiLeadDays),
          timestamp,
        );
        await upsertSetting(
          session,
          KEY_REMINDER_HOUR,
          String(next.reminderHour),
          timestamp,
        );
        await upsertSetting(
          session,
          KEY_SHORTFALL_ENABLED,
          next.shortfallAlertsEnabled ? '1' : '0',
          timestamp,
        );

        return next;
      });
    },
  };
}

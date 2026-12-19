import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const KEY_MONTHLY_BUDGET_MINOR = 'budget.monthly_limit_minor';

/** Parses a stored monthly budget string into positive minor units, or `null` when unset. */
export function parseMonthlyBudgetMinor(raw: string | undefined): number | null {
  if (!raw || raw.trim() === '') return null;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

/**
 * Persists the optional overall monthly spending budget in `app_settings` so it
 * survives restarts and portable JSON backup/restore cycles with no schema change.
 */
export function createBudgetPreferencesRepository(client: DatabaseClient) {
  return {
    async getMonthlyLimitMinor(): Promise<number | null> {
      const raw = await client.withSession((session) =>
        readAppSetting(session, KEY_MONTHLY_BUDGET_MINOR),
      );
      return parseMonthlyBudgetMinor(raw);
    },

    async setMonthlyLimitMinor(limitMinor: number | null): Promise<number | null> {
      const timestamp = new Date().toISOString();
      if (limitMinor === null) {
        await client.transaction((session) =>
          upsertAppSetting(session, KEY_MONTHLY_BUDGET_MINOR, '', timestamp),
        );
        return null;
      }
      if (!Number.isSafeInteger(limitMinor) || limitMinor <= 0) {
        throw new Error('Monthly budget must be a positive amount.');
      }
      await client.transaction((session) =>
        upsertAppSetting(session, KEY_MONTHLY_BUDGET_MINOR, String(limitMinor), timestamp),
      );
      return limitMinor;
    },
  };
}

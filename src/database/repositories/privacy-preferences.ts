import type { DatabaseClient } from '../client';
import {
  normalizeBooleanSetting,
  parseBooleanSetting,
  readAppSetting,
  upsertAppSetting,
} from './app-settings';

export const DEFAULT_PRIVACY_ENABLED = false;
export const KEY_PRIVACY_ENABLED = 'privacy.enabled';

/**
 * Persists the global Privacy Mode preference in the `app_settings` table.
 */
export function createPrivacyPreferencesRepository(client: DatabaseClient) {
  return {
    get(): Promise<boolean> {
      return client.withSession(async (session) => {
        const raw = await readAppSetting(session, KEY_PRIVACY_ENABLED);
        return parseBooleanSetting(raw, DEFAULT_PRIVACY_ENABLED);
      });
    },

    async setEnabled(enabled: boolean): Promise<boolean> {
      const normalized = normalizeBooleanSetting(enabled, 'Privacy mode');
      const timestamp = new Date().toISOString();
      await client.transaction(async (session) => {
        await upsertAppSetting(
          session,
          KEY_PRIVACY_ENABLED,
          normalized ? '1' : '0',
          timestamp,
        );
      });
      return normalized;
    },
  };
}

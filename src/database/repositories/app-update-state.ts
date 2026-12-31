import {
  parseCachedAppUpdateRelease,
  type AppUpdateRelease,
} from '../../domain/app-update';

import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const KEY_APP_UPDATE_LAST_CHECKED_AT = 'app_update.last_checked_at';
export const KEY_APP_UPDATE_LATEST_RELEASE = 'app_update.latest_release_json';
export const KEY_APP_UPDATE_NOTIFIED_VERSION = 'app_update.notified_version';

export type AppUpdateState = {
  lastCheckedAt: string | null;
  latestRelease: AppUpdateRelease | null;
  notifiedVersion: string | null;
};

function parseTimestamp(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !Number.isFinite(Date.parse(trimmed))) return null;
  return trimmed;
}

function parseOptionalVersion(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Persists automatic app-update check state in `app_settings`:
 * - `app_update.last_checked_at`: ISO timestamp of the last successful check.
 * - `app_update.latest_release_json`: cached release payload when newer than current version.
 * - `app_update.notified_version`: latest version for which a background OS notification was sent.
 */
export function createAppUpdateStateRepository(client: DatabaseClient) {
  return {
    get(): Promise<AppUpdateState> {
      return client.withSession(async (session) => {
        const [rawLastCheckedAt, rawLatestRelease, rawNotifiedVersion] = await Promise.all([
          readAppSetting(session, KEY_APP_UPDATE_LAST_CHECKED_AT),
          readAppSetting(session, KEY_APP_UPDATE_LATEST_RELEASE),
          readAppSetting(session, KEY_APP_UPDATE_NOTIFIED_VERSION),
        ]);
        return {
          lastCheckedAt: parseTimestamp(rawLastCheckedAt),
          latestRelease: parseCachedAppUpdateRelease(rawLatestRelease),
          notifiedVersion: parseOptionalVersion(rawNotifiedVersion),
        };
      });
    },

    async recordCheckResult(input: {
      checkedAt: string;
      latestRelease: AppUpdateRelease | null;
    }): Promise<void> {
      const checkedAt = input.checkedAt.trim();
      if (!checkedAt || !Number.isFinite(Date.parse(checkedAt))) {
        throw new Error('checkedAt must be a valid ISO timestamp.');
      }
      const serializedRelease = input.latestRelease
        ? JSON.stringify(input.latestRelease)
        : '';
      await client.transaction(async (session) => {
        await upsertAppSetting(
          session,
          KEY_APP_UPDATE_LAST_CHECKED_AT,
          checkedAt,
          checkedAt,
        );
        await upsertAppSetting(
          session,
          KEY_APP_UPDATE_LATEST_RELEASE,
          serializedRelease,
          checkedAt,
        );
      });
    },

    async recordNotifiedVersion(version: string): Promise<void> {
      const normalized = version.trim();
      if (!normalized) {
        throw new Error('version must be non-empty.');
      }
      const timestamp = new Date().toISOString();
      await client.transaction(async (session) => {
        await upsertAppSetting(
          session,
          KEY_APP_UPDATE_NOTIFIED_VERSION,
          normalized,
          timestamp,
        );
      });
    },

    async clearLatestRelease(): Promise<void> {
      const timestamp = new Date().toISOString();
      await client.transaction(async (session) => {
        await upsertAppSetting(session, KEY_APP_UPDATE_LATEST_RELEASE, '', timestamp);
        await upsertAppSetting(session, KEY_APP_UPDATE_NOTIFIED_VERSION, '', timestamp);
      });
    },
  };
}

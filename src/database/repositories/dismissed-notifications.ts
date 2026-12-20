import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const KEY_DISMISSED_NOTIFICATIONS = 'notifications.dismissed_ids';
const MAX_DISMISSED_IDS = 100;

function parseDismissedIds(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string' || !item.trim()) continue;
      if (seen.has(item)) continue;
      seen.add(item);
      result.push(item);
    }
    return result.slice(-MAX_DISMISSED_IDS);
  } catch {
    return [];
  }
}

/**
 * Persists notification item IDs that the user has visited/dismissed in the
 * in-app notification drawer so they stay hidden across app reloads.
 */
export function createDismissedNotificationsRepository(client: DatabaseClient) {
  return {
    async list(): Promise<string[]> {
      return client.withSession(async (session) => {
        const raw = await readAppSetting(session, KEY_DISMISSED_NOTIFICATIONS);
        return parseDismissedIds(raw);
      });
    },

    async dismiss(id: string): Promise<string[]> {
      const trimmed = id.trim();
      if (!trimmed) return this.list();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, KEY_DISMISSED_NOTIFICATIONS);
        const existing = parseDismissedIds(raw);
        if (existing.includes(trimmed)) return existing;
        const next = [...existing, trimmed].slice(-MAX_DISMISSED_IDS);
        await upsertAppSetting(
          session,
          KEY_DISMISSED_NOTIFICATIONS,
          JSON.stringify(next),
          new Date().toISOString(),
        );
        return next;
      });
    },
  };
}

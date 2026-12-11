import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const KEY_HIDDEN_SOURCE_IDS = 'sources.hidden_ids';

export function parseHiddenSourceIds(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      result.push(trimmed);
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Persists source IDs that the user chose to hide from Home overview totals
 * and expense entry while keeping them accessible on the Sources screen.
 */
export function createSourceVisibilityRepository(client: DatabaseClient) {
  return {
    listHiddenIds(): Promise<string[]> {
      return client.withSession(async (session) => {
        const raw = await readAppSetting(session, KEY_HIDDEN_SOURCE_IDS);
        return parseHiddenSourceIds(raw);
      });
    },

    async setHidden(sourceId: string, hidden: boolean): Promise<string[]> {
      if (typeof sourceId !== 'string' || !sourceId.trim()) {
        throw new Error('Source ID is required.');
      }
      const id = sourceId.trim();
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, KEY_HIDDEN_SOURCE_IDS);
        const existing = parseHiddenSourceIds(raw);
        const next = hidden
          ? existing.includes(id)
            ? existing
            : [...existing, id]
          : existing.filter((item) => item !== id);
        await upsertAppSetting(session, KEY_HIDDEN_SOURCE_IDS, JSON.stringify(next), timestamp);
        return next;
      });
    },
  };
}

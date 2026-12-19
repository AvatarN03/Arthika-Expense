import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export type CustomListPreferencesConfig = {
  settingKey: string;
  defaults: readonly string[];
  maxLength: number;
  singularLabel: string;
  pluralLabel: string;
  /** Optional item pinned at the end of the merged list (e.g. `'Other'`). */
  tailDefault?: string;
};

/** Validates and trims a custom list item name against length and null-byte rules. */
export function normalizeCustomListItem(
  value: unknown,
  singularLabel: string,
  maxLength: number,
): string {
  if (typeof value !== 'string' || value.includes('\0')) {
    throw new Error(`${singularLabel} must be a non-empty string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`Enter a ${singularLabel.toLowerCase()}.`);
  }
  if (trimmed.length > maxLength) {
    throw new Error(`${singularLabel} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}

/** Merges built-in defaults and custom items while preserving unique case-insensitive labels. */
export function mergeCustomListItems(
  defaults: readonly string[],
  customItems: readonly string[],
  tailDefault?: string,
): string[] {
  const seen = new Set<string>();
  const base = tailDefault ? defaults.filter((item) => item !== tailDefault) : defaults;
  const sequence = tailDefault ? [...base, ...customItems, tailDefault] : [...base, ...customItems];
  const merged: string[] = [];

  for (const item of sequence) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

/** Safely parses a JSON-encoded array of custom preference items. */
export function parseCustomListItems(
  raw: string | undefined,
  defaults: readonly string[],
  maxLength: number,
): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const defaultKeys = new Set(defaults.map((item) => item.toLowerCase()));
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string' || item.includes('\0')) continue;
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > maxLength) continue;
      const key = trimmed.toLowerCase();
      if (defaultKeys.has(key) || seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Shared repository factory for user-extensible preference lists persisted as
 * JSON arrays in `app_settings` (e.g. expense categories and payment methods).
 */
export function createCustomListPreferencesRepository(
  client: DatabaseClient,
  config: CustomListPreferencesConfig,
) {
  const { settingKey, defaults, maxLength, singularLabel, pluralLabel, tailDefault } = config;

  return {
    listCustom(): Promise<string[]> {
      return client.withSession(async (session) => {
        const raw = await readAppSetting(session, settingKey);
        return parseCustomListItems(raw, defaults, maxLength);
      });
    },

    async listAll(): Promise<string[]> {
      const custom = await this.listCustom();
      return mergeCustomListItems(defaults, custom, tailDefault);
    },

    async addCustom(name: string): Promise<string[]> {
      const normalized = normalizeCustomListItem(name, singularLabel, maxLength);
      const lower = normalized.toLowerCase();
      if (defaults.some((item) => item.toLowerCase() === lower)) {
        throw new Error(`'${normalized}' is already a built-in ${pluralLabel.toLowerCase()}.`);
      }

      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, settingKey);
        const existing = parseCustomListItems(raw, defaults, maxLength);
        if (existing.some((item) => item.toLowerCase() === lower)) {
          throw new Error(`${singularLabel} '${normalized}' already exists.`);
        }
        const next = [...existing, normalized];
        await upsertAppSetting(session, settingKey, JSON.stringify(next), timestamp);
        return mergeCustomListItems(defaults, next, tailDefault);
      });
    },

    async removeCustom(name: string): Promise<string[]> {
      const normalized = normalizeCustomListItem(name, singularLabel, maxLength);
      const lower = normalized.toLowerCase();
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, settingKey);
        const existing = parseCustomListItems(raw, defaults, maxLength);
        const next = existing.filter((item) => item.toLowerCase() !== lower);
        await upsertAppSetting(session, settingKey, JSON.stringify(next), timestamp);
        return mergeCustomListItems(defaults, next, tailDefault);
      });
    },
  };
}

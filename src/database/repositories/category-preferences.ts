import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'Bills',
  'Shopping',
  'Other',
] as const;

export const KEY_CUSTOM_CATEGORIES = 'expenses.custom_categories';
export const MAX_CATEGORY_LENGTH = 40;

/** Validates and normalizes a category name before saving or querying. */
export function normalizeCategoryName(value: unknown): string {
  if (typeof value !== 'string' || value.includes('\0')) {
    throw new Error('Category name must be a non-empty string.');
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Enter a category name.');
  }
  if (trimmed.length > MAX_CATEGORY_LENGTH) {
    throw new Error(`Category name must be ${MAX_CATEGORY_LENGTH} characters or fewer.`);
  }
  return trimmed;
}

/** Merges built-in defaults and custom categories while preserving unique case-insensitive labels. */
export function mergeCategories(customCategories: readonly string[]): string[] {
  const seen = new Set<string>();
  const base = DEFAULT_EXPENSE_CATEGORIES.filter((item) => item !== 'Other');
  const merged: string[] = [];

  for (const item of [...base, ...customCategories, 'Other']) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

/** Parses stored JSON array of custom category names safely. */
export function parseCustomCategories(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const defaultKeys = new Set(DEFAULT_EXPENSE_CATEGORIES.map((item) => item.toLowerCase()));
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string' || item.includes('\0')) continue;
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > MAX_CATEGORY_LENGTH) continue;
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
 * Persists user-created expense categories in `app_settings` so custom
 * categories survive restarts and backup/restore cycles.
 */
export function createCategoryPreferencesRepository(client: DatabaseClient) {
  return {
    listCustom(): Promise<string[]> {
      return client.withSession(async (session) => {
        const raw = await readAppSetting(session, KEY_CUSTOM_CATEGORIES);
        return parseCustomCategories(raw);
      });
    },

    async listAll(): Promise<string[]> {
      const custom = await this.listCustom();
      return mergeCategories(custom);
    },

    async addCustom(name: string): Promise<string[]> {
      const normalized = normalizeCategoryName(name);
      const lower = normalized.toLowerCase();
      if (DEFAULT_EXPENSE_CATEGORIES.some((item) => item.toLowerCase() === lower)) {
        throw new Error(`'${normalized}' is already a built-in category.`);
      }

      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, KEY_CUSTOM_CATEGORIES);
        const existing = parseCustomCategories(raw);
        if (existing.some((item) => item.toLowerCase() === lower)) {
          throw new Error(`Category '${normalized}' already exists.`);
        }
        const next = [...existing, normalized];
        await upsertAppSetting(session, KEY_CUSTOM_CATEGORIES, JSON.stringify(next), timestamp);
        return mergeCategories(next);
      });
    },

    async removeCustom(name: string): Promise<string[]> {
      const normalized = normalizeCategoryName(name);
      const lower = normalized.toLowerCase();
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, KEY_CUSTOM_CATEGORIES);
        const existing = parseCustomCategories(raw);
        const next = existing.filter((item) => item.toLowerCase() !== lower);
        await upsertAppSetting(session, KEY_CUSTOM_CATEGORIES, JSON.stringify(next), timestamp);
        return mergeCategories(next);
      });
    },
  };
}

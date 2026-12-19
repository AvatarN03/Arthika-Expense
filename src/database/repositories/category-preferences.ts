import type { DatabaseClient } from '../client';
import {
  createCustomListPreferencesRepository,
  mergeCustomListItems,
} from './custom-list-preferences';

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'Bills',
  'Shopping',
  'Other',
] as const;

export const KEY_CUSTOM_CATEGORIES = 'expenses.custom_categories';
export const MAX_CATEGORY_LENGTH = 40;

/** Merges built-in defaults and custom categories while preserving unique case-insensitive labels. */
export function mergeCategories(customCategories: readonly string[]): string[] {
  return mergeCustomListItems(DEFAULT_EXPENSE_CATEGORIES, customCategories, 'Other');
}

/**
 * Persists user-created expense categories in `app_settings` so custom
 * categories survive restarts and backup/restore cycles.
 */
export function createCategoryPreferencesRepository(client: DatabaseClient) {
  return createCustomListPreferencesRepository(client, {
    settingKey: KEY_CUSTOM_CATEGORIES,
    defaults: DEFAULT_EXPENSE_CATEGORIES,
    maxLength: MAX_CATEGORY_LENGTH,
    singularLabel: 'Category name',
    pluralLabel: 'category',
    tailDefault: 'Other',
  });
}

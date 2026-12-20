import type { DatabaseClient } from '../client';
import {
  createCustomListPreferencesRepository,
  mergeCustomListItems,
} from './custom-list-preferences';

export const DEFAULT_INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Refund',
  'Gift',
  'Other',
] as const;

export const KEY_CUSTOM_INCOME_CATEGORIES = 'income.custom_categories';
export const MAX_INCOME_CATEGORY_LENGTH = 40;
export const MAX_TOTAL_INCOME_CATEGORIES = DEFAULT_INCOME_CATEGORIES.length + 2;

/** Merges built-in defaults and custom income categories while preserving unique labels. */
export function mergeIncomeCategories(customCategories: readonly string[]): string[] {
  return mergeCustomListItems(DEFAULT_INCOME_CATEGORIES, customCategories, 'Other');
}

/**
 * Persists user-created income categories in `app_settings` so custom
 * categories survive restarts and backup/restore cycles.
 */
export function createIncomeCategoryPreferencesRepository(client: DatabaseClient) {
  return createCustomListPreferencesRepository(client, {
    settingKey: KEY_CUSTOM_INCOME_CATEGORIES,
    defaults: DEFAULT_INCOME_CATEGORIES,
    maxLength: MAX_INCOME_CATEGORY_LENGTH,
    singularLabel: 'Income category name',
    pluralLabel: 'income category',
    tailDefault: 'Other',
  });
}

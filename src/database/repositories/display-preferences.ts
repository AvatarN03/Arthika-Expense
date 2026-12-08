import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const COMMON_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'] as const;

export const KEY_THEME_PREFERENCE = 'appearance.theme';
export const KEY_DEFAULT_CURRENCY = 'appearance.currency';

export type DisplayPreferences = {
  theme: ThemePreference;
  defaultCurrency: string;
};

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  theme: 'system',
  defaultCurrency: 'INR',
};

/** Validates and narrows an arbitrary value to a supported theme preference. */
export function normalizeThemePreference(value: unknown): ThemePreference {
  if (typeof value !== 'string') {
    throw new Error('Theme preference must be system, light, or dark.');
  }
  const normalized = value.trim().toLowerCase();
  if ((THEME_PREFERENCES as readonly string[]).includes(normalized)) {
    return normalized as ThemePreference;
  }
  throw new Error('Theme preference must be system, light, or dark.');
}

/** Parses a stored theme setting string with safe fallback to `'system'`. */
export function parseThemePreference(raw: string | undefined): ThemePreference {
  if (!raw) return DEFAULT_DISPLAY_PREFERENCES.theme;
  try {
    return normalizeThemePreference(raw);
  } catch {
    return DEFAULT_DISPLAY_PREFERENCES.theme;
  }
}

/** Validates and uppercases a 3-letter ISO currency code. */
export function normalizeCurrencyCode(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('Currency code must be three uppercase letters.');
  }
  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new Error('Currency code must be three uppercase letters.');
  }
  return normalized;
}

/** Parses a stored currency setting string with safe fallback to `'INR'`. */
export function parseCurrencyCode(raw: string | undefined): string {
  if (!raw) return DEFAULT_DISPLAY_PREFERENCES.defaultCurrency;
  try {
    return normalizeCurrencyCode(raw);
  } catch {
    return DEFAULT_DISPLAY_PREFERENCES.defaultCurrency;
  }
}

/**
 * Persists user appearance & display defaults (theme override and default
 * currency code) in `app_settings`.
 */
export function createDisplayPreferencesRepository(client: DatabaseClient) {
  return {
    get(): Promise<DisplayPreferences> {
      return client.withSession(async (session) => {
        const [rawTheme, rawCurrency] = await Promise.all([
          readAppSetting(session, KEY_THEME_PREFERENCE),
          readAppSetting(session, KEY_DEFAULT_CURRENCY),
        ]);
        return {
          theme: parseThemePreference(rawTheme),
          defaultCurrency: parseCurrencyCode(rawCurrency),
        };
      });
    },

    async setTheme(theme: ThemePreference): Promise<ThemePreference> {
      const normalized = normalizeThemePreference(theme);
      const timestamp = new Date().toISOString();
      await client.transaction(async (session) => {
        await upsertAppSetting(session, KEY_THEME_PREFERENCE, normalized, timestamp);
      });
      return normalized;
    },

    async setDefaultCurrency(currencyCode: string): Promise<string> {
      const normalized = normalizeCurrencyCode(currencyCode);
      const timestamp = new Date().toISOString();
      await client.transaction(async (session) => {
        await upsertAppSetting(session, KEY_DEFAULT_CURRENCY, normalized, timestamp);
      });
      return normalized;
    },
  };
}

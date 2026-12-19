import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export const COMMON_CURRENCIES = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'AED',
  'SGD',
  'AUD',
  'CAD',
  'JPY',
  'CNY',
  'CHF',
  'SAR',
  'QAR',
  'MYR',
  'THB',
  'PHP',
  'IDR',
  'KRW',
  'BRL',
  'ZAR',
] as const;

export const HOME_SNAPSHOT_TIMELINES = ['7d', 'month', 'last_month', '3m', '6m', '1y', 'all'] as const;
export type HomeSnapshotTimeline = (typeof HOME_SNAPSHOT_TIMELINES)[number];

export const KEY_THEME_PREFERENCE = 'appearance.theme';
export const KEY_DEFAULT_CURRENCY = 'appearance.currency';
export const KEY_HOME_SNAPSHOT_TIMELINE = 'appearance.home_snapshot_timeline';

export type DisplayPreferences = {
  theme: ThemePreference;
  defaultCurrency: string;
  homeSnapshotTimeline: HomeSnapshotTimeline;
};

export const DEFAULT_DISPLAY_PREFERENCES: DisplayPreferences = {
  theme: 'system',
  defaultCurrency: 'INR',
  homeSnapshotTimeline: '7d',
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

/** Validates and narrows an arbitrary value to a supported home snapshot timeline. */
export function normalizeHomeSnapshotTimeline(value: unknown): HomeSnapshotTimeline {
  if (typeof value !== 'string') {
    throw new Error('Home snapshot timeline must be 7d, month, last_month, 3m, 6m, 1y, or all.');
  }
  const normalized = value.trim().toLowerCase();
  if ((HOME_SNAPSHOT_TIMELINES as readonly string[]).includes(normalized)) {
    return normalized as HomeSnapshotTimeline;
  }
  throw new Error('Home snapshot timeline must be 7d, month, last_month, 3m, 6m, 1y, or all.');
}

/** Parses a stored home snapshot timeline setting with safe fallback to `'7d'`. */
export function parseHomeSnapshotTimeline(raw: string | undefined): HomeSnapshotTimeline {
  if (!raw) return DEFAULT_DISPLAY_PREFERENCES.homeSnapshotTimeline;
  try {
    return normalizeHomeSnapshotTimeline(raw);
  } catch {
    return DEFAULT_DISPLAY_PREFERENCES.homeSnapshotTimeline;
  }
}

/**
 * Persists user appearance & display defaults (theme override, default
 * currency code, and home expense snapshot timeline) in `app_settings`.
 */
export function createDisplayPreferencesRepository(client: DatabaseClient) {
  return {
    get(): Promise<DisplayPreferences> {
      return client.withSession(async (session) => {
        const [rawTheme, rawCurrency, rawTimeline] = await Promise.all([
          readAppSetting(session, KEY_THEME_PREFERENCE),
          readAppSetting(session, KEY_DEFAULT_CURRENCY),
          readAppSetting(session, KEY_HOME_SNAPSHOT_TIMELINE),
        ]);
        return {
          theme: parseThemePreference(rawTheme),
          defaultCurrency: parseCurrencyCode(rawCurrency),
          homeSnapshotTimeline: parseHomeSnapshotTimeline(rawTimeline),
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

    async setHomeSnapshotTimeline(
      timeline: HomeSnapshotTimeline,
    ): Promise<HomeSnapshotTimeline> {
      const normalized = normalizeHomeSnapshotTimeline(timeline);
      const timestamp = new Date().toISOString();
      await client.transaction(async (session) => {
        await upsertAppSetting(session, KEY_HOME_SNAPSHOT_TIMELINE, normalized, timestamp);
      });
      return normalized;
    },
  };
}

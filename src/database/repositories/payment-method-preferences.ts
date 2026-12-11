import type { DatabaseClient } from '../client';
import { readAppSetting, upsertAppSetting } from './app-settings';

export const DEFAULT_PAYMENT_METHODS = [
  'UPI',
  'Card',
  'Cash',
  'Bank transfer',
] as const;

export const KEY_CUSTOM_PAYMENT_METHODS = 'expenses.custom_payment_methods';
export const MAX_PAYMENT_METHOD_LENGTH = 40;

/** Validates and normalizes a payment method label before saving. */
export function normalizePaymentMethodName(value: unknown): string {
  if (typeof value !== 'string' || value.includes('\0')) {
    throw new Error('Payment method must be a non-empty string.');
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error('Enter a payment method name.');
  }
  if (trimmed.length > MAX_PAYMENT_METHOD_LENGTH) {
    throw new Error(`Payment method must be ${MAX_PAYMENT_METHOD_LENGTH} characters or fewer.`);
  }
  return trimmed;
}

/** Merges built-in and custom payment methods while preserving unique case-insensitive labels. */
export function mergePaymentMethods(customMethods: readonly string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];

  for (const item of [...DEFAULT_PAYMENT_METHODS, ...customMethods]) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

/** Parses stored JSON array of custom payment method names safely. */
export function parseCustomPaymentMethods(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const defaultKeys = new Set(DEFAULT_PAYMENT_METHODS.map((item) => item.toLowerCase()));
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string' || item.includes('\0')) continue;
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > MAX_PAYMENT_METHOD_LENGTH) continue;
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
 * Persists user-created payment methods in `app_settings` so custom
 * payment methods survive restarts and backup/restore cycles.
 */
export function createPaymentMethodPreferencesRepository(client: DatabaseClient) {
  return {
    listCustom(): Promise<string[]> {
      return client.withSession(async (session) => {
        const raw = await readAppSetting(session, KEY_CUSTOM_PAYMENT_METHODS);
        return parseCustomPaymentMethods(raw);
      });
    },

    async listAll(): Promise<string[]> {
      const custom = await this.listCustom();
      return mergePaymentMethods(custom);
    },

    async addCustom(name: string): Promise<string[]> {
      const normalized = normalizePaymentMethodName(name);
      const lower = normalized.toLowerCase();
      if (DEFAULT_PAYMENT_METHODS.some((item) => item.toLowerCase() === lower)) {
        throw new Error(`'${normalized}' is already a built-in payment method.`);
      }

      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, KEY_CUSTOM_PAYMENT_METHODS);
        const existing = parseCustomPaymentMethods(raw);
        if (existing.some((item) => item.toLowerCase() === lower)) {
          throw new Error(`Payment method '${normalized}' already exists.`);
        }
        const next = [...existing, normalized];
        await upsertAppSetting(session, KEY_CUSTOM_PAYMENT_METHODS, JSON.stringify(next), timestamp);
        return mergePaymentMethods(next);
      });
    },

    async removeCustom(name: string): Promise<string[]> {
      const normalized = normalizePaymentMethodName(name);
      const lower = normalized.toLowerCase();
      const timestamp = new Date().toISOString();
      return client.transaction(async (session) => {
        const raw = await readAppSetting(session, KEY_CUSTOM_PAYMENT_METHODS);
        const existing = parseCustomPaymentMethods(raw);
        const next = existing.filter((item) => item.toLowerCase() !== lower);
        await upsertAppSetting(session, KEY_CUSTOM_PAYMENT_METHODS, JSON.stringify(next), timestamp);
        return mergePaymentMethods(next);
      });
    },
  };
}

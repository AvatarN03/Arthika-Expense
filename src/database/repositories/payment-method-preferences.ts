import type { DatabaseClient } from '../client';
import { createCustomListPreferencesRepository } from './custom-list-preferences';

export const DEFAULT_PAYMENT_METHODS = [
  'UPI',
  'Card',
  'Cash',
  'Bank transfer',
] as const;

export const KEY_CUSTOM_PAYMENT_METHODS = 'expenses.custom_payment_methods';
export const MAX_PAYMENT_METHOD_LENGTH = 40;

/**
 * Persists user-created payment methods in `app_settings` so custom
 * payment methods survive restarts and backup/restore cycles.
 */
export function createPaymentMethodPreferencesRepository(client: DatabaseClient) {
  return createCustomListPreferencesRepository(client, {
    settingKey: KEY_CUSTOM_PAYMENT_METHODS,
    defaults: DEFAULT_PAYMENT_METHODS,
    maxLength: MAX_PAYMENT_METHOD_LENGTH,
    singularLabel: 'Payment method',
    pluralLabel: 'payment method',
  });
}

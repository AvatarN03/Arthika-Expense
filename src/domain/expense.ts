/**
 * Pure expense validation and normalization. This module must not import
 * React, Expo, SQLite, or screen code; screens and repositories call it with
 * plain values and it returns a typed, normalized expense or throws.
 *
 * An expense debits its source: the ledger amount is a positive magnitude and
 * the direction is supplied by the persistence layer. This module only checks
 * the user-facing inputs and normalizes them so a repository can store them.
 */

import { localTodayYyyyMmDd, parseValidYyyyMmDd } from '../lib/date';
import {
  normalizeIsoInstant,
  normalizeOptionalText,
  normalizePositiveAmount,
  normalizeRequiredText,
} from '../lib/validation';

export type ExpenseInput = {
  amountMinor: number;
  sourceId: string;
  occurredAt: string;
  category?: string | null;
  description?: string | null;
  paymentMethod?: string | null;
};

export type NormalizedExpense = {
  amountMinor: number;
  sourceId: string;
  occurredAt: string;
  category: string | null;
  description: string | null;
  paymentMethod: string | null;
};

export function localDateString(date: Date = new Date()): string {
  return localTodayYyyyMmDd(date);
}

/**
 * Converts a local `YYYY-MM-DD` calendar date into a canonical UTC ISO timestamp.
 * Same-day expenses preserve `referenceNow`'s time component for ordering;
 * backdated/future dates default to local noon to avoid timezone day shifts.
 */
export function buildExpenseOccurredAt(
  dateInput: string,
  referenceNow: Date = new Date(),
): string {
  if (typeof dateInput !== 'string') {
    throw new Error('Enter a valid date in YYYY-MM-DD format.');
  }
  const trimmed = dateInput.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error('Enter expense date as YYYY-MM-DD.');
  }
  const parts = parseValidYyyyMmDd(trimmed);
  if (!parts) {
    throw new Error('Enter a real calendar date.');
  }

  if (trimmed === localDateString(referenceNow)) {
    return normalizeIsoInstant(referenceNow.toISOString(), 'Expense time');
  }

  const localNoon = new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0, 0);
  return normalizeIsoInstant(localNoon.toISOString(), 'Expense time');
}

/**
 * Validates and normalizes a user-supplied expense. Returns the exact values a
 * repository should persist, or throws a descriptive error for the first
 * invalid field. This is deliberately a pure function with no I/O.
 */
export function validateExpense(input: ExpenseInput): NormalizedExpense {
  return {
    amountMinor: normalizePositiveAmount(input.amountMinor, 'Expense amount'),
    sourceId: normalizeRequiredText(input.sourceId, 'Source ID'),
    occurredAt: normalizeIsoInstant(input.occurredAt, 'Expense time'),
    category: normalizeOptionalText(input.category, 'Category'),
    description: normalizeOptionalText(input.description, 'Description'),
    paymentMethod: normalizeOptionalText(input.paymentMethod, 'Payment method'),
  };
}
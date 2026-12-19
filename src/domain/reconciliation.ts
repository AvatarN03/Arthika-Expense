/**
 * Pure reconciliation rules. This module must not import React, Expo, SQLite,
 * or screen code; screens and repositories pass plain values into it.
 *
 * Reconciliation compares a tracked balance (computed from recorded entries)
 * with the actual amount the user observes and enters. The difference is
 * applied exactly once as a debit/credit adjustment; historical transactions
 * are never rewritten or deleted.
 */

import { assertCurrencyCode, assertSafeInteger } from '../lib/validation';

export type ReconciliationInput = {
  previousBalanceMinor: number;
  enteredBalanceMinor: number;
  currencyCode: string;
};

export type ReconciliationAdjustment = {
  direction: 'debit' | 'credit';
  amountMinor: number;
};

export type ReconciliationResult = {
  previousBalanceMinor: number;
  enteredBalanceMinor: number;
  currencyCode: string;
  differenceMinor: number;
  /** The adjustment to apply, or null when the two balances already agree. */
  adjustment: ReconciliationAdjustment | null;
};

export function reconcile(input: ReconciliationInput): ReconciliationResult {
  assertSafeInteger(input.previousBalanceMinor, 'Previous balance');
  assertSafeInteger(input.enteredBalanceMinor, 'Entered balance');
  assertCurrencyCode(input.currencyCode);

  const differenceMinor = input.enteredBalanceMinor - input.previousBalanceMinor;
  if (!Number.isSafeInteger(differenceMinor)) {
    throw new Error('Reconciliation difference is outside the safe-integer range.');
  }

  let adjustment: ReconciliationAdjustment | null = null;
  if (differenceMinor > 0) {
    adjustment = { direction: 'credit', amountMinor: differenceMinor };
  } else if (differenceMinor < 0) {
    adjustment = { direction: 'debit', amountMinor: -differenceMinor };
  }

  return {
    previousBalanceMinor: input.previousBalanceMinor,
    enteredBalanceMinor: input.enteredBalanceMinor,
    currencyCode: input.currencyCode,
    differenceMinor,
    adjustment,
  };
}
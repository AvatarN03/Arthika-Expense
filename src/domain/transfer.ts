/**
 * Pure transfer rules. This module must not import React, Expo, SQLite, or
 * screen code; repositories and screens pass plain values into it.
 *
 * A transfer moves money between two owned sources. It is never an expense and
 * never changes total tracked money: the source loses `amountMinor` and the
 * destination gains the same `amountMinor`. Exactly one source and one
 * destination are required, and they must differ. The two ledger effects are
 * returned together so Phase 5.2 can persist them atomically.
 */

import {
  normalizeIsoInstant,
  normalizePositiveAmount,
  normalizeRequiredText,
} from '../lib/validation';
import type { BalanceLedgerEntry } from './balance';

export type TransferInput = {
  fromSourceId: string;
  toSourceId: string;
  amountMinor: number;
  occurredAt: string;
};

export type NormalizedTransfer = {
  fromSourceId: string;
  toSourceId: string;
  amountMinor: number;
  occurredAt: string;
};

export type TransferEffects = {
  /** Debit on the source: money leaves it. */
  debit: BalanceLedgerEntry;
  /** Credit on the destination: money arrives there. */
  credit: BalanceLedgerEntry;
};

export function validateTransfer(input: TransferInput): NormalizedTransfer {
  const fromSourceId = normalizeRequiredText(input.fromSourceId, 'Source');
  const toSourceId = normalizeRequiredText(input.toSourceId, 'Destination');
  if (fromSourceId === toSourceId) {
    throw new Error('Source and destination must be different.');
  }
  return {
    fromSourceId,
    toSourceId,
    amountMinor: normalizePositiveAmount(input.amountMinor, 'Transfer amount'),
    occurredAt: normalizeIsoInstant(input.occurredAt, 'Transfer time'),
  };
}

/**
 * Derives the two balanced ledger effects for a validated transfer: a debit on
 * the source and an equal credit on the destination. Because the amounts are
 * equal and opposite, a tracked-balance total across both sources is unchanged.
 */
export function transferLedgerEffects(transfer: NormalizedTransfer): TransferEffects {
  return {
    debit: {
      sourceId: transfer.fromSourceId,
      direction: 'debit',
      amountMinor: transfer.amountMinor,
    },
    credit: {
      sourceId: transfer.toSourceId,
      direction: 'credit',
      amountMinor: transfer.amountMinor,
    },
  };
}
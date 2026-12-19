/**
 * Pure RFC 4180 CSV serializer for ARTHIKA transactions.
 * Zero React, Expo, or SQLite dependencies.
 */

import type { MoneySource } from '../database/repositories/money-sources';
import type { Transaction } from '../database/repositories/transactions';

const CSV_HEADERS = [
  'Date',
  'Type',
  'Direction',
  'Amount',
  'Currency',
  'Source',
  'Category',
  'Payment Method',
  'Description',
  'Status',
] as const;

function escapeCsvCell(raw: string): string {
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Formats transactions into a spreadsheet-ready CSV string (major units with 2 decimals).
 */
export function transactionsToCsv(
  transactions: readonly Transaction[],
  sources: readonly MoneySource[],
): string {
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const lines: string[] = [CSV_HEADERS.join(',')];

  for (const tx of transactions) {
    const source = sourceById.get(tx.sourceId);
    const amountMajor = (tx.amountMinor / 100).toFixed(2);
    const row = [
      tx.occurredAt,
      tx.type,
      tx.direction,
      amountMajor,
      source?.currencyCode ?? '',
      source?.name ?? tx.sourceId,
      tx.category ?? '',
      tx.paymentMethod ?? '',
      tx.description ?? '',
      tx.isVoided ? 'voided' : 'active',
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }

  return lines.join('\r\n');
}

export function buildCsvExportFilename(referenceDate: Date = new Date()): string {
  const y = String(referenceDate.getFullYear()).padStart(4, '0');
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `arthika-transactions-${y}-${m}-${d}.csv`;
}

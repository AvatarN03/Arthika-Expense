import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import type { MoneySource } from '@/database/repositories/money-sources';
import type { Transaction } from '@/database/repositories/transactions';
import { buildCsvExportFilename, transactionsToCsv } from '@/domain/csv-export';

export type CsvExportResult = {
  filename: string;
  rowCount: number;
  message: string;
};

async function downloadCsvOnWeb(filename: string, contents: string): Promise<void> {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('Browser file download is unavailable in this environment.');
  }
  const blob = new Blob([contents], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Exports all transactions as a spreadsheet-ready CSV file via native share
 * sheet on mobile or file download on web.
 */
export async function exportTransactionsCsv(
  transactions: readonly Transaction[],
  sources: readonly MoneySource[],
): Promise<CsvExportResult> {
  const filename = buildCsvExportFilename();
  const csv = transactionsToCsv(transactions, sources);

  if (Platform.OS === 'web') {
    await downloadCsvOnWeb(filename, csv);
    return {
      filename,
      rowCount: transactions.length,
      message: `Downloaded ${transactions.length} transaction${transactions.length === 1 ? '' : 's'} to ${filename}.`,
    };
  }

  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(csv);

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    return {
      filename,
      rowCount: transactions.length,
      message: `Saved ${filename} to app cache (sharing is unavailable on this device).`,
    };
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Export ARTHIKA transactions (CSV)',
  });

  return {
    filename,
    rowCount: transactions.length,
    message: `Exported ${transactions.length} transaction${transactions.length === 1 ? '' : 's'} to ${filename}.`,
  };
}

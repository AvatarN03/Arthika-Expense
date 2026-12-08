import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { createBackupExportService } from './backup-export-core';

async function downloadJsonOnWeb(filename: string, contents: string): Promise<void> {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('Browser file download is unavailable in this environment.');
  }
  const blob = new Blob([contents], { type: 'application/json' });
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
 * Central backup export service using Expo FileSystem (`File` / `Paths.cache`)
 * and Expo Sharing on mobile, with a JSON download fallback on web.
 */
export const backupExportService = createBackupExportService({
  platform: Platform.OS,
  async writeCacheFile(filename, contents) {
    const file = new File(Paths.cache, filename);
    file.create({ overwrite: true });
    await file.write(contents);
    return file.uri;
  },
  isSharingAvailable: () => Sharing.isAvailableAsync(),
  shareFile: (uri) =>
    Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      UTI: 'public.json',
      dialogTitle: 'Export ARTHIKA backup',
    }),
  downloadWebFile: downloadJsonOnWeb,
});

export type { BackupExportMethod, BackupExportResult } from './backup-export-core';

import { serializeBackupDocument, type BackupDocumentV1 } from '../domain/backup';

export type BackupExportMethod = 'share' | 'file' | 'download';

export type BackupExportResult = {
  method: BackupExportMethod;
  filename: string;
  uri?: string;
  message: string;
};

export type BackupExportPlatformAdapter = {
  platform: string;
  writeCacheFile: (filename: string, contents: string) => Promise<string>;
  isSharingAvailable: () => Promise<boolean>;
  shareFile: (uri: string, filename: string) => Promise<void>;
  downloadWebFile: (filename: string, contents: string) => Promise<void>;
};

export function buildBackupFilename(now: Date = new Date()): string {
  const year = String(now.getUTCFullYear()).padStart(4, '0');
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  return `arthika-backup-${year}-${month}-${day}.json`;
}

export function createBackupExportService(adapter: BackupExportPlatformAdapter) {
  return {
    async exportBackup(
      doc: BackupDocumentV1,
      now: Date = new Date(),
    ): Promise<BackupExportResult> {
      const json = serializeBackupDocument(doc);
      const filename = buildBackupFilename(now);

      if (adapter.platform === 'web') {
        await adapter.downloadWebFile(filename, json);
        return {
          method: 'download',
          filename,
          message: `Downloaded ${filename}. Keep it somewhere safe.`,
        };
      }

      const uri = await adapter.writeCacheFile(filename, json);
      const canShare = await adapter.isSharingAvailable();
      if (canShare) {
        await adapter.shareFile(uri, filename);
        return {
          method: 'share',
          filename,
          uri,
          message: `Backup ready (${filename}).`,
        };
      }

      return {
        method: 'file',
        filename,
        uri,
        message: `Saved ${filename} locally. Sharing is unavailable on this device.`,
      };
    },
  };
}

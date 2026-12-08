import {
  parseAndValidateBackup,
  summarizeBackupDocument,
  type BackupDocumentV1,
  type BackupSummary,
} from '../domain/backup';

export type PickedBackupFile =
  | { canceled: true }
  | { canceled: false; filename: string; contents: string };

export type BackupImportSelection =
  | { canceled: true }
  | {
      canceled: false;
      filename: string;
      document: BackupDocumentV1;
      summary: BackupSummary;
    };

export type BackupImportPlatformAdapter = {
  platform: string;
  pickNativeFile: () => Promise<PickedBackupFile>;
  pickWebFile: () => Promise<PickedBackupFile>;
};

export function createBackupImportService(adapter: BackupImportPlatformAdapter) {
  return {
    async pickAndValidateBackup(): Promise<BackupImportSelection> {
      const picked =
        adapter.platform === 'web'
          ? await adapter.pickWebFile()
          : await adapter.pickNativeFile();

      if (picked.canceled) {
        return { canceled: true };
      }

      const document = parseAndValidateBackup(picked.contents);
      return {
        canceled: false,
        filename: picked.filename,
        document,
        summary: summarizeBackupDocument(document),
      };
    },
  };
}

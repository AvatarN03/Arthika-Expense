import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import {
  createBackupImportService,
  type PickedBackupFile,
} from './backup-import-core';

function pickJsonOnWeb(): Promise<PickedBackupFile> {
  if (typeof document === 'undefined') {
    return Promise.reject(
      new Error('Browser file picker is unavailable in this environment.'),
    );
  }

  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';

    let settled = false;
    const cleanup = () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleWindowFocus);
      }
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
    };

    const finishCanceled = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ canceled: true });
    };

    const handleWindowFocus = () => {
      // Some browsers omit `cancel` when dismissing the file dialog.
      setTimeout(() => {
        if (!settled && (!input.files || input.files.length === 0)) {
          finishCanceled();
        }
      }, 300);
    };

    input.addEventListener('cancel', finishCanceled);
    input.addEventListener('change', () => {
      if (settled) return;
      settled = true;
      const selected = input.files?.[0];
      cleanup();
      if (!selected) {
        resolve({ canceled: true });
        return;
      }
      selected
        .text()
        .then((contents) => {
          resolve({
            canceled: false,
            filename: selected.name || 'backup.json',
            contents,
          });
        })
        .catch(reject);
    });

    document.body.appendChild(input);
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleWindowFocus);
    }
    input.click();
  });
}

/**
 * Central backup import file picker and validator using SDK 58
 * `File.pickFileAsync` on mobile and `<input type="file">` on web.
 */
export const backupImportService = createBackupImportService({
  platform: Platform.OS,
  async pickNativeFile(): Promise<PickedBackupFile> {
    const picked = await File.pickFileAsync({
      mimeTypes: ['application/json', 'text/json', 'public.json'],
    });
    if (picked.canceled) {
      return { canceled: true };
    }
    const contents = await picked.result.text();
    return {
      canceled: false,
      filename: picked.result.name || 'backup.json',
      contents,
    };
  },
  pickWebFile: pickJsonOnWeb,
});

export type { BackupImportSelection } from './backup-import-core';

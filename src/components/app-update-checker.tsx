import Constants from 'expo-constants';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  AppUpdateModal,
  type AppUpdateFeedback,
} from '@/components/settings/app-update-modal';
import { useDatabase } from '@/database/database-provider';
import { createAppUpdateStateRepository } from '@/database/repositories/app-update-state';
import { createBackupRepository } from '@/database/repositories/backup';
import {
  DEFAULT_UPDATE_CHECK_INTERVAL_MS,
  isCachedReleaseNewer,
  shouldRunScheduledUpdateCheck,
  type AppUpdateRelease,
} from '@/domain/app-update';
import { checkForAppUpdate, openAppUpdateDownload } from '@/services/app-update';
import { registerBackgroundUpdateTask } from '@/services/background-update-task';
import { backupExportService } from '@/services/backup-export';

/**
 * Enforces mandatory updates using the cached GitHub Releases metadata and
 * runs a silent, non-blocking check on launch and `background → active`
 * resume (throttled to at most once every 24 hours after a successful check).
 *
 * Once a newer release is discovered and cached in SQLite, the full-screen
 * update gate stays locked even offline until a binary with
 * `currentVersion >= release.version` is installed.
 *
 * Mounted inside `AppLockProvider` so it never appears over the Lock Screen
 * or startup loader.
 */
export function AppUpdateChecker() {
  const client = useDatabase();
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const updateStateRepository = useMemo(
    () => createAppUpdateStateRepository(client),
    [client],
  );
  const backupRepository = useMemo(() => createBackupRepository(client), [client]);

  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateRelease | null>(null);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [feedback, setFeedback] = useState<AppUpdateFeedback | null>(null);
  const inFlightRef = useRef(false);
  const prevAppStateRef = useRef<string>(AppState.currentState ?? 'active');

  useEffect(() => {
    void registerBackgroundUpdateTask();

    let active = true;

    const runScheduledCheck = async () => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const state = await updateStateRepository.get();

        // Enforce any previously discovered newer release immediately (even offline).
        if (isCachedReleaseNewer(state.latestRelease, appVersion)) {
          if (active) {
            setAvailableUpdate(state.latestRelease);
          }
        } else if (state.latestRelease) {
          // User upgraded past the cached release — clear it and unlock.
          await updateStateRepository.clearLatestRelease();
          if (active) {
            setAvailableUpdate(null);
            setFeedback(null);
          }
        }

        if (
          !shouldRunScheduledUpdateCheck(
            state.lastCheckedAt,
            Date.now(),
            DEFAULT_UPDATE_CHECK_INTERVAL_MS,
          )
        ) {
          return;
        }

        const result = await checkForAppUpdate(appVersion);
        if (result.status === 'update-available') {
          await updateStateRepository.recordCheckResult({
            checkedAt: new Date().toISOString(),
            latestRelease: result.release,
          });
          if (active) {
            setAvailableUpdate(result.release);
          }
        } else if (result.status === 'up-to-date') {
          await updateStateRepository.recordCheckResult({
            checkedAt: new Date().toISOString(),
            latestRelease: null,
          });
          if (active) {
            setAvailableUpdate(null);
            setFeedback(null);
          }
        }
        // On `error` or `unconfigured`, leave cached state untouched so offline
        // users without a cached update stay unblocked, while users with a
        // cached update cannot bypass the gate by turning off internet.
      } catch {
        // Never interrupt app startup or foreground resume for update checks.
      } finally {
        inFlightRef.current = false;
      }
    };

    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = prevAppStateRef.current;
      prevAppStateRef.current = nextState;
      if (prevState === 'background' && nextState === 'active') {
        void runScheduledCheck();
      }
    });

    const initialTimer = setTimeout(() => {
      void runScheduledCheck();
    }, 0);

    return () => {
      active = false;
      clearTimeout(initialTimer);
      subscription.remove();
    };
  }, [appVersion, updateStateRepository]);

  async function handleExportBackup() {
    if (isExportingBackup) return;
    setIsExportingBackup(true);
    setFeedback(null);
    try {
      const doc = await backupRepository.exportDocument();
      const result = await backupExportService.exportBackup(doc);
      setFeedback({ tone: 'positive', message: result.message });
    } catch (cause: unknown) {
      setFeedback({
        tone: 'destructive',
        message: cause instanceof Error ? cause.message : 'Unable to export backup.',
      });
    } finally {
      setIsExportingBackup(false);
    }
  }

  return (
    <AppUpdateModal
      visible={availableUpdate !== null}
      currentVersion={appVersion}
      release={availableUpdate}
      required
      onDownload={(release) => {
        setFeedback(null);
        void openAppUpdateDownload(release).catch(() => {
          setFeedback({
            tone: 'destructive',
            message: 'Unable to open the download link.',
          });
        });
      }}
      onExportBackup={() => {
        void handleExportBackup();
      }}
      isExportingBackup={isExportingBackup}
      feedback={feedback}
    />
  );
}

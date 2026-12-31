import * as BackgroundTask from 'expo-background-task';
import Constants from 'expo-constants';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { getAppDatabase } from '@/database/connection';
import { createAppUpdateStateRepository } from '@/database/repositories/app-update-state';
import {
  DEFAULT_UPDATE_CHECK_INTERVAL_MS,
  isCachedReleaseNewer,
  shouldRunScheduledUpdateCheck,
} from '@/domain/app-update';
import { checkForAppUpdate } from '@/services/app-update';
import {
  buildNotificationIdentifier,
  notificationService,
} from '@/services/notifications';

export const APP_UPDATE_BACKGROUND_TASK = 'arthika-app-update-check';
// Minimum interval in minutes (24 hours). Android WorkManager / iOS BGTaskScheduler
// treat this as a minimum and execute when battery/network conditions allow.
const BACKGROUND_UPDATE_MINIMUM_INTERVAL_MINUTES = 24 * 60;

if (Platform.OS !== 'web') {
  TaskManager.defineTask(APP_UPDATE_BACKGROUND_TASK, async () => {
    try {
      const appVersion = Constants.expoConfig?.version ?? '1.0.0';
      const client = await getAppDatabase();
      const repo = createAppUpdateStateRepository(client);
      const state = await repo.get();

      if (state.latestRelease && !isCachedReleaseNewer(state.latestRelease, appVersion)) {
        await repo.clearLatestRelease();
      }

      if (
        !shouldRunScheduledUpdateCheck(
          state.lastCheckedAt,
          Date.now(),
          DEFAULT_UPDATE_CHECK_INTERVAL_MS,
        )
      ) {
        return BackgroundTask.BackgroundTaskResult.Success;
      }

      const result = await checkForAppUpdate(appVersion);
      if (result.status === 'update-available') {
        await repo.recordCheckResult({
          checkedAt: new Date().toISOString(),
          latestRelease: result.release,
        });

        // Notify once per discovered version if OS notification permission is granted.
        if (state.notifiedVersion !== result.release.version) {
          const notifyResult = await notificationService.scheduleInSeconds({
            identifier: buildNotificationIdentifier(
              'arthika',
              'app-update',
              result.release.version,
            ),
            content: {
              title: `ARTHIKA v${result.release.version} is available`,
              body: 'Open ARTHIKA to install the required update. Your local data stays safe.',
              data: { type: 'app-update', version: result.release.version },
            },
            seconds: 1,
          });
          if (notifyResult.scheduled) {
            await repo.recordNotifiedVersion(result.release.version);
          }
        }
      } else if (result.status === 'up-to-date') {
        await repo.recordCheckResult({
          checkedAt: new Date().toISOString(),
          latestRelease: null,
        });
      }

      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/**
 * Registers the periodic background app-update check task on Android/iOS.
 * Safe to call repeatedly on app startup; no-ops on web or if unavailable.
 */
export async function registerBackgroundUpdateTask(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status !== BackgroundTask.BackgroundTaskStatus.Available) {
      return;
    }
    const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(
      APP_UPDATE_BACKGROUND_TASK,
    );
    if (alreadyRegistered) {
      return;
    }
    await BackgroundTask.registerTaskAsync(APP_UPDATE_BACKGROUND_TASK, {
      minimumInterval: BACKGROUND_UPDATE_MINIMUM_INTERVAL_MINUTES,
    });
  } catch {
    // Background scheduling is best-effort and must never break app startup.
  }
}

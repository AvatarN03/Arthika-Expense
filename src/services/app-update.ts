import Constants from 'expo-constants';
import * as Linking from 'expo-linking';

import {
  compareSemver,
  parseGithubRelease,
  type AppUpdateRelease,
} from '@/domain/app-update';

export type AppUpdateCheckResult =
  | { status: 'unconfigured' }
  | { status: 'up-to-date'; currentVersion: string; latestVersion: string }
  | { status: 'update-available'; currentVersion: string; release: AppUpdateRelease }
  | { status: 'error'; message: string };

const REQUEST_TIMEOUT_MS = 10_000;

/** Reads the configured GitHub `"owner/repo"` slug from `app.json` (`expo.extra.githubRepo`). */
export function getConfiguredGithubRepo(): string {
  const extra = Constants.expoConfig?.extra as Record<string, unknown> | undefined;
  const repo = typeof extra?.githubRepo === 'string' ? extra.githubRepo.trim() : '';
  return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : '';
}

/**
 * Checks GitHub Releases for a newer ARTHIKA APK version.
 * Safe in offline-first mode: fails softly with a descriptive error if unreachable.
 */
export async function checkForAppUpdate(
  currentVersion: string,
): Promise<AppUpdateCheckResult> {
  const repo = getConfiguredGithubRepo();
  if (!repo) {
    return { status: 'unconfigured' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
        },
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      return {
        status: 'error',
        message:
          response.status === 404
            ? 'No published release found yet.'
            : `Unable to check updates (HTTP ${response.status}).`,
      };
    }

    const json: unknown = await response.json();
    const release = parseGithubRelease(json);
    if (!release) {
      return {
        status: 'error',
        message: 'Release info could not be parsed.',
      };
    }

    if (compareSemver(release.version, currentVersion) > 0) {
      return {
        status: 'update-available',
        currentVersion,
        release,
      };
    }

    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion: release.version,
    };
  } catch (cause: unknown) {
    const isAbort = cause instanceof Error && cause.name === 'AbortError';
    return {
      status: 'error',
      message: isAbort
        ? 'Update check timed out. Check your internet connection.'
        : 'Unable to reach GitHub. Check your internet connection.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Opens the release's APK download URL (or release page fallback) so Android
 * can download and install the update in place while preserving local app data.
 */
export async function openAppUpdateDownload(release: AppUpdateRelease): Promise<void> {
  const targetUrl = release.apkDownloadUrl ?? release.releaseUrl;
  await Linking.openURL(targetUrl);
}

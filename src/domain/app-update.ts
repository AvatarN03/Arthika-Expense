/**
 * Pure semantic version comparison and GitHub Releases payload parsing.
 * Zero React, Expo, or SQLite dependencies so it can be unit-tested directly.
 */

/** Default minimum interval between automatic GitHub release checks (24 hours). */
export const DEFAULT_UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

export type AppUpdateRelease = {
  version: string;
  tagName: string;
  releaseUrl: string;
  apkDownloadUrl: string | null;
  releaseNotes: string;
  publishedAt: string | null;
};

/**
 * Determines whether the automatic background update check should run now.
 * Returns `true` if no valid previous check timestamp exists or at least
 * `intervalMs` has elapsed since `lastCheckedAtIso`.
 */
export function shouldRunScheduledUpdateCheck(
  lastCheckedAtIso: string | null | undefined,
  nowMs: number = Date.now(),
  intervalMs: number = DEFAULT_UPDATE_CHECK_INTERVAL_MS,
): boolean {
  if (!lastCheckedAtIso || !lastCheckedAtIso.trim()) return true;
  const lastCheckedMs = Date.parse(lastCheckedAtIso);
  if (!Number.isFinite(lastCheckedMs)) return true;
  return nowMs - lastCheckedMs >= intervalMs;
}

/**
 * Safely parses a cached `AppUpdateRelease` JSON string stored in `app_settings`.
 * Returns `null` if missing, malformed, or missing required fields.
 */
export function parseCachedAppUpdateRelease(raw: string | undefined): AppUpdateRelease | null {
  if (!raw || !raw.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;
  const version = typeof record.version === 'string' ? normalizeVersion(record.version) : '';
  const tagName = typeof record.tagName === 'string' ? record.tagName.trim() : '';
  const releaseUrl = typeof record.releaseUrl === 'string' ? record.releaseUrl.trim() : '';
  if (!version || !tagName || !releaseUrl.startsWith('https://')) return null;

  const rawApkUrl =
    typeof record.apkDownloadUrl === 'string' ? record.apkDownloadUrl.trim() : '';
  const apkDownloadUrl = rawApkUrl.startsWith('https://') ? rawApkUrl : null;

  return {
    version,
    tagName,
    releaseUrl,
    apkDownloadUrl,
    releaseNotes: typeof record.releaseNotes === 'string' ? record.releaseNotes.trim() : '',
    publishedAt: typeof record.publishedAt === 'string' ? record.publishedAt : null,
  };
}

/** Returns `true` when `release` is strictly newer than `currentVersion`. */
export function isCachedReleaseNewer(
  release: AppUpdateRelease | null,
  currentVersion: string,
): release is AppUpdateRelease {
  return release !== null && compareSemver(release.version, currentVersion) > 0;
}

/** Strips a leading `v`/`V` and trims whitespace. */
export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^[vV]/, '');
}

/**
 * Compares two semver strings (`major.minor.patch`).
 * Returns `1` if `a > b`, `-1` if `a < b`, or `0` if equal.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const cleanA = normalizeVersion(a).split('-')[0] ?? '';
  const cleanB = normalizeVersion(b).split('-')[0] ?? '';
  const partsA = cleanA.split('.').map((n) => Number.parseInt(n, 10));
  const partsB = cleanB.split('.').map((n) => Number.parseInt(n, 10));
  const length = Math.max(partsA.length, partsB.length, 3);

  for (let i = 0; i < length; i += 1) {
    const numA = Number.isFinite(partsA[i]) ? partsA[i] : 0;
    const numB = Number.isFinite(partsB[i]) ? partsB[i] : 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

/** Parses a GitHub Releases `/releases/latest` JSON payload into an `AppUpdateRelease`. */
export function parseGithubRelease(payload: unknown): AppUpdateRelease | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const tagName = typeof record.tag_name === 'string' ? record.tag_name.trim() : '';
  const releaseUrl = typeof record.html_url === 'string' ? record.html_url.trim() : '';
  if (!tagName || !releaseUrl) return null;

  const assets = Array.isArray(record.assets) ? record.assets : [];
  let apkDownloadUrl: string | null = null;
  for (const asset of assets) {
    if (!asset || typeof asset !== 'object') continue;
    const assetRec = asset as Record<string, unknown>;
    const name = typeof assetRec.name === 'string' ? assetRec.name.toLowerCase() : '';
    const url =
      typeof assetRec.browser_download_url === 'string'
        ? assetRec.browser_download_url.trim()
        : '';
    if (name.endsWith('.apk') && url.startsWith('https://')) {
      apkDownloadUrl = url;
      break;
    }
  }

  return {
    version: normalizeVersion(tagName),
    tagName,
    releaseUrl,
    apkDownloadUrl,
    releaseNotes: typeof record.body === 'string' ? record.body.trim() : '',
    publishedAt:
      typeof record.published_at === 'string' ? record.published_at : null,
  };
}

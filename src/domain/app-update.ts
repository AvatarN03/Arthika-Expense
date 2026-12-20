/**
 * Pure semantic version comparison and GitHub Releases payload parsing.
 * Zero React, Expo, or SQLite dependencies so it can be unit-tested directly.
 */

export type AppUpdateRelease = {
  version: string;
  tagName: string;
  releaseUrl: string;
  apkDownloadUrl: string | null;
  releaseNotes: string;
  publishedAt: string | null;
};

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

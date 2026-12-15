export interface UpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  downloadUrl: string;
  checkedAt: string;
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubLatestReleaseResponse {
  tag_name?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

const REPO_SLUG = 'roydude/html-review-bridge';
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO_SLUG}/releases/latest`;
const ALLOWED_URL_PREFIX = `https://github.com/${REPO_SLUG}/`;

function parseSemverTuple(raw: string): [number, number, number] {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0] ?? '';
  const parts = cleaned.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function compareSemver(a: string, b: string): number {
  const [aMaj, aMin, aPat] = parseSemverTuple(a);
  const [bMaj, bMin, bPat] = parseSemverTuple(b);
  if (aMaj !== bMaj) return aMaj > bMaj ? 1 : -1;
  if (aMin !== bMin) return aMin > bMin ? 1 : -1;
  if (aPat !== bPat) return aPat > bPat ? 1 : -1;
  return 0;
}

export function isAllowedReleaseUrl(url: string): boolean {
  return typeof url === 'string' && url.startsWith(ALLOWED_URL_PREFIX);
}

export function pickInstallerDownloadUrl(
  assets: GitHubReleaseAsset[] | undefined,
  platform: NodeJS.Platform,
  fallbackUrl: string
): string {
  const list = Array.isArray(assets) ? assets : [];
  const matcher =
    platform === 'darwin'
      ? (name: string) => name.toLowerCase().endsWith('.dmg')
      : platform === 'win32'
        ? (name: string) => name.toLowerCase().endsWith('.exe')
        : null;

  if (matcher) {
    const found = list.find((a) => typeof a.name === 'string' && matcher(a.name) && typeof a.browser_download_url === 'string');
    if (found?.browser_download_url && isAllowedReleaseUrl(found.browser_download_url)) {
      return found.browser_download_url;
    }
  }
  return fallbackUrl;
}

/**
 * Lightweight, telemetry-free check against public GitHub Releases.
 * Never throws; returns null silently when offline or rate-limited.
 */
export async function checkForAppUpdate(
  currentVersion: string,
  platform: NodeJS.Platform = process.platform
): Promise<UpdateInfo | null> {
  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `html-review-bridge/${currentVersion}`
      },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return null;
    const data = (await res.json()) as GitHubLatestReleaseResponse;
    if (!data?.tag_name || data.draft || data.prerelease) return null;

    const latestVersion = data.tag_name.replace(/^v/i, '').trim();
    const fallbackUrl = isAllowedReleaseUrl(data.html_url ?? '')
      ? (data.html_url as string)
      : `${ALLOWED_URL_PREFIX}releases/latest`;
    const downloadUrl = pickInstallerDownloadUrl(data.assets, platform, fallbackUrl);

    return {
      available: compareSemver(latestVersion, currentVersion) > 0,
      currentVersion: currentVersion.replace(/^v/i, '').trim(),
      latestVersion,
      releaseUrl: fallbackUrl,
      downloadUrl,
      checkedAt: new Date().toISOString()
    };
  } catch {
    return null;
  }
}

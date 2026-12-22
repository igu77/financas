export interface AppVersionInfo {
  version: string;
  versionCode: number | null;
  githubRepo: string | null;
  isDevBuild: boolean;
}

export interface ParsedReleaseInfo {
  tagName: string;
  version: string;
  title: string;
  releaseUrl: string;
  apkDownloadUrl: string | null;
  apkFileName: string | null;
  apkSizeBytes: number | null;
  publishedAt: string | null;
}

export type UpdateCheckResult =
  | { status: 'up-to-date'; release: ParsedReleaseInfo }
  | { status: 'update-available'; release: ParsedReleaseInfo }
  | { status: 'no-release'; releasesUrl: string | null }
  | { status: 'unconfigured' }
  | { status: 'error'; message: string; releasesUrl: string | null };

interface RawGitHubAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
}

interface RawGitHubRelease {
  tag_name?: unknown;
  name?: unknown;
  html_url?: unknown;
  published_at?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  assets?: unknown;
}

const DEFAULT_LOCAL_VERSION = '1.0.0';
const GITHUB_REPO_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function sanitizeGitHubRepo(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  if (!GITHUB_REPO_REGEX.test(trimmed)) return null;
  return trimmed;
}

export function normalizeVersion(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^[vV]/, '');
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/);
  if (!match) return null;
  const major = Number.parseInt(match[1], 10);
  const minor = match[2] !== undefined ? Number.parseInt(match[2], 10) : 0;
  const patch = match[3] !== undefined ? Number.parseInt(match[3], 10) : 0;
  if (![major, minor, patch].every((n) => Number.isInteger(n) && n >= 0)) return null;
  return `${major}.${minor}.${patch}`;
}

export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const normA = normalizeVersion(a);
  const normB = normalizeVersion(b);
  if (!normA || !normB) return 0;

  const partsA = normA.split('.').map((n) => Number.parseInt(n, 10));
  const partsB = normB.split('.').map((n) => Number.parseInt(n, 10));

  for (let i = 0; i < 3; i += 1) {
    if (partsA[i] > partsB[i]) return 1;
    if (partsA[i] < partsB[i]) return -1;
  }
  return 0;
}

export function isNewerVersion(currentVersion: string, candidateVersion: string): boolean {
  return compareVersions(candidateVersion, currentVersion) > 0;
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getAppVersionInfo(
  envOverride?: Record<string, string | undefined>
): AppVersionInfo {
  const runtimeEnv =
    envOverride ??
    ((import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {});

  const rawVersion = runtimeEnv.VITE_APP_VERSION?.trim();
  const normalizedVersion = normalizeVersion(rawVersion);

  const rawCode = runtimeEnv.VITE_APP_VERSION_CODE?.trim();
  const parsedCode =
    rawCode && /^\d+$/.test(rawCode) ? Number.parseInt(rawCode, 10) : null;
  const versionCode = parsedCode && parsedCode > 0 ? parsedCode : null;

  const githubRepo = sanitizeGitHubRepo(runtimeEnv.VITE_GITHUB_REPO);

  return {
    version: normalizedVersion ?? DEFAULT_LOCAL_VERSION,
    versionCode,
    githubRepo,
    isDevBuild: !normalizedVersion && versionCode === null,
  };
}

export function getReleasesPageUrl(repo: string | null): string | null {
  const safeRepo = sanitizeGitHubRepo(repo);
  if (!safeRepo) return null;
  return `https://github.com/${safeRepo}/releases`;
}

export function getLatestReleaseApiUrl(repo: string | null): string | null {
  const safeRepo = sanitizeGitHubRepo(repo);
  if (!safeRepo) return null;
  return `https://api.github.com/repos/${safeRepo}/releases/latest`;
}

export function parseLatestRelease(payload: unknown): ParsedReleaseInfo | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as RawGitHubRelease;
  if (raw.draft === true) return null;

  const tagName = typeof raw.tag_name === 'string' ? raw.tag_name.trim() : '';
  const version = normalizeVersion(tagName);
  if (!tagName || !version) return null;

  if (!isSafeHttpsUrl(raw.html_url)) return null;

  const title =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : `Horizonte de Saldos ${tagName}`;

  const publishedAt =
    typeof raw.published_at === 'string' && raw.published_at.trim()
      ? raw.published_at.trim()
      : null;

  let apkDownloadUrl: string | null = null;
  let apkFileName: string | null = null;
  let apkSizeBytes: number | null = null;

  if (Array.isArray(raw.assets)) {
    const assets = raw.assets as RawGitHubAsset[];
    const signedApk = assets.find((asset) => {
      if (typeof asset?.name !== 'string') return false;
      const lower = asset.name.trim().toLowerCase();
      if (!lower.endsWith('.apk') || lower.endsWith('-unsigned.apk')) return false;
      return isSafeHttpsUrl(asset.browser_download_url);
    });

    if (signedApk && typeof signedApk.name === 'string' && isSafeHttpsUrl(signedApk.browser_download_url)) {
      apkFileName = signedApk.name.trim();
      apkDownloadUrl = signedApk.browser_download_url.trim();
      apkSizeBytes =
        typeof signedApk.size === 'number' && Number.isFinite(signedApk.size) && signedApk.size > 0
          ? signedApk.size
          : null;
    }
  }

  return {
    tagName,
    version,
    title,
    releaseUrl: raw.html_url.trim(),
    apkDownloadUrl,
    apkFileName,
    apkSizeBytes,
    publishedAt,
  };
}

export function formatFileSizeMB(bytes?: number | null): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

export function formatReleaseDateBR(isoTimestamp?: string | null): string | null {
  if (!isoTimestamp || typeof isoTimestamp !== 'string') return null;
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export async function checkForAppUpdate(
  info: AppVersionInfo,
  fetchImpl: typeof fetch = fetch
): Promise<UpdateCheckResult> {
  const apiUrl = getLatestReleaseApiUrl(info.githubRepo);
  const releasesUrl = getReleasesPageUrl(info.githubRepo);

  if (!apiUrl) {
    return { status: 'unconfigured' };
  }

  try {
    const response = await fetchImpl(apiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
    });

    if (response.status === 404) {
      return { status: 'no-release', releasesUrl };
    }

    if (response.status === 403 || response.status === 429) {
      return {
        status: 'error',
        message:
          'Limite temporário de consultas ao GitHub atingido. Tente novamente em alguns minutos ou abra o GitHub Releases.',
        releasesUrl,
      };
    }

    if (!response.ok) {
      return {
        status: 'error',
        message: 'Não foi possível consultar o GitHub Releases agora. Tente novamente mais tarde.',
        releasesUrl,
      };
    }

    const payload: unknown = await response.json();
    const release = parseLatestRelease(payload);
    if (!release) {
      return { status: 'no-release', releasesUrl };
    }

    if (isNewerVersion(info.version, release.version)) {
      return { status: 'update-available', release };
    }

    return { status: 'up-to-date', release };
  } catch {
    return {
      status: 'error',
      message: 'Sem conexão para verificar atualizações agora. Verifique sua internet e tente novamente.',
      releasesUrl,
    };
  }
}

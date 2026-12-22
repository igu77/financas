import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkForAppUpdate,
  compareVersions,
  formatFileSizeMB,
  getAppVersionInfo,
  getLatestReleaseApiUrl,
  getReleasesPageUrl,
  isNewerVersion,
  normalizeVersion,
  parseLatestRelease,
  sanitizeGitHubRepo,
} from './appVersion';

test('normalizeVersion and compareVersions handle semver and v-prefixed tags accurately', () => {
  assert.equal(normalizeVersion('v1.0.42'), '1.0.42');
  assert.equal(normalizeVersion('1.2'), '1.2.0');
  assert.equal(normalizeVersion('invalid'), null);

  assert.equal(compareVersions('1.0.9', '1.0.10'), -1);
  assert.equal(compareVersions('1.0.10', '1.0.9'), 1);
  assert.equal(compareVersions('v1.0.42', '1.0.42'), 0);
  assert.equal(compareVersions('1.1.0', '1.0.99'), 1);

  assert.equal(isNewerVersion('1.0.12', 'v1.0.13'), true);
  assert.equal(isNewerVersion('1.0.12', 'v1.0.12'), false);
  assert.equal(isNewerVersion('1.0.12', 'v1.0.9'), false);
});

test('getAppVersionInfo parses CI env vars and falls back safely for local builds', () => {
  const ciInfo = getAppVersionInfo({
    VITE_APP_VERSION: '1.0.27',
    VITE_APP_VERSION_CODE: '27',
    VITE_GITHUB_REPO: 'igorpacoca/horizonte-de-saldos',
  });
  assert.equal(ciInfo.version, '1.0.27');
  assert.equal(ciInfo.versionCode, 27);
  assert.equal(ciInfo.githubRepo, 'igorpacoca/horizonte-de-saldos');
  assert.equal(ciInfo.isDevBuild, false);
  assert.equal(getReleasesPageUrl(ciInfo.githubRepo), 'https://github.com/igorpacoca/horizonte-de-saldos/releases');
  assert.equal(
    getLatestReleaseApiUrl(ciInfo.githubRepo),
    'https://api.github.com/repos/igorpacoca/horizonte-de-saldos/releases/latest'
  );

  const localInfo = getAppVersionInfo({});
  assert.equal(localInfo.version, '1.0.0');
  assert.equal(localInfo.versionCode, null);
  assert.equal(localInfo.githubRepo, null);
  assert.equal(localInfo.isDevBuild, true);

  assert.equal(sanitizeGitHubRepo('https://github.com/user/repo.git'), 'user/repo');
  assert.equal(sanitizeGitHubRepo('bad repo/name!'), null);
});

test('parseLatestRelease picks signed APK asset and ignores unsigned or unsafe assets', () => {
  const parsed = parseLatestRelease({
    tag_name: 'v1.0.35',
    name: 'Horizonte de Saldos v1.0.35',
    html_url: 'https://github.com/owner/repo/releases/tag/v1.0.35',
    published_at: '2026-12-22T12:00:00Z',
    draft: false,
    assets: [
      {
        name: 'app-release-unsigned.apk',
        browser_download_url: 'https://github.com/owner/repo/releases/download/v1.0.35/app-release-unsigned.apk',
        size: 7_000_000,
      },
      {
        name: 'horizonte-de-saldos-v1.0.35.apk',
        browser_download_url: 'https://github.com/owner/repo/releases/download/v1.0.35/horizonte-de-saldos-v1.0.35.apk',
        size: 8_808_038,
      },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.version, '1.0.35');
  assert.equal(parsed.apkFileName, 'horizonte-de-saldos-v1.0.35.apk');
  assert.equal(
    parsed.apkDownloadUrl,
    'https://github.com/owner/repo/releases/download/v1.0.35/horizonte-de-saldos-v1.0.35.apk'
  );
  assert.equal(formatFileSizeMB(parsed.apkSizeBytes), '8,4 MB');

  assert.equal(
    parseLatestRelease({
      tag_name: 'v1.0.36',
      html_url: 'javascript:alert(1)',
    }),
    null
  );
});

test('checkForAppUpdate handles update-available, up-to-date, 404, 403, network error, and unconfigured states', async () => {
  const baseInfo = getAppVersionInfo({
    VITE_APP_VERSION: '1.0.10',
    VITE_APP_VERSION_CODE: '10',
    VITE_GITHUB_REPO: 'owner/horizonte',
  });

  // 1. Update available
  const updateRes = await checkForAppUpdate(baseInfo, (async () =>
    new Response(
      JSON.stringify({
        tag_name: 'v1.0.15',
        name: 'Horizonte de Saldos v1.0.15',
        html_url: 'https://github.com/owner/horizonte/releases/tag/v1.0.15',
        assets: [
          {
            name: 'horizonte-de-saldos-v1.0.15.apk',
            browser_download_url: 'https://github.com/owner/horizonte/releases/download/v1.0.15/horizonte-de-saldos-v1.0.15.apk',
            size: 9_437_184,
          },
        ],
      }),
      { status: 200 }
    )) as typeof fetch);

  assert.equal(updateRes.status, 'update-available');
  if (updateRes.status === 'update-available') {
    assert.equal(updateRes.release.version, '1.0.15');
    assert.equal(updateRes.release.apkFileName, 'horizonte-de-saldos-v1.0.15.apk');
  }

  // 2. Up to date
  const upToDateRes = await checkForAppUpdate(baseInfo, (async () =>
    new Response(
      JSON.stringify({
        tag_name: 'v1.0.10',
        html_url: 'https://github.com/owner/horizonte/releases/tag/v1.0.10',
        assets: [],
      }),
      { status: 200 }
    )) as typeof fetch);
  assert.equal(upToDateRes.status, 'up-to-date');

  // 3. No release published / private repo (404)
  const notFoundRes = await checkForAppUpdate(baseInfo, (async () =>
    new Response('Not Found', { status: 404 })) as typeof fetch);
  assert.equal(notFoundRes.status, 'no-release');

  // 4. Rate limited (403)
  const rateLimitRes = await checkForAppUpdate(baseInfo, (async () =>
    new Response('Rate limit', { status: 403 })) as typeof fetch);
  assert.equal(rateLimitRes.status, 'error');

  // 5. Network failure
  const networkErrRes = await checkForAppUpdate(baseInfo, (async () => {
    throw new Error('offline');
  }) as typeof fetch);
  assert.equal(networkErrRes.status, 'error');

  // 6. Unconfigured (no VITE_GITHUB_REPO)
  const unconfiguredRes = await checkForAppUpdate(getAppVersionInfo({}));
  assert.equal(unconfiguredRes.status, 'unconfigured');
});

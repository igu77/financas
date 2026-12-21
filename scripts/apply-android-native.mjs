import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const NATIVE_SRC_JAVA = path.join(ROOT, 'native-android', 'java');
const NATIVE_SRC_RES = path.join(ROOT, 'native-android', 'res');
const ANDROID_MAIN = path.join(ROOT, 'android', 'app', 'src', 'main');
const ANDROID_JAVA = path.join(ANDROID_MAIN, 'java');
const ANDROID_RES = path.join(ANDROID_MAIN, 'res');
const MANIFEST_PATH = path.join(ANDROID_MAIN, 'AndroidManifest.xml');
const BUILD_GRADLE_PATH = path.join(ROOT, 'android', 'app', 'build.gradle');

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

function applyLauncherIcons() {
  const publicDir = path.join(ROOT, 'public');
  const icon192 = path.join(publicDir, 'pwa-192x192.png');
  const icon512 = path.join(publicDir, 'pwa-512x512.png');
  const iconMaskable = path.join(publicDir, 'pwa-maskable-512x512.png');

  if (!fs.existsSync(icon512) && !fs.existsSync(icon192)) {
    console.log('[apply-android-native] No PWA PNG icons found in public/, skipping launcher icon copy.');
    return;
  }

  const mipmapDirs = fs
    .readdirSync(ANDROID_RES, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith('mipmap-') && !d.name.includes('anydpi'))
    .map((d) => d.name);

  let updated = 0;
  for (const dirName of mipmapDirs) {
    const targetDir = path.join(ANDROID_RES, dirName);
    const useSmall = dirName.includes('mdpi') || dirName.includes('hdpi') || dirName.includes('xhdpi');
    const baseSource = useSmall && fs.existsSync(icon192) ? icon192 : icon512;
    const fgSource = fs.existsSync(iconMaskable) ? iconMaskable : baseSource;

    if (fs.existsSync(baseSource)) {
      fs.copyFileSync(baseSource, path.join(targetDir, 'ic_launcher.png'));
      fs.copyFileSync(baseSource, path.join(targetDir, 'ic_launcher_round.png'));
      updated += 2;
    }

    const fgPath = path.join(targetDir, 'ic_launcher_foreground.png');
    if (fs.existsSync(fgPath) && fs.existsSync(fgSource)) {
      fs.copyFileSync(fgSource, fgPath);
      updated += 1;
    }
  }

  const bgValuesPath = path.join(ANDROID_RES, 'values', 'ic_launcher_background.xml');
  if (fs.existsSync(bgValuesPath)) {
    const original = fs.readFileSync(bgValuesPath, 'utf8');
    const patched = original.replace(
      /(<color\s+name="ic_launcher_background">)[^<]+(<\/color>)/,
      '$1#FF6B35$2'
    );
    if (patched !== original) {
      fs.writeFileSync(bgValuesPath, patched, 'utf8');
    }
  }

  console.log(
    `[apply-android-native] Copied PWA launcher icon assets (${updated} files across ${mipmapDirs.length} mipmap dirs). ` +
      'Note: for exact per-density sizing, you may optionally regenerate mipmaps in Android Studio > Image Asset.'
  );
}

function patchAndroidManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`AndroidManifest.xml not found at ${MANIFEST_PATH}`);
  }

  let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');
  let changed = false;

  // 0. Ensure notification & boot permissions at <manifest> level (before <application>)
  const requiredPermissions = [
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.RECEIVE_BOOT_COMPLETED',
  ];
  for (const perm of requiredPermissions) {
    if (!xml.includes(`android:name="${perm}"`)) {
      const appTagIndex = xml.indexOf('<application');
      if (appTagIndex === -1) {
        throw new Error('Could not locate <application> in AndroidManifest.xml');
      }
      const permLine = `    <uses-permission android:name="${perm}" />\n\n    `;
      xml = xml.slice(0, appTagIndex) + permLine + xml.slice(appTagIndex);
      changed = true;
    }
  }

  // 1. Ensure MainActivity uses launchMode="singleTask"
  const mainActivityTagRegex = /<activity\b[^>]*android:name="\.MainActivity"[^>]*>/;
  const activityMatch = xml.match(mainActivityTagRegex);
  if (!activityMatch) {
    throw new Error('Could not locate <activity android:name=".MainActivity"> in AndroidManifest.xml');
  }

  const originalTag = activityMatch[0];
  let updatedTag = originalTag;
  if (/\bandroid:launchMode="[^"]*"/.test(updatedTag)) {
    updatedTag = updatedTag.replace(/\bandroid:launchMode="[^"]*"/, 'android:launchMode="singleTask"');
  } else {
    updatedTag = updatedTag.replace(/>$/, '\n            android:launchMode="singleTask">');
  }
  if (updatedTag !== originalTag) {
    xml = xml.replace(originalTag, updatedTag);
    changed = true;
  }

  // 2. Ensure android.app.shortcuts <meta-data> and horizonte:// deep-link <intent-filter> inside MainActivity
  const activityStart = xml.indexOf(updatedTag);
  const activityCloseIndex = xml.indexOf('</activity>', activityStart);
  if (activityStart !== -1 && activityCloseIndex !== -1) {
    const activityBody = xml.slice(activityStart, activityCloseIndex);
    let additions = '';

    if (!activityBody.includes('android:name="android.app.shortcuts"')) {
      additions +=
        '\n            <meta-data\n' +
        '                android:name="android.app.shortcuts"\n' +
        '                android:resource="@xml/shortcuts" />\n';
    }

    if (!activityBody.includes('android:scheme="horizonte"')) {
      additions +=
        '\n            <intent-filter>\n' +
        '                <action android:name="android.intent.action.VIEW" />\n' +
        '                <category android:name="android.intent.category.DEFAULT" />\n' +
        '                <category android:name="android.intent.category.BROWSABLE" />\n' +
        '                <data android:scheme="horizonte" />\n' +
        '            </intent-filter>\n';
    }

    if (additions) {
      xml = xml.slice(0, activityCloseIndex) + additions + '        ' + xml.slice(activityCloseIndex);
      changed = true;
    }
  }

  // 3. Ensure all 4 widget <receiver> entries inside <application>
  const receivers = [
    {
      name: '.HorizonteWidgetProvider',
      label: '@string/widget_horizonte_name',
      resource: '@xml/widget_horizonte_info',
    },
    {
      name: '.DiarioWidgetProvider',
      label: '@string/widget_diario_name',
      resource: '@xml/widget_diario_info',
    },
    {
      name: '.AtalhosWidgetProvider',
      label: '@string/widget_atalhos_name',
      resource: '@xml/widget_atalhos_info',
    },
    {
      name: '.SaldosWidgetProvider',
      label: '@string/widget_saldos_name',
      resource: '@xml/widget_saldos_info',
    },
  ];

  for (const r of receivers) {
    if (!xml.includes(`android:name="${r.name}"`)) {
      const appCloseIndex = xml.lastIndexOf('</application>');
      if (appCloseIndex === -1) {
        throw new Error('Could not locate </application> in AndroidManifest.xml');
      }

      const receiverBlock =
        `\n        <receiver\n` +
        `            android:name="${r.name}"\n` +
        `            android:exported="true"\n` +
        `            android:label="${r.label}">\n` +
        `            <intent-filter>\n` +
        `                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />\n` +
        `            </intent-filter>\n` +
        `            <meta-data\n` +
        `                android:name="android.appwidget.provider"\n` +
        `                android:resource="${r.resource}" />\n` +
        `        </receiver>\n\n    `;

      xml = xml.slice(0, appCloseIndex) + receiverBlock + xml.slice(appCloseIndex);
      changed = true;
    }
  }

  // 4. Ensure WidgetConfigActivity (APPWIDGET_CONFIGURE) inside <application>
  if (!xml.includes('android:name=".WidgetConfigActivity"')) {
    const appCloseIndex = xml.lastIndexOf('</application>');
    if (appCloseIndex === -1) {
      throw new Error('Could not locate </application> in AndroidManifest.xml');
    }

    const configActivityBlock =
      `\n        <activity\n` +
      `            android:name=".WidgetConfigActivity"\n` +
      `            android:exported="true"\n` +
      `            android:label="Personalizar widget">\n` +
      `            <intent-filter>\n` +
      `                <action android:name="android.appwidget.action.APPWIDGET_CONFIGURE" />\n` +
      `            </intent-filter>\n` +
      `        </activity>\n\n    `;

    xml = xml.slice(0, appCloseIndex) + configActivityBlock + xml.slice(appCloseIndex);
    changed = true;
  }

  // 5. Ensure NotificationReceiver (local alarms + reboot/time-change rescheduling) inside <application>
  if (!xml.includes('android:name=".NotificationReceiver"')) {
    const appCloseIndex = xml.lastIndexOf('</application>');
    if (appCloseIndex === -1) {
      throw new Error('Could not locate </application> in AndroidManifest.xml');
    }

    const notificationReceiverBlock =
      `\n        <receiver\n` +
      `            android:name=".NotificationReceiver"\n` +
      `            android:exported="false">\n` +
      `            <intent-filter>\n` +
      `                <action android:name="android.intent.action.BOOT_COMPLETED" />\n` +
      `                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />\n` +
      `                <action android:name="android.intent.action.TIME_SET" />\n` +
      `                <action android:name="android.intent.action.TIMEZONE_CHANGED" />\n` +
      `            </intent-filter>\n` +
      `        </receiver>\n\n    `;

    xml = xml.slice(0, appCloseIndex) + notificationReceiverBlock + xml.slice(appCloseIndex);
    changed = true;
  }

  if (changed) {
    fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
    console.log(
      '[apply-android-native] Patched AndroidManifest.xml (permissions, singleTask, shortcuts, deep-link, 4 widget receivers, WidgetConfigActivity, NotificationReceiver).'
    );
  } else {
    console.log('[apply-android-native] AndroidManifest.xml already up to date.');
  }
}

function patchFilePathsXml() {
  const xmlDir = path.join(ANDROID_RES, 'xml');
  const filePathsXml = path.join(xmlDir, 'file_paths.xml');
  const cacheEntry = '    <cache-path name="my_cache" path="." />';

  if (!fs.existsSync(filePathsXml)) {
    fs.mkdirSync(xmlDir, { recursive: true });
    const freshXml =
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      '<paths xmlns:android="http://schemas.android.com/apk/res/android">\n' +
      '    <external-path name="my_images" path="." />\n' +
      `${cacheEntry}\n` +
      '</paths>\n';
    fs.writeFileSync(filePathsXml, freshXml, 'utf8');
    console.log('[apply-android-native] Created res/xml/file_paths.xml with cache-path for FileProvider.');
    return;
  }

  const original = fs.readFileSync(filePathsXml, 'utf8');
  if (/<cache-path\b[^>]*path="\.?"[^>]*\/>/.test(original) || original.includes('name="my_cache"')) {
    console.log('[apply-android-native] res/xml/file_paths.xml already includes cache-path.');
    return;
  }

  const closeIndex = original.lastIndexOf('</paths>');
  if (closeIndex === -1) {
    console.warn('[apply-android-native] Warning: could not locate </paths> in res/xml/file_paths.xml.');
    return;
  }

  const patched = `${original.slice(0, closeIndex)}${cacheEntry}\n${original.slice(closeIndex)}`;
  fs.writeFileSync(filePathsXml, patched, 'utf8');
  console.log('[apply-android-native] Patched res/xml/file_paths.xml with <cache-path name="my_cache" path="." />.');
}

function patchBuildGradleVersion() {
  const rawCode = process.env.ANDROID_VERSION_CODE?.trim();
  const rawName = process.env.ANDROID_VERSION_NAME?.trim();
  const hasCode = Boolean(rawCode);
  const hasName = Boolean(rawName);

  const versionCode = hasCode ? (/^\d+$/.test(rawCode) ? Number.parseInt(rawCode, 10) : NaN) : 1;
  if (hasCode && (!Number.isInteger(versionCode) || versionCode < 1)) {
    throw new Error(`Invalid ANDROID_VERSION_CODE="${rawCode}". Expected a positive integer.`);
  }

  const versionName = (hasName ? rawName : '1.0').replace(/["\\\r\n]/g, '');
  if (hasName && !versionName) {
    throw new Error('Invalid ANDROID_VERSION_NAME. Value cannot be empty after sanitization.');
  }

  if (!fs.existsSync(BUILD_GRADLE_PATH)) {
    if (hasCode || hasName) {
      throw new Error(`build.gradle not found at ${BUILD_GRADLE_PATH}`);
    }
    console.log('[apply-android-native] android/app/build.gradle not found, skipping version patch.');
    return;
  }

  const original = fs.readFileSync(BUILD_GRADLE_PATH, 'utf8');
  const codeRegex = /^(\s*versionCode\s*=?\s*)\d+/m;
  const nameRegex = /^(\s*versionName\s*=?\s*)["'][^"']*["']/m;

  if (!codeRegex.test(original) || !nameRegex.test(original)) {
    throw new Error(`Could not locate versionCode/versionName in ${BUILD_GRADLE_PATH}`);
  }

  const patched = original
    .replace(codeRegex, `$1${versionCode}`)
    .replace(nameRegex, `$1"${versionName}"`);

  if (patched !== original) {
    fs.writeFileSync(BUILD_GRADLE_PATH, patched, 'utf8');
    console.log(
      `[apply-android-native] Updated android/app/build.gradle versionCode=${versionCode}, versionName="${versionName}".`
    );
  } else {
    console.log(
      `[apply-android-native] android/app/build.gradle already at versionCode=${versionCode}, versionName="${versionName}".`
    );
  }
}

function main() {
  if (!fs.existsSync(ANDROID_MAIN)) {
    console.error(
      `[apply-android-native] Error: ${ANDROID_MAIN} does not exist.\n` +
        'Run "npx cap add android" first, then re-run "node scripts/apply-android-native.mjs".'
    );
    process.exit(1);
  }

  const javaCount = copyDirRecursive(NATIVE_SRC_JAVA, ANDROID_JAVA);
  const resCount = copyDirRecursive(NATIVE_SRC_RES, ANDROID_RES);
  console.log(`[apply-android-native] Copied ${javaCount} Java file(s) and ${resCount} resource file(s).`);

  applyLauncherIcons();
  patchAndroidManifest();
  patchFilePathsXml();
  patchBuildGradleVersion();
  console.log('[apply-android-native] Done.');
}

main();

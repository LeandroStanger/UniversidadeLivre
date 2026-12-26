const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const profile = fs.readFileSync(
    path.resolve(__dirname, '..', 'base', 'perfil', 'profile.js'),
    'utf8'
);

test('Android update checks compare same-version releases using the installed release date', () => {
    assert.match(profile, /const fetchLatestRelease = async \(currentVersion, currentReleaseDate, signal\)/);
    assert.match(profile, /currentReleaseDate,\s*latestVersion,/);
    assert.match(
        profile,
        /fetchLatestRelease\(\s*installedAppInfo\.version,\s*projectInfo\.launcherReleaseDate \|\| projectInfo\.desktopReleaseDate \|\| '',\s*controller\.signal\s*\)/
    );
    assert.match(
        profile,
        /launcherRelease = text\.match\([\s\S]*launcher\[-_\]v\?/
    );
    assert.match(
        profile,
        /if \(comparison !== null && comparison !== 0\) return comparison > 0;[\s\S]*latestDate && currentDate && latestDate > currentDate/
    );
});

test('About and the mobile menu show the installed Launcher version on Android', () => {
    assert.match(profile, /installedAppInfo\.platform === 'android'/);
    assert.match(profile, /about_launcher_version_prefix/);
    assert.match(profile, /if \(versionElement\) versionElement\.textContent = versionDisplay;[\s\S]*if \(headerVersionElement\) headerVersionElement\.textContent = versionDisplay;/);
    assert.doesNotMatch(profile, /about_desktop_version_prefix/);
});

test('Android update selection matches a supported ABI and invokes the system installer', () => {
    const bridge = fs.readFileSync(
        path.resolve(__dirname, '..', 'mobile', 'android-capacitor-bridge.js'),
        'utf8'
    );
    const androidPlugin = fs.readFileSync(
        path.resolve(
            __dirname,
            '..',
            'android',
            'app',
            'src',
            'main',
            'java',
            'com',
            'leandrostanger',
            'universidadelivre',
            'OfflineMediaPlugin.java'
        ),
        'utf8'
    );
    const manifest = fs.readFileSync(
        path.resolve(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
        'utf8'
    );

    assert.match(profile, /normalizedAbis\.has\(getApkArchitecture\(asset\.name\)\)/);
    assert.doesNotMatch(profile, /apkAssets\.length === 1/);
    assert.match(profile, /installApk\(\{\s*platformDownloadId:\s*downloadedPlatformId\s*\}\)/);
    assert.match(bridge, /installApk:\s*options\s*=>\s*offlineMedia\.installApk\(options\)/);
    assert.match(androidPlugin, /getUriForDownloadedFile\(platformDownloadId\)/);
    assert.match(androidPlugin, /ACTION_MANAGE_UNKNOWN_APP_SOURCES/);
    assert.match(androidPlugin, /Intent\.ACTION_VIEW/);
    assert.match(manifest, /android\.permission\.REQUEST_INSTALL_PACKAGES/);
});

test('desktop update checks use the release date and expose date-only updates', () => {
    const updateApi = fs.readFileSync(
        path.resolve(__dirname, '..', 'api', 'check-update.php'),
        'utf8'
    );
    const main = fs.readFileSync(path.resolve(__dirname, 'main.cjs'), 'utf8');

    assert.match(
        profile,
        /date: projectInfo\.launcherReleaseDate \|\| projectInfo\.desktopReleaseDate \|\| ''/
    );
    assert.match(updateApi, /version_compare\(\$latestSemver, \$currentSemver, '>'\)/);
    assert.match(updateApi, /launcherRelease\)\) \{\s*\$version = \$launcherRelease\[1\];/);
    assert.match(updateApi, /\$latestDate->format\('Y-m-d'\) > \$currentDate->format\('Y-m-d'\)/);
    assert.match(profile, /installedAppInfo\.platform === 'win32' \|\| installedAppInfo\.platform === 'darwin'/);
    assert.match(profile, /for \(const extension of extensions\)[\s\S]*String\(asset\.name \|\| ''\)\.toLowerCase\(\)\.endsWith\(extension\)/);
    assert.match(profile, /const linuxPackageTypes = \[[\s\S]*type: 'appimage'[\s\S]*type: 'flatpak'[\s\S]*type: 'pacman'/);
    assert.match(main, /process\.platform === 'win32' && extension === '\.exe'/);
    assert.match(main, /process\.platform === 'darwin' && \['\.dmg', '\.zip'\]\.includes\(extension\)/);
    assert.match(main, /process\.platform === 'linux' && extension === '\.appimage'/);
    assert.match(main, /FLATPAK_ID && extension === '\.flatpak'/);
    assert.match(main, /installer\.once\('spawn'[\s\S]*app\.quit\(\)/);
});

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
        /if \(comparison !== null && comparison !== 0\) return comparison > 0;[\s\S]*latestDate > currentDate/
    );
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

    assert.match(
        profile,
        /date: projectInfo\.launcherReleaseDate \|\| projectInfo\.desktopReleaseDate \|\| ''/
    );
    assert.match(updateApi, /version_compare\(\$latestSemver, \$currentSemver, '>'\)/);
    assert.match(updateApi, /\$latestDate > \$currentDate/);
    assert.match(
        profile,
        /installedAppInfo\.supportsAutomaticUpdates\s*&&\s*isDateBasedUpdate\(update\)[\s\S]*showReleasePageButton\(update\)/
    );
});

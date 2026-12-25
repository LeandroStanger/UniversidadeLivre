const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const profile = fs.readFileSync(
    path.resolve(__dirname, '..', 'base', 'perfil', 'profile.js'),
    'utf8'
);

test('Android update checks compare same-version releases using the installed release date', () => {
    assert.match(profile, /const fetchAndroidRelease = async \(currentVersion, currentReleaseDate, signal\)/);
    assert.match(profile, /currentReleaseDate,\s*latestVersion,/);
    assert.match(
        profile,
        /fetchAndroidRelease\(\s*installedAppInfo\.version,\s*projectInfo\.launcherReleaseDate \|\| projectInfo\.desktopReleaseDate \|\| '',\s*controller\.signal\s*\)/
    );
    assert.match(
        profile,
        /if \(comparison !== null && comparison !== 0\) return comparison > 0;[\s\S]*latestDate > currentDate/
    );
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

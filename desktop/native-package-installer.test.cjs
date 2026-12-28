const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
    detectInstalledPackageType,
    detectNativePackageType,
    getNativeInstallCommand
} = require('./native-package-installer.cjs');

test('installed package detection prioritizes AppImage and Flatpak markers', () => {
    const run = () => {
        throw new Error('Package database must not be queried for these formats.');
    };

    assert.equal(detectInstalledPackageType({
        platform: 'linux',
        env: { APPIMAGE: '/tmp/launcher.AppImage' },
        run
    }), 'appimage');
    assert.equal(detectInstalledPackageType({
        platform: 'linux',
        env: { FLATPAK_ID: 'io.github.leandrostanger.universidadelivre' },
        run
    }), 'flatpak');
});

test('installed package detection identifies the owner of the executable', () => {
    const calls = [];
    const result = detectInstalledPackageType({
        platform: 'linux',
        executablePaths: ['/opt/universidade-livre-launcher/universidade-livre-launcher'],
        env: {},
        run: (command, args) => {
            calls.push([command, args]);
            return { status: command === 'pacman' ? 0 : 1 };
        }
    });

    assert.equal(result, 'pacman');
    assert.deepEqual(calls, [[
        'pacman',
        ['-Qo', '--', '/opt/universidade-livre-launcher/universidade-livre-launcher']
    ]]);
});

test('native manager detection maps Arch, Debian and Fedora families', () => {
    assert.equal(detectNativePackageType({
        platform: 'linux',
        osReleaseText: 'ID=manjaro\nID_LIKE=arch\n',
        commandAvailable: command => command === 'pacman'
    }), 'pacman');
    assert.equal(detectNativePackageType({
        platform: 'linux',
        osReleaseText: 'ID=ubuntu\nID_LIKE=debian\n',
        commandAvailable: command => command === 'apt'
    }), 'deb');
    assert.equal(detectNativePackageType({
        platform: 'linux',
        osReleaseText: 'ID=fedora\n',
        commandAvailable: command => command === 'dnf'
    }), 'rpm');
});

test('native package installation uses argument arrays and the system auth prompt', () => {
    const packagePath = '/tmp/Universidade Livre 3.0.0.pacman';
    assert.deepEqual(getNativeInstallCommand('pacman', packagePath), {
        command: 'pkexec',
        args: ['pacman', '-U', '--noconfirm', packagePath]
    });
    assert.deepEqual(getNativeInstallCommand('deb', '/tmp/launcher.deb', {
        commandAvailable: command => command === 'apt'
    }), {
        command: 'pkexec',
        args: ['apt', 'install', '--yes', '/tmp/launcher.deb']
    });
    assert.deepEqual(getNativeInstallCommand('rpm', '/tmp/launcher.rpm', {
        commandAvailable: command => command === 'dnf'
    }), {
        command: 'pkexec',
        args: ['dnf', 'install', '--assumeyes', '/tmp/launcher.rpm']
    });
    assert.deepEqual(getNativeInstallCommand('flatpak', '/tmp/launcher.flatpak'), {
        command: 'flatpak',
        args: ['install', '--user', '--noninteractive', '--assumeyes', '--or-update', '/tmp/launcher.flatpak']
    });
});

test('Linux update selection uses the installed package and provides a restart action', () => {
    const root = path.resolve(__dirname, '..');
    const profile = fs.readFileSync(path.join(root, 'base', 'perfil', 'profile.js'), 'utf8');
    const main = fs.readFileSync(path.join(root, 'desktop', 'main.cjs'), 'utf8');
    const preload = fs.readFileSync(path.join(root, 'desktop', 'preload.cjs'), 'utf8');
    const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

    assert.match(profile, /candidate\.type === installedAppInfo\.installedPackageType/);
    assert.match(profile, /\{ type: 'pacman', extension: '\.pacman', label: 'Pacman' \}/);
    assert.match(profile, /candidate\.type === installedType/);
    assert.match(profile, /getCompatibleLinuxAsset\(update, packageType\.type\)/);
    assert.match(profile, /updatePackages\.childElementCount === 0[\s\S]*about_update_package_missing/);
    assert.doesNotMatch(profile, /nativeInstallButton|nativePackageType/);
    assert.match(profile, /updateCheckButton\?\.addEventListener\('click'[\s\S]*runUpdateCheck\(true\)/);
    assert.doesNotMatch(profile, /^\s*runUpdateCheck\(\);\s*$/m);
    assert.match(profile, /manualUpdateCheckController\.abort\('manual-check-cancelled'\)/);
    assert.match(profile, /about_update_cancelled/);
    assert.match(profile, /updateSection\.hidden = false/);
    assert.match(profile, /if \(!update\.hasUpdate\) return;[\s\S]*updateSection\.hidden = false/);
    assert.match(index, /id="aboutUpdateCheckButton" class="about-update-button about-update-check"[^>]*hidden/);
    assert.match(index, /id="aboutUpdateSection" class="about-update-section" hidden/);
    assert.match(main, /installedPackageType:\s*isLinux/);
    assert.match(main, /ipcMain\.handle\('desktop:restart'/);
    assert.match(main, /app\.relaunch\(\)/);
    assert.doesNotMatch(main, /setInterval\(checkForUpdates/);
    assert.doesNotMatch(main, /console\.error\('Unable to check for desktop updates:'/);
    assert.match(preload, /restartApp: \(\) => ipcRenderer\.invoke\('desktop:restart'\)/);
    assert.match(index, /id="aboutUpdateRestartButton"/);
    assert.match(profile, /status\.state === 'package-install-complete'[\s\S]*restartButton\.hidden = false/);
});

test('every app page exposes the manual update check in its About modal', () => {
    const root = path.resolve(__dirname, '..');
    const pages = [
        'index.html',
        'auditorio/auditorio.html',
        'biblioteca/biblioteca.html',
        'comunidade/comunidade.html',
        'notas/notas.html'
    ];
    const updateCheckButton = /id="aboutUpdateCheckButton" class="about-update-button about-update-check"[^>]*hidden/;

    for (const page of pages) {
        const html = fs.readFileSync(path.join(root, page), 'utf8');
        assert.match(html, updateCheckButton, `${page} should expose manual update checks`);
    }
});

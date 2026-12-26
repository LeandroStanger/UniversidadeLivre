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

test('Linux update selection uses the installed format and offers native installation', () => {
    const root = path.resolve(__dirname, '..');
    const profile = fs.readFileSync(path.join(root, 'base', 'perfil', 'profile.js'), 'utf8');
    const main = fs.readFileSync(path.join(root, 'desktop', 'main.cjs'), 'utf8');
    const flatpakManifest = fs.readFileSync(
        path.join(root, 'packaging', 'flatpak', 'io.github.leandrostanger.universidadelivre.yml'),
        'utf8'
    );

    assert.match(profile, /candidate\.type === installedAppInfo\.installedPackageType/);
    assert.match(profile, /candidate\.type === installedAppInfo\.nativePackageType/);
    assert.match(profile, /nativeInstallButton\.addEventListener\('click'/);
    assert.match(main, /installedPackageType:\s*isLinux/);
    assert.match(main, /nativePackageType:\s*isLinux/);
    assert.match(flatpakManifest, /desktop-native-package-installer\.cjs/);
});

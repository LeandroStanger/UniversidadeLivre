const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const PACKAGE_OWNER_QUERIES = [
    { command: 'pacman', args: filePath => ['-Qo', '--', filePath], type: 'pacman' },
    { command: 'dpkg-query', args: filePath => ['-S', filePath], type: 'deb' },
    { command: 'rpm', args: filePath => ['-qf', '--', filePath], type: 'rpm' }
];

function runCommand(command, args) {
    return spawnSync(command, args, {
        encoding: 'utf8',
        timeout: 3000,
        windowsHide: true
    });
}

function commandAvailable(command, run = runCommand) {
    const result = run(command, ['--version']);
    return result.status === 0;
}

function detectInstalledPackageType({
    platform = process.platform,
    env = process.env,
    executablePaths = [process.execPath],
    run = runCommand
} = {}) {
    if (platform !== 'linux') return null;
    if (env.APPIMAGE) return 'appimage';
    if (env.FLATPAK_ID) return 'flatpak';

    for (const filePath of [...new Set(executablePaths.filter(Boolean))]) {
        for (const query of PACKAGE_OWNER_QUERIES) {
            const result = run(query.command, query.args(filePath));
            if (result.status === 0) return query.type;
            if (result.error && result.error.code !== 'ENOENT') {
                console.warn(`[Updater] Não foi possível consultar ${query.command}.`, result.error);
            }
        }
    }

    return null;
}

function getOsReleaseText(filePath = '/etc/os-release') {
    try {
        return fs.readFileSync(filePath, 'utf8');
    } catch (error) {
        if (error.code !== 'ENOENT') {
            console.warn('[Updater] Não foi possível ler /etc/os-release.', error);
        }
        return '';
    }
}

function getDistributionIds(osReleaseText) {
    const fields = Object.fromEntries(
        String(osReleaseText || '')
            .split(/\r?\n/)
            .map(line => line.match(/^([A-Z_]+)=(.*)$/))
            .filter(Boolean)
            .map(([, key, value]) => [key, value.replace(/^["']|["']$/g, '').toLowerCase()])
    );
    return [fields.ID, ...(fields.ID_LIKE || '').split(/\s+/)].filter(Boolean);
}

function detectNativePackageType({
    platform = process.platform,
    osReleaseText = getOsReleaseText(),
    commandAvailable: hasCommand = command => commandAvailable(command)
} = {}) {
    if (platform !== 'linux') return null;

    const distributionIds = getDistributionIds(osReleaseText);
    const knownManagers = [
        { type: 'pacman', command: 'pacman', ids: /^(arch|manjaro|endeavouros|artix|garuda)$/ },
        { type: 'deb', command: 'apt', ids: /^(debian|ubuntu|linuxmint|pop|raspbian|elementary|zorin)$/ },
        { type: 'rpm', command: 'dnf', ids: /^(fedora|rhel|centos|rocky|almalinux|nobara|opensuse|suse|mageia)$/ }
    ];

    for (const manager of knownManagers) {
        if (distributionIds.some(id => manager.ids.test(id)) && hasCommand(manager.command)) {
            return manager.type;
        }
    }

    const availableManagers = [
        ['pacman', 'pacman'],
        ['apt', 'deb'],
        ['dnf', 'rpm'],
        ['zypper', 'rpm'],
        ['yum', 'rpm'],
        ['flatpak', 'flatpak']
    ];
    return availableManagers.find(([command]) => hasCommand(command))?.[1] || null;
}

function getNativeInstallCommand(packageType, packagePath, {
    commandAvailable: hasCommand = command => commandAvailable(command)
} = {}) {
    if (!packagePath) throw new Error('Caminho do pacote não informado.');
    if (packageType === 'flatpak') {
        return {
            command: 'flatpak',
            args: ['install', '--user', '--noninteractive', '--assumeyes', '--or-update', packagePath]
        };
    }
    if (packageType === 'pacman') {
        return {
            command: 'pkexec',
            args: ['pacman', '-U', '--noconfirm', packagePath]
        };
    }
    if (packageType === 'deb' && hasCommand('apt')) {
        return {
            command: 'pkexec',
            args: ['apt', 'install', '--yes', packagePath]
        };
    }
    if (packageType === 'rpm') {
        const manager = ['dnf', 'zypper', 'yum'].find(hasCommand);
        if (manager === 'dnf') {
            return { command: 'pkexec', args: ['dnf', 'install', '--assumeyes', packagePath] };
        }
        if (manager === 'zypper') {
            return { command: 'pkexec', args: ['zypper', '--non-interactive', 'install', packagePath] };
        }
        if (manager === 'yum') {
            return { command: 'pkexec', args: ['yum', 'localinstall', '--assumeyes', packagePath] };
        }
    }
    throw new Error(`Não há um instalador nativo disponível para o formato ${packageType}.`);
}

module.exports = {
    detectInstalledPackageType,
    detectNativePackageType,
    getNativeInstallCommand
};

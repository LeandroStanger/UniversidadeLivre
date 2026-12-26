const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const PHP_VERSION = '8.5.13';
const SPC_VERSION = '3.0.0';
const SPC_BUILD_ATTEMPTS = 3;
const SPC_RETRY_DELAY_MS = 5000;
const SPC_MAC_X64_SHA256 = '50a4d1dc834cfefd6dfbd9b26feed6bb02beff8760a0788366f93b7cfdf5eb97';
const STATIC_PHP_BUILDER_URL = `https://dl.static-php.dev/v3/spc-bin/${SPC_VERSION}/spc-macos-x86_64`;
const LICENSE_BASE_URL = 'https://dl.static-php.dev/v3/php-bin/common/license';
const PHP_TARGETS = {
    'linux-x64': {
        combination: 'common',
        archive: `php-${PHP_VERSION}-cli-linux-x86_64.tar.gz`,
        sha256: '4ca44366c128abdde7a1ce8f26dfcde0f6d26e7c1a6f224f02c01dbdc0eeb35f'
    },
    'linux-arm64': {
        combination: 'common',
        archive: `php-${PHP_VERSION}-cli-linux-aarch64.tar.gz`,
        sha256: 'aaf73633023221c7d5856f0dff880f643c54947b7ece96dc9386aa6f4362af7d'
    },
    'darwin-arm64': {
        combination: 'common',
        archive: `php-${PHP_VERSION}-cli-macos-aarch64.tar.gz`,
        sha256: 'a94d0ef15dd5c2bd5c2c34676088f28a2b55d642cf4db50999a78d09542b1899'
    },
    'win32-x64': {
        combination: 'spc-max',
        archive: `php-${PHP_VERSION}-cli-win.zip`,
        sha256: '91c01427f7de2a1c8c65b56c70b48d5a815281f91cb0b1a0a2c9253c78212322'
    },
    'win32-arm64': {
        combination: 'spc-max',
        archive: `php-${PHP_VERSION}-cli-win.zip`,
        sha256: '91c01427f7de2a1c8c65b56c70b48d5a815281f91cb0b1a0a2c9253c78212322'
    }
};

function getPhpTarget(platform = process.platform, architecture = process.arch) {
    const target = PHP_TARGETS[`${platform}-${architecture}`] || (
        platform === 'darwin' && architecture === 'x64'
            ? { combination: 'common', compileFromSource: true }
            : null
    );
    if (!target) {
        throw new Error(`Não há um pacote PHP portátil para ${platform}-${architecture}.`);
    }
    return {
        ...target,
        platformDirectory: `${platformNames[platform]}-${architecture}`,
        executableName: platform === 'win32' ? 'php.exe' : 'php'
    };
}

const platformNames = { darwin: 'mac', win32: 'win', linux: 'linux' };

function getTargetFingerprint(target) {
    return target.sha256 || `static-php-${SPC_VERSION}-${PHP_VERSION}-curl-openssl-zlib`;
}

async function fetchResponse(url) {
    const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(300_000)
    });
    if (!response.ok) throw new Error(`Download falhou com HTTP ${response.status}: ${url}`);
    const finalUrl = new URL(response.url);
    if (finalUrl.protocol !== 'https:' || !['dl.static-php.dev', 'files.static-php.dev'].includes(finalUrl.hostname)) {
        throw new Error(`O download do PHP foi redirecionado para um host inesperado: ${finalUrl.hostname}`);
    }
    return response;
}

async function fetchBuffer(url) {
    const response = await fetchResponse(url);
    return Buffer.from(await response.arrayBuffer());
}

async function fetchLicenseFiles(destinationDirectory) {
    const listing = await fetchBuffer(`${LICENSE_BASE_URL}/?format=json`);
    let entries;
    try {
        entries = JSON.parse(listing.toString('utf8'));
    } catch (error) {
        throw new Error('A lista de licenças do PHP está inválida.', { cause: error });
    }
    if (!Array.isArray(entries)) throw new Error('A lista de licenças do PHP está inválida.');

    const filenames = entries
        .filter(entry => !entry.is_dir && /^[A-Za-z0-9._-]+$/.test(entry.name))
        .map(entry => entry.name);
    if (!filenames.includes('SUMMARY.json') || !filenames.some(name => name.endsWith('_LICENSE.txt'))) {
        throw new Error('A lista de licenças do PHP está incompleta.');
    }

    await fs.promises.mkdir(destinationDirectory, { recursive: true });
    for (let index = 0; index < filenames.length; index += 8) {
        await Promise.all(filenames.slice(index, index + 8).map(async filename => {
            const contents = await fetchBuffer(`${LICENSE_BASE_URL}/${encodeURIComponent(filename)}`);
            if (contents.length === 0) throw new Error(`A licença ${filename} está vazia.`);
            await fs.promises.writeFile(path.join(destinationDirectory, filename), contents);
        }));
    }
}

function extractPhp(archivePath, destinationDirectory, platform) {
    if (platform === 'win32') {
        if (process.platform !== 'win32') {
            execFileSync('unzip', ['-q', archivePath, '-d', destinationDirectory], { stdio: 'inherit' });
            return;
        }
        execFileSync('tar', ['-xf', archivePath, '-C', destinationDirectory], { stdio: 'inherit' });
        return;
    }
    execFileSync('tar', ['-xzf', archivePath, '-C', destinationDirectory, 'php'], { stdio: 'inherit' });
}

function getQemuAarch64Command(run = spawnSync) {
    for (const command of ['qemu-aarch64', 'qemu-aarch64-static']) {
        const result = run(command, ['--version'], { encoding: 'utf8' });
        if (!result.error) return command;
        if (result.error.code !== 'ENOENT') {
            throw new Error(`Não foi possível iniciar ${command}: ${result.error.message}`, { cause: result.error });
        }
    }
    throw new Error('QEMU AArch64 não está instalado (qemu-aarch64 ou qemu-aarch64-static).');
}

function verifyPhp(executablePath, platform = process.platform, architecture = process.arch) {
    if (platform === 'darwin' && process.platform !== 'darwin') {
        const inspection = spawnSync('file', [executablePath], { encoding: 'utf8' });
        if (inspection.error) {
            throw new Error(`Não foi possível inspecionar o PHP para macOS: ${inspection.error.message}`, { cause: inspection.error });
        }
        const expectedArchitecture = architecture === 'arm64' ? 'arm64' : 'x86_64';
        if (inspection.status !== 0 || !inspection.stdout.includes('Mach-O') || !inspection.stdout.includes(expectedArchitecture)) {
            throw new Error(`O PHP portátil não é um executável macOS ${expectedArchitecture}: ${inspection.stdout.trim()}`);
        }
        return;
    }

    const qemuCommand = platform === 'linux' && architecture === 'arm64' && process.arch !== 'arm64'
        ? getQemuAarch64Command()
        : null;
    const runPhp = args => {
        const command = platform === 'win32' && process.platform !== 'win32'
            ? 'wine'
            : qemuCommand || executablePath;
        const commandArgs = command === 'wine' || command === qemuCommand
            ? [executablePath, ...args]
            : args;
        const result = spawnSync(command, commandArgs, { encoding: 'utf8' });
        if (result.error) throw new Error(`Não foi possível executar o PHP portátil: ${result.error.message}`, { cause: result.error });
        return result;
    };
    const version = runPhp(['-v']);
    if (version.status !== 0 || !version.stdout.includes(`PHP ${PHP_VERSION} `)) {
        const diagnostics = [version.stdout, version.stderr].filter(Boolean).join('\n').trim();
        throw new Error(`O PHP portátil não passou na verificação de versão (código ${version.status}): ${diagnostics}`);
    }
    const extensions = runPhp(['-m']);
    if (extensions.status !== 0 || !/^\s*curl\s*$/im.test(extensions.stdout) || !/^\s*openssl\s*$/im.test(extensions.stdout)) {
        const diagnostics = [extensions.stdout, extensions.stderr].filter(Boolean).join('\n').trim();
        throw new Error(`O PHP portátil não contém as extensões cURL e OpenSSL necessárias (código ${extensions.status}): ${diagnostics}`);
    }
}

async function createDarwinCmakeWrapper(temporaryDirectory, cmakePath) {
    const wrapperDirectory = path.join(temporaryDirectory, 'cmake-bin');
    await fs.promises.mkdir(wrapperDirectory);
    const quoteShell = value => `'${value.replace(/'/g, "'\\''")}'`;
    const wrapperPath = path.join(wrapperDirectory, 'cmake');
    await fs.promises.writeFile(wrapperPath, [
        '#!/bin/sh',
        'case "$1" in',
        '    --build|--install|--open|--workflow|--find-package|-E|-P|--version|--help|--help-*)',
        `        exec ${quoteShell(cmakePath)} "$@"`,
        '        ;;',
        'esac',
        'for argument do',
        '    case "$argument" in',
        '        -DCMAKE_TOOLCHAIN_FILE=*) toolchain_path="${argument#*=}" ;;',
        '        -DCURL_USE_OPENSSL=ON) configure_curl=1 ;;',
        '    esac',
        'done',
        'if [ -n "${toolchain_path:-}" ]; then',
        '    if [ ! -f "$toolchain_path" ]; then',
        '        echo "CMake toolchain file does not exist: $toolchain_path" >&2',
        '        exit 1',
        '    fi',
        '    if ! grep -q "ULIVRE_CMAKE_IGNORE_PREFIX_FIX" "$toolchain_path"; then',
        `        printf '%s\\n' '' 'set(CMAKE_IGNORE_PREFIX_PATH "/usr/local")' 'set(ULIVRE_CMAKE_IGNORE_PREFIX_FIX TRUE)' >> "$toolchain_path"`,
        '    fi',
        '    if [ "${configure_curl:-0}" = "1" ] && ! grep -q "ULIVRE_CURL_OPENSSL_ENGINE_FIX" "$toolchain_path"; then',
        `        printf '%s\\n' '' 'set(CMAKE_C_FLAGS "\${CMAKE_C_FLAGS} -DOPENSSL_NO_ENGINE")' 'set(CMAKE_C_FLAGS_INIT "\${CMAKE_C_FLAGS_INIT} -DOPENSSL_NO_ENGINE")' 'set(ULIVRE_CURL_OPENSSL_ENGINE_FIX TRUE)' >> "$toolchain_path"`,
        '    fi',
        'elif [ "${configure_curl:-0}" = "1" ]; then',
        '    echo "CMake toolchain file is required for the curl/OpenSSL compatibility fix." >&2',
        '    exit 1',
        'fi',
        `exec ${quoteShell(cmakePath)} "$@"`,
        ''
    ].join('\n'), { mode: 0o755 });
    return wrapperDirectory;
}

async function runStaticPhpBuild(spcPath, args, options, retryDelayMs = SPC_RETRY_DELAY_MS) {
    for (let attempt = 1; attempt <= SPC_BUILD_ATTEMPTS; attempt++) {
        try {
            execFileSync(spcPath, args, options);
            return;
        } catch (error) {
            if (error.status !== 75 || attempt === SPC_BUILD_ATTEMPTS) throw error;
            console.warn(`StaticPHP download failed (attempt ${attempt}/${SPC_BUILD_ATTEMPTS}); retrying.`);
            await new Promise(resolve => setTimeout(resolve, retryDelayMs));
        }
    }
}

async function buildMacIntelPhp(temporaryDirectory) {
    const spcPath = path.join(temporaryDirectory, 'spc');
    const spc = await fetchBuffer(STATIC_PHP_BUILDER_URL);
    if (crypto.createHash('sha256').update(spc).digest('hex') !== SPC_MAC_X64_SHA256) {
        throw new Error('Checksum SHA-256 inválido para o compilador StaticPHP.');
    }
    await fs.promises.writeFile(spcPath, spc);
    await fs.promises.chmod(spcPath, 0o755);
    const cmakePath = execFileSync('which', ['cmake'], { encoding: 'utf8' }).trim();
    if (!cmakePath) throw new Error('Não foi possível localizar o CMake para compilar o PHP no macOS Intel.');
    const cmakeWrapperDirectory = await createDarwinCmakeWrapper(temporaryDirectory, cmakePath);
    const environment = {
        ...process.env,
        PATH: `${cmakeWrapperDirectory}${path.delimiter}${process.env.PATH || ''}`
    };
    try {
        await runStaticPhpBuild(spcPath, [
            'build:php',
            'curl,openssl,zlib',
            '--build-cli',
            `--dl-with-php=${PHP_VERSION}`,
            '--dl-prefer-binary',
            '--dl-parallel=2',
            '--dl-retry=5'
        ], { cwd: temporaryDirectory, env: environment, stdio: 'inherit' });
    } catch (error) {
        const shellLogPath = path.join(temporaryDirectory, 'log', 'spc.shell.log');
        try {
            const shellLog = await fs.promises.readFile(shellLogPath, 'utf8');
            console.error(`StaticPHP shell log (last 16000 characters):\n${shellLog.slice(-16000)}`);
        } catch (logError) {
            console.error(`Could not read the StaticPHP shell log: ${logError.message}`);
        }
        throw error;
    }
    return path.join(temporaryDirectory, 'buildroot', 'bin', 'php');
}

async function preparePhp(platform = process.platform, architecture = process.arch) {
    const target = getPhpTarget(platform, architecture);
    const targetFingerprint = getTargetFingerprint(target);
    const binaryDirectory = path.join(__dirname, 'bin', 'php', target.platformDirectory);
    const executablePath = path.join(binaryDirectory, target.executableName);
    const markerPath = path.join(binaryDirectory, '.php-version.json');
    const licenseDirectory = path.join(binaryDirectory, 'licenses');
    const temporaryDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ulivre-php-'));
    let stagingDirectory;

    try {
        await fs.promises.mkdir(binaryDirectory, { recursive: true });
        stagingDirectory = await fs.promises.mkdtemp(path.join(binaryDirectory, '.php-stage-'));
        try {
            const marker = JSON.parse(await fs.promises.readFile(markerPath, 'utf8'));
            const [binary, licenses] = await Promise.all([
                fs.promises.stat(executablePath),
                fs.promises.readdir(licenseDirectory)
            ]);
            if (
                marker.version === PHP_VERSION
                && marker.sha256 === targetFingerprint
                && binary.isFile()
                && binary.size > 0
                && licenses.some(name => name.endsWith('_LICENSE.txt'))
            ) {
                verifyPhp(executablePath, platform, architecture);
                return executablePath;
            }
        } catch (error) {
            if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
        }

        let extractedBinary;
        if (target.compileFromSource) {
            extractedBinary = await buildMacIntelPhp(temporaryDirectory);
        } else {
            const archivePath = path.join(temporaryDirectory, target.archive);
            const archive = await fetchBuffer(
                `https://dl.static-php.dev/v3/php-bin/${target.combination}/${target.archive}`
            );
            const actualSha256 = crypto.createHash('sha256').update(archive).digest('hex');
            if (actualSha256 !== target.sha256) {
                throw new Error(`Checksum SHA-256 inválido para ${target.archive}.`);
            }
            await fs.promises.writeFile(archivePath, archive);

            const extractionDirectory = path.join(temporaryDirectory, 'php');
            await fs.promises.mkdir(extractionDirectory);
            extractPhp(archivePath, extractionDirectory, platform);
            extractedBinary = path.join(extractionDirectory, target.executableName);
        }
        const binaryStats = await fs.promises.stat(extractedBinary);
        if (!binaryStats.isFile() || binaryStats.size === 0) {
            throw new Error('O pacote baixado não contém o executável PHP esperado.');
        }
        if (platform !== 'win32') await fs.promises.chmod(extractedBinary, 0o755);
        verifyPhp(extractedBinary, platform, architecture);

        const stagedLicenses = path.join(stagingDirectory, 'licenses');
        await fetchLicenseFiles(stagedLicenses);
        const stagedBinary = path.join(stagingDirectory, target.executableName);
        await fs.promises.copyFile(extractedBinary, stagedBinary);
        if (platform !== 'win32') await fs.promises.chmod(stagedBinary, 0o755);
        await fs.promises.rm(licenseDirectory, { recursive: true, force: true });
        await fs.promises.rm(executablePath, { force: true });
        await fs.promises.rename(stagedLicenses, licenseDirectory);
        await fs.promises.rename(stagedBinary, executablePath);
        await fs.promises.writeFile(markerPath, JSON.stringify({
            version: PHP_VERSION,
            sha256: targetFingerprint,
            combination: target.combination
        }));
        return executablePath;
    } finally {
        if (stagingDirectory) await fs.promises.rm(stagingDirectory, { recursive: true, force: true });
        await fs.promises.rm(temporaryDirectory, { recursive: true, force: true });
    }
}

if (require.main === module) {
    const [platform, architecture] = process.argv.slice(2);
    preparePhp(platform, architecture).then(executablePath => {
        console.log(`PHP ${PHP_VERSION} preparado: ${executablePath}`);
    }).catch(error => {
        console.error('Não foi possível preparar o runtime PHP portátil:', error);
        process.exitCode = 1;
    });
}

module.exports = {
    createDarwinCmakeWrapper,
    getPhpTarget,
    getQemuAarch64Command,
    preparePhp,
    runStaticPhpBuild
};

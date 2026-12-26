const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const test = require('node:test');
const {
    createDarwinCmakeWrapper,
    getPhpTarget,
    getQemuAarch64Command,
    runStaticPhpBuild
} = require('./prepare-php.cjs');

test('resolves bundled PHP targets for the supported desktop builds', () => {
    assert.equal(getPhpTarget('linux', 'x64').archive, 'php-8.5.13-cli-linux-x86_64.tar.gz');
    assert.equal(getPhpTarget('linux', 'arm64').archive, 'php-8.5.13-cli-linux-aarch64.tar.gz');
    assert.equal(getPhpTarget('darwin', 'arm64').archive, 'php-8.5.13-cli-macos-aarch64.tar.gz');
    assert.equal(getPhpTarget('win32', 'x64').executableName, 'php.exe');
    assert.equal(getPhpTarget('win32', 'arm64').archive, 'php-8.5.13-cli-win.zip');
});

test('builds the portable PHP runtime from source on Intel macOS', () => {
    assert.equal(getPhpTarget('darwin', 'x64').compileFromSource, true);
});

test('selects installed QEMU AArch64 command, including the static variant', () => {
    assert.equal(getQemuAarch64Command(command => ({
        status: command === 'qemu-aarch64' ? 0 : 1
    })), 'qemu-aarch64');

    const attempts = [];
    assert.equal(getQemuAarch64Command(command => {
        attempts.push(command);
        return command === 'qemu-aarch64'
            ? { error: { code: 'ENOENT' } }
            : { status: 0 };
    }), 'qemu-aarch64-static');
    assert.deepEqual(attempts, ['qemu-aarch64', 'qemu-aarch64-static']);
});

test('retries transient StaticPHP download failures but not other errors', async () => {
    const temporaryDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'php-build-retry-'));
    const script = [
        "const fs = require('node:fs');",
        'const counterPath = process.argv[1];',
        'const exitCode = Number(process.argv[2]);',
        "const attempts = Number(fs.existsSync(counterPath) ? fs.readFileSync(counterPath, 'utf8') : 0) + 1;",
        "fs.writeFileSync(counterPath, String(attempts));",
        'if (attempts === 1) process.exit(exitCode);'
    ].join('\n');
    try {
        const downloadFailureCounter = path.join(temporaryDirectory, 'download-attempts');
        await runStaticPhpBuild(
            process.execPath,
            ['-e', script, downloadFailureCounter, '75'],
            { stdio: 'ignore' },
            0
        );
        assert.equal(await fs.promises.readFile(downloadFailureCounter, 'utf8'), '2');

        const buildFailureCounter = path.join(temporaryDirectory, 'build-attempts');
        await assert.rejects(
            runStaticPhpBuild(
                process.execPath,
                ['-e', script, buildFailureCounter, '1'],
                { stdio: 'ignore' },
                0
            ),
            error => error.status === 1
        );
        assert.equal(await fs.promises.readFile(buildFailureCounter, 'utf8'), '1');
    } finally {
        await fs.promises.rm(temporaryDirectory, { recursive: true, force: true });
    }
});

test('reports desktop targets without a PHP runtime', () => {
    assert.throws(() => getPhpTarget('freebsd', 'x64'), /Não há um pacote PHP portátil/);
});

test('patches the Intel Mac CMake toolchain for bundled OpenSSL', {
    skip: process.platform === 'win32'
}, async () => {
    const temporaryDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'php-cmake-wrapper-'));
    try {
        const fakeCmakePath = path.join(temporaryDirectory, 'real-cmake');
        const toolchainPath = path.join(temporaryDirectory, 'toolchain.cmake');
        await fs.promises.writeFile(fakeCmakePath, '#!/bin/sh\nprintf "<%s>\\n" "$@"\n', { mode: 0o755 });
        await fs.promises.writeFile(toolchainPath, 'set(CMAKE_SYSTEM_NAME Darwin)');
        const wrapperDirectory = await createDarwinCmakeWrapper(temporaryDirectory, fakeCmakePath);
        const wrapperPath = path.join(wrapperDirectory, 'cmake');
        const configureOutput = execFileSync(
            wrapperPath,
            [`-DCMAKE_TOOLCHAIN_FILE=${toolchainPath}`, '-S', 'source'],
            { encoding: 'utf8' }
        );
        const curlConfigureOutput = execFileSync(
            wrapperPath,
            [`-DCMAKE_TOOLCHAIN_FILE=${toolchainPath}`, '-DCURL_USE_OPENSSL=ON'],
            { encoding: 'utf8' }
        );
        const toolchain = await fs.promises.readFile(toolchainPath, 'utf8');
        const buildOutput = execFileSync(wrapperPath, ['--build', 'build'], { encoding: 'utf8' });

        assert.equal(
            configureOutput,
            `<-DCMAKE_TOOLCHAIN_FILE=${toolchainPath}>\n<-S>\n<source>\n`
        );
        assert.equal(
            curlConfigureOutput,
            `<-DCMAKE_TOOLCHAIN_FILE=${toolchainPath}>\n<-DCURL_USE_OPENSSL=ON>\n`
        );
        assert.match(toolchain, /set\(CMAKE_SYSTEM_NAME Darwin\)\nset\(CMAKE_IGNORE_PREFIX_PATH/);
        assert.match(toolchain, /set\(CMAKE_IGNORE_PREFIX_PATH "\/usr\/local"\)/);
        assert.match(toolchain, /set\(CMAKE_C_FLAGS "\$\{CMAKE_C_FLAGS\} -DOPENSSL_NO_ENGINE"\)/);
        assert.match(toolchain, /set\(CMAKE_C_FLAGS_INIT "\$\{CMAKE_C_FLAGS_INIT\} -DOPENSSL_NO_ENGINE"\)/);
        assert.equal((toolchain.match(/ULIVRE_CMAKE_IGNORE_PREFIX_FIX/g) || []).length, 1);
        assert.equal((toolchain.match(/ULIVRE_CURL_OPENSSL_ENGINE_FIX/g) || []).length, 1);
        assert.equal(buildOutput, '<--build>\n<build>\n');
        const missingCflags = spawnSync(wrapperPath, ['-DCURL_USE_OPENSSL=ON'], {
            encoding: 'utf8'
        });
        assert.equal(missingCflags.status, 1);
        assert.match(missingCflags.stderr, /CMake toolchain file is required/);
    } finally {
        await fs.promises.rm(temporaryDirectory, { recursive: true, force: true });
    }
});

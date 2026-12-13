const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {
    findSha256,
    formatExecutionDiagnostics,
    isPeArchitecture
} = require('./download-yt-dlp.cjs');

const checksum = 'a0c3101b4158d1dfb7d6a78a7bf0f3de80c96bb423c152beec8beb22786f2238';
const denoChecksum = `Algorithm : SHA256
Hash      : ${checksum.toUpperCase()}
Path      : C:\\a\\deno\\deno\\target\\release\\deno-x86_64-pc-windows-msvc.zip`;

test('reads Deno release checksum metadata on Windows', () => {
    assert.equal(
        findSha256(denoChecksum, 'deno-x86_64-pc-windows-msvc.zip'),
        checksum
    );
});

test('reads checksums from a SHA256SUMS list', () => {
    assert.equal(
        findSha256(`${checksum} *yt-dlp.exe\n${'f'.repeat(64)} other.exe`, 'yt-dlp.exe'),
        checksum
    );
});

test('rejects metadata for a different asset', () => {
    assert.throws(
        () => findSha256(denoChecksum, 'deno-aarch64-pc-windows-msvc.zip'),
        /checksum oficial/
    );
});

test('identifies Windows ARM64 executables from their PE headers', async () => {
    const temporaryDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pe-architecture-'));
    try {
        const executablePath = path.join(temporaryDirectory, 'arm64.exe');
        const executable = Buffer.alloc(0x86);
        executable.write('MZ', 0, 'ascii');
        executable.writeUInt32LE(0x80, 0x3c);
        executable.write('PE\u0000\u0000', 0x80, 'binary');
        executable.writeUInt16LE(0xaa64, 0x84);
        await fs.promises.writeFile(executablePath, executable);

        assert.equal(isPeArchitecture(executablePath, 'arm64'), true);
        assert.equal(isPeArchitecture(executablePath, 'x64'), false);
    } finally {
        await fs.promises.rm(temporaryDirectory, { recursive: true, force: true });
    }
});

test('preserves subprocess diagnostics when runtime validation fails', () => {
    assert.equal(
        formatExecutionDiagnostics({
            error: null,
            status: 1,
            signal: null,
            stdout: '',
            stderr: 'qemu failed'
        }),
        'exit code: 1\nstderr: qemu failed'
    );
});

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const YT_DLP_VERSION = '2026.12.06';
const DENO_VERSION = '2.9.8';
const YT_DLP_RELEASE = `https://github.com/yt-dlp/yt-dlp/releases/download/${YT_DLP_VERSION}`;
const DENO_RELEASE = `https://github.com/denoland/deno/releases/download/v${DENO_VERSION}`;
const YT_DLP_REPOSITORY = `https://raw.githubusercontent.com/yt-dlp/yt-dlp/${YT_DLP_VERSION}`;
const DENO_REPOSITORY = `https://raw.githubusercontent.com/denoland/deno/v${DENO_VERSION}`;

function getBuildTarget(platform = process.platform, architecture = process.arch) {
    const targets = {
        'linux-x64': {
            ytDlpAsset: 'yt-dlp_linux',
            denoAsset: 'deno-x86_64-unknown-linux-gnu.zip'
        },
        'linux-arm64': {
            ytDlpAsset: 'yt-dlp_linux_aarch64',
            denoAsset: 'deno-aarch64-unknown-linux-gnu.zip'
        },
        'darwin-x64': {
            ytDlpAsset: 'yt-dlp_macos',
            denoAsset: 'deno-x86_64-apple-darwin.zip'
        },
        'darwin-arm64': {
            ytDlpAsset: 'yt-dlp_macos',
            denoAsset: 'deno-aarch64-apple-darwin.zip'
        },
        'win32-x64': {
            ytDlpAsset: 'yt-dlp.exe',
            denoAsset: 'deno-x86_64-pc-windows-msvc.zip'
        },
        'win32-arm64': {
            ytDlpAsset: 'yt-dlp_arm64.exe',
            denoAsset: 'deno-aarch64-pc-windows-msvc.zip'
        }
    };
    const target = targets[`${platform}-${architecture}`];
    if (!target) throw new Error(`Plataforma desktop não suportada: ${platform}-${architecture}.`);
    return target;
}

function getPlatformDirectory(platform, architecture) {
    const platformNames = { darwin: 'mac', win32: 'win', linux: 'linux' };
    const platformName = platformNames[platform];
    if (!platformName) throw new Error(`Plataforma desktop não suportada: ${platform}.`);
    return `${platformName}-${architecture}`;
}

async function fetchBuffer(url) {
    const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(300_000)
    });
    if (!response.ok) throw new Error(`Download falhou com HTTP ${response.status}: ${url}`);
    return Buffer.from(await response.arrayBuffer());
}

async function downloadFile(url, filePath) {
    const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(300_000)
    });
    if (!response.ok) throw new Error(`Download falhou com HTTP ${response.status}: ${url}`);
    if (!response.body) throw new Error(`O download não retornou conteúdo: ${url}`);

    const temporaryPath = `${filePath}.download`;
    try {
        await fs.promises.rm(temporaryPath, { force: true });
        await pipeline(
            Readable.fromWeb(response.body),
            fs.createWriteStream(temporaryPath, { flags: 'wx' })
        );
        const stats = await fs.promises.stat(temporaryPath);
        if (stats.size === 0) throw new Error(`O download retornou um arquivo vazio: ${url}`);
        await fs.promises.rm(filePath, { force: true });
        await fs.promises.rename(temporaryPath, filePath);
    } catch (error) {
        await fs.promises.rm(temporaryPath, { force: true });
        throw error;
    }
}

function findSha256(checksums, filename) {
    for (const entry of checksums.split(/\r?\n/)) {
        const match = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(entry.trim());
        if (match?.[2] === filename) return match[1].toLowerCase();
    }

    const hash = /^Hash\s*:\s*([a-f0-9]{64})\s*$/im.exec(checksums);
    const assetPath = /^Path\s*:\s*(.+?)\s*$/im.exec(checksums);
    const assetName = assetPath?.[1].split(/[\\/]/).pop();
    if (hash && assetName === filename) return hash[1].toLowerCase();

    throw new Error(`O checksum oficial de ${filename} não foi encontrado.`);
}

function isPeArchitecture(filePath, architecture) {
    const expectedMachine = { x64: 0x8664, arm64: 0xaa64 }[architecture];
    if (!expectedMachine) throw new Error(`Arquitetura PE não suportada: ${architecture}.`);

    const fileDescriptor = fs.openSync(filePath, 'r');
    try {
        const dosHeader = Buffer.alloc(64);
        if (fs.readSync(fileDescriptor, dosHeader, 0, dosHeader.length, 0) !== dosHeader.length) return false;
        if (dosHeader.toString('ascii', 0, 2) !== 'MZ') return false;

        const peHeader = Buffer.alloc(6);
        const peOffset = dosHeader.readUInt32LE(0x3c);
        if (fs.readSync(fileDescriptor, peHeader, 0, peHeader.length, peOffset) !== peHeader.length) return false;
        return peHeader.toString('ascii', 0, 4) === 'PE\u0000\u0000'
            && peHeader.readUInt16LE(4) === expectedMachine;
    } finally {
        fs.closeSync(fileDescriptor);
    }
}

function isMachOArchitecture(filePath, architecture) {
    const expectedCpuType = { x64: 0x01000007, arm64: 0x0100000c }[architecture];
    if (!expectedCpuType) throw new Error(`Arquitetura Mach-O não suportada: ${architecture}.`);

    const fileDescriptor = fs.openSync(filePath, 'r');
    try {
        const header = Buffer.alloc(8);
        const fileSize = fs.fstatSync(fileDescriptor).size;
        if (fs.readSync(fileDescriptor, header, 0, header.length, 0) !== header.length) return false;

        const littleEndianMagic = header.readUInt32LE(0);
        if (littleEndianMagic === 0xfeedfacf || littleEndianMagic === 0xfeedface) {
            return header.readUInt32LE(4) === expectedCpuType;
        }

        const bigEndianMagic = header.readUInt32BE(0);
        if (bigEndianMagic === 0xfeedfacf || bigEndianMagic === 0xfeedface) {
            return header.readUInt32BE(4) === expectedCpuType;
        }

        if (bigEndianMagic !== 0xcafebabe && bigEndianMagic !== 0xcafebabf) return false;
        const architectureCount = header.readUInt32BE(4);
        const architectureSize = bigEndianMagic === 0xcafebabf ? 32 : 20;
        const tableSize = architectureCount * architectureSize;
        if (architectureCount === 0 || architectureCount > 64 || 8 + tableSize > fileSize) return false;

        const architectureTable = Buffer.alloc(tableSize);
        if (fs.readSync(fileDescriptor, architectureTable, 0, tableSize, 8) !== tableSize) return false;
        for (let offset = 0; offset < tableSize; offset += architectureSize) {
            if (architectureTable.readUInt32BE(offset) === expectedCpuType) return true;
        }
        return false;
    } finally {
        fs.closeSync(fileDescriptor);
    }
}

function formatExecutionDiagnostics(result) {
    const diagnostics = [
        result.error && `spawn error: ${result.error.message}`,
        `exit code: ${result.status ?? 'unavailable'}`,
        result.signal && `signal: ${result.signal}`,
        typeof result.stdout === 'string' && result.stdout.trim() && `stdout: ${result.stdout.trim()}`,
        typeof result.stderr === 'string' && result.stderr.trim() && `stderr: ${result.stderr.trim()}`
    ];
    return diagnostics.filter(Boolean).join('\n');
}

async function downloadVerified(url, filePath, expectedSha256) {
    const temporaryPath = `${filePath}.download`;
    try {
        await fs.promises.rm(temporaryPath, { force: true });
        await downloadFile(url, temporaryPath);
        const hash = crypto.createHash('sha256');
        await pipeline(fs.createReadStream(temporaryPath), hash);
        const actualSha256 = hash.digest('hex');
        if (actualSha256 !== expectedSha256) {
            throw new Error(`Checksum SHA-256 inválido para ${path.basename(filePath)}.`);
        }
        await fs.promises.rm(filePath, { force: true });
        await fs.promises.rename(temporaryPath, filePath);
    } catch (error) {
        await fs.promises.rm(temporaryPath, { force: true });
        throw error;
    }
}

function extractDenoArchive(archivePath, destinationDirectory, platform = process.platform) {
    if (platform === 'win32' && process.platform === 'win32') {
        execFileSync('tar', ['-xf', archivePath, '-C', destinationDirectory], { stdio: 'inherit' });
        return;
    }
    const denoName = platform === 'win32' ? 'deno.exe' : 'deno';
    execFileSync('unzip', ['-o', '-q', archivePath, denoName, '-d', destinationDirectory], { stdio: 'inherit' });
}

async function prepareBinaries(platform = process.platform, architecture = process.arch) {
    const target = getBuildTarget(platform, architecture);
    const binaryDirectory = path.join(__dirname, 'bin', 'yt-dlp', getPlatformDirectory(platform, architecture));
    const executableName = platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
    const denoName = platform === 'win32' ? 'deno.exe' : 'deno';
    const markerPath = path.join(binaryDirectory, '.versions.json');
    const temporaryDirectory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ulivre-yt-dlp-'));
    try {
        await fs.promises.mkdir(binaryDirectory, { recursive: true });
        try {
            const versions = JSON.parse(await fs.promises.readFile(markerPath, 'utf8'));
            const binaries = await Promise.all([
                fs.promises.stat(path.join(binaryDirectory, executableName)),
                fs.promises.stat(path.join(binaryDirectory, denoName)),
                fs.promises.stat(path.join(binaryDirectory, 'LICENSE.yt-dlp')),
                fs.promises.stat(path.join(binaryDirectory, 'THIRD_PARTY_LICENSES.yt-dlp.txt')),
                fs.promises.stat(path.join(binaryDirectory, 'LICENSE.deno.md'))
            ]);
            if (
                versions.ytDlp === YT_DLP_VERSION
                && versions.deno === DENO_VERSION
                && binaries.every(binary => binary.isFile() && binary.size > 0)
            ) {
                console.log(`yt-dlp ${YT_DLP_VERSION} and Deno ${DENO_VERSION} already prepared.`);
                return;
            }
        } catch (error) {
            if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
        }

        const [ytDlpChecksums, denoChecksum] = await Promise.all([
            fetchBuffer(`${YT_DLP_RELEASE}/SHA2-256SUMS`).then(buffer => buffer.toString('utf8')),
            fetchBuffer(`${DENO_RELEASE}/${target.denoAsset}.sha256sum`).then(buffer => buffer.toString('utf8'))
        ]);
        const ytDlpPath = path.join(binaryDirectory, executableName);
        const denoArchivePath = path.join(temporaryDirectory, target.denoAsset);
        await Promise.all([
            downloadVerified(
                `${YT_DLP_RELEASE}/${target.ytDlpAsset}`,
                ytDlpPath,
                findSha256(ytDlpChecksums, target.ytDlpAsset)
            ),
            downloadVerified(
                `${DENO_RELEASE}/${target.denoAsset}`,
                denoArchivePath,
                findSha256(denoChecksum, target.denoAsset)
            )
        ]);

        const denoExtractionDirectory = path.join(temporaryDirectory, 'deno');
        await fs.promises.mkdir(denoExtractionDirectory);
        extractDenoArchive(denoArchivePath, denoExtractionDirectory, platform);
        await fs.promises.copyFile(path.join(denoExtractionDirectory, denoName), path.join(binaryDirectory, denoName));
        if (platform !== 'win32') {
            await Promise.all([
                fs.promises.chmod(ytDlpPath, 0o755),
                fs.promises.chmod(path.join(binaryDirectory, denoName), 0o755)
            ]);
        }

        await Promise.all([
            downloadFile(`${YT_DLP_REPOSITORY}/LICENSE`, path.join(binaryDirectory, 'LICENSE.yt-dlp')),
            downloadFile(`${YT_DLP_REPOSITORY}/THIRD_PARTY_LICENSES.txt`, path.join(binaryDirectory, 'THIRD_PARTY_LICENSES.yt-dlp.txt')),
            downloadFile(`${DENO_REPOSITORY}/LICENSE.md`, path.join(binaryDirectory, 'LICENSE.deno.md'))
        ]);

        const runCrossPlatform = (executablePath, args) => {
            if (platform === 'linux' && architecture === 'arm64' && process.arch !== 'arm64') {
                const qemuLdPrefix = '/usr/aarch64-linux-gnu';
                return spawnSync('qemu-aarch64', ['-L', qemuLdPrefix, executablePath, ...args], {
                    encoding: 'utf8',
                    env: { ...process.env, QEMU_LD_PREFIX: qemuLdPrefix }
                });
            }
            if (platform === 'win32' && process.platform !== 'win32') {
                return spawnSync('wine', [executablePath, ...args], { encoding: 'utf8' });
            }
            return spawnSync(executablePath, args, { encoding: 'utf8' });
        };
        const isCrossPlatformMacBuild = platform === 'darwin' && process.platform !== 'darwin';
        const isCrossPlatformWindowsBuild = platform === 'win32' && process.platform !== 'win32';
        const denoPath = path.join(binaryDirectory, denoName);
        let ytDlpVersion;
        let denoVersion;
        if (isCrossPlatformMacBuild) {
            if (
                !isMachOArchitecture(ytDlpPath, architecture)
                || !isMachOArchitecture(denoPath, architecture)
            ) {
                throw new Error(`Os binários macOS preparados não passaram na inspeção de arquitetura ${architecture}.`);
            }
        } else if (isCrossPlatformWindowsBuild || (platform === 'win32' && architecture === 'arm64')) {
            if (
                !isPeArchitecture(ytDlpPath, architecture)
                || !isPeArchitecture(denoPath, architecture)
            ) {
                throw new Error(`Os binários Windows preparados não passaram na inspeção de arquitetura ${architecture}.`);
            }
        } else {
            ytDlpVersion = runCrossPlatform(ytDlpPath, ['--version']);
            denoVersion = runCrossPlatform(denoPath, ['--version']);
        }
        if (
            !isCrossPlatformMacBuild
            && !isCrossPlatformWindowsBuild
            && !(platform === 'win32' && architecture === 'arm64')
            && (ytDlpVersion.status !== 0 || !ytDlpVersion.stdout.trim().startsWith(YT_DLP_VERSION))
        ) {
            throw new Error(
                `O binário yt-dlp preparado não passou na verificação de versão.\n${formatExecutionDiagnostics(ytDlpVersion)}`
            );
        }
        if (
            !isCrossPlatformMacBuild
            && !isCrossPlatformWindowsBuild
            && !(platform === 'win32' && architecture === 'arm64')
            && (denoVersion.status !== 0 || !denoVersion.stdout.includes(`deno ${DENO_VERSION}`))
        ) {
            throw new Error(
                `O runtime Deno preparado não passou na verificação de versão.\n${formatExecutionDiagnostics(denoVersion)}`
            );
        }
        await fs.promises.writeFile(markerPath, JSON.stringify({ ytDlp: YT_DLP_VERSION, deno: DENO_VERSION }));
        console.log(`yt-dlp ${YT_DLP_VERSION} and Deno ${DENO_VERSION} prepared for ${platform}-${architecture}.`);
    } finally {
        await fs.promises.rm(temporaryDirectory, { recursive: true, force: true });
    }
}

if (require.main === module) {
    const [platform = process.platform, architecture = process.arch] = process.argv.slice(2);
    prepareBinaries(platform, architecture).catch(error => {
        console.error('Não foi possível preparar o yt-dlp e o runtime Deno:', error);
        process.exitCode = 1;
    });
}

module.exports = {
    findSha256,
    formatExecutionDiagnostics,
    getBuildTarget,
    getPlatformDirectory,
    isMachOArchitecture,
    isPeArchitecture,
    prepareBinaries
};

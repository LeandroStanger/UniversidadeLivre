const crypto = require('node:crypto');
const dns = require('node:dns/promises');
const fs = require('node:fs');
const https = require('node:https');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const MAX_VIDEO_BYTES = 5 * 1024 * 1024 * 1024;
const MAX_DOWNLOADABLE_STAGE_VIDEOS = 1500;
const MAX_CONCURRENT_DOWNLOAD_STATUS_CHECKS = 16;
const MAX_CONCURRENT_STAGE_DOWNLOADS = 4;
const MAX_DOWNLOAD_ATTEMPTS = 3;
const SUBTITLE_RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000;
const YOUTUBE_PLAYBACK_FORMAT_VERSION = 2;
const YOUTUBE_MAX_HEIGHT = 1080;
const YOUTUBE_CONCURRENT_FRAGMENTS = 16;
const DOWNLOADABLE_EXTENSIONS = ['.mp4', '.webm'];
const MEDIA_EXTENSIONS = new Set(['.mp4', '.webm']);
const CAPTION_LANGUAGES = new Set(['pt', 'en', 'es']);
const LANGUAGE_DIRECTORIES = { pt: 'Português', en: 'English', es: 'Español' };
const CATEGORY_DIRECTORIES = {
    graduacao: 'Graduação',
    idiomas: 'Idiomas',
    'pos-graduacao': 'Pós-graduação',
    'ensino-medio': 'Ensino Médio',
    trilha: 'Trilhas'
};
const YOUTUBE_FORMAT = [
    `bestvideo[height<=${YOUTUBE_MAX_HEIGHT}][ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]`,
    `best[height<=${YOUTUBE_MAX_HEIGHT}][ext=mp4][vcodec^=avc1]`,
    `bestvideo[height<=${YOUTUBE_MAX_HEIGHT}][ext=webm]+bestaudio[ext=webm]`,
    `best[height<=${YOUTUBE_MAX_HEIGHT}][ext=webm]`
].join('/');

function getYoutubeCookieArgs() {
    if (process.env.ULIVRE_YOUTUBE_COOKIES) {
        const cookieFile = process.env.ULIVRE_YOUTUBE_COOKIES;
        if (fs.existsSync(cookieFile)) return ['--cookies', cookieFile];
    }
    const home = os.homedir();
    const profiles = [
        ['chromium', path.join(home, '.config', 'chromium')],
        ['chrome', path.join(home, '.config', 'google-chrome')],
        ['edge', path.join(home, '.config', 'microsoft-edge')],
        ['brave', path.join(home, '.config', 'BraveSoftware', 'Brave-Browser')],
        ['firefox', path.join(home, '.mozilla', 'firefox')]
    ];
    for (const [browser, directory] of profiles) {
        if (fs.existsSync(directory)) return ['--cookies-from-browser', browser];
    }
    return [];
}

function getYoutubeDownloadArgs(outputPrefix, denoPath, youtubeId) {
    return [
        '--no-warnings',
        '--no-playlist',
        '--newline',
        ...getYoutubeCookieArgs(),
        '--extractor-args', 'youtube:player_client=tv,web_embedded',
        '--max-filesize', '5G',
        '--concurrent-fragments', String(YOUTUBE_CONCURRENT_FRAGMENTS),
        '--buffer-size', '4M',
        '--socket-timeout', '30',
        '--retries', '10',
        '--fragment-retries', '20',
        '--retry-sleep', 'fragment:exp=1:10',
        '--continue',
        '--format', YOUTUBE_FORMAT,
        '--merge-output-format', 'mp4/webm',
        '--output', `${outputPrefix}.%(ext)s`,
        '--no-mtime',
        '--js-runtimes', `deno:${denoPath}`,
        '--progress-template',
        'download:UL_PROGRESS:%(progress._percent)s|%(progress._downloaded_bytes)s|%(progress._total_bytes)s|%(progress._speed)s|%(progress._eta)s',
        '--',
        `https://www.youtube.com/watch?v=${youtubeId}`
    ];
}
const MIME_TYPES = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm'
};

function getMediaDetails(value) {
    if (typeof value !== 'string') return null;
    try {
        const url = new URL(value);
        const extension = path.extname(url.pathname).toLowerCase();
        if (url.protocol !== 'https:' || url.username || url.password || url.port || !MEDIA_EXTENSIONS.has(extension)) return null;
        return { url, extension };
    } catch {
        return null;
    }
}

function getYouTubeVideoId(value) {
    if (typeof value !== 'string') return null;
    try {
        const url = new URL(value);
        const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
        if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;

        let videoId = null;
        if (hostname === 'youtu.be') {
            videoId = url.pathname.slice(1).split('/')[0];
        } else if (hostname === 'youtube.com' || hostname === 'm.youtube.com' || hostname === 'youtube-nocookie.com') {
            if (url.pathname === '/watch') videoId = url.searchParams.get('v');
            else {
                const [route, id] = url.pathname.split('/').filter(Boolean);
                if (['embed', 'shorts', 'live'].includes(route)) videoId = id;
            }
        }
        return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null;
    } catch {
        return null;
    }
}

function sanitizeDirectoryName(value, fallback) {
    const name = String(value || '')
        .normalize('NFC')
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
        .replace(/\s+/g, ' ')
        .replace(/[. ]+$/g, '')
        .slice(0, 100);
    if (!name || name === '.' || name === '..') return fallback;
    return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name) ? `_${name}` : name;
}

function normalizeStorageLocation(location, language) {
    if (!location) {
        return {
            type: 'generic',
            language,
            category: 'outros',
            course: 'Mídias',
            stage: 'Downloads',
            discipline: 'Mídias'
        };
    }
    if (location.type !== undefined) {
        if (!['auditorio', 'biblioteca-audio'].includes(location.type)) {
            throw new Error('Local de armazenamento do download inválido.');
        }
        return { type: location.type };
    }
    if (
        !['pt', 'en', 'es'].includes(location.language)
        || typeof location.category !== 'string'
        || typeof location.course !== 'string'
        || typeof location.stage !== 'string'
        || typeof location.discipline !== 'string'
        || (!Object.hasOwn(CATEGORY_DIRECTORIES, location.category) && location.category !== 'outros')
    ) {
        throw new Error('Local de armazenamento do download inválido.');
    }
    return {
        type: 'course',
        language: location.language,
        category: location.category,
        course: sanitizeDirectoryName(location.course, 'Curso'),
        stage: sanitizeDirectoryName(location.stage, 'Etapa'),
        discipline: sanitizeDirectoryName(location.discipline, 'Disciplina')
    };
}

function getDownloadableStageVideos(stage) {
    if (
        !stage
        || typeof stage !== 'object'
        || !Array.isArray(stage.videos)
        || stage.videos.length > MAX_DOWNLOADABLE_STAGE_VIDEOS
    ) {
        throw new Error('Etapa de curso inválida.');
    }
    if (!['pt', 'en', 'es'].includes(stage.language)) throw new Error('Idioma de legenda inválido.');
    return stage.videos.filter(video =>
        video
        && typeof video.title === 'string'
        && video.title.length <= 300
        && typeof video.url === 'string'
        && (getMediaDetails(video.url) || getYouTubeVideoId(video.url))
    ).map(video => ({
        ...video,
        subtitleLanguage: stage.language,
        location: normalizeStorageLocation(video.location, stage.language)
    }));
}

function isPublicAddress(address) {
    const version = net.isIP(address);
    if (version === 4) {
        const octets = address.split('.').map(Number);
        const [first, second] = octets;
        return !(
            first === 0
            || first === 10
            || first === 127
            || (first === 100 && second >= 64 && second <= 127)
            || (first === 169 && second === 254)
            || (first === 172 && second >= 16 && second <= 31)
            || (first === 192 && second === 0)
            || (first === 192 && second === 168)
            || (first === 192 && second === 88 && octets[2] === 99)
            || (first === 198 && (second === 18 || second === 19))
            || (first === 198 && second === 51 && octets[2] === 100)
            || (first === 203 && second === 0 && octets[2] === 113)
            || first >= 224
        );
    }
    if (version === 6) {
        const normalized = address.toLowerCase();
        if (normalized.startsWith('::ffff:')) return isPublicAddress(normalized.slice(7));
        const firstGroup = Number.parseInt(normalized.split(':')[0], 16);
        return firstGroup >= 0x2000 && firstGroup <= 0x3fff
            && !normalized.startsWith('2001:db8:');
    }
    return false;
}

async function resolvePublicAddresses(hostname) {
    const literalVersion = net.isIP(hostname);
    if (literalVersion) {
        if (!isPublicAddress(hostname)) throw new Error('Endereço de rede não público.');
        return [{ address: hostname, family: literalVersion }];
    }

    const addresses = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
        throw new Error('O endereço de rede não é público.');
    }
    return addresses;
}

function requestVideo(url, redirectsRemaining = 5) {
    return new Promise(async (resolve, reject) => {
        let addresses;
        try {
            if (url.protocol !== 'https:' || url.port) throw new Error('Apenas URLs HTTPS públicas são permitidas.');
            addresses = await resolvePublicAddresses(url.hostname);
        } catch (error) {
            reject(error);
            return;
        }

        const request = https.get(url, {
            headers: { 'User-Agent': 'UniversidadeLivreDesktop/1.0' },
            lookup: (_hostname, options, callback) => {
                if (options.all) callback(null, addresses);
                else callback(null, addresses[0].address, addresses[0].family);
            }
        }, response => {
            const status = response.statusCode || 0;
            if ([301, 302, 303, 307, 308].includes(status)) {
                response.resume();
                if (!response.headers.location || redirectsRemaining <= 0) {
                    reject(new Error('Redirecionamento inválido ou excedido.'));
                    return;
                }
                let redirectUrl;
                try {
                    redirectUrl = new URL(response.headers.location, url);
                } catch (error) {
                    reject(error);
                    return;
                }
                requestVideo(redirectUrl, redirectsRemaining - 1).then(resolve, reject);
                return;
            }
            if (status < 200 || status >= 300) {
                response.resume();
                reject(new Error(`O servidor respondeu com HTTP ${status}.`));
                return;
            }
            resolve(response);
        });

        request.setTimeout(30_000, () => request.destroy(new Error('Tempo limite ao baixar o vídeo.')));
        request.once('error', reject);
    });
}

function createSizeLimit(maxBytes, onProgress, totalBytes) {
    let receivedBytes = 0;
    const startedAt = Date.now();
    let lastReportAt = 0;
    const reportProgress = force => {
        const now = Date.now();
        if (!force && now - lastReportAt < 150) return;
        lastReportAt = now;
        const elapsedSeconds = Math.max((now - startedAt) / 1000, 0.1);
        const speedBytesPerSecond = receivedBytes / elapsedSeconds;
        onProgress({
            downloadedBytes: receivedBytes,
            totalBytes,
            videoPercent: totalBytes ? Math.min(100, receivedBytes / totalBytes * 100) : null,
            speedBytesPerSecond,
            etaSeconds: totalBytes && speedBytesPerSecond > 0
                ? Math.max(0, (totalBytes - receivedBytes) / speedBytesPerSecond)
                : null
        });
    };
    return new Transform({
        transform(chunk, _encoding, callback) {
            receivedBytes += chunk.length;
            if (receivedBytes > maxBytes) {
                callback(new Error('O vídeo excede o limite de tamanho permitido.'));
                return;
            }
            reportProgress(false);
            callback(null, chunk);
        },
        flush(callback) {
            reportProgress(true);
            callback();
        }
    });
}

function createOfflineDownloads(directory, origin, tools = {}, legacyDirectory = null) {
    const offlineDirectory = path.resolve(directory);
    const legacyOfflineDirectory = legacyDirectory ? path.resolve(legacyDirectory) : null;
    const downloadJobs = new Map();
    const migrationJobs = new Map();
    const videoDirectories = new Map();
    const ytDlpPath = tools.ytDlpPath;
    const denoPath = tools.denoPath;

    function getVideoKey(value) {
        const youtubeId = getYouTubeVideoId(value);
        return youtubeId
            ? crypto.createHash('sha256').update(`youtube:${youtubeId}`).digest('hex')
            : crypto.createHash('sha256').update(value).digest('hex');
    }

    function getStorageDirectory(location) {
        if (location.type === 'auditorio') {
            return path.join(offlineDirectory, 'Auditório');
        }
        if (location.type === 'biblioteca-audio') {
            return path.join(offlineDirectory, 'Biblioteca', 'Áudio');
        }
        if (location.type === 'course') {
            return path.join(
                offlineDirectory,
                'Cursos',
                LANGUAGE_DIRECTORIES[location.language],
                CATEGORY_DIRECTORIES[location.category] || 'Outros',
                location.course,
                location.stage,
                location.discipline
            );
        }
        return path.join(
            offlineDirectory,
            LANGUAGE_DIRECTORIES[location.language],
            CATEGORY_DIRECTORIES[location.category] || 'Outros',
            location.course,
            location.stage,
            location.discipline
        );
    }

    function relativeDirectory(directoryPath) {
        const relative = path.relative(offlineDirectory, directoryPath);
        if (!relative || relative.startsWith(`..${path.sep}`) || relative === '..' || path.isAbsolute(relative)) {
            throw new Error('O caminho do download está fora da pasta da biblioteca.');
        }
        return relative.split(path.sep).join('/');
    }

    async function ensureStorageDirectory(directoryPath) {
        await fs.promises.mkdir(directoryPath, { recursive: true });
        const [realRoot, realDirectory] = await Promise.all([
            fs.promises.realpath(offlineDirectory),
            fs.promises.realpath(directoryPath)
        ]);
        const relative = path.relative(realRoot, realDirectory);
        if (!relative || relative.startsWith(`..${path.sep}`) || relative === '..' || path.isAbsolute(relative)) {
            throw new Error('O caminho do download está fora da pasta da biblioteca.');
        }
    }

    function addKnownDirectory(hash, directoryPath) {
        const relative = relativeDirectory(directoryPath);
        const directories = videoDirectories.get(hash) || new Set();
        directories.add(relative);
        videoDirectories.set(hash, directories);
    }

    function removeKnownDirectory(hash, directoryPath) {
        const relative = relativeDirectory(directoryPath);
        const directories = videoDirectories.get(hash);
        directories?.delete(relative);
        if (directories?.size === 0) videoDirectories.delete(hash);
    }

    function knownDirectories(hash, preferredDirectory = null) {
        const directories = [...(videoDirectories.get(hash) || [])]
            .map(relative => path.join(offlineDirectory, ...relative.split('/')));
        if (preferredDirectory) {
            return [preferredDirectory, ...directories.filter(item => item !== preferredDirectory)];
        }
        return directories;
    }

    async function scanOfflineLibrary() {
        async function scanDirectory(directoryPath) {
            let entries;
            try {
                entries = await fs.promises.readdir(directoryPath, { withFileTypes: true });
            } catch (error) {
                if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return;
                throw error;
            }
            for (const entry of entries) {
                const entryPath = path.join(directoryPath, entry.name);
                if (entry.isDirectory()) {
                    await scanDirectory(entryPath);
                    continue;
                }
                const match = /^([a-f0-9]{64})\.(?:mp4|webm)$/.exec(entry.name);
                if (entry.isFile() && match) addKnownDirectory(match[1], directoryPath);
            }
        }
        await scanDirectory(offlineDirectory);
    }
    async function migrateCourseDirectories() {
        await fs.promises.mkdir(offlineDirectory, { recursive: true });
        const realRoot = await fs.promises.realpath(offlineDirectory);
        for (const languageDirectory of Object.values(LANGUAGE_DIRECTORIES)) {
            for (const categoryDirectory of Object.values(CATEGORY_DIRECTORIES)) {
                const sourceDirectory = path.join(offlineDirectory, languageDirectory, categoryDirectory);
                const destinationDirectory = path.join(offlineDirectory, 'Cursos', languageDirectory, categoryDirectory);
                let sourceStats;
                try {
                    sourceStats = await fs.promises.lstat(sourceDirectory);
                } catch (error) {
                    if (isMissingFileError(error)) continue;
                    throw error;
                }
                if (!sourceStats.isDirectory() || sourceStats.isSymbolicLink()) continue;
                if (!await isInsideStorageRoot(realRoot, sourceDirectory)) continue;

                try {
                    await fs.promises.lstat(destinationDirectory);
                    continue;
                } catch (error) {
                    if (!isMissingFileError(error)) throw error;
                }

                await fs.promises.mkdir(path.dirname(destinationDirectory), { recursive: true });
                if (!await isInsideStorageRoot(realRoot, path.dirname(destinationDirectory))) continue;
                await fs.promises.rename(sourceDirectory, destinationDirectory);
            }
            const languageRoot = path.join(offlineDirectory, languageDirectory);
            try {
                const languageStats = await fs.promises.lstat(languageRoot);
                if (languageStats.isDirectory() && !languageStats.isSymbolicLink()) {
                    await fs.promises.rmdir(languageRoot);
                }
            } catch (error) {
                if (!['ENOENT', 'ENOTEMPTY'].includes(error.code)) throw error;
            }
        }
    }

    async function isInsideStorageRoot(realRoot, directoryPath) {
        const realDirectory = await fs.promises.realpath(directoryPath);
        const relative = path.relative(realRoot, realDirectory);
        return Boolean(relative)
            && relative !== '..'
            && !relative.startsWith(`..${path.sep}`)
            && !path.isAbsolute(relative);
    }

    const libraryReady = migrateCourseDirectories().then(scanOfflineLibrary);

    function offlineUrl(route, filePath) {
        const relative = relativeDirectory(path.dirname(filePath));
        const fileName = path.basename(filePath);
        const encodedPath = [...relative.split('/'), fileName].map(encodeURIComponent).join('/');
        return `${origin}/${route}/${encodedPath}`;
    }

    function isMissingFileError(error) {
        return error.code === 'ENOENT' || error.code === 'ENOTDIR';
    }

    async function hasCompatibleYoutubeDownload(value, directoryPath) {
        if (!getYouTubeVideoId(value)) return true;
        const markerPath = path.join(directoryPath, `${getVideoKey(value)}.playback.json`);
        try {
            const marker = JSON.parse(await fs.promises.readFile(markerPath, 'utf8'));
            return marker.formatVersion === YOUTUBE_PLAYBACK_FORMAT_VERSION;
        } catch (error) {
            if (isMissingFileError(error) || error instanceof SyntaxError) return false;
            throw error;
        }
    }

    async function resolveVideoInDirectory(value, directoryPath) {
        if (!getMediaDetails(value) && !getYouTubeVideoId(value)) return null;
        if (!await hasCompatibleYoutubeDownload(value, directoryPath)) return null;
        const hash = getVideoKey(value);
        for (const extension of DOWNLOADABLE_EXTENSIONS) {
            const fileName = `${hash}${extension}`;
            try {
                const filePath = path.join(directoryPath, fileName);
                const stats = await fs.promises.stat(filePath);
                if (stats.isFile() && stats.size > 0) {
                    if (directoryPath === legacyOfflineDirectory) {
                        return `${origin}/offline-media/${fileName}`;
                    }
                    return offlineUrl('offline-media', filePath);
                }
            } catch (error) {
                if (!isMissingFileError(error)) throw error;
            }
        }
        return null;
    }

    async function resolveVideo(value, location = null) {
        await libraryReady;
        if (!getMediaDetails(value) && !getYouTubeVideoId(value)) return null;
        const hash = getVideoKey(value);
        const preferredDirectory = location ? getStorageDirectory(location) : null;
        for (const directoryPath of knownDirectories(hash, preferredDirectory)) {
            const resolved = await resolveVideoInDirectory(value, directoryPath);
            if (resolved) return resolved;
        }
        if (legacyOfflineDirectory) {
            return resolveVideoInDirectory(value, legacyOfflineDirectory);
        }
        return null;
    }

    function getCaptionPaths(value, language, directoryPath) {
        if (!CAPTION_LANGUAGES.has(language)) throw new Error('Idioma de legenda inválido.');
        const hash = getVideoKey(value);
        return {
            hash,
            captionPath: path.join(directoryPath, `${hash}.${language}.vtt`),
            statusPath: path.join(directoryPath, `${hash}.${language}.captions.json`)
        };
    }

    async function resolveOfflineSubtitle(value, language, location = null) {
        await libraryReady;
        if (!getYouTubeVideoId(value)) return null;
        const hash = getVideoKey(value);
        const preferredDirectory = location ? getStorageDirectory(location) : null;
        for (const directoryPath of knownDirectories(hash, preferredDirectory)) {
            const { captionPath } = getCaptionPaths(value, language, directoryPath);
            try {
                const stats = await fs.promises.stat(captionPath);
                if (stats.isFile() && stats.size > 0) return offlineUrl('offline-subtitles', captionPath);
            } catch (error) {
                if (!isMissingFileError(error)) throw error;
            }
        }
        if (legacyOfflineDirectory) {
            const { captionPath } = getCaptionPaths(value, language, legacyOfflineDirectory);
            try {
                const stats = await fs.promises.stat(captionPath);
                if (stats.isFile() && stats.size > 0) return `${origin}/offline-subtitles/${path.basename(captionPath)}`;
            } catch (error) {
                if (!isMissingFileError(error)) throw error;
            }
        }
        return null;
    }

    async function transferVideoFiles(hash, sourceDirectory, destinationDirectory, move) {
        const suffixes = [
            ...DOWNLOADABLE_EXTENSIONS,
            '.playback.json',
            '.pt.vtt', '.en.vtt', '.es.vtt',
            '.pt.captions.json', '.en.captions.json', '.es.captions.json'
        ];
        await ensureStorageDirectory(destinationDirectory);
        let transferred = false;
        for (const suffix of suffixes) {
            const sourcePath = path.join(sourceDirectory, `${hash}${suffix}`);
            const destinationPath = path.join(destinationDirectory, `${hash}${suffix}`);
            let sourceStats;
            try {
                sourceStats = await fs.promises.stat(sourcePath);
            } catch (error) {
                if (isMissingFileError(error)) continue;
                throw error;
            }
            if (!sourceStats.isFile()) continue;
            let destinationStats;
            try {
                destinationStats = await fs.promises.stat(destinationPath);
            } catch (error) {
                if (!isMissingFileError(error)) throw error;
            }
            if (destinationStats) {
                if (!destinationStats.isFile() || destinationStats.size !== sourceStats.size) {
                    throw new Error(`O arquivo offline de destino já existe e é diferente: ${destinationPath}`);
                }
                if (move) await fs.promises.rm(sourcePath);
                transferred = true;
                continue;
            }
            if (move) {
                try {
                    await fs.promises.rename(sourcePath, destinationPath);
                } catch (error) {
                    if (error.code !== 'EXDEV') throw error;
                    await fs.promises.copyFile(sourcePath, destinationPath, fs.constants.COPYFILE_EXCL);
                    const copiedStats = await fs.promises.stat(destinationPath);
                    if (!copiedStats.isFile() || copiedStats.size !== sourceStats.size) {
                        await fs.promises.rm(destinationPath, { force: true });
                        throw new Error(`Não foi possível verificar a migração do arquivo: ${sourcePath}`);
                    }
                    await fs.promises.rm(sourcePath);
                }
            } else {
                await fs.promises.copyFile(sourcePath, destinationPath, fs.constants.COPYFILE_EXCL);
            }
            transferred = true;
        }
        return transferred;
    }

    async function performVideoMigration(video, directoryPath) {
        const hash = getVideoKey(video.url);
        if (await resolveVideoInDirectory(video.url, directoryPath)) {
            addKnownDirectory(hash, directoryPath);
            return;
        }
        const sources = knownDirectories(hash, directoryPath).filter(source => source !== directoryPath);
        for (const sourceDirectory of sources) {
            if (!await resolveVideoInDirectory(video.url, sourceDirectory)) continue;
            if (await transferVideoFiles(hash, sourceDirectory, directoryPath, false)) {
                addKnownDirectory(hash, directoryPath);
                return;
            }
        }
        if (!legacyOfflineDirectory || legacyOfflineDirectory === offlineDirectory) return;
        if (await transferVideoFiles(hash, legacyOfflineDirectory, directoryPath, true)) {
            addKnownDirectory(hash, directoryPath);
        }
    }

    async function migrateLegacyVideo(video, directoryPath) {
        const hash = getVideoKey(video.url);
        const activeMigration = migrationJobs.get(hash);
        if (activeMigration) await activeMigration;
        const migration = performVideoMigration(video, directoryPath);
        migrationJobs.set(hash, migration);
        try {
            await migration;
        } finally {
            if (migrationJobs.get(hash) === migration) migrationJobs.delete(hash);
        }
    }

    async function getStageDownloadStatus(videos) {
        await libraryReady;
        const downloadedVideos = [];
        for (let index = 0; index < videos.length; index += MAX_CONCURRENT_DOWNLOAD_STATUS_CHECKS) {
            const batch = videos.slice(index, index + MAX_CONCURRENT_DOWNLOAD_STATUS_CHECKS);
            downloadedVideos.push(...await Promise.all(batch.map(async video => {
                const directoryPath = getStorageDirectory(video.location);
                await migrateLegacyVideo(video, directoryPath);
                const resolved = await resolveVideoInDirectory(video.url, directoryPath);
                if (resolved) addKnownDirectory(getVideoKey(video.url), directoryPath);
                return resolved;
            })));
        }
        return {
            downloadedIndexes: downloadedVideos.flatMap((url, index) => url ? [index] : [])
        };
    }

    async function removeStageDownloads(videos) {
        await libraryReady;
        const hashes = new Set(videos.map(video => getVideoKey(video.url)));
        const activeJobs = [...downloadJobs.entries()]
            .filter(([key]) => [...hashes].some(hash => key.startsWith(`${hash}:`)))
            .map(([, job]) => job.promise);
        await Promise.allSettled(activeJobs);

        let removedCount = 0;
        const directoriesByHash = new Map();
        for (const video of videos) {
            const hash = getVideoKey(video.url);
            const directoryPath = getStorageDirectory(video.location);
            const directories = directoriesByHash.get(hash) || new Set();
            directories.add(directoryPath);
            directoriesByHash.set(hash, directories);
        }
        for (const [hash, directories] of directoriesByHash) {
            for (const directoryPath of directories) {
                let fileNames;
                try {
                    fileNames = await fs.promises.readdir(directoryPath);
                } catch (error) {
                    if (isMissingFileError(error)) continue;
                    throw error;
                }
                const filesToRemove = fileNames.filter(fileName =>
                    fileName.startsWith(`${hash}.`)
                    && (DOWNLOADABLE_EXTENSIONS.some(extension => fileName.endsWith(extension))
                        || /\.(?:playback\.json|(?:pt|en|es)\.(?:vtt|captions\.json))$/.test(fileName)
                        || fileName.endsWith('.part')
                        || fileName.endsWith('.ytdl'))
                );
                await Promise.all(filesToRemove.map(fileName =>
                    fs.promises.rm(path.join(directoryPath, fileName), { force: true })
                ));
                removedCount += filesToRemove.length;
                removeKnownDirectory(hash, directoryPath);
            }
        }
        return { removedCount };
    }

    async function downloadYoutubeSubtitle(value, language, directoryPath) {
        const youtubeId = getYouTubeVideoId(value);
        if (!youtubeId) return null;
        const { hash, captionPath, statusPath } = getCaptionPaths(value, language, directoryPath);
        const existingCaption = await resolveOfflineSubtitle(value, language);
        if (existingCaption) {
            await fs.promises.writeFile(statusPath, JSON.stringify({ checked: true, available: true }));
            return existingCaption;
        }
        try {
            const status = JSON.parse(await fs.promises.readFile(statusPath, 'utf8'));
            if (Number.isFinite(status.retryAfter) && status.retryAfter > Date.now()) return null;
        } catch (error) {
            if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR' && !(error instanceof SyntaxError)) throw error;
        }

        if (!ytDlpPath || !denoPath) throw new Error('O yt-dlp ou o runtime JavaScript não está instalado.');
        await ensureStorageDirectory(directoryPath);
        const outputPrefix = path.join(directoryPath, `${hash}.captions-${crypto.randomUUID()}`);
        try {
            await new Promise((resolve, reject) => {
                const args = [
                    '--no-warnings',
                    '--no-playlist',
                    '--skip-download',
                    ...getYoutubeCookieArgs(),
                    '--extractor-args', 'youtube:player_client=tv,web_embedded',
                    '--write-subs',
                    '--write-auto-subs',
                    '--sub-langs', `${language},${language}-.*`,
                    '--sub-format', 'vtt/best',
                    '--convert-subs', 'vtt',
                    '--output', `${outputPrefix}.%(ext)s`,
                    '--js-runtimes', `deno:${denoPath}`,
                    '--',
                    `https://www.youtube.com/watch?v=${youtubeId}`
                ];
                const downloader = spawn(ytDlpPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
                let errorOutput = '';
                downloader.stderr.setEncoding('utf8');
                downloader.stderr.on('data', chunk => {
                    errorOutput = `${errorOutput}${chunk}`.slice(-8000);
                });
                downloader.once('error', reject);
                downloader.once('close', code => {
                    if (code === 0) resolve();
                    else reject(new Error(`yt-dlp terminou com código ${code} ao baixar a legenda: ${errorOutput.trim()}`));
                });
            });

            const temporaryPrefix = path.basename(outputPrefix);
            const matchingCaption = (await fs.promises.readdir(directoryPath))
                .filter(fileName => fileName.startsWith(`${temporaryPrefix}.${language}`)
                && fileName.toLowerCase().endsWith('.vtt'))
                .sort((first, second) => first.length - second.length)[0];
            if (matchingCaption) {
                await fs.promises.rename(path.join(directoryPath, matchingCaption), captionPath);
            }
            const available = Boolean(await resolveOfflineSubtitle(value, language));
            await fs.promises.writeFile(statusPath, JSON.stringify({ checked: true, available }));
            return available ? offlineUrl('offline-subtitles', captionPath) : null;
        } finally {
            const temporaryPrefix = path.basename(outputPrefix);
            const temporaryFiles = (await fs.promises.readdir(directoryPath))
                .filter(fileName => fileName.startsWith(`${temporaryPrefix}.`));
            await Promise.all(temporaryFiles.map(fileName =>
                fs.promises.rm(path.join(directoryPath, fileName), { force: true })
            ));
        }
    }

    async function downloadYoutubeSubtitleIfAvailable(value, language, directoryPath) {
        try {
            return await downloadYoutubeSubtitle(value, language, directoryPath);
        } catch (error) {
            const rateLimited = /\b429\b|too many requests/i.test(error.message);
            if (rateLimited) {
                console.warn(`YouTube rate-limited offline subtitles for "${value}" (${language}); the video remains available offline.`);
            } else {
                console.warn(`Unable to download offline subtitles for "${value}" (${language}); keeping the video download:`, error);
            }
            const { statusPath } = getCaptionPaths(value, language, directoryPath);
            try {
                await fs.promises.writeFile(statusPath, JSON.stringify({
                    checked: false,
                    available: false,
                    ...(rateLimited ? { retryAfter: Date.now() + SUBTITLE_RATE_LIMIT_COOLDOWN_MS } : {})
                }));
            } catch (statusError) {
                console.error(`Unable to save offline subtitle status for "${value}" (${language}):`, statusError);
            }
            return null;
        }
    }

    async function downloadVideo(video, language, onProgress = () => {}) {
        const value = video.url;
        const details = getMediaDetails(value);
        const youtubeId = getYouTubeVideoId(value);
        if (!details && !youtubeId) throw new Error('URL de vídeo não suportada.');

        await libraryReady;
        const directoryPath = getStorageDirectory(video.location);
        await ensureStorageDirectory(directoryPath);
        const hash = getVideoKey(value);
        await migrateLegacyVideo(video, directoryPath);
        const existing = await resolveVideoInDirectory(value, directoryPath);
        if (existing) {
            addKnownDirectory(hash, directoryPath);
            if (youtubeId) await downloadYoutubeSubtitleIfAvailable(value, language, directoryPath);
            onProgress({
                downloadedBytes: null,
                totalBytes: null,
                videoPercent: 100,
                speedBytesPerSecond: null,
                etaSeconds: 0
            });
            return existing;
        }

        if (youtubeId) {
            if (!ytDlpPath || !denoPath) throw new Error('O yt-dlp ou o runtime JavaScript não está instalado.');
            const outputPrefix = path.join(directoryPath, `${hash}.download-${crypto.randomUUID()}`);
            if (!await hasCompatibleYoutubeDownload(value, directoryPath)) {
                const staleVideos = (await fs.promises.readdir(directoryPath))
                    .filter(fileName => fileName.startsWith(`${hash}.`)
                        && DOWNLOADABLE_EXTENSIONS.includes(path.extname(fileName).toLowerCase()));
                await Promise.all(staleVideos.map(fileName =>
                    fs.promises.rm(path.join(directoryPath, fileName), { force: true })
                ));
            }
            const temporaryParts = (await fs.promises.readdir(directoryPath))
                .filter(fileName => fileName.startsWith(`${hash}.`) && fileName.endsWith('.part'));
            await Promise.all(temporaryParts.map(fileName =>
                fs.promises.rm(path.join(directoryPath, fileName), { force: true })
            ));
            try {
                await new Promise((resolve, reject) => {
                    const args = getYoutubeDownloadArgs(outputPrefix, denoPath, youtubeId);
                    const downloader = spawn(ytDlpPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
                    let errorOutput = '';
                    let lineBuffer = '';
                    const consumeOutput = chunk => {
                        const text = chunk.toString('utf8');
                        errorOutput = `${errorOutput}${text}`.slice(-8000);
                        lineBuffer += text;
                        const lines = lineBuffer.split(/\r?\n/);
                        lineBuffer = lines.pop() || '';
                        for (const line of lines) {
                            const markerIndex = line.indexOf('UL_PROGRESS:');
                            if (markerIndex < 0) continue;
                            const [percent, downloaded, total, speed, eta] = line.slice(markerIndex + 12).split('|');
                            const parseProgressNumber = value => {
                                if (!value?.trim()) return null;
                                const number = Number(value);
                                return Number.isFinite(number) ? number : null;
                            };
                            const parsedPercent = Number.parseFloat(percent);
                            onProgress({
                                downloadedBytes: parseProgressNumber(downloaded),
                                totalBytes: parseProgressNumber(total),
                                videoPercent: Number.isFinite(parsedPercent) ? Math.max(0, Math.min(100, parsedPercent)) : null,
                                speedBytesPerSecond: parseProgressNumber(speed),
                                etaSeconds: parseProgressNumber(eta)
                            });
                        }
                    };
                    downloader.stdout.setEncoding('utf8');
                    downloader.stderr.setEncoding('utf8');
                    downloader.stdout.on('data', consumeOutput);
                    downloader.stderr.on('data', consumeOutput);
                    downloader.once('error', reject);
                    downloader.once('close', code => {
                        if (code === 0) resolve();
                        else reject(new Error(`yt-dlp terminou com código ${code}: ${errorOutput.trim()}`));
                    });
                });

                const temporaryPrefix = path.basename(outputPrefix);
                const temporaryFileName = (await fs.promises.readdir(directoryPath))
                    .find(candidate => candidate.startsWith(`${temporaryPrefix}.`)
                        && DOWNLOADABLE_EXTENSIONS.includes(path.extname(candidate).toLowerCase())
                        && !candidate.endsWith('.part'));
                if (!temporaryFileName
                    || (await fs.promises.stat(path.join(directoryPath, temporaryFileName))).size === 0) {
                    throw new Error('yt-dlp terminou sem produzir um vídeo MP4 ou WebM.');
                }
                const extension = path.extname(temporaryFileName).toLowerCase();
                const fileName = `${hash}${extension}`;
                await fs.promises.rename(
                    path.join(directoryPath, temporaryFileName),
                    path.join(directoryPath, fileName)
                );
                const markerPath = path.join(directoryPath, `${hash}.playback.json`);
                const temporaryMarkerPath = `${markerPath}.${crypto.randomUUID()}.tmp`;
                try {
                    await fs.promises.writeFile(
                        temporaryMarkerPath,
                        JSON.stringify({ formatVersion: YOUTUBE_PLAYBACK_FORMAT_VERSION })
                    );
                    await fs.promises.rename(temporaryMarkerPath, markerPath);
                } catch (error) {
                    await fs.promises.rm(temporaryMarkerPath, { force: true });
                    throw error;
                }
                addKnownDirectory(hash, directoryPath);
                await downloadYoutubeSubtitleIfAvailable(value, language, directoryPath);
                return offlineUrl('offline-media', path.join(directoryPath, fileName));
            } finally {
                const incompleteFiles = (await fs.promises.readdir(directoryPath))
                    .filter(fileName => fileName.startsWith(path.basename(outputPrefix))
                        || (fileName.startsWith(`${hash}.`) && fileName.endsWith('.ytdl')));
                await Promise.all(incompleteFiles.map(fileName =>
                    fs.promises.rm(path.join(directoryPath, fileName), { force: true })
                ));
            }
        }

        const fileName = `${hash}${details.extension}`;
        const destination = path.join(directoryPath, fileName);
        const temporaryPath = `${destination}.part`;
        try {
            await fs.promises.rm(temporaryPath, { force: true });
            const response = await requestVideo(details.url);
            const contentType = String(response.headers['content-type'] || '').split(';')[0].toLowerCase();
            const expectedType = MIME_TYPES[details.extension];
            const contentLength = Number(response.headers['content-length']);
            if (contentType && contentType !== expectedType && contentType !== 'application/octet-stream') {
                response.destroy();
                throw new Error('O servidor não forneceu um arquivo de vídeo compatível.');
            }
            if (Number.isFinite(contentLength) && contentLength > MAX_VIDEO_BYTES) {
                response.destroy();
                throw new Error('O vídeo excede o limite de tamanho permitido.');
            }

            await pipeline(
                response,
                createSizeLimit(MAX_VIDEO_BYTES, onProgress, Number.isFinite(contentLength) ? contentLength : null),
                fs.createWriteStream(temporaryPath, { flags: 'wx' })
            );
            const stats = await fs.promises.stat(temporaryPath);
            if (stats.size === 0) throw new Error('O servidor forneceu um arquivo vazio.');
            await fs.promises.rename(temporaryPath, destination);
            addKnownDirectory(hash, directoryPath);
            return offlineUrl('offline-media', destination);
        } catch (error) {
            await fs.promises.rm(temporaryPath, { force: true });
            throw error;
        }
    }

    async function downloadStage(videos, onProgress = () => {}) {
        const results = { downloaded: 0, failed: [] };
        const completedDurations = [];
        const stageStartedAt = Date.now();
        onProgress({
            status: 'starting',
            processedCount: 0,
            completedCount: 0,
            failedCount: 0,
            totalCount: videos.length,
            currentIndex: 0,
            currentTitle: '',
            videoPercent: 0,
            speedBytesPerSecond: null,
            estimatedRemainingSeconds: null
        });

        for (let groupStart = 0; groupStart < videos.length; groupStart += MAX_CONCURRENT_STAGE_DOWNLOADS) {
            await Promise.all(videos.slice(groupStart, groupStart + MAX_CONCURRENT_STAGE_DOWNLOADS).map(async (video, offset) => {
            const index = groupStart + offset;
            const videoStartedAt = Date.now();
            let currentEtaSeconds = null;
            let currentPercent = 0;
            const reportVideoProgress = progress => {
                currentEtaSeconds = Number.isFinite(progress.etaSeconds) && progress.etaSeconds >= 0
                    ? progress.etaSeconds
                    : null;
                currentPercent = progress.videoPercent ?? currentPercent;
                const elapsedSeconds = (Date.now() - videoStartedAt) / 1000;
                const downloadedPercent = Number.isFinite(progress.downloadedBytes)
                    && Number.isFinite(progress.totalBytes)
                    && progress.totalBytes > 0
                    ? progress.downloadedBytes / progress.totalBytes * 100
                    : null;
                const percent = currentPercent > 0 ? currentPercent : downloadedPercent;
                const completionFraction = Number.isFinite(percent) && percent > 0
                    ? Math.min(percent, 100) / 100
                    : null;
                const currentRemainingSeconds = currentEtaSeconds
                    ?? (completionFraction ? elapsedSeconds * (1 - completionFraction) / completionFraction : null);
                const averageCompletedDuration = completedDurations.length
                    ? completedDurations.reduce((sum, duration) => sum + duration, 0) / completedDurations.length
                    : null;
                const estimatedCurrentDuration = averageCompletedDuration
                    ?? (completionFraction
                        ? elapsedSeconds / completionFraction
                        : currentEtaSeconds === null ? null : elapsedSeconds + currentEtaSeconds);
                const estimatedRemainingSeconds = currentRemainingSeconds === null
                    ? null
                    : currentRemainingSeconds + (estimatedCurrentDuration ?? 0) * (videos.length - index - 1);
                onProgress({
                    status: 'downloading',
                    processedCount: results.downloaded + results.failed.length,
                    completedCount: results.downloaded,
                    failedCount: results.failed.length,
                    totalCount: videos.length,
                    currentIndex: index + 1,
                    currentTitle: video.title,
                    ...progress,
                    videoPercent: Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : progress.videoPercent,
                    estimatedRemainingSeconds: estimatedRemainingSeconds === null
                        ? null
                        : Math.ceil(estimatedRemainingSeconds),
                    elapsedSeconds
                });
            };
            onProgress({
                status: 'downloading',
                processedCount: results.downloaded + results.failed.length,
                completedCount: results.downloaded,
                failedCount: results.failed.length,
                totalCount: videos.length,
                currentIndex: index + 1,
                currentTitle: video.title,
                videoPercent: 0,
                speedBytesPerSecond: null,
                estimatedRemainingSeconds: null
            });
            let downloaded = false;
            for (let attempt = 1; attempt <= MAX_DOWNLOAD_ATTEMPTS; attempt += 1) {
                try {
                    const directory = relativeDirectory(getStorageDirectory(video.location));
                    const key = `${getVideoKey(video.url)}:${video.subtitleLanguage}:${directory}`;
                    let job = downloadJobs.get(key);
                    const onJobProgress = progress => reportVideoProgress(progress);
                    if (!job) {
                        job = { listeners: new Set(), promise: null };
                        job.listeners.add(onJobProgress);
                        job.promise = downloadVideo(video, video.subtitleLanguage, progress => {
                            for (const listener of job.listeners) listener(progress);
                        }).finally(() => downloadJobs.delete(key));
                        downloadJobs.set(key, job);
                    } else {
                        job.listeners.add(onJobProgress);
                    }
                    try {
                        await job.promise;
                    } finally {
                        job.listeners.delete(onJobProgress);
                    }
                    downloaded = true;
                    break;
                } catch (error) {
                    console.error(`Unable to download offline video "${video.title}" (attempt ${attempt}/${MAX_DOWNLOAD_ATTEMPTS}):`, error);
                    if (attempt === MAX_DOWNLOAD_ATTEMPTS) break;
                    onProgress({
                        status: 'retrying',
                        processedCount: results.downloaded + results.failed.length,
                        completedCount: results.downloaded,
                        failedCount: results.failed.length,
                        totalCount: videos.length,
                        currentIndex: index + 1,
                        currentTitle: video.title,
                        attempt: attempt + 1,
                        maxAttempts: MAX_DOWNLOAD_ATTEMPTS,
                        videoPercent: 0,
                        speedBytesPerSecond: null,
                        estimatedRemainingSeconds: null,
                        elapsedSeconds: (Date.now() - stageStartedAt) / 1000
                    });
                }
            }
            if (downloaded) {
                results.downloaded += 1;
                completedDurations.push((Date.now() - videoStartedAt) / 1000);
                onProgress({
                    status: 'video-complete',
                    processedCount: results.downloaded + results.failed.length,
                    completedCount: results.downloaded,
                    failedCount: results.failed.length,
                    totalCount: videos.length,
                    currentIndex: index + 1,
                    currentTitle: video.title,
                    videoPercent: 100,
                    speedBytesPerSecond: null,
                    estimatedRemainingSeconds: results.downloaded + results.failed.length === videos.length
                        ? 0
                        : Math.ceil(completedDurations.reduce((sum, duration) => sum + duration, 0) / completedDurations.length
                            * (videos.length - index - 1)),
                    elapsedSeconds: (Date.now() - stageStartedAt) / 1000
                });
            } else {
                results.failed.push(video.title);
                onProgress({
                    status: 'video-failed',
                    processedCount: results.downloaded + results.failed.length,
                    completedCount: results.downloaded,
                    failedCount: results.failed.length,
                    totalCount: videos.length,
                    currentIndex: index + 1,
                    currentTitle: video.title,
                    videoPercent: 0,
                    speedBytesPerSecond: null,
                    estimatedRemainingSeconds: null,
                    elapsedSeconds: (Date.now() - stageStartedAt) / 1000
                });
            }
            }));
        }
        onProgress({
            status: 'complete',
            processedCount: videos.length,
            completedCount: results.downloaded,
            failedCount: results.failed.length,
            totalCount: videos.length,
            currentIndex: videos.length,
            currentTitle: '',
            videoPercent: 100,
            speedBytesPerSecond: null,
            estimatedRemainingSeconds: 0,
            elapsedSeconds: (Date.now() - stageStartedAt) / 1000
        });
        return results;
    }

    return { resolveVideo, resolveOfflineSubtitle, getStageDownloadStatus, removeStageDownloads, downloadStage };
}

module.exports = {
    createOfflineDownloads,
    getDownloadableStageVideos,
    getMediaDetails,
    getYouTubeVideoId,
    getYoutubeDownloadArgs
};

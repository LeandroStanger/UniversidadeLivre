const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const MAX_DOWNLOAD_ATTEMPTS = 3;
const MAX_CONCURRENT_STAGE_DOWNLOADS = 2;

function createPhpOfflineDownloads(directory, origin, tools = {}, legacyDirectory = null, phpExecutable = null, phpEndpoint = null) {
    const offlineDirectory = path.resolve(directory);
    const legacyOfflineDirectory = legacyDirectory ? path.resolve(legacyDirectory) : null;
    const ytDlpPath = tools.ytDlpPath;
    const denoPath = tools.denoPath;
    const youtubeCookiesPath = tools.youtubeCookiesPath;

    if (!phpExecutable) throw new Error('O runtime PHP não está disponível.');
    if (!phpEndpoint) throw new Error('O backend PHP offline não está disponível.');

    function runPhpRequest(request) {
        const result = spawnSync(phpExecutable, ['-r', 'require getenv("ULIVRE_OFFLINE_ENDPOINT");'], {
            encoding: 'utf8',
            env: {
                ...process.env,
                ULIVRE_OFFLINE_ENDPOINT: phpEndpoint,
                ULIVRE_YOUTUBE_COOKIES: youtubeCookiesPath || '',
                ULIVRE_OFFLINE_REQUEST: JSON.stringify({
                    ...request,
                    offlineRoot: offlineDirectory,
                    legacyRoot: legacyOfflineDirectory || '',
                    origin,
                    ytDlpPath,
                    denoPath
                })
            },
            maxBuffer: 8 * 1024 * 1024
        });
        if (result.error) throw result.error;
        if (result.status !== 0) {
            throw new Error(`Backend PHP offline terminou com código ${result.status}: ${result.stderr.trim()}`);
        }
        const jsonLine = result.stdout
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(line => line.startsWith('{'))
            .find(line => line.length > 0);
        if (!jsonLine) throw new Error(`Backend PHP offline não retornou JSON: ${result.stdout.trim()}`);
        try {
            return JSON.parse(jsonLine);
        } catch {
            throw new Error('Backend PHP offline retornou JSON inválido.');
        }
    }

    async function resolveVideo(value, location = null) {
        const result = runPhpRequest({
            operation: 'resolve',
            url: value,
            location: location || {}
        });
        return result.resolved || null;
    }

    async function resolveOfflineSubtitle(value, language) {
        const result = runPhpRequest({
            operation: 'resolve-subtitle',
            url: value,
            language
        });
        return result.resolved || null;
    }

    async function getStageDownloadStatus(videos) {
        const result = runPhpRequest({
            operation: 'status',
            videos
        });
        return { downloadedIndexes: Array.isArray(result.downloadedIndexes) ? result.downloadedIndexes : [] };
    }

    async function removeStageDownloads(videos) {
        const result = runPhpRequest({
            operation: 'remove',
            videos
        });
        return { removedCount: Number(result.removedCount) || 0 };
    }

    async function downloadVideo(video, onProgress = () => {}) {
        return new Promise((resolve, reject) => {
            const request = JSON.stringify({
                operation: 'download',
                video,
                offlineRoot: offlineDirectory,
                legacyRoot: legacyOfflineDirectory || '',
                origin,
                ytDlpPath,
                denoPath
            });
            const downloader = spawn(phpExecutable, ['-r', 'require getenv("ULIVRE_OFFLINE_ENDPOINT");'], {
                env: {
                    ...process.env,
                    ULIVRE_OFFLINE_ENDPOINT: phpEndpoint,
                    ULIVRE_YOUTUBE_COOKIES: youtubeCookiesPath || '',
                    ULIVRE_OFFLINE_REQUEST: request
                },
                stdio: ['ignore', 'pipe', 'pipe']
            });
            let stdoutBuffer = '';
            let stderrOutput = '';
            let completed = false;
            let finalResult = null;

            const handleOutput = chunk => {
                stdoutBuffer += chunk.toString('utf8');
                const lines = stdoutBuffer.split(/\r?\n/);
                stdoutBuffer = lines.pop() || '';
                for (const line of lines) {
                    if (line.startsWith('ULIVRE_PROGRESS:')) {
                        try {
                            onProgress(JSON.parse(line.slice('ULIVRE_PROGRESS:'.length)));
                        } catch {
                            // Ignorar progresso inválido sem cancelar o download.
                        }
                    } else if (line.startsWith('{')) {
                        try {
                            finalResult = JSON.parse(line);
                        } catch {
                            finalResult = null;
                        }
                    }
                }
            };
            downloader.stdout.on('data', handleOutput);
            downloader.stderr.on('data', chunk => {
                stderrOutput = `${stderrOutput}${chunk.toString('utf8')}`.slice(-8000);
            });
            downloader.once('error', error => {
                if (completed) return;
                completed = true;
                reject(error);
            });
            downloader.once('close', code => {
                if (completed) return;
                completed = true;
                if (code !== 0) {
                    reject(new Error(`Backend PHP offline terminou com código ${code}: ${stderrOutput.trim()}`));
                    return;
                }
                try {
                    if (!finalResult && stdoutBuffer.trim().startsWith('{')) {
                        finalResult = JSON.parse(stdoutBuffer.trim());
                    }
                    if (!finalResult?.ok) {
                        throw new Error(finalResult?.error || 'O backend PHP offline não finalizou o download.');
                    }
                    resolve(finalResult.resolved);
                } catch (error) {
                    reject(error);
                }
            });
        });
    }

    async function downloadStage(videos, onProgress = () => {}) {
        const results = { downloaded: 0, failed: [] };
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
                let currentPercent = 0;
                const reportProgress = progress => {
                    currentPercent = progress.videoPercent ?? currentPercent;
                    onProgress({
                        status: 'downloading',
                        processedCount: results.downloaded + results.failed.length,
                        completedCount: results.downloaded,
                        failedCount: results.failed.length,
                        totalCount: videos.length,
                        currentIndex: index + 1,
                        currentTitle: video.title,
                        ...progress,
                        videoPercent: currentPercent,
                        elapsedSeconds: (Date.now() - videoStartedAt) / 1000
                    });
                };
                let downloaded = false;
                for (let attempt = 1; attempt <= MAX_DOWNLOAD_ATTEMPTS; attempt += 1) {
                    try {
                        await downloadVideo(video, reportProgress);
                        downloaded = true;
                        break;
                    } catch (error) {
                        console.error(`Unable to download offline video "${video.title}" via PHP (attempt ${attempt}/${MAX_DOWNLOAD_ATTEMPTS}):`, error);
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
                            elapsedSeconds: (Date.now() - stageStartedAt) / 1000
                        });
                    }
                }
                if (downloaded) {
                    results.downloaded += 1;
                    onProgress({
                        status: 'video-complete',
                        processedCount: results.downloaded + results.failed.length,
                        completedCount: results.downloaded,
                        failedCount: results.failed.length,
                        totalCount: videos.length,
                        currentIndex: index + 1,
                        currentTitle: video.title,
                        videoPercent: 100,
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
            elapsedSeconds: (Date.now() - stageStartedAt) / 1000
        });
        return results;
    }

    return {
        resolveVideo,
        resolveOfflineSubtitle,
        getStageDownloadStatus,
        removeStageDownloads,
        downloadStage,
        downloadVideo
    };
}

module.exports = { createPhpOfflineDownloads };

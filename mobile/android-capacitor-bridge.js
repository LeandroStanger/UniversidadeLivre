import { Capacitor, registerPlugin } from '@capacitor/core';

const offlineMedia = registerPlugin('OfflineMedia');
const appInfo = registerPlugin('AppInfo');
const progressListenerRegistrations = new Set();

function normalizeOfflineLocation(location) {
    if (typeof location === 'string') return { type: location };
    return location && typeof location === 'object' ? location : null;
}

function onDownloadProgress(listener) {
    let disposed = false;
    let listenerHandle = null;
    const registration = offlineMedia.addListener('downloadProgress', listener).then(handle => {
        if (disposed) handle.remove();
        else listenerHandle = handle;
        return true;
    }, error => {
        console.error('[Offline] Não foi possível acompanhar o progresso do download:', error);
        return false;
    });
    progressListenerRegistrations.add(registration);

    return () => {
        disposed = true;
        progressListenerRegistrations.delete(registration);
        listenerHandle?.remove();
    };
}

async function waitForProgressListeners() {
    const registrations = await Promise.all(progressListenerRegistrations);
    if (registrations.some(ready => !ready)) {
        throw new Error('O acompanhamento do progresso de download não pôde ser iniciado no Android.');
    }
}

async function downloadFile(options) {
    const { button, ...downloadOptions } = options;
    const downloadId = downloadOptions.downloadId || window.crypto.randomUUID();
    const originalHtml = button?.innerHTML;
    const wasDisabled = button && 'disabled' in button ? button.disabled : false;
    const originalAriaBusy = button?.getAttribute('aria-busy');
    const originalAriaDisabled = button?.getAttribute('aria-disabled');
    const language = String(window.getCurrentLanguage?.() || 'pt').toLowerCase();
    const label = language.startsWith('en') ? 'Downloading' : language.startsWith('es') ? 'Descargando' : 'Baixando';
    const showProgress = progress => {
        if (!button) return;
        const percentage = Number.isFinite(progress?.videoPercent)
            ? ` ${Math.round(progress.videoPercent)}%`
            : '';
        button.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i><span>${label}${percentage}...</span>`;
    };

    if (button) {
        button.setAttribute('aria-busy', 'true');
        button.setAttribute('aria-disabled', 'true');
        if ('disabled' in button) button.disabled = true;
        button.classList.add('is-downloading');
        showProgress(null);
    }

    const removeProgressListener = onDownloadProgress(progress => {
        if (progress.downloadId === downloadId) showProgress(progress);
    });

    try {
        await waitForProgressListeners();
        return await offlineMedia.downloadFile({ ...downloadOptions, downloadId });
    } finally {
        removeProgressListener();
        if (button) {
            button.classList.remove('is-downloading');
            if (originalHtml !== undefined) button.innerHTML = originalHtml;
            if ('disabled' in button) button.disabled = wasDisabled;
            if (originalAriaBusy === null) button.removeAttribute('aria-busy');
            else button.setAttribute('aria-busy', originalAriaBusy);
            if (originalAriaDisabled === null) button.removeAttribute('aria-disabled');
            else button.setAttribute('aria-disabled', originalAriaDisabled);
        }
    }
}

window.universidadeLivreMobile = {
    getAppInfo: () => appInfo.getInfo(),
    downloadFile,
    installApk: options => offlineMedia.installApk(options),
    getYouTubeDescription: options => offlineMedia.getYouTubeDescription(options),
    downloadStage: async options => {
        await waitForProgressListeners();
        return offlineMedia.downloadStage(options);
    },
    getStageDownloadStatus: options => offlineMedia.getStageDownloadStatus(options),
    getOfflineMediaLibrary: () => offlineMedia.getOfflineMediaLibrary(),
    resolveOfflineMediaFile: async item => {
        const result = await offlineMedia.resolveOfflineMediaFile({
            relativePath: item.relativePath,
            filename: item.filename
        });
        return {
            fileUrl: result.fileUrl ? Capacitor.convertFileSrc(result.fileUrl) : null,
            cacheKey: result.cacheKey || null
        };
    },
    releaseOfflineMediaFile: cacheKey => offlineMedia.releaseOfflineMediaFile({ cacheKey }),
    removeStageDownloads: options => offlineMedia.removeStageDownloads(options),
    resolveOfflineVideo: async (url, location = null) => {
        const language = String(window.getCurrentLanguage?.() || 'pt').toLowerCase();
        const result = await offlineMedia.resolveOfflineVideo({
            url,
            language: language.startsWith('en') ? 'en' : language.startsWith('es') ? 'es' : 'pt',
            location: normalizeOfflineLocation(location)
        });
        return result.fileUrl ? Capacitor.convertFileSrc(result.fileUrl) : null;
    },
    resolveOfflineSubtitle: async (url, language, location = null) => {
        const result = await offlineMedia.resolveOfflineSubtitle({
            url,
            language,
            location: normalizeOfflineLocation(location)
        });
        return result.fileUrl ? Capacitor.convertFileSrc(result.fileUrl) : null;
    },
    onDownloadProgress
};

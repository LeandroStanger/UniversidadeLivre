const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('universidadeLivreDesktop', {
    phpDescriptionService: true,
    setLanguage: language => ipcRenderer.send('desktop:set-language', language),
    downloadStage: stage => ipcRenderer.invoke('offline:download-stage', stage),
    getStageDownloadStatus: stage => ipcRenderer.invoke('offline:stage-download-status', stage),
    removeStageDownloads: stage => ipcRenderer.invoke('offline:remove-stage-downloads', stage),
    resolveOfflineVideo: url => ipcRenderer.invoke('offline:resolve-video', url),
    resolveOfflineSubtitle: (url, language) => ipcRenderer.invoke('offline:resolve-subtitle', url, language),
    onDownloadProgress: listener => {
        const handler = (_event, progress) => listener(progress);
        ipcRenderer.on('offline:download-progress', handler);
        return () => ipcRenderer.removeListener('offline:download-progress', handler);
    },
    getVersion: () => ipcRenderer.invoke('desktop:get-version'),
    getUpdateCapabilities: () => ipcRenderer.invoke('desktop:get-update-capabilities'),
    getUpdateStatus: () => ipcRenderer.invoke('desktop:get-update-status'),
    checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-update'),
    downloadUpdate: () => ipcRenderer.invoke('desktop:download-update'),
    installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
    downloadPackage: (url, filename) => ipcRenderer.invoke('desktop:download-package', { url, filename }),
    installPackage: () => ipcRenderer.invoke('desktop:install-package'),
    restartApp: () => ipcRenderer.invoke('desktop:restart'),
    onUpdateStatus: listener => {
        const handler = (_event, status) => listener(status);
        ipcRenderer.on('desktop:update-status', handler);
        return () => ipcRenderer.removeListener('desktop:update-status', handler);
    }
});

window.addEventListener('DOMContentLoaded', () => {
    try {
        const language = localStorage.getItem('selectedLanguage') || 'pt-br';
        ipcRenderer.send('desktop:set-language', language);
    } catch (error) {
        ipcRenderer.send('desktop:set-language', 'pt-br');
    }
});

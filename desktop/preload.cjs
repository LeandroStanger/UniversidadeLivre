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

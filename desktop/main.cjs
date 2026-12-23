const { app, BrowserWindow, Menu, ipcMain, session, shell } = require('electron');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { startStaticServer } = require('./static-server.cjs');
const { getDownloadDestination } = require('./download-destinations.cjs');
const { createOfflineDownloads, getDownloadableStageVideos } = require('./offline-downloads.cjs');
const { getPhpTarget } = require('./prepare-php.cjs');
const { autoUpdater } = require('electron-updater');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const DESKTOP_CONTENT_PORT = 48723;
let staticServer;
let applicationOrigin;
let offlineDownloads;
const reservedDownloadPaths = new Set();
let desktopLanguage = 'pt-br';
let updateCheckTimer;

function sendDesktopUpdateStatus(status) {
    for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) {
            window.webContents.send('desktop:update-status', status);
        }
    }
}

function configureDesktopUpdater() {
    if (!app.isPackaged) {
        sendDesktopUpdateStatus({ state: 'development' });
        return;
    }

    const supportsAutomaticUpdates =
        process.platform === 'darwin'
        || process.platform === 'win32'
        || (process.platform === 'linux' && Boolean(process.env.APPIMAGE));

    autoUpdater.autoDownload = supportsAutomaticUpdates;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowDowngrade = false;
    autoUpdater.allowPrerelease = false;

    if (!supportsAutomaticUpdates) {
        sendDesktopUpdateStatus({ state: 'manual-package' });
        return;
    }

    autoUpdater.on('checking-for-update', () => {
        sendDesktopUpdateStatus({ state: 'checking' });
    });
    autoUpdater.on('update-available', info => {
        sendDesktopUpdateStatus({
            state: 'available',
            version: info.version
        });
    });
    autoUpdater.on('update-not-available', info => {
        sendDesktopUpdateStatus({
            state: 'latest',
            version: info.version
        });
    });
    autoUpdater.on('download-progress', progress => {
        sendDesktopUpdateStatus({
            state: 'downloading',
            percent: progress.percent
        });
    });
    autoUpdater.on('update-downloaded', info => {
        sendDesktopUpdateStatus({
            state: 'downloaded',
            version: info.version
        });
    });
    autoUpdater.on('error', error => {
        sendDesktopUpdateStatus({
            state: 'error',
            message: error?.message || 'Update check failed'
        });
    });

    ipcMain.handle('desktop:check-for-update', async () => {
        return autoUpdater.checkForUpdates();
    });
    ipcMain.handle('desktop:download-update', async () => {
        return autoUpdater.downloadUpdate();
    });
    ipcMain.handle('desktop:install-update', async () => {
        autoUpdater.quitAndInstall(false, true);
    });

    const checkForUpdates = () => {
        autoUpdater.checkForUpdates().catch(error => {
            console.error('Unable to check for desktop updates:', error);
        });
    };

    checkForUpdates();
    updateCheckTimer = setInterval(checkForUpdates, 6 * 60 * 60 * 1000);
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        const window = BrowserWindow.getAllWindows()[0];
        if (!window) return;
        if (window.isMinimized()) window.restore();
        window.show();
        window.focus();
    });
}

const desktopMenuTranslations = {
    'pt-br': {
        file: 'Arquivo', close: 'Fechar janela', quit: 'Sair',
        edit: 'Editar', undo: 'Desfazer', redo: 'Refazer', cut: 'Recortar',
        copy: 'Copiar', paste: 'Colar', selectAll: 'Selecionar tudo',
        view: 'Ver', reload: 'Recarregar página', forceReload: 'Forçar recarregamento',
        toggleDevTools: 'Alternar ferramentas do desenvolvedor', resetZoom: 'Tamanho real',
        zoomIn: 'Aumentar zoom', zoomOut: 'Diminuir zoom', toggleFullscreen: 'Alternar tela cheia',
        window: 'Janela', minimize: 'Minimizar', zoom: 'Zoom',
        help: 'Ajuda', reloadAccelerator: 'Recarregar'
    },
    en: {
        file: 'File', close: 'Close Window', quit: 'Quit',
        edit: 'Edit', undo: 'Undo', redo: 'Redo', cut: 'Cut',
        copy: 'Copy', paste: 'Paste', selectAll: 'Select All',
        view: 'View', reload: 'Reload Page', forceReload: 'Force Reload',
        toggleDevTools: 'Toggle Developer Tools', resetZoom: 'Actual Size',
        zoomIn: 'Zoom In', zoomOut: 'Zoom Out', toggleFullscreen: 'Toggle Fullscreen',
        window: 'Window', minimize: 'Minimize', zoom: 'Zoom',
        help: 'Help', reloadAccelerator: 'Reload'
    },
    es: {
        file: 'Archivo', close: 'Cerrar ventana', quit: 'Salir',
        edit: 'Editar', undo: 'Deshacer', redo: 'Rehacer', cut: 'Cortar',
        copy: 'Copiar', paste: 'Pegar', selectAll: 'Seleccionar todo',
        view: 'Ver', reload: 'Recargar página', forceReload: 'Recarga forzada',
        toggleDevTools: 'Alternar herramientas de desarrollo', resetZoom: 'Tamaño real',
        zoomIn: 'Ampliar', zoomOut: 'Reducir', toggleFullscreen: 'Alternar pantalla completa',
        window: 'Ventana', minimize: 'Minimizar', zoom: 'Zoom',
        help: 'Ayuda', reloadAccelerator: 'Recargar'
    }
};

function normalizeDesktopLanguage(language) {
    const value = String(language || '').toLowerCase();
    if (value.startsWith('en')) return 'en';
    if (value.startsWith('es')) return 'es';
    return 'pt-br';
}

function buildApplicationMenu(language) {
    const locale = normalizeDesktopLanguage(language);
    const text = desktopMenuTranslations[locale];
    const focusedWindow = BrowserWindow.getFocusedWindow();
    const reload = () => {
        const target = BrowserWindow.getFocusedWindow() || focusedWindow;
        target?.webContents.reload();
    };
    const forceReload = () => {
        const target = BrowserWindow.getFocusedWindow() || focusedWindow;
        target?.webContents.reloadIgnoringCache();
    };

    const template = [
        {
            label: text.file,
            submenu: [
                { label: text.close, role: 'close' },
                { type: 'separator' },
                { label: text.quit, role: 'quit' }
            ]
        },
        {
            label: text.edit,
            submenu: [
                { label: text.undo, role: 'undo' },
                { label: text.redo, role: 'redo' },
                { type: 'separator' },
                { label: text.cut, role: 'cut' },
                { label: text.copy, role: 'copy' },
                { label: text.paste, role: 'paste' },
                { label: text.selectAll, role: 'selectAll' }
            ]
        },
        {
            label: text.view,
            submenu: [
                { label: text.reload, accelerator: 'CmdOrCtrl+R', click: reload },
                { label: text.forceReload, accelerator: 'CmdOrCtrl+Shift+R', click: forceReload },
                { label: text.toggleDevTools, role: 'toggleDevTools' },
                { type: 'separator' },
                { label: text.resetZoom, role: 'resetZoom' },
                { label: text.zoomIn, role: 'zoomIn' },
                { label: text.zoomOut, role: 'zoomOut' },
                { type: 'separator' },
                { label: text.toggleFullscreen, role: 'togglefullscreen' }
            ]
        },
        {
            label: text.window,
            submenu: [
                { label: text.minimize, role: 'minimize' },
                { label: text.zoom, role: 'zoom' },
                { type: 'separator' },
                { label: text.close, role: 'close' }
            ]
        }
    ];

    if (process.platform === 'darwin') {
        template.unshift({
            label: app.name,
            submenu: [
                { label: text.quit, role: 'quit' }
            ]
        });
    }

    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function isApplicationUrl(value) {
    try {
        const url = new URL(value);
        return Boolean(applicationOrigin)
            && url.origin === applicationOrigin
            && url.protocol === 'http:'
            && !url.username
            && !url.password;
    } catch {
        return false;
    }
}

function openExternalUrl(value) {
    let protocol;
    try {
        protocol = new URL(value).protocol;
    } catch {
        console.warn(`Blocked invalid external URL: ${value}`);
        return;
    }

    if (!['http:', 'https:', 'mailto:'].includes(protocol)) {
        console.warn(`Blocked unsupported external URL protocol: ${protocol}`);
        return;
    }

    shell.openExternal(value).catch(error => {
        console.error(`Unable to open external URL ${value}:`, error);
    });
}

function getAvailableDownloadPath(destination) {
    const extension = path.extname(destination);
    const baseName = path.basename(destination, extension);
    const directory = path.dirname(destination);
    let candidate = destination;
    let suffix = 1;
    while (true) {
        if (reservedDownloadPaths.has(candidate)) {
            candidate = path.join(directory, `${baseName} (${suffix})${extension}`);
            suffix += 1;
            continue;
        }
        try {
            fsSync.lstatSync(candidate);
            candidate = path.join(directory, `${baseName} (${suffix})${extension}`);
            suffix += 1;
        } catch (error) {
            if (error.code === 'ENOENT') {
                reservedDownloadPaths.add(candidate);
                return candidate;
            }
            throw error;
        }
    }
}

function organizeBrowserDownloads(directory) {
    session.defaultSession.on('will-download', (event, item, webContents) => {
        const pageUrl = webContents?.getURL() || '';
        if (!isApplicationUrl(pageUrl)) return;
        const destination = getDownloadDestination(
            directory,
            new URL(pageUrl).pathname,
            item.getMimeType(),
            item.getFilename()
        );
        if (!destination) return;

        let savePath;
        try {
            fsSync.mkdirSync(path.dirname(destination), { recursive: true });
            const root = fsSync.realpathSync(directory);
            const destinationDirectory = fsSync.realpathSync(path.dirname(destination));
            const relative = path.relative(root, destinationDirectory);
            if (
                !relative
                || relative.startsWith(`..${path.sep}`)
                || relative === '..'
                || path.isAbsolute(relative)
            ) {
                throw new Error('A pasta de destino do download está fora de Universidade Livre.');
            }
            savePath = getAvailableDownloadPath(destination);
            item.once('done', () => reservedDownloadPaths.delete(savePath));
            item.setSavePath(savePath);
        } catch (error) {
            if (savePath) reservedDownloadPaths.delete(savePath);
            event.preventDefault();
            console.error(`Unable to save library download ${destination}:`, error);
        }
    });
}

function createWindow(url) {
    const window = new BrowserWindow({
        width: 1440,
        height: 960,
        minWidth: 800,
        minHeight: 600,
        show: false,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webviewTag: false,
            preload: path.join(__dirname, 'preload.cjs')
        }
    });

    window.webContents.setWindowOpenHandler(({ url: destination }) => {
        if (isApplicationUrl(destination)) {
            createWindow(destination).catch(error => {
                console.error(`Unable to open application window ${destination}:`, error);
            });
        } else {
            openExternalUrl(destination);
        }
        return { action: 'deny' };
    });

    window.webContents.on('will-navigate', (event, destination) => {
        if (isApplicationUrl(destination)) return;
        event.preventDefault();
        openExternalUrl(destination);
    });

    window.once('ready-to-show', () => window.show());

    return window.loadURL(url).then(() => window);
}

app.whenReady().then(async () => {
    if (!hasSingleInstanceLock) return;
    try {
        configureDesktopUpdater();
        buildApplicationMenu(desktopLanguage);
        const phpTarget = getPhpTarget();
        const phpExecutable = app.isPackaged
            ? path.join(process.resourcesPath, 'php', phpTarget.executableName)
            : path.join(__dirname, 'bin', 'php', phpTarget.platformDirectory, phpTarget.executableName);
        const phpEndpoint = app.isPackaged
            ? path.join(process.resourcesPath, 'api', 'youtube-description.php')
            : path.join(app.getAppPath(), 'api', 'youtube-description.php');
        const typingProgressEndpoint = app.isPackaged
            ? path.join(process.resourcesPath, 'api', 'typing-progress.php')
            : path.join(app.getAppPath(), 'api', 'typing-progress.php');
        const checkUpdateEndpoint = app.isPackaged
            ? path.join(process.resourcesPath, 'api', 'check-update.php')
            : path.join(app.getAppPath(), 'api', 'check-update.php');
        const courseProgressEndpoint = app.isPackaged
            ? path.join(process.resourcesPath, 'api', 'course-progress.php')
            : path.join(app.getAppPath(), 'api', 'course-progress.php');
        const offlineDirectory = path.join(app.getPath('documents'), 'Universidade Livre');
        const legacyOfflineDirectory = path.join(app.getPath('userData'), 'offline-videos');
        const progressDirectory = path.join(app.getPath('userData'), 'progress');
        await fs.mkdir(offlineDirectory, { recursive: true });
        const result = await startStaticServer(
            app.getAppPath(),
            offlineDirectory,
            phpExecutable,
            phpEndpoint,
            typingProgressEndpoint,
            legacyOfflineDirectory,
            checkUpdateEndpoint,
            DESKTOP_CONTENT_PORT,
            courseProgressEndpoint,
            progressDirectory
        );
        staticServer = result.server;
        applicationOrigin = result.url;
        organizeBrowserDownloads(offlineDirectory);
        ipcMain.on('desktop:set-language', (event, language) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) return;
            desktopLanguage = normalizeDesktopLanguage(language);
            buildApplicationMenu(desktopLanguage);
        });
        const platformNames = { darwin: 'mac', win32: 'win', linux: 'linux' };
        const toolDirectory = app.isPackaged
            ? path.join(process.resourcesPath, 'yt-dlp')
            : path.join(__dirname, 'bin', 'yt-dlp', `${platformNames[process.platform]}-${process.arch}`);
        const executableExtension = process.platform === 'win32' ? '.exe' : '';
        offlineDownloads = createOfflineDownloads(
            offlineDirectory,
            applicationOrigin,
            {
                ytDlpPath: path.join(toolDirectory, `yt-dlp${executableExtension}`),
                denoPath: path.join(toolDirectory, `deno${executableExtension}`)
            },
            legacyOfflineDirectory
        );
        ipcMain.handle('offline:resolve-video', async (event, url) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) throw new Error('Solicitação de origem inválida.');
            return offlineDownloads.resolveVideo(url);
        });
        ipcMain.handle('offline:resolve-subtitle', async (event, url, language) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) throw new Error('Solicitação de origem inválida.');
            if (!['pt', 'en', 'es'].includes(language)) throw new Error('Idioma de legenda inválido.');
            return offlineDownloads.resolveOfflineSubtitle(url, language);
        });
        ipcMain.handle('offline:stage-download-status', async (event, stage) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) throw new Error('Solicitação de origem inválida.');
            const videos = getDownloadableStageVideos(stage);
            return offlineDownloads.getStageDownloadStatus(videos);
        });
        ipcMain.handle('offline:remove-stage-downloads', async (event, stage) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) throw new Error('Solicitação de origem inválida.');
            const videos = getDownloadableStageVideos(stage);
            return offlineDownloads.removeStageDownloads(videos);
        });
        ipcMain.handle('offline:download-stage', async (event, stage) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) throw new Error('Solicitação de origem inválida.');
            const videos = getDownloadableStageVideos(stage);
            if (typeof stage.downloadId !== 'string' || !/^[a-f0-9-]{36}$/.test(stage.downloadId)) {
                throw new Error('Etapa de curso inválida.');
            }
            if (!videos.length) throw new Error('Esta etapa não possui videoaulas compatíveis para download.');
            return offlineDownloads.downloadStage(videos, progress => {
                if (!event.sender.isDestroyed()) {
                    event.sender.send('offline:download-progress', {
                        downloadId: stage.downloadId,
                        ...progress
                    });
                }
            });
        });
        await createWindow(`${applicationOrigin}/`);
    } catch (error) {
        console.error('Unable to start Universidade Livre Desktop:', error);
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && applicationOrigin) {
        createWindow(`${applicationOrigin}/`).catch(error => {
            console.error('Unable to restore Universidade Livre Desktop window:', error);
        });
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    if (updateCheckTimer) clearInterval(updateCheckTimer);
    staticServer?.close(error => {
        if (error) console.error('Unable to stop the desktop content server:', error);
    });
});

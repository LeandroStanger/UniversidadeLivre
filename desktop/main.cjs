const { app, BrowserWindow, Menu, ipcMain, net, screen, session, shell } = require('electron');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { startStaticServer } = require('./static-server.cjs');
const { getDownloadDestination } = require('./download-destinations.cjs');
const { getDownloadableStageVideos } = require('./offline-downloads.cjs');
const { createPhpOfflineDownloads } = require('./php-offline-downloads.cjs');
const { getPhpTarget } = require('./prepare-php.cjs');
const {
    detectInstalledPackageType,
    getNativeInstallCommand
} = require('./native-package-installer.cjs');

app.setName('Universidade Livre Launcher');
if (process.platform === 'win32') {
    app.setAppUserModelId('com.leandrostanger.universidadelivre');
}
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let staticServer;
let applicationOrigin;
let offlineDownloads;
const reservedDownloadPaths = new Set();
let desktopLanguage = 'pt-br';
let latestDesktopUpdateStatus = null;

function sendDesktopUpdateStatus(status) {
    latestDesktopUpdateStatus = status;
    for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) {
            window.webContents.send('desktop:update-status', status);
        }
    }
}

let downloadedPackagePath = null;

function isTrustedUpdateAssetUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === 'https:'
            && (url.hostname === 'github.com' || url.hostname === 'objects.githubusercontent.com');
    } catch {
        return false;
    }
}

function sanitizeUpdateFilename(value) {
    const filename = path.basename(String(value || ''));
    return /^[A-Za-z0-9][A-Za-z0-9._ -]{0,199}\.(flatpak|deb|rpm|pacman|appimage|exe|dmg|zip)$/i.test(filename)
        ? filename
        : null;
}

async function downloadUpdatePackage(url, filename) {
    if (!isTrustedUpdateAssetUrl(url)) throw new Error('URL de atualização inválida.');
    const safeFilename = sanitizeUpdateFilename(filename);
    if (!safeFilename) throw new Error('Arquivo de atualização inválido.');

    const downloadRoot = process.env.FLATPAK_ID ? app.getPath('downloads') : app.getPath('temp');
    const directory = path.join(downloadRoot, 'UniversidadeLivre', 'updates');
    await fs.mkdir(directory, { recursive: true });
    const destination = path.join(directory, safeFilename);
    await fs.rm(destination, { force: true });

    sendDesktopUpdateStatus({ state: 'package-downloading', percent: 0 });
    try {
        await new Promise((resolve, reject) => {
            const request = net.request({ url, method: 'GET' });
            request.on('response', response => {
                if (response.statusCode < 200 || response.statusCode >= 300) {
                    reject(new Error(`Download falhou com status ${response.statusCode}.`));
                    response.resume();
                    return;
                }

                const contentLength = response.headers['content-length'];
                const total = Number(Array.isArray(contentLength) ? contentLength[0] : contentLength || 0);
                let received = 0;
                let lastPercent = -1;
                const output = fsSync.createWriteStream(destination);
                response.on('data', chunk => {
                    received += chunk.length;
                    if (total > 0) {
                        const percent = Math.min(100, (received / total) * 100);
                        const rounded = Math.round(percent);
                        if (rounded !== lastPercent) {
                            lastPercent = rounded;
                            sendDesktopUpdateStatus({ state: 'package-downloading', percent });
                        }
                    }
                });
                response.once('error', error => {
                    output.destroy();
                    reject(error);
                });
                output.once('error', reject);
                output.once('finish', resolve);
                response.pipe(output);
            });
            request.on('error', reject);
            request.end();
        });
    } catch (error) {
        await fs.rm(destination, { force: true });
        throw error;
    }

    downloadedPackagePath = destination;
    sendDesktopUpdateStatus({
        state: 'package-downloaded',
        percent: 100,
        filename: safeFilename,
        path: destination
    });
    return destination;
}

async function installDownloadedPackage() {
    if (!downloadedPackagePath) throw new Error('Nenhum pacote foi baixado.');
    const extension = path.extname(downloadedPackagePath).toLowerCase();
    if (process.platform === 'linux' && process.env.FLATPAK_ID && extension === '.flatpak') {
        sendDesktopUpdateStatus({ state: 'package-installing' });
        const error = await shell.openPath(downloadedPackagePath);
        if (error) {
            sendDesktopUpdateStatus({ state: 'package-error', message: error });
            throw new Error(error);
        }
        sendDesktopUpdateStatus({ state: 'installer-opened' });
        return true;
    }

    if (process.platform === 'linux' && extension === '.appimage') {
        if (!process.env.APPIMAGE) throw new Error('O caminho do AppImage instalado não foi encontrado.');

        sendDesktopUpdateStatus({ state: 'package-installing' });
        let stagingPath;
        try {
            const appImagePath = await fs.realpath(process.env.APPIMAGE);
            stagingPath = path.join(
                path.dirname(appImagePath),
                `.${path.basename(appImagePath)}.update-${process.pid}`
            );
            await fs.rm(stagingPath, { force: true });
            await fs.copyFile(downloadedPackagePath, stagingPath);
            await fs.chmod(stagingPath, 0o755);
            await fs.rename(stagingPath, appImagePath);
            sendDesktopUpdateStatus({ state: 'package-install-complete' });
            return true;
        } catch (error) {
            sendDesktopUpdateStatus({
                state: 'package-error',
                message: error?.message || 'Não foi possível substituir o AppImage.'
            });
            throw error;
        } finally {
            if (stagingPath) await fs.rm(stagingPath, { force: true });
        }
    }

    if (process.platform === 'win32' && extension === '.exe') {
        sendDesktopUpdateStatus({ state: 'package-installing' });
        const installer = spawn(downloadedPackagePath, [], {
            detached: true,
            stdio: 'ignore'
        });
        installer.once('error', error => {
            sendDesktopUpdateStatus({
                state: 'package-error',
                message: error?.message || 'Não foi possível abrir o instalador do Windows.'
            });
        });
        installer.once('spawn', () => {
            installer.unref();
            sendDesktopUpdateStatus({ state: 'installer-launched' });
            app.quit();
        });
        return true;
    }

    if (process.platform === 'darwin' && ['.dmg', '.zip'].includes(extension)) {
        sendDesktopUpdateStatus({ state: 'package-installing' });
        const error = await shell.openPath(downloadedPackagePath);
        if (error) {
            sendDesktopUpdateStatus({ state: 'package-error', message: error });
            throw new Error(error);
        }
        sendDesktopUpdateStatus({ state: 'installer-opened' });
        return true;
    }

    const packageType = {
        '.flatpak': 'flatpak',
        '.pacman': 'pacman',
        '.deb': 'deb',
        '.rpm': 'rpm'
    }[extension];
    if (!packageType) throw new Error('Formato de pacote não suportado.');

    const { command, args } = getNativeInstallCommand(packageType, downloadedPackagePath);
    sendDesktopUpdateStatus({ state: 'package-installing' });
    const processHandle = spawn(command, args, { stdio: 'ignore' });
    let statusSent = false;
    const reportInstallFailure = message => {
        if (statusSent) return;
        statusSent = true;
        sendDesktopUpdateStatus({ state: 'package-error', message });
    };
    processHandle.on('error', error => {
        reportInstallFailure(error?.message || 'Não foi possível iniciar a instalação.');
    });
    processHandle.on('close', (code, signal) => {
        if (statusSent) return;
        statusSent = true;
        if (code === 0) {
            sendDesktopUpdateStatus({ state: 'package-install-complete' });
            return;
        }
        sendDesktopUpdateStatus({
            state: 'package-error',
            message: signal
                ? `A instalação foi interrompida (${signal}).`
                : `A instalação falhou (código ${code ?? 'desconhecido'}).`
        });
    });
    return true;
}

function configureDesktopUpdater() {
    ipcMain.handle('desktop:get-version', () => app.getVersion());
    ipcMain.handle('desktop:get-update-capabilities', () => {
        const isLinux = process.platform === 'linux';
        return {
            platform: process.platform,
            arch: process.arch,
            supportsAutomaticUpdates: false,
            installedPackageType: isLinux
                ? detectInstalledPackageType({
                    executablePaths: [process.execPath, app.getAppPath()]
                })
                : null
        };
    });
    ipcMain.handle('desktop:get-update-status', () => latestDesktopUpdateStatus);
    ipcMain.handle('desktop:download-package', async (_event, payload) => {
        return downloadUpdatePackage(payload?.url, payload?.filename);
    });
    ipcMain.handle('desktop:install-package', async () => {
        return installDownloadedPackage();
    });
    ipcMain.handle('desktop:restart', () => {
        if (process.platform === 'linux' && process.env.APPIMAGE) {
            app.relaunch({
                execPath: process.env.APPIMAGE,
                args: process.argv.slice(1)
            });
        } else {
            app.relaunch();
        }
        app.quit();
    });

    if (!app.isPackaged) {
        sendDesktopUpdateStatus({ state: 'development' });
        return;
    }

    sendDesktopUpdateStatus({
        state: 'manual-package',
        platform: process.platform,
        arch: process.arch
    });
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
        tools: 'Ferramentas', clearCookies: 'Apagar cookies', clearLocalStorage: 'Apagar armazenamento local',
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
        tools: 'Tools', clearCookies: 'Clear Cookies', clearLocalStorage: 'Clear Local Storage',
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
        tools: 'Herramientas', clearCookies: 'Borrar cookies', clearLocalStorage: 'Borrar almacenamiento local',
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
    const clearSiteData = async (storages, originOnly = false) => {
        const target = BrowserWindow.getFocusedWindow() || focusedWindow;
        try {
            await session.defaultSession.clearStorageData({
                ...(originOnly && applicationOrigin ? { origin: applicationOrigin } : {}),
                storages
            });
            target?.webContents.reload();
        } catch (error) {
            console.error('Unable to clear desktop site data:', error);
        }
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
            label: text.tools,
            submenu: [
                {
                    label: text.clearCookies,
                    click: () => clearSiteData(['cookies'])
                },
                {
                    label: text.clearLocalStorage,
                    click: () => clearSiteData(['localstorage'], true)
                }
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
    const flatpakWorkArea = process.env.FLATPAK_ID
        ? screen.getPrimaryDisplay().workAreaSize
        : null;
    const linuxAppIconPath = process.platform === 'linux'
        ? path.join(process.resourcesPath, 'icons', 'universidade-livre.png')
        : null;
    const width = flatpakWorkArea ? Math.min(1440, flatpakWorkArea.width) : 1440;
    const height = flatpakWorkArea ? Math.min(960, flatpakWorkArea.height) : 960;
    const window = new BrowserWindow({
        width,
        height,
        title: 'Universidade Livre Launcher',
        ...(linuxAppIconPath && fsSync.existsSync(linuxAppIconPath) ? { icon: linuxAppIconPath } : {}),
        minWidth: flatpakWorkArea ? Math.min(800, width) : 800,
        minHeight: flatpakWorkArea ? Math.min(600, height) : 600,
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
    window.webContents.on('did-finish-load', () => {
        window.webContents.executeJavaScript(`
            document.getElementById('siteLoadingScreen')?.remove();
            document.body?.classList.remove('site-loading');
        `).catch(error => {
            console.error('Unable to dismiss the loading screen:', error);
        });
        window.show();
    });
    window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
        if (isMainFrame) {
            console.error('Desktop page failed to load:', { errorCode, errorDescription, validatedURL });
        }
    });
    window.webContents.on('console-message', event => {
        const message = event.message || '';
        const line = event.line || 0;
        const sourceId = event.sourceId || '';
        if (/error|falha|exception|uncaught/i.test(message)) {
            console.error('Desktop renderer:', { message, line, sourceId });
        }
    });

    async function loadUrlWithRetry(attempt = 1) {
        try {
            await window.loadURL(url);
            return window;
        } catch (error) {
            if (attempt < 5 && (error.code === 'ERR_FAILED' || error.errno === -2)) {
                console.warn(`Retrying desktop page load (${attempt}/5):`, url);
                await new Promise(resolve => setTimeout(resolve, 300 * attempt));
                return loadUrlWithRetry(attempt + 1);
            }
            throw error;
        }
    }

    return loadUrlWithRetry();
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
        const offlineDownloadEndpoint = app.isPackaged
            ? path.join(process.resourcesPath, 'api', 'offline-download.php')
            : path.join(app.getAppPath(), 'api', 'offline-download.php');
        const offlineDirectory = path.join(app.getPath('documents'), 'Universidade Livre');
        const legacyOfflineDirectory = path.join(app.getPath('userData'), 'offline-videos');
        const progressDirectory = path.join(app.getPath('userData'), 'progress');
        const notesDirectory = path.join(app.getPath('documents'), 'Universidade Livre', 'Notas');
        const notesEndpoint = app.isPackaged
            ? path.join(process.resourcesPath, 'api', 'notes.php')
            : path.join(app.getAppPath(), 'api', 'notes.php');
        await fs.mkdir(offlineDirectory, { recursive: true });
        await fs.mkdir(notesDirectory, { recursive: true });
        const result = await startStaticServer(
            app.getAppPath(),
            offlineDirectory,
            phpExecutable,
            phpEndpoint,
            typingProgressEndpoint,
            legacyOfflineDirectory,
            checkUpdateEndpoint,
            0,
            courseProgressEndpoint,
            progressDirectory,
            notesEndpoint,
            notesDirectory
        );
        staticServer = result.server;
        applicationOrigin = result.url;
        organizeBrowserDownloads(offlineDirectory);
        ipcMain.handle('desktop:open-external-url', async (event, value) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) {
                throw new Error('Solicitação de origem inválida.');
            }

            let url;
            try {
                url = new URL(value);
            } catch {
                throw new Error('URL externa inválida.');
            }
            if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
                throw new Error('URL externa inválida.');
            }

            await shell.openExternal(url.href);
            return true;
        });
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
        offlineDownloads = createPhpOfflineDownloads(
            offlineDirectory,
            applicationOrigin,
            {
                ytDlpPath: path.join(toolDirectory, `yt-dlp${executableExtension}`),
                denoPath: path.join(toolDirectory, `deno${executableExtension}`)
            },
            legacyOfflineDirectory,
            phpExecutable,
            offlineDownloadEndpoint
        );
        ipcMain.handle('offline:resolve-video', async (event, url, location) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) throw new Error('Solicitação de origem inválida.');
            return offlineDownloads.resolveVideo(url, location);
        });
        ipcMain.handle('offline:resolve-subtitle', async (event, url, language, location) => {
            if (!isApplicationUrl(event.senderFrame?.url || '')) throw new Error('Solicitação de origem inválida.');
            if (!['pt', 'en', 'es'].includes(language)) throw new Error('Idioma de legenda inválido.');
            return offlineDownloads.resolveOfflineSubtitle(url, language, location);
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
        console.error('Unable to start Universidade Livre Launcher:', error);
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && applicationOrigin) {
        createWindow(`${applicationOrigin}/`).catch(error => {
            console.error('Unable to restore Universidade Livre Launcher window:', error);
        });
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    staticServer?.close(error => {
        if (error) console.error('Unable to stop the desktop content server:', error);
    });
});

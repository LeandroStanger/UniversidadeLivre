(() => {
    const controlBindings = new WeakMap();
    const downloadIcon = 'fluent:desktop-arrow-down-48-regular';
    const deleteIcon = 'fluent:paint-brush-arrow-down-24-regular';
    const style = document.createElement('style');
    style.textContent = `
        .offline-media-button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 0.55rem;
            width: auto;
            min-width: 44px;
            min-height: 44px;
            padding: 0.65rem 1rem;
            border: 1px solid #bfdbfe;
            border-radius: 999px;
            background: linear-gradient(135deg, #eff6ff, #dbeafe);
            box-shadow: 0 5px 16px rgb(37 99 235 / 16%);
            color: #1e3a8a;
            cursor: pointer;
            font: inherit;
            font-size: 0.85rem;
            font-weight: 600;
            line-height: 1.2;
            white-space: nowrap;
            transition: background 160ms ease, box-shadow 160ms ease, transform 160ms ease;
        }
        .offline-media-button:hover:not(:disabled) {
            background: linear-gradient(135deg, #dbeafe, #bfdbfe);
            box-shadow: 0 8px 22px rgb(37 99 235 / 24%);
            transform: translateY(-1px);
        }
        .offline-media-button:focus-visible {
            outline: 2px solid #8dcaff;
            outline-offset: 3px;
        }
        .offline-media-button[hidden] {
            display: none !important;
        }
        .offline-media-button:disabled {
            cursor: default;
            opacity: 0.88;
            box-shadow: none;
        }
        .offline-media-button i {
            font-size: 0.95rem;
            color: #2563eb;
        }
        .offline-media-button iconify-icon {
            width: 1.25rem;
            height: 1.25rem;
            flex: 0 0 auto;
            color: #2563eb;
        }
        .offline-media-delete-button {
            background: linear-gradient(135deg, #b42318, #8f1d14);
            box-shadow: 0 6px 18px rgb(180 35 24 / 25%);
            color: #fff;
        }
        .offline-media-delete-button i {
            color: inherit;
        }
        .offline-media-delete-button iconify-icon {
            color: #fecaca;
        }
        .offline-media-delete-button:hover:not(:disabled) {
            background: linear-gradient(135deg, #d92d20, #b42318);
        }
        .community-offline-media-button {
            margin-top: 0.5rem;
        }
    `;
    document.head.appendChild(style);

    function isSupported(url) {
        if (typeof url !== 'string') return false;
        try {
            const parsed = new URL(url);
            if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return false;
            return Boolean(parsed.hostname);
        } catch {
            return false;
        }
    }

    function getLanguage() {
        const language = String(window.getCurrentLanguage?.() || 'pt').toLowerCase();
        if (language.startsWith('en')) return 'en';
        if (language.startsWith('es')) return 'es';
        return 'pt';
    }

    function getStagePayload(url, title, locationType) {
        const video = { title: String(title || 'Mídia').slice(0, 300), url };
        if (locationType) video.location = { type: locationType };
        const selectedCaptionLanguage = locationType === 'auditorio'
            ? document.getElementById('captionLanguageSelect')?.value
            : null;
        const language = ['pt', 'en', 'es'].includes(selectedCaptionLanguage)
            ? selectedCaptionLanguage
            : getLanguage();
        return { videos: [video], language };
    }

    function getMessage(key, percent) {
        const messages = {
            pt: {
                checking: 'Verificando download...',
                download: 'Baixar para offline',
                continueDownload: 'Continuar download',
                downloading: 'Baixando para offline...',
                progress: `Baixando para offline: ${percent}%`,
                available: 'Baixado · continuar aula',
                opening: 'Abrindo aula baixada...',
                delete: 'Apagar vídeo offline',
                confirmDelete: 'Deseja apagar este vídeo baixado para reprodução offline?',
                deleteError: 'Não foi possível apagar o vídeo offline.',
                checkError: 'Verificar download offline',
                downloadError: 'Falha no download offline',
                error: 'Não foi possível baixar esta mídia para reprodução offline.',
            },
            en: {
                checking: 'Checking offline download...',
                download: 'Download for offline',
                continueDownload: 'Continue download',
                downloading: 'Downloading for offline...',
                progress: `Downloading for offline: ${percent}%`,
                available: 'Downloaded · continue lesson',
                opening: 'Opening downloaded lesson...',
                delete: 'Delete offline video',
                confirmDelete: 'Delete this video downloaded for offline playback?',
                deleteError: 'The offline video could not be deleted.',
                checkError: 'Check offline download',
                downloadError: 'Offline download failed',
                error: 'This media could not be downloaded for offline playback.',
            },
            es: {
                checking: 'Verificando descarga...',
                download: 'Descargar para usar sin conexión',
                continueDownload: 'Continuar descarga',
                downloading: 'Descargando sin conexión...',
                progress: `Descargando sin conexión: ${percent}%`,
                available: 'Descargado · continuar clase',
                opening: 'Abriendo clase descargada...',
                delete: 'Eliminar vídeo sin conexión',
                confirmDelete: '¿Quieres eliminar este vídeo descargado para verlo sin conexión?',
                deleteError: 'No se pudo eliminar el vídeo descargado.',
                checkError: 'Verificar descarga',
                downloadError: 'Error en la descarga',
                error: 'No se pudo descargar este contenido para reproducirlo sin conexión.',
            }
        };
        return messages[getLanguage()][key];
    }

    function getApi() {
        return window.universidadeLivreDesktop || window.universidadeLivreMobile || null;
    }

    async function resolve(url, locationType = null) {
        const api = getApi();
        if (!api || !isSupported(url)) return null;
        return api.resolveOfflineVideo(url, locationType);
    }

    function clearOfflineSubtitleTracks(mediaElement) {
        mediaElement?.querySelectorAll('track[data-offline-subtitle="true"]').forEach(track => track.remove());
    }

    async function attachOfflineSubtitleTrack(mediaElement, url, language, location = null, isCurrent = () => true) {
        const api = getApi();
        if (!mediaElement || !api?.resolveOfflineSubtitle || !isSupported(url)) return false;

        const subtitleUrl = await api.resolveOfflineSubtitle(url, language, location);
        if (!subtitleUrl || !isCurrent()) return false;

        clearOfflineSubtitleTracks(mediaElement);
        const labels = { pt: 'Português', en: 'English', es: 'Español' };
        const track = document.createElement('track');
        track.kind = 'subtitles';
        track.src = subtitleUrl;
        track.srclang = language;
        track.label = labels[language] || language;
        track.dataset.offlineSubtitle = 'true';
        mediaElement.appendChild(track);
        return true;
    }

    function bindButton(button, url, title, onDownloaded, locationType = null) {
        const previousDispose = controlBindings.get(button);
        previousDispose?.();
        const api = getApi();
        if (!api || !isSupported(url)) {
            button.hidden = true;
            return;
        }

        button.hidden = false;
        button.type = 'button';
        button.classList.add('offline-media-button');
        let downloaded = false;
        let partialDownload = false;
        let busy = false;
        let statusReady = false;
        let disposed = false;
        let downloadId = null;
        let unsubscribe = () => {};

        const setLabel = (label, icon = downloadIcon) => {
            if (disposed) return;
            button.disabled = busy || !statusReady;
            button.setAttribute('aria-label', label);
            button.title = label;
            const iconElement = icon === downloadIcon
                ? `<iconify-icon icon="${downloadIcon}" aria-hidden="true"></iconify-icon>`
                : `<i class="fas ${icon}" aria-hidden="true"></i>`;
            button.innerHTML = `${iconElement}<span>${label}</span>`;
        };
        const getReadyLabel = () => downloaded
            ? 'available'
            : partialDownload
                ? 'continueDownload'
                : 'download';
        const getReadyIcon = () => downloaded ? 'fa-circle-check' : downloadIcon;

        const refreshStatus = async () => {
            statusReady = false;
            setLabel(getMessage('checking'), 'fa-spinner fa-spin');
            try {
                const status = await api.getStageDownloadStatus(getStagePayload(url, title, locationType));
                if (disposed) return;
                downloaded = status.downloadedIndexes.includes(0);
                partialDownload = !downloaded
                    && window.universidadeLivreMobile
                    && Array.isArray(status.partialIndexes)
                    && status.partialIndexes.includes(0);
                statusReady = true;
                setLabel(getMessage(getReadyLabel()), getReadyIcon());
            } catch (error) {
                if (disposed) return;
                console.error('[Offline] Não foi possível verificar o download da mídia:', error);
                setLabel(getMessage('checkError'), 'fa-triangle-exclamation');
            }
        };

        const handleClick = async () => {
            if (busy) return;
            if (!statusReady) {
                await refreshStatus();
                if (disposed || !statusReady) return;
            }
            if (downloaded) {
                busy = true;
                setLabel(getMessage('opening'), 'fa-spinner fa-spin');
                try {
                    const offlineUrl = await resolve(url, locationType);
                    if (!offlineUrl) {
                        downloaded = false;
                        throw new Error('O arquivo baixado não foi encontrado. Tente baixar a mídia novamente.');
                    }
                    if (!disposed) onDownloaded?.(offlineUrl);
                } catch (error) {
                    if (disposed) return;
                    console.error('[Offline] Não foi possível abrir a mídia baixada:', error);
                    const details = String(error?.message || '').trim().slice(0, 800);
                    window.alert(details ? `${getMessage('error')}\n\n${details}` : getMessage('error'));
                } finally {
                    busy = false;
                    if (!disposed) {
                        setLabel(
                            getMessage(getReadyLabel()),
                            getReadyIcon()
                        );
                    }
                }
                return;
            }

            busy = true;
            downloadId = window.crypto.randomUUID();
            setLabel(getMessage('downloading'), 'fa-spinner fa-spin');
            unsubscribe = api.onDownloadProgress(progress => {
                if (progress.downloadId !== downloadId || progress.videoPercent == null) return;
                setLabel(getMessage('progress', Math.round(progress.videoPercent)), 'fa-spinner fa-spin');
            });
            try {
                const result = await api.downloadStage({
                    ...getStagePayload(url, title, locationType),
                    downloadId
                });
                if (disposed) return;
                if (Array.isArray(result.failed) && result.failed.length) {
                    throw new Error(result.failed[0].error || getMessage('downloadError'));
                }
                const offlineUrl = await resolve(url, locationType);
                if (!offlineUrl) throw new Error('O download terminou sem gerar um arquivo offline reproduzível.');
                downloaded = true;
                partialDownload = false;
                setLabel(getMessage('available'), 'fa-circle-check');
                onDownloaded?.(offlineUrl);
            } catch (error) {
                if (disposed) return;
                console.error('[Offline] Não foi possível baixar a mídia:', error);
                setLabel(getMessage('downloadError'), 'fa-triangle-exclamation');
                const details = String(error?.message || '').trim().slice(0, 800);
                window.alert(details ? `${getMessage('error')}\n\n${details}` : getMessage('error'));
            } finally {
                busy = false;
                unsubscribe();
                unsubscribe = () => {};
                downloadId = null;
                if (!disposed) {
                    if (window.universidadeLivreMobile) await refreshStatus();
                    else setLabel(getMessage(getReadyLabel()), getReadyIcon());
                }
            }
        };

        button.addEventListener('click', handleClick);
        controlBindings.set(button, () => {
            disposed = true;
            button.removeEventListener('click', handleClick);
            unsubscribe();
        });
        setLabel(getMessage('checking'), 'fa-spinner fa-spin');
        refreshStatus();
    }

    function bindDeleteButton(button, url, title, onDeleting, locationType = null) {
        const previousDispose = controlBindings.get(button);
        previousDispose?.();
        const api = getApi();
        if (!api || !isSupported(url)) {
            button.hidden = true;
            return;
        }

        button.hidden = true;
        button.type = 'button';
        button.classList.add('offline-media-button', 'offline-media-delete-button');
        let downloaded = false;
        let busy = false;
        let disposed = false;

        const setVisible = visible => {
            if (disposed) return;
            button.hidden = !visible;
            button.disabled = busy;
            const label = getMessage('delete');
            button.setAttribute('aria-label', label);
            button.title = label;
            button.innerHTML = `<iconify-icon icon="${deleteIcon}" aria-hidden="true"></iconify-icon><span>${label}</span>`;
        };

        const refreshStatus = async () => {
            try {
                const status = await api.getStageDownloadStatus(getStagePayload(url, title, locationType));
                if (disposed) return;
                downloaded = status.downloadedIndexes.includes(0);
                setVisible(downloaded);
            } catch (error) {
                if (disposed) return;
                console.error('[Offline] Não foi possível verificar o vídeo para remoção:', error);
                setVisible(false);
            }
        };

        const handleClick = async () => {
            if (busy || !downloaded || !window.confirm(getMessage('confirmDelete'))) return;
            busy = true;
            setVisible(true);
            try {
                onDeleting?.();
                await api.removeStageDownloads(getStagePayload(url, title, locationType));
                if (disposed) return;
                downloaded = false;
                setVisible(false);
            } catch (error) {
                if (disposed) return;
                console.error('[Offline] Não foi possível apagar o vídeo offline:', error);
                window.alert(getMessage('deleteError'));
                setVisible(downloaded);
            } finally {
                busy = false;
                if (!disposed) button.disabled = false;
            }
        };

        button.addEventListener('click', handleClick);
        controlBindings.set(button, () => {
            disposed = true;
            button.removeEventListener('click', handleClick);
        });
        refreshStatus();
    }

    window.UniversidadeLivreOfflineMedia = {
        attachOfflineSubtitleTrack,
        bindButton,
        bindDeleteButton,
        clearOfflineSubtitleTracks,
        isSupported,
        resolve
    };
})();

(() => {
    'use strict';

    function initialize() {
        const api = window.universidadeLivreMobile;
        const button = document.getElementById('offlineLibraryButton');
        const modal = document.getElementById('offlineLibraryModal');
        const closeButton = document.getElementById('closeOfflineLibrary');
        const searchInput = document.getElementById('offlineLibrarySearch');
        const count = document.getElementById('offlineLibraryCount');
        const status = document.getElementById('offlineLibraryStatus');
        const itemsContainer = document.getElementById('offlineLibraryItems');
        const playerPanel = document.getElementById('offlineLibraryPlayerPanel');
        const playerTitle = document.getElementById('offlineLibraryPlayingTitle');
        const player = document.getElementById('offlineLibraryPlayer');
        const playerStatus = document.getElementById('offlineLibraryPlayerStatus');

        if (
            !api?.getOfflineMediaLibrary
            || !api?.resolveOfflineMediaFile
            || !api?.releaseOfflineMediaFile
            || !button
            || !modal
            || !closeButton
            || !searchInput
            || !count
            || !status
            || !itemsContainer
            || !playerPanel
            || !playerTitle
            || !player
            || !playerStatus
        ) return;

        let mediaItems = [];
        let libraryLoaded = false;
        let loadingPromise = null;
        let activeCacheKey = null;
        let playbackRequest = 0;
        let lastFocusedElement = null;
        let refreshTimer = null;

        button.hidden = false;

        function translate(key, fallback, replacements = {}) {
            const translated = typeof window.t === 'function' ? window.t(key, replacements) : '';
            return translated && translated !== key ? translated : fallback;
        }

        function getLanguage() {
            const language = String(window.getCurrentLanguage?.() || 'pt').toLowerCase();
            if (language.startsWith('en')) return 'en';
            if (language.startsWith('es')) return 'es';
            return 'pt';
        }

        function setStatus(message, isError = false) {
            status.textContent = message;
            status.classList.toggle('is-error', isError);
        }

        function normalizeSearchText(value) {
            return String(value || '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLocaleLowerCase();
        }

        function formatFileSize(bytes) {
            const size = Number(bytes);
            if (!Number.isFinite(size) || size <= 0) return '';
            const units = ['B', 'KB', 'MB', 'GB', 'TB'];
            const unitIndex = Math.min(Math.floor(Math.log(size) / Math.log(1024)), units.length - 1);
            const value = size / (1024 ** unitIndex);
            return `${value.toLocaleString(undefined, { maximumFractionDigits: unitIndex ? 1 : 0 })} ${units[unitIndex]}`;
        }

        function getVisibleItems() {
            const query = normalizeSearchText(searchInput.value.trim());
            const sortedItems = [...mediaItems].sort((first, second) =>
                Number(second.dateModified || 0) - Number(first.dateModified || 0)
            );
            if (!query) return sortedItems;
            return sortedItems.filter(item => normalizeSearchText([
                item.title,
                item.filename,
                item.relativePath
            ].join(' ')).includes(query));
        }

        function renderItems() {
            itemsContainer.replaceChildren();
            const visibleItems = getVisibleItems();
            if (!visibleItems.length) {
                if (libraryLoaded && mediaItems.length && searchInput.value.trim()) {
                    setStatus(translate(
                        'offline_library_no_results',
                        'Nenhum conteúdo corresponde à busca.'
                    ));
                } else if (libraryLoaded) {
                    setStatus(translate(
                        'offline_library_empty',
                        'Nenhum vídeo offline foi encontrado em Documentos/Universidade Livre.'
                    ));
                }
                return;
            }

            visibleItems.forEach(item => {
                const row = document.createElement('button');
                row.type = 'button';
                row.className = 'offline-library-item';
                row.setAttribute('role', 'listitem');
                row.setAttribute('aria-label', translate(
                    'offline_library_continue',
                    'Continuar vídeo: {{title}}',
                    { title: item.title }
                ));

                const icon = document.createElement('i');
                icon.className = 'fas fa-circle-play offline-library-item-icon';
                icon.setAttribute('aria-hidden', 'true');

                const copy = document.createElement('span');
                copy.className = 'offline-library-item-copy';
                const title = document.createElement('span');
                title.className = 'offline-library-item-title';
                title.textContent = item.title || item.filename;
                const path = document.createElement('span');
                path.className = 'offline-library-item-path';
                path.textContent = `${item.relativePath || ''}${item.filename || ''}`;
                copy.append(title, path);

                const size = document.createElement('span');
                size.className = 'offline-library-item-size';
                size.textContent = formatFileSize(item.size);

                row.append(icon, copy, size);
                row.addEventListener('click', () => openMedia(item));
                itemsContainer.appendChild(row);
            });

            setStatus(translate(
                'offline_library_count',
                '{{count}} vídeos offline encontrados.',
                { count: mediaItems.length }
            ));
        }

        function releaseCacheFile(cacheKey) {
            if (!cacheKey) return Promise.resolve();
            return api.releaseOfflineMediaFile(cacheKey).catch(error => {
                console.error('[Offline] Não foi possível liberar o arquivo temporário do player:', error);
            });
        }

        async function refreshLibrary() {
            if (loadingPromise) return loadingPromise;
            setStatus(translate(
                'offline_library_checking',
                'Verificando conteúdo salvo...'
            ));
            loadingPromise = (async () => {
                try {
                    const result = await api.getOfflineMediaLibrary();
                    if (!Array.isArray(result?.items)) {
                        throw new Error('A resposta da biblioteca offline está inválida.');
                    }
                    mediaItems = result.items.filter(item =>
                        item
                        && typeof item.filename === 'string'
                        && typeof item.relativePath === 'string'
                    );
                    libraryLoaded = true;
                    count.textContent = mediaItems.length > 999 ? '999+' : String(mediaItems.length);
                    count.setAttribute('aria-label', translate(
                        'offline_library_count',
                        '{{count}} vídeos offline encontrados.',
                        { count: mediaItems.length }
                    ));
                    renderItems();
                } catch (error) {
                    libraryLoaded = false;
                    mediaItems = [];
                    count.textContent = '!';
                    setStatus(
                        `${translate(
                            'offline_library_error',
                            'Não foi possível verificar os vídeos offline.'
                        )} ${String(error?.message || '').trim().slice(0, 240)}`,
                        true
                    );
                    console.error('[Offline] Falha ao consultar a biblioteca offline:', error);
                } finally {
                    loadingPromise = null;
                }
            })();
            return loadingPromise;
        }

        async function attachSubtitle(item, requestId) {
            if (!item.sourceUrl || !item.location || !api.resolveOfflineSubtitle) return;
            const language = getLanguage();
            try {
                const subtitleUrl = await api.resolveOfflineSubtitle(
                    item.sourceUrl,
                    language,
                    item.location
                );
                if (!subtitleUrl || requestId !== playbackRequest) return;
                const track = document.createElement('track');
                track.kind = 'subtitles';
                track.srclang = language;
                track.label = { pt: 'Português', en: 'English', es: 'Español' }[language];
                track.src = subtitleUrl;
                track.default = true;
                track.dataset.offlineSubtitle = 'true';
                player.appendChild(track);
            } catch (error) {
                console.warn('[Offline] A legenda local não pôde ser carregada:', error);
            }
        }

        async function openMedia(item) {
            const requestId = ++playbackRequest;
            playerPanel.hidden = false;
            playerTitle.textContent = item.title || item.filename;
            playerStatus.textContent = translate(
                'offline_library_opening',
                'Abrindo vídeo offline...'
            );
            player.querySelectorAll('track[data-offline-subtitle="true"]').forEach(track => track.remove());
            player.pause();

            try {
                const resolved = await api.resolveOfflineMediaFile(item);
                if (requestId !== playbackRequest) {
                    await releaseCacheFile(resolved?.cacheKey);
                    return;
                }
                if (!resolved?.fileUrl || !resolved.cacheKey) {
                    throw new Error('O player não recebeu um arquivo reproduzível.');
                }

                const previousCacheKey = activeCacheKey;
                activeCacheKey = resolved.cacheKey;
                player.removeAttribute('src');
                player.src = resolved.fileUrl;
                player.load();
                if (previousCacheKey && previousCacheKey !== activeCacheKey) {
                    await releaseCacheFile(previousCacheKey);
                }
                await attachSubtitle(item, requestId);
                try {
                    await player.play();
                    playerStatus.textContent = '';
                } catch (error) {
                    if (error?.name === 'NotAllowedError') {
                        playerStatus.textContent = translate(
                            'offline_library_press_play',
                            'Toque em reproduzir no vídeo para continuar.'
                        );
                    } else {
                        throw error;
                    }
                }
            } catch (error) {
                if (requestId !== playbackRequest) return;
                playerStatus.textContent = `${translate(
                    'offline_library_play_error',
                    'Não foi possível reproduzir este vídeo.'
                )} ${String(error?.message || '').trim().slice(0, 240)}`;
                console.error('[Offline] Falha ao abrir vídeo da biblioteca offline:', error);
            }
        }

        async function closeLibrary() {
            modal.hidden = true;
            modal.setAttribute('aria-hidden', 'true');
            playbackRequest++;
            player.pause();
            player.removeAttribute('src');
            player.load();
            player.querySelectorAll('track[data-offline-subtitle="true"]').forEach(track => track.remove());
            playerPanel.hidden = true;
            playerStatus.textContent = '';
            await releaseCacheFile(activeCacheKey);
            activeCacheKey = null;
            lastFocusedElement?.focus();
            lastFocusedElement = null;
        }

        button.addEventListener('click', () => {
            lastFocusedElement = button;
            modal.hidden = false;
            modal.setAttribute('aria-hidden', 'false');
            closeButton.focus();
            refreshLibrary();
        });
        closeButton.addEventListener('click', closeLibrary);
        modal.addEventListener('click', event => {
            if (event.target === modal) closeLibrary();
        });
        searchInput.addEventListener('input', renderItems);
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && !modal.hidden) closeLibrary();
        });
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') refreshLibrary();
        });
        window.addEventListener('focus', refreshLibrary);
        if (typeof api.onDownloadProgress === 'function') {
            api.onDownloadProgress(progress => {
                if (['video-complete', 'complete', 'stage-complete'].includes(progress?.status)) {
                    clearTimeout(refreshTimer);
                    refreshTimer = window.setTimeout(refreshLibrary, 250);
                }
            });
        }

        window.addEventListener('languageChanged', () => {
            if (libraryLoaded) renderItems();
        });

        refreshLibrary();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize, { once: true });
    } else {
        initialize();
    }
})();

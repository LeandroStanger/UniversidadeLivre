(function () {
    'use strict';

    const tracks = [
        ['AawLM81gIHo', 'Música 1'], ['0UN_HbOTTcI', 'Música 2'], ['eLa685J5uA8', 'Música 3'],
        ['PaYW7pIw0Fk', 'Música 4'], ['2bSbaeEnMDw', 'Música 5'], ['VjMCJLK_dts', 'Música 6'],
        ['_xaj8QSJZ0E', 'Música 7'], ['3dkO1eatEmY', 'Música 8'], ['pNPqQPrcSIo', 'Música 9'],
        ['4DX2QkKeByw', 'Música 10'], ['o_6xA1apzEU', 'Música 11'], ['K2VzuA6UZ7A', 'Música 12']
    ];
    const stateKey = 'universidade-livre-audio-player';
    let player;
    let currentIndex = 0;
    let isReady = false;
    let wantsToPlay = false;
    let apiLoading = false;
    let progressTimer;
    let savedState = {};
    let suspendedForMedia = false;
    let externalMediaActive = false;
    let lastVolume = 70;
    let mutedForAutoplay = false;

    const $ = id => document.getElementById(id);
    const formatTime = seconds => {
        const value = Math.max(0, Math.floor(Number(seconds) || 0));
        return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
    };

    function saveState() {
        if (!player || !isReady) return;
        savedState = { index: currentIndex, time: player.getCurrentTime() || 0, volume: player.getVolume() };
        localStorage.setItem(stateKey, JSON.stringify(savedState));
    }

    function updateProgress() {
        if (!player || !isReady) return;
        const current = player.getCurrentTime() || 0;
        const duration = player.getDuration() || 0;
        $('audioPlayerSeek').value = duration ? (current / duration) * 100 : 0;
        $('audioPlayerCurrentTime').textContent = formatTime(current);
        $('audioPlayerDuration').textContent = formatTime(duration);
    }

    function updateVolumeDisplay(volume) {
        const value = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)));
        $('audioPlayerVolume').value = value;
        $('audioPlayerVolumeValue').textContent = `${value}%`;
        if (value > 0) lastVolume = value;
        const muted = value === 0;
        $('audioPlayerMute').setAttribute('aria-label', muted ? 'Ativar som' : 'Silenciar');
        $('audioPlayerMute').setAttribute('aria-pressed', String(muted));
    }

    function pauseAudio() {
        wantsToPlay = false;
        if (isReady && player.getPlayerState() === YT.PlayerState.PLAYING) player.pauseVideo();
    }

    function beginExternalMedia() {
        const wasPlaying = isReady && player.getPlayerState() === YT.PlayerState.PLAYING;
        suspendedForMedia = suspendedForMedia || wasPlaying || (!isReady && wantsToPlay);
        externalMediaActive = true;
        pauseAudio();
    }

    function finishExternalMedia() {
        externalMediaActive = false;
        if (!suspendedForMedia) return;
        suspendedForMedia = false;
        wantsToPlay = true;
        if (isReady) player.playVideo();
    }

    function loadTrack(index, autoplay) {
        currentIndex = (index + tracks.length) % tracks.length;
        const [videoId, title] = tracks[currentIndex];
        $('audioPlayerTitle').textContent = title;
        if (!isReady) {
            if (autoplay) {
                wantsToPlay = true;
                loadYouTubeApi();
            }
            return;
        }
        player.loadVideoById({ videoId, startSeconds: currentIndex === savedState.index ? Number(savedState.time) || 0 : 0 });
        if (autoplay) player.playVideo();
        else player.pauseVideo();
        saveState();
    }

    function randomTrackIndex() {
        if (tracks.length < 2) return currentIndex;
        let nextIndex = (currentIndex + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length;
        return nextIndex === currentIndex ? (currentIndex + 1) % tracks.length : nextIndex;
    }

    function createPlayer() {
        const isDesktop = Boolean(window.universidadeLivreDesktop?.phpDescriptionService);
        const playerVars = {
            autoplay: 1,
            mute: isDesktop ? 0 : 1,
            controls: 0,
            disablekb: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1
        };
        if (['http:', 'https:'].includes(window.location.protocol)) playerVars.origin = window.location.origin;
        player = new YT.Player('youtubeAudioPlayer', {
            height: '200', width: '200', videoId: tracks[currentIndex][0],
            playerVars,
            events: {
                onReady: event => {
                    isReady = true;
                    if (!progressTimer) {
                        progressTimer = window.setInterval(() => { updateProgress(); saveState(); }, 1000);
                    }
                    const volume = Number($('audioPlayerVolume').value);
                    event.target.setVolume(volume);
                    updateVolumeDisplay(volume);
                    mutedForAutoplay = !window.universidadeLivreDesktop?.phpDescriptionService;
                    if (mutedForAutoplay) event.target.mute();
                    if (wantsToPlay && !externalMediaActive) loadTrack(currentIndex, true);
                    updateProgress();
                },
                onStateChange: event => {
                    const playing = event.data === YT.PlayerState.PLAYING;
                    $('audioPlayerPlay').querySelector('iconify-icon').setAttribute('icon', `fluent:${playing ? 'pause' : 'play'}-48-filled`);
                    $('audioPlayerPlay').setAttribute('aria-label', playing ? 'Pausar' : 'Reproduzir');
                    if (event.data === YT.PlayerState.ENDED) loadTrack(randomTrackIndex(), true);
                },
                onError: () => {
                    wantsToPlay = false;
                    $('audioPlayerTitle').textContent = `${tracks[currentIndex][1]} — áudio indisponível`;
                    $('audioPlayerPlay').querySelector('iconify-icon')?.setAttribute('icon', 'fluent:play-48-filled');
                    $('audioPlayerPlay').setAttribute('aria-label', 'Reproduzir');
                }
            }
        });
    }

    function loadYouTubeApi() {
        if (window.YT?.Player) return createPlayer();
        if (apiLoading) return;
        apiLoading = true;
        const previousReadyCallback = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            if (typeof previousReadyCallback === 'function') previousReadyCallback();
            createPlayer();
        };
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
    }

    function ensurePlayerMarkup() {
        if ($('floatingAudioPlayer')) {
            if (!$('studyCalendarToggle')) {
                $('audioPlayerToggle')?.insertAdjacentHTML('beforebegin', `
                    <button id="studyCalendarToggle" class="study-calendar-floating-toggle" type="button" aria-label="Calendário de estudos" aria-controls="studyCalendar" aria-expanded="false">
                        <i class="fas fa-calendar-days" aria-hidden="true"></i>
                        <span class="study-calendar-floating-toggle-label">Calendário<br>de estudos</span>
                    </button>
                `);
            }
            return;
        }
        document.body.insertAdjacentHTML('beforeend', `
            <div id="floatingAudioPlayer" class="floating-audio-player">
                <div id="audioPlayerPanel" class="audio-player-panel" hidden>
                    <div class="audio-player-heading">
                        <div>
                            <span class="audio-player-kicker"><i class="fas fa-headphones" aria-hidden="true"></i> Música para estudar</span>
                            <strong id="audioPlayerTitle">Carregando áudio...</strong>
                        </div>
                        <button id="closeAudioPlayer" class="audio-player-close" type="button" aria-label="Fechar player">&times;</button>
                    </div>
                    <div class="audio-player-progress">
                        <input id="audioPlayerSeek" type="range" min="0" max="100" value="0" step="0.1" aria-label="Progresso da música">
                        <div class="audio-player-time"><span id="audioPlayerCurrentTime">00:00</span><span id="audioPlayerDuration">00:00</span></div>
                    </div>
                    <div class="audio-player-controls">
                        <button id="audioPlayerPrevious" type="button" aria-label="Áudio anterior"><i class="fas fa-backward-step"></i></button>
                        <button id="audioPlayerPlay" class="audio-player-play" type="button" aria-label="Reproduzir"><iconify-icon icon="fluent:play-48-filled" aria-hidden="true"></iconify-icon></button>
                        <button id="audioPlayerNext" type="button" aria-label="Próximo áudio"><i class="fas fa-forward-step"></i></button>
                        <div class="audio-player-volume">
                            <button id="audioPlayerMute" class="audio-player-mute" type="button" aria-label="Silenciar" aria-pressed="false"><iconify-icon icon="fluent:speaker-2-48-filled" aria-hidden="true"></iconify-icon></button>
                            <input id="audioPlayerVolume" type="range" min="0" max="100" value="70" aria-label="Volume">
                            <span id="audioPlayerVolumeValue">70%</span>
                        </div>
                    </div>
                </div>
                <button id="studyCalendarToggle" class="study-calendar-floating-toggle" type="button" aria-label="Calendário de estudos" aria-controls="studyCalendar" aria-expanded="false">
                    <i class="fas fa-calendar-days" aria-hidden="true"></i>
                    <span class="study-calendar-floating-toggle-label">Calendário<br>de estudos</span>
                </button>
                <button id="audioPlayerToggle" class="audio-player-toggle" type="button" aria-expanded="false" aria-controls="audioPlayerPanel" aria-label="Abrir player de música">
                    <i class="fas fa-music" aria-hidden="true"></i>
                    <span class="audio-player-toggle-label">Música</span>
                </button>
                <div class="youtube-audio-source" aria-hidden="true"><div id="youtubeAudioPlayer"></div></div>
            </div>
        `);
    }

    window.pauseFloatingAudio = pauseAudio;

    function initializeAudioPlayer() {
        ensurePlayerMarkup();
        try {
            savedState = JSON.parse(localStorage.getItem(stateKey) || '{}');
        } catch (error) {
            console.warn('[Audio Player] Estado salvo inválido; iniciando uma nova sessão.', error);
            savedState = {};
            localStorage.removeItem(stateKey);
        }
        updateVolumeDisplay(savedState.volume ?? 70);
        currentIndex = Number.isInteger(savedState.index) ? savedState.index % tracks.length : Math.floor(Math.random() * tracks.length);
        wantsToPlay = false;
        $('audioPlayerTitle').textContent = tracks[currentIndex][1];
        $('audioPlayerToggle').addEventListener('click', () => {
            const panel = $('audioPlayerPanel');
            const isHidden = panel.hidden;
            panel.hidden = !isHidden;
            $('audioPlayerToggle').setAttribute('aria-expanded', String(isHidden));
        });
        $('studyCalendarToggle')?.addEventListener('click', () => {
            const calendar = $('studyCalendar');
            if (!calendar) return;
            if (calendar.hidden) {
                const openedForCourse = window.showCurrentCourseStudyCalendar?.();
                if (!openedForCourse) window.showStudentCalendar?.();
            } else {
                window.hideStudyCalendar?.();
            }
            $('studyCalendarToggle').setAttribute('aria-expanded', String(!calendar.hidden));
        });
        $('closeAudioPlayer').addEventListener('click', () => {
            $('audioPlayerPanel').hidden = true;
            $('audioPlayerToggle').setAttribute('aria-expanded', 'false');
        });
        $('audioPlayerPlay').addEventListener('click', () => {
            externalMediaActive = false;
            suspendedForMedia = false;
            if (!isReady) {
                wantsToPlay = true;
                loadYouTubeApi();
                return;
            }
            if (player.getPlayerState() === YT.PlayerState.PLAYING) player.pauseVideo();
            else {
                wantsToPlay = true;
                player.playVideo();
            }
        });
        $('audioPlayerMute').addEventListener('click', () => {
            const volume = Number($('audioPlayerVolume').value);
            const nextVolume = volume > 0 ? 0 : lastVolume;
            updateVolumeDisplay(nextVolume);
            if (isReady) player.setVolume(nextVolume);
            saveState();
        });
        $('audioPlayerPrevious').addEventListener('click', () => loadTrack(randomTrackIndex(), true));
        $('audioPlayerNext').addEventListener('click', () => loadTrack(randomTrackIndex(), true));
        $('audioPlayerVolume').addEventListener('input', event => {
            const volume = Number(event.target.value);
            updateVolumeDisplay(volume);
            if (isReady) player.setVolume(volume);
            saveState();
        });
        $('audioPlayerSeek').addEventListener('input', event => { if (isReady) player.seekTo((Number(event.target.value) / 100) * player.getDuration(), true); });
        window.addEventListener('beforeunload', saveState);

        wantsToPlay = true;
        loadYouTubeApi();

        const enableAutoplaySound = () => {
            if (!isReady || !mutedForAutoplay || externalMediaActive || !wantsToPlay) return;
            mutedForAutoplay = false;
            player.unMute();
            player.setVolume(Number($('audioPlayerVolume').value) || 70);
            player.playVideo();
            document.removeEventListener('pointerdown', enableAutoplaySound);
            document.removeEventListener('keydown', enableAutoplaySound);
        };
        document.addEventListener('pointerdown', enableAutoplaySound);
        document.addEventListener('keydown', enableAutoplaySound);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeAudioPlayer, { once: true });
    } else {
        initializeAudioPlayer();
    }

    window.beginFloatingMedia = beginExternalMedia;
    window.finishFloatingMedia = finishExternalMedia;
})();

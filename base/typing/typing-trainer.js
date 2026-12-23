(function () {
    'use strict';

    const STORAGE_KEY = 'ulivre_typing_progress_v1';
    const CLIENT_ID_KEY = 'ulivre_typing_client_id';
    const SERVER_ENDPOINT = '/api/typing-progress.php';
    const DEFAULT_LAYOUT_URLS = {
        'pt-br': 'base/typing/typing-layout.json',
        pt: 'base/typing/typing-layout-pt.json',
        us: 'base/typing/typing-layout-us.json',
        es: 'base/typing/typing-layout-es.json'
    };
    const DEFAULT_COURSE_URLS = {
        'pt-br': 'base/typing/typing-lessons.json',
        pt: 'base/typing/typing-lessons-pt.json',
        us: 'base/typing/typing-lessons-us.json',
        es: 'base/typing/typing-lessons-es.json'
    };
    const COURSE_LANGUAGE_LABELS = {
        'pt-br': 'typing_pt_br',
        pt: 'typing_pt',
        us: 'typing_us',
        es: 'typing_es'
    };

    function translate(key, fallback) {
        const translator = window.t || window.getTranslation;
        if (typeof translator !== 'function') return fallback;
        const value = translator(key);
        return value && value !== key ? value : fallback;
    }

    function createClientId() {
        const bytes = new Uint8Array(16);
        if (window.crypto?.getRandomValues) {
            window.crypto.getRandomValues(bytes);
        } else {
            for (let index = 0; index < bytes.length; index += 1) {
                bytes[index] = Math.floor(Math.random() * 256);
            }
        }
        return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    }

    function getClientId(language) {
        const storageKey = language === 'pt-br' ? CLIENT_ID_KEY : `${CLIENT_ID_KEY}_${language}`;
        let clientId = localStorage.getItem(storageKey);
        if (!/^[a-f0-9]{32}$/.test(clientId || '')) {
            clientId = createClientId();
            localStorage.setItem(storageKey, clientId);
        }
        return clientId;
    }

    function defaultState(language) {
        return {
            version: 1,
            clientId: getClientId(language),
            updatedAt: 0,
            currentLesson: 0,
            currentStep: 0,
            completedLessons: [],
            completedSteps: {},
            stats: {
                attempts: 0,
                mistakes: 0,
                characters: 0,
                seconds: 0
            }
        };
    }

    function normalizeState(raw, language) {
        const state = defaultState(language);
        if (!raw || typeof raw !== 'object' || raw.version !== 1) return state;
        state.updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
        state.currentLesson = Number.isInteger(raw.currentLesson) && raw.currentLesson >= 0 ? raw.currentLesson : 0;
        state.currentStep = Number.isInteger(raw.currentStep) && raw.currentStep >= 0 ? raw.currentStep : 0;
        state.completedLessons = Array.isArray(raw.completedLessons)
            ? raw.completedLessons.filter(Number.isInteger)
            : [];
        state.completedSteps = raw.completedSteps && typeof raw.completedSteps === 'object'
            ? raw.completedSteps
            : {};
        state.stats = {
            attempts: Number.isFinite(raw.stats?.attempts) ? raw.stats.attempts : 0,
            mistakes: Number.isFinite(raw.stats?.mistakes) ? raw.stats.mistakes : 0,
            characters: Number.isFinite(raw.stats?.characters) ? raw.stats.characters : 0,
            seconds: Number.isFinite(raw.stats?.seconds) ? raw.stats.seconds : 0
        };
        return state;
    }

    function loadLocalState(language) {
        const storageKey = language === 'pt-br' ? STORAGE_KEY : `${STORAGE_KEY}_${language}`;
        try {
            return normalizeState(JSON.parse(localStorage.getItem(storageKey) || 'null'), language);
        } catch (error) {
            console.warn('[Typing] Progresso local inválido; iniciando do zero.', error);
            return defaultState(language);
        }
    }

    function saveLocalState(state, language) {
        state.updatedAt = Date.now();
        const storageKey = language === 'pt-br' ? STORAGE_KEY : `${STORAGE_KEY}_${language}`;
        localStorage.setItem(storageKey, JSON.stringify(state));
    }

    async function fetchJson(url) {
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status} ao carregar ${url}`);
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) throw new Error(`Resposta inválida de ${url}`);
        return response.json();
    }

    function getServerState(clientId) {
        return fetch(`${SERVER_ENDPOINT}?client_id=${encodeURIComponent(clientId)}`, {
            headers: { Accept: 'application/json' },
            cache: 'no-store'
        }).then(async response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) throw new Error('Resposta PHP inválida');
            return response.json();
        });
    }

    function postServerState(state) {
        return fetch(SERVER_ENDPOINT, {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ client_id: state.clientId, state })
        }).then(async response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.includes('application/json')) throw new Error('Resposta PHP inválida');
            return response.json();
        });
    }

    function resolveCharacter(layout, character) {
        if (character === ' ') {
            return { row: -1, col: -1, level: 'space', finger: layout.space.finger };
        }
        for (let row = 0; row < layout.keys.length; row += 1) {
            const col = layout.keys[row].findIndex(key => key.base === character);
            if (col >= 0) return { row, col, level: 'base', finger: layout.keys[row][col].finger };
        }
        for (let row = 0; row < layout.keys.length; row += 1) {
            const col = layout.keys[row].findIndex(key => key.shift === character);
            if (col >= 0) return { row, col, level: 'shift', finger: layout.keys[row][col].finger };
        }
        for (let row = 0; row < layout.keys.length; row += 1) {
            const col = layout.keys[row].findIndex(key => key.altgr === character);
            if (col >= 0) return { row, col, level: 'altgr', finger: layout.keys[row][col].finger };
        }
        return null;
    }

    function createKeyboard(layout, currentCharacter) {
        const keyboard = document.createElement('div');
        keyboard.className = 'typing-keyboard';
        keyboard.setAttribute('aria-label', translate('typing_keyboard', 'Teclado visual'));
        const active = resolveCharacter(layout, currentCharacter);

        layout.keys.forEach((row, rowIndex) => {
            const rowElement = document.createElement('div');
            rowElement.className = 'typing-keyboard-row';
            row.forEach((key, colIndex) => {
                const keyElement = document.createElement('span');
                keyElement.className = `typing-key typing-finger-${key.finger}`;
                keyElement.textContent = key.base;
                keyElement.dataset.row = String(rowIndex);
                keyElement.dataset.col = String(colIndex);
                if (active?.row === rowIndex && active?.col === colIndex) {
                    keyElement.classList.add('typing-key--active');
                    if (active.level === 'shift') keyElement.classList.add('typing-key--shift');
                    if (active.level === 'altgr') keyElement.classList.add('typing-key--altgr');
                }
                rowElement.appendChild(keyElement);
            });
            keyboard.appendChild(rowElement);
        });

        const spaceRow = document.createElement('div');
        spaceRow.className = 'typing-keyboard-row typing-keyboard-row--space';
        const space = document.createElement('span');
        space.className = 'typing-key typing-key--space typing-finger-both_thumbs';
        space.textContent = layout.space.label || 'ESPAÇO';
        if (active?.level === 'space') space.classList.add('typing-key--active');
        spaceRow.appendChild(space);
        keyboard.appendChild(spaceRow);

        return keyboard;
    }

    function mount(container, options = {}) {
        if (!container) return;
        container.innerHTML = `<div class="typing-trainer typing-trainer--loading">${translate('typing_loading', 'Carregando treino de digitação...')}</div>`;

        const courseUrls = options.courseUrls
            || (options.courseUrl ? { 'pt-br': options.courseUrl } : DEFAULT_COURSE_URLS);
        const layoutUrls = options.layoutUrls
            || (options.layoutUrl ? { 'pt-br': options.layoutUrl } : DEFAULT_LAYOUT_URLS);

        Promise.all([
            Promise.all(Object.entries(courseUrls).map(async ([language, url]) => [
                language,
                await fetchJson(url)
            ])),
            Promise.all(Object.entries(layoutUrls).map(async ([language, url]) => [
                language,
                await fetchJson(url)
            ]))
        ])
            .then(([courseEntries, layoutEntries]) => {
                render(
                    container,
                    Object.fromEntries(courseEntries),
                    Object.fromEntries(layoutEntries),
                    options
                );
            })
            .catch(error => {
                console.error('[Typing] Falha ao carregar o treinador:', error);
                container.innerHTML = `<div class="typing-trainer typing-trainer--error">${translate('typing_error', 'Não foi possível carregar o treino de digitação.')}</div>`;
                options.onError?.(error);
            });
    }

    function render(container, courses, layouts, options) {
        container.innerHTML = `
            <div class="typing-trainer">
                <header class="typing-trainer-header">
                    <div>
                        <span class="typing-trainer-kicker">${translate('typing_kicker', 'Prática integrada')}</span>
                        <h2>${translate('typing_title', 'Treino de digitação')}</h2>
                    </div>
                    <button type="button" class="typing-trainer-reset" data-action="reset">${translate('typing_reset', 'Reiniciar progresso')}</button>
                </header>
                <div class="typing-trainer-toolbar">
                    <label>
                        <span>${translate('typing_course_language', 'Idioma dos exercícios')}</span>
                        <select class="typing-trainer-select" data-element="language-select"></select>
                    </label>
                    <label>
                        <span>${translate('typing_lesson_select', 'Lição')}</span>
                        <select class="typing-trainer-select" data-element="lesson-select"></select>
                    </label>
                    <div class="typing-trainer-status" data-element="status" aria-live="polite"></div>
                </div>
                <div class="typing-trainer-progress"><span data-element="progress"></span></div>
                <section class="typing-trainer-content">
                    <div class="typing-trainer-copy">
                        <h3 data-element="lesson-title"></h3>
                        <p data-element="lesson-description"></p>
                        <p class="typing-trainer-step" data-element="step-description"></p>
                        <div data-element="introduction" hidden>
                            <p data-element="introduction-description"></p>
                            <button type="button" class="typing-trainer-nav" data-action="start">${translate('typing_start', 'Começar')}</button>
                        </div>
                        <div data-element="typing-controls">
                            <div class="typing-trainer-target" data-element="target" aria-live="polite"></div>
                            <input class="typing-trainer-input" data-element="input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${translate('typing_input_label', 'Digite o texto mostrado')}">
                            <div class="typing-trainer-repetition" data-element="repetition"></div>
                        </div>
                    </div>
                    <aside class="typing-trainer-stats">
                        <div><span>${translate('typing_wpm', 'PPM')}</span><strong data-element="wpm">0</strong></div>
                        <div><span>${translate('typing_accuracy', 'Precisão')}</span><strong data-element="accuracy">100%</strong></div>
                        <div><span>${translate('typing_mistakes', 'Erros')}</span><strong data-element="mistakes">0</strong></div>
                    </aside>
                </section>
                <div data-element="keyboard"></div>
                <footer class="typing-trainer-footer">
                    <button type="button" class="typing-trainer-nav" data-action="previous">${translate('typing_previous', 'Lição anterior')}</button>
                    <button type="button" class="typing-trainer-nav" data-action="next">${translate('typing_next', 'Próxima lição')}</button>
                </footer>
            </div>`;

        const elements = {
            languageSelect: container.querySelector('[data-element="language-select"]'),
            lessonSelect: container.querySelector('[data-element="lesson-select"]'),
            status: container.querySelector('[data-element="status"]'),
            progress: container.querySelector('[data-element="progress"]'),
            lessonTitle: container.querySelector('[data-element="lesson-title"]'),
            lessonDescription: container.querySelector('[data-element="lesson-description"]'),
            stepDescription: container.querySelector('[data-element="step-description"]'),
            introduction: container.querySelector('[data-element="introduction"]'),
            introductionDescription: container.querySelector('[data-element="introduction-description"]'),
            typingControls: container.querySelector('[data-element="typing-controls"]'),
            target: container.querySelector('[data-element="target"]'),
            input: container.querySelector('[data-element="input"]'),
            repetition: container.querySelector('[data-element="repetition"]'),
            wpm: container.querySelector('[data-element="wpm"]'),
            accuracy: container.querySelector('[data-element="accuracy"]'),
            mistakes: container.querySelector('[data-element="mistakes"]'),
            keyboard: container.querySelector('[data-element="keyboard"]')
        };

        const currentAppLanguage = window.getCurrentLanguage?.() || 'pt-br';
        const initialLanguage = options.initialLanguage
            || (currentAppLanguage === 'en' ? 'us' : currentAppLanguage)
            || 'pt-br';
        let activeLanguage = courses[initialLanguage] ? initialLanguage : 'pt-br';
        let course = courses[activeLanguage];
        let layout = layouts[activeLanguage];
        let state = loadLocalState(activeLanguage);
        let startedAt = Date.now();
        let composing = false;
        let currentRep = 0;

        function populateLanguageOptions() {
            Object.keys(courses).forEach(language => {
                const option = document.createElement('option');
                option.value = language;
                option.textContent = translate(COURSE_LANGUAGE_LABELS[language], language);
                elements.languageSelect.appendChild(option);
            });
            elements.languageSelect.value = activeLanguage;
        }

        function populateLessonOptions() {
            elements.lessonSelect.replaceChildren();
            course.lessons.forEach(lesson => {
                const option = document.createElement('option');
                option.value = String(lesson.id);
                option.textContent = lesson.title;
                elements.lessonSelect.appendChild(option);
            });
        }

        function setStatus(message) {
            elements.status.textContent = message;
        }

        function clampState() {
            state.currentLesson = Math.min(state.currentLesson, course.lessons.length - 1);
            const lesson = course.lessons[state.currentLesson];
            state.currentStep = Math.min(state.currentStep, lesson.steps.length - 1);
        }

        function currentLesson() {
            return course.lessons[state.currentLesson] || course.lessons[0];
        }

        function currentStep() {
            return currentLesson().steps[state.currentStep] || currentLesson().steps[0];
        }

        function updateStats() {
            const elapsedMinutes = Math.max((Date.now() - startedAt) / 60000, 1 / 60);
            const wpm = Math.round((state.stats.characters / 5) / elapsedMinutes);
            const attempts = state.stats.attempts || 1;
            const accuracy = Math.max(0, Math.round(((attempts - state.stats.mistakes) / attempts) * 100));
            elements.wpm.textContent = String(wpm);
            elements.accuracy.textContent = `${accuracy}%`;
            elements.mistakes.textContent = String(state.stats.mistakes);
        }

        function renderTarget() {
            const target = currentStep().text;
            const typed = elements.input.value;
            elements.target.replaceChildren();
            Array.from(target).forEach((character, index) => {
                const span = document.createElement('span');
                span.textContent = character;
                if (character === ' ') span.classList.add('typing-char--space');
                if (index < typed.length) span.classList.add('typing-char--done');
                if (index === typed.length) span.classList.add('typing-char--current');
                elements.target.appendChild(span);
            });
        }

        function renderKeyboard() {
            const nextCharacter = currentStep().text[elements.input.value.length] || ' ';
            elements.keyboard.replaceChildren(createKeyboard(layout, nextCharacter));
        }

        function renderLesson() {
            clampState();
            const lesson = currentLesson();
            const step = currentStep();
            elements.lessonSelect.value = String(state.currentLesson);
            elements.lessonTitle.textContent = lesson.title;
            elements.lessonDescription.textContent = lesson.description;
            elements.stepDescription.textContent = step.description || '';
            elements.input.value = '';
            const repetitions = step.repetitions ?? 1;
            elements.repetition.textContent = translate('typing_repetitions', 'Repetições') + `: ${currentRep}/${repetitions}`;
            const isIntroduction = step.introduction === true || step.text === '';
            elements.introduction.hidden = !isIntroduction;
            elements.typingControls.hidden = isIntroduction;
            elements.keyboard.hidden = isIntroduction;
            if (isIntroduction) {
                elements.introductionDescription.textContent = step.description || step.text;
            }
            const completed = state.completedLessons.length;
            elements.progress.style.width = `${Math.round((completed / course.lessons.length) * 100)}%`;
            if (!isIntroduction) {
                renderTarget();
                renderKeyboard();
                elements.input.focus();
            } else {
                container.querySelector('[data-action="start"]')?.focus();
            }
            updateStats();
        }

        function save() {
            saveLocalState(state, activeLanguage);
            postServerState(state)
                .then(() => setStatus(translate('typing_synced', 'Progresso sincronizado')))
                .catch(error => {
                    console.warn('[Typing] Sincronização indisponível; usando progresso local.', error);
                    setStatus(translate('typing_local_progress', 'Progresso salvo neste dispositivo'));
                });
        }

        function saveBeforeLeaving() {
            saveLocalState(state, activeLanguage);
            const payload = JSON.stringify({ client_id: state.clientId, state });
            try {
                navigator.sendBeacon(SERVER_ENDPOINT, new Blob([payload], { type: 'application/json' }));
            } catch (error) {
                console.warn('[Typing] Não foi possível enviar o progresso ao encerrar.', error);
            }
        }

        window.addEventListener('beforeunload', saveBeforeLeaving);
        window.addEventListener('pagehide', saveBeforeLeaving);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') saveBeforeLeaving();
        });

        function advanceStep() {
            const lesson = currentLesson();
            state.completedSteps[`${state.currentLesson}:${state.currentStep}`] = true;
            if (state.currentStep < lesson.steps.length - 1) {
                state.currentStep += 1;
            } else {
                if (!state.completedLessons.includes(state.currentLesson)) {
                    state.completedLessons.push(state.currentLesson);
                }
                if (state.currentLesson < course.lessons.length - 1) {
                    state.currentLesson += 1;
                    state.currentStep = 0;
                } else {
                    save();
                    container.innerHTML = `<div class="typing-trainer typing-trainer--complete">
                        <i class="fas fa-check-circle" aria-hidden="true"></i>
                        <h2>${translate('typing_course_complete', 'Treino concluído')}</h2>
                        <p>${translate('typing_course_complete_desc', 'Você concluiu todas as lições de digitação.')}</p>
                        <button type="button" class="typing-trainer-nav" data-action="continue">${translate('typing_next_discipline', 'Ir para a próxima disciplina')}</button>
                    </div>`;
                    container.querySelector('[data-action="continue"]')
                        ?.addEventListener('click', () => options.onComplete?.());
                    return;
                }
            }
            currentRep = 0;
            save();
            renderLesson();
        }

        function handleInput() {
            if (composing) return;
            const step = currentStep();
            const target = step.text;
            const typed = elements.input.value;
            state.stats.attempts += 1;
            if (target.startsWith(typed)) {
                state.stats.characters += 1;
                renderTarget();
                renderKeyboard();
                if (typed === target) {
                    currentRep += 1;
                    const repetitions = step.repetitions ?? 1;
                    elements.repetition.textContent = translate('typing_repetitions', 'Repetições') + `: ${currentRep}/${repetitions}`;
                    if (currentRep >= repetitions) {
                        advanceStep();
                    } else {
                        elements.input.value = '';
                        renderTarget();
                        renderKeyboard();
                        save();
                    }
                }
                return;
            }

            state.stats.mistakes += 1;
            currentRep = 0;
            const corrected = typed.slice(0, -1);
            const lastSpace = corrected.lastIndexOf(' ');
            elements.input.value = lastSpace >= 0 ? corrected.slice(0, lastSpace + 1) : '';
            elements.input.classList.add('typing-trainer-input--error');
            window.setTimeout(() => elements.input.classList.remove('typing-trainer-input--error'), 320);
            const repetitions = step.repetitions ?? 1;
            elements.repetition.textContent = translate('typing_repetitions', 'Repetições') + `: ${currentRep}/${repetitions}`;
            renderTarget();
            renderKeyboard();
            updateStats();
            save();
        }

        elements.input.addEventListener('compositionstart', () => {
            composing = true;
        });
        elements.input.addEventListener('compositionend', () => {
            composing = false;
            handleInput();
        });
        elements.input.addEventListener('input', handleInput);
        elements.lessonSelect.addEventListener('change', () => {
            state.currentLesson = Number(elements.lessonSelect.value);
            state.currentStep = 0;
            currentRep = 0;
            save();
            renderLesson();
        });
        elements.languageSelect.addEventListener('change', () => {
            activeLanguage = elements.languageSelect.value;
            course = courses[activeLanguage];
            layout = layouts[activeLanguage];
            state = loadLocalState(activeLanguage);
            currentRep = 0;
            startedAt = Date.now();
            populateLessonOptions();
            save();
            renderLesson();
            syncServerState();
        });
        container.querySelector('[data-action="start"]').addEventListener('click', advanceStep);
        container.querySelector('[data-action="previous"]').addEventListener('click', () => {
            state.currentLesson = Math.max(0, state.currentLesson - 1);
            state.currentStep = 0;
            currentRep = 0;
            save();
            renderLesson();
        });
        container.querySelector('[data-action="next"]').addEventListener('click', () => {
            state.currentLesson = Math.min(course.lessons.length - 1, state.currentLesson + 1);
            state.currentStep = 0;
            currentRep = 0;
            save();
            renderLesson();
        });
        container.querySelector('[data-action="reset"]').addEventListener('click', () => {
            state = defaultState(activeLanguage);
            currentRep = 0;
            save();
            renderLesson();
        });

        function syncServerState() {
            getServerState(state.clientId)
                .then(response => {
                    const serverState = normalizeState(response.state, activeLanguage);
                    if (serverState.updatedAt > state.updatedAt) {
                        state = serverState;
                        saveLocalState(state, activeLanguage);
                        renderLesson();
                        setStatus(translate('typing_synced', 'Progresso sincronizado'));
                    } else {
                        save();
                        setStatus(translate('typing_synced', 'Progresso sincronizado'));
                    }
                })
                .catch(error => {
                    console.warn('[Typing] Servidor de progresso indisponível; usando armazenamento local.', error);
                    setStatus(translate('typing_local_progress', 'Progresso salvo neste dispositivo'));
                });
        }

        populateLanguageOptions();
        populateLessonOptions();
        renderLesson();
        syncServerState();
    }

    window.UniversidadeLivreTypingTrainer = Object.freeze({ mount });
})();

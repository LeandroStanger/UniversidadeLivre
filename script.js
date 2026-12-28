// script.js – Versão 28.0 – COMPLETO COM CORREÇÕES E LOGS
// ================================================================
// CORREÇÃO: Não sobrescreve window.t, window.setLanguage, window.applyTranslations
// CORREÇÃO: Usa i18n central para traduções com fallback
// CORREÇÃO: Carregamento assíncrono sequencial (i18n → courses → render)
// CORREÇÃO: Logs detalhados para depuração
// CORREÇÃO: Tratamento de erros robusto
// CORREÇÃO: Slider com loop infinito e preview lateral
// CORREÇÃO: Todos os cursos com imagem de fallback via placehold.co

if (window.universidadeLivreDesktop || window.universidadeLivreMobile) {
    document.getElementById('downloadLauncherBtn')?.remove();
}

function releasePlatformLoadingScreen() {
    document.getElementById('siteLoadingScreen')?.remove();
    document.body?.classList.remove('site-loading');
}

window.addEventListener('error', releasePlatformLoadingScreen);
window.addEventListener('unhandledrejection', releasePlatformLoadingScreen);

window.setTimeout(() => {
    if (!window.__applicationReady) {
        window.__applicationReady = true;
        window.dispatchEvent(new Event('applicationReady'));
    }
}, 5000);

document.addEventListener('DOMContentLoaded', async () => {
    'use strict';

    if (typeof window.universidadeLivreMobile?.getYouTubeDescription !== 'function') {
        const descriptionEndpoint = new URL('api/youtube-description.php', window.location.href);
        fetch(descriptionEndpoint, { headers: { Accept: 'application/json' }, cache: 'no-store' })
            .then(response => response.headers.get('content-type') || '')
            .then(contentType => {
                if (!contentType.toLowerCase().includes('application/json')) {
                    throw new Error('PHP description endpoint unavailable');
                }
            })
            .catch(() => {
                document.querySelector('.lesson-tabs .tab-btn[data-tab="video-description"]')?.remove();
                document.getElementById('video-description-tab')?.remove();
            });
    }

attachDisciplineQuizModalHandlers();
console.log('[Main] Inicializando script.js v28.0...');

    if (
        localStorage.getItem('ulivre_onboarding_complete') === 'true'
        && localStorage.getItem('userProfileName')?.trim()
        && localStorage.getItem('userMatricula')?.trim()
    ) {
        localStorage.setItem('ulivre_authenticated_session', 'true');
    }

    // ========== LIMPEZA DE DADOS GLOBAIS ==========
    if (localStorage.getItem('currentLesson') !== null) localStorage.removeItem('currentLesson');
    if (localStorage.getItem('currentStep') !== null) localStorage.removeItem('currentStep');
    migrateAccountingCourseId();

    // ========== VARIÁVEL DE CONTROLE PARA RENDERIZAÇÃO ==========
    let _renderingCourses = false;
    let _progressJustHit100 = false;

    function migrateAccountingCourseId() {
        const keyPrefixes = [
            ['ulivre_course_contabilidade', 'ulivre_course_accounting'],
            ['ulivre_discipline_exam_contabilidade_', 'ulivre_discipline_exam_accounting_'],
            ['ulivre_final_exam_contabilidade', 'ulivre_final_exam_accounting'],
            ['course_completed_contabilidade', 'course_completed_accounting']
        ];
        keyPrefixes.forEach(([oldPrefix, newPrefix]) => {
            const keysToMigrate = [];
            for (let index = 0; index < localStorage.length; index++) {
                const key = localStorage.key(index);
                if (key?.startsWith(oldPrefix)) keysToMigrate.push(key);
            }
            keysToMigrate.forEach(oldKey => {
                const newKey = `${newPrefix}${oldKey.slice(oldPrefix.length)}`;
                if (!localStorage.getItem(newKey)) {
                    const value = localStorage.getItem(oldKey);
                    if (value !== null) localStorage.setItem(newKey, value);
                }
            });
        });
        const courseIdPrefixes = [
            ['ulivre_course_computacao', 'ulivre_course_ciencia-da-computacao'],
            ['ulivre_discipline_exam_computacao_', 'ulivre_discipline_exam_ciencia-da-computacao_'],
            ['ulivre_final_exam_computacao', 'ulivre_final_exam_ciencia-da-computacao'],
            ['course_completed_computacao', 'course_completed_ciencia-da-computacao'],
            ['intro_seen_computacao', 'intro_seen_ciencia-da-computacao'],
            ['ulivre_course_matematicas', 'ulivre_course_matematica-em-espanhol'],
            ['ulivre_discipline_exam_matematicas_', 'ulivre_discipline_exam_matematica-em-espanhol_'],
            ['ulivre_final_exam_matematicas', 'ulivre_final_exam_matematica-em-espanhol'],
            ['course_completed_matematicas', 'course_completed_matematica-em-espanhol'],
            ['intro_seen_matematicas', 'intro_seen_matematica-em-espanhol']
        ];
        courseIdPrefixes.forEach(([oldPrefix, newPrefix]) => {
            const keysToMigrate = [];
            for (let index = 0; index < localStorage.length; index++) {
                const key = localStorage.key(index);
                if (key?.startsWith(oldPrefix)) keysToMigrate.push(key);
            }
            keysToMigrate.forEach(oldKey => {
                const newKey = `${newPrefix}${oldKey.slice(oldPrefix.length)}`;
                if (!localStorage.getItem(newKey)) {
                    localStorage.setItem(newKey, localStorage.getItem(oldKey));
                }
            });
        });
        if (localStorage.getItem('comunidade_current_study_context')) {
            try {
                const context = JSON.parse(localStorage.getItem('comunidade_current_study_context'));
                if (context.courseId === 'contabilidade') {
                    context.courseId = 'accounting';
                    localStorage.setItem('comunidade_current_study_context', JSON.stringify(context));
                }
                if (context.courseId === 'computacao') {
                    context.courseId = 'ciencia-da-computacao';
                    localStorage.setItem('comunidade_current_study_context', JSON.stringify(context));
                }
                if (context.courseId === 'matematicas' || context.courseId === 'matematica-em-espanhol') {
                    context.courseId = 'matematica-em-espanhol';
                    localStorage.setItem('comunidade_current_study_context', JSON.stringify(context));
                }
            } catch (_) {}
        }
        const notes = localStorage.getItem('ulivre_notas_estudo');
        if (notes) {
            try {
                const parsedNotes = JSON.parse(notes);
                if (Array.isArray(parsedNotes)) {
                    const migratedNotes = parsedNotes.map(note => {
                        if (note.courseId === 'computacao') {
                            return { ...note, courseId: 'ciencia-da-computacao', courseName: 'Ciência da Computação' };
                        }
                        if (note.courseId === 'matematicas' || note.courseId === 'matematica-em-espanhol') {
                            return { ...note, courseId: 'matematica-em-espanhol', courseName: 'Matemáticas' };
                        }
                        return note;
                    });
                    localStorage.setItem('ulivre_notas_estudo', JSON.stringify(migratedNotes));
                }
            } catch (_) {}
        }
    }

    // ========== INICIALIZAR CURSOR TIMESET ==========
    if (window.CursorTimeset && typeof window.CursorTimeset.initialize === 'function') {
        window.CursorTimeset.initialize();
        console.log('[Main] CursorTimeset inicializado com sucesso');
    }

    // ========== TIMESET (TIMESTAMP) ==========
    function generateTimeSet() {
        return new Date().toISOString();
    }

    // ========== FUNÇÃO DE TRADUÇÃO (usa window.t do i18n central com fallback) ==========
    function t(key, replacements = {}) {
        if (window.t && typeof window.t === 'function') {
            try {
                return window.t(key, replacements);
            } catch (e) { /* fallback */ }
        }
        // Fallback mínimo
        let text = key;
        for (const [k, v] of Object.entries(replacements)) {
            text = text.replace(new RegExp(`{{${k}}}`, 'g'), v);
        }
        return text;
    }

    // ========== OBTÉM IDIOMA ATUAL (usa i18n central) ==========
    function getCurrentLanguage() {
        if (window.getCurrentLanguage && typeof window.getCurrentLanguage === 'function') {
            return window.getCurrentLanguage();
        }
        return localStorage.getItem('selectedLanguage') || 'pt-br';
    }

    // ========== MAPA DE NOMES DE CURSOS TRADUZIDOS ==========
    const COURSE_NAMES = {
        'analista-dados': { pt: 'Analista de Dados', en: 'Data Analyst' },
        'analista-datos': { pt: 'Analista de Datos', en: 'Data Analyst (Spanish)', es: 'Analista de Datos' },
        'data-analyst': { pt: 'Analista de Dados', en: 'Data Analyst' },
        'microsoft-excel': { pt: 'Microsoft Excel', en: 'Microsoft Excel' },
        'microsoft-excel-en': { pt: 'Microsoft Excel', en: 'Microsoft Excel' },
        'microsoft-excel-es': { pt: 'Microsoft Excel', en: 'Microsoft Excel', es: 'Microsoft Excel' },
        'power-bi': { pt: 'Power BI', en: 'Power BI', es: 'Power BI' },
        'power-bi-en': { pt: 'Power BI', en: 'Power BI' },
        'power-bi-es': { pt: 'Power BI', en: 'Power BI', es: 'Power BI' },
        'administracao': { pt: 'Administração', en: 'Administration' },
        'biologia': { pt: 'Biologia', en: 'Biology' },
        'accounting': { pt: 'Accounting', en: 'Accounting' },
        'ciencia_de_dados': { pt: 'Ciência de Dados', en: 'Data Science' },
        'ciencia-de-dados-bacharelado': { pt: 'Ciência de Dados (Bacharelado)', en: 'Data Science (Bachelor)' },
        'ciencia-da-computacao': { pt: 'Ciência da Computação', en: 'Computer Science' },
        'ciencias-de-la-computacion': { pt: 'Ciencias de la Computación', en: 'Ciencias de la Computación', es: 'Ciencias de la Computación' },
        'computacao_grafica': { pt: 'Computação Gráfica', en: 'Computer Graphics' },
        'computer-science': { pt: 'Computer Science', en: 'Computer Science' },
        'cybersecurity': { pt: 'CyberSecurity', en: 'CyberSecurity' },
        'desenvolvimento_web': { pt: 'Desenvolvimento Web', en: 'Web Development' },
        'devops': { pt: 'DevOps', en: 'DevOps' },
        'embarcados': { pt: 'Embarcados', en: 'Embedded Systems' },
        'enem': { pt: 'ENEM', en: 'ENEM' },
        'engenharia_computacao': { pt: 'Engenharia de Computação', en: 'Computer Engineering' },
        'engenharia-producao': { pt: 'Engenharia de Produção', en: 'Production Engineering' },
        'espanhol': { pt: 'Espanhol', en: 'Spanish' },
        'espanhol-ingles': { pt: 'Espanhol (para falantes de inglês)', en: 'Spanish (for English Speakers)' },
        'espcex': { pt: 'EsPCEx', en: 'EsPCEx' },
        'fisica': { pt: 'Física', en: 'Physics' },
        'gestao-publica': { pt: 'Gestão Pública', en: 'Public Management' },
        'ingles': { pt: 'Inglês', en: 'English' },
        'japones': { pt: 'Japonês', en: 'Japanese' },
        'japones-ingles': { pt: 'Japonês (para falantes de inglês)', en: 'Japanese (for English Speakers)' },
        'letras': { pt: 'Letras', en: 'Letters' },
        'letras-portugues': { pt: 'Letras – Habilitação em Língua Portuguesa', en: 'Portuguese Language and Literature' },
        'matematica': { pt: 'Matemática', en: 'Mathematics' },
        'matematica-licenciatura': { pt: 'Matemática (Licenciatura)', en: 'Mathematics (Teaching Degree)' },
        'matematica-em-espanhol': { pt: 'Matemáticas', en: 'Mathematics in Spanish', es: 'Matemáticas' },
        'matematicas': { pt: 'Matemáticas', en: 'Mathematics in Spanish', es: 'Matemáticas' },
        'math': { pt: 'Math', en: 'Math' },
        'pedagogia': { pt: 'Pedagogia', en: 'Pedagogy' },
        'portugues-brasileiro': { pt: 'Português Brasileiro', en: 'Brazilian Portuguese' },
        'processos-gerenciais': { pt: 'Processos Gerenciais', en: 'Management Processes' },
        'quimica': { pt: 'Química', en: 'Chemistry' },
        'tecnologia-informacao': { pt: 'Tecnologia da Informação', en: 'Information Technology' }
    };

    // Cursos cujo conteúdo principal foi publicado em inglês.
    const ENGLISH_COURSE_IDS = new Set([
        'computer-science',
        'accounting',
        'math',
        'espanhol-ingles',
        'japones-ingles',
        'portugues-brasileiro',
        'data-analyst',
        'power-bi-en',
        'microsoft-excel-en',
        'microsoft-excel-es'
    ]);

    function getCourseLanguage(course) {
        if (course?.language === 'en' || course?.language === 'es' || course?.language === 'pt') return course.language;
        return ENGLISH_COURSE_IDS.has(course?.id) ? 'en' : 'pt';
    }

    const COURSE_LANGUAGE_LABEL_KEYS = {
        pt: 'course_language_portuguese',
        en: 'course_language_english',
        es: 'course_language_spanish'
    };

    function getCourseLanguageLabel(course) {
        return t(COURSE_LANGUAGE_LABEL_KEYS[getCourseLanguage(course)]);
    }

    function getCourseLanguagePriority() {
        const language = String(getCurrentLanguage()).toLowerCase();
        if (language.startsWith('en')) return ['en', 'pt', 'es'];
        if (language.startsWith('es')) return ['es', 'en', 'pt'];
        return ['pt', 'en', 'es'];
    }

    function getCourseName(courseId) {
        const nameObj = COURSE_NAMES[courseId];
        if (!nameObj) return courseId;
        const lang = getCurrentLanguage();
        return nameObj[lang] || nameObj.pt || courseId;
    }
    window.getLocalizedCourseName = getCourseName;

    // ========== VARIÁVEIS GLOBAIS ==========
    let allCourses = [];
    let currentCourseDetails = null;
    let currentCourseFolder = null;
    let activeTab = null;
    let currentCourse = null;
    let stagesData = [];
    let activeStageIndex = 0;
    let allVideosFlat = [];
    let lessons = [];
    let currentLessonId = 0, currentVideoInLesson = 0;
    let disciplineLessonsMap = new Map();
    let disciplineToLessonsMap = new Map();
    let player = null, videojsPlayer = null, isPlayerReady = false, activePlayerType = 'videojs', updateInterval = null;
    let playerInitializationPromise = null;
    let playbackLoadSequence = 0;
    let videoDescriptionRequestSequence = 0;
    let pendingVideoObj = null;
    let offlineCaptionTrack = null;
    let defaultCaptionActivationHandler = null;
    let captionTrackListForActivation = null;
    let captionTrackListChangeHandler = null;
    let captionActivationMedia = null;
    let youtubeEmbedFallbackActive = false;
    let youtubeStartupTimeout = null;
    const CAPTION_LANGUAGE_STORAGE_KEY = 'captionLanguage';
    const TEST_USER_MATRICULA = '20260815064514840';
    let currentDiscipline = null;
    let legacyProgressOrders = [];
    const COMMUNITY_CONTEXT_KEY = 'comunidade_current_study_context';

    function persistCommunityStudyContext() {
        if (!currentCourse || !currentDiscipline) return;
        localStorage.setItem(COMMUNITY_CONTEXT_KEY, JSON.stringify({
            courseId: currentCourse,
            discipline: currentDiscipline,
            updatedAt: Date.now()
        }));
    }
    let notifiedDisciplines = new Set();
    let notificationQueue = [];
    let notificationActive = false;
    let libraryBooksMap = new Map();
    let booksCache = new Map();
    let practiceTabButton = document.getElementById('practiceTabBtn');
    let practiceTabContent = document.getElementById('pratica-tab');
    let currentPracticeData = null;
    let practiceSearchInput = null;
    let practiceCategoryFilter = 'all';
    // ========== CONTROLE DE VOLUME ==========
    let playerVolume = 80;
    const VOLUME_STORAGE_KEY = 'youtube_player_volume';

    function updateVolumePercentage(value = playerVolume) {
        const normalizedValue = Math.max(0, Math.min(100, Number(value) || 0));
        const percentage = document.getElementById('volumePercentage');
        if (percentage) percentage.textContent = `${normalizedValue}%`;
    }

    function loadSavedVolume() {
        const saved = localStorage.getItem(VOLUME_STORAGE_KEY);
        if (saved !== null) {
            const parsed = parseInt(saved, 10);
            playerVolume = isNaN(parsed) ? 80 : parsed;
            const volSlider = document.getElementById('volumeSlider');
            if (volSlider) volSlider.value = playerVolume;
        }
        updateVolumePercentage(playerVolume);
    }

    // ========== FUNÇÕES AUXILIARES ==========
    function escapeHtml(str) { if (!str) return ''; return str.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m])); }
    function safeAttr(str) { if (!str) return ''; return str.replace(/[&<>'"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }
    function isValidUrl(str) { try { const url = new URL(str); return url.protocol === 'http:' || url.protocol === 'https:'; } catch { return false; } }
    function normalize(text) { if (!text) return ''; return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }
    function parseTime(timeString) { if (!timeString) return null; const match = timeString.match(/(\d+)/); return match ? parseInt(match[1], 10) : null; }
    function getDurationFromDiscipline(discipline) {
        if (discipline.time) { const parsed = parseTime(discipline.time); if (parsed !== null) return parsed; }
        if (discipline.type === 'external') return 55;
        if (discipline.type === 'typing') return 30;
        if (discipline.type === 'exercise') return 30;
        return null;
    }
    function debounce(func, wait) { let timeout; return function(...args) { clearTimeout(timeout); timeout = setTimeout(() => func.apply(this, args), wait); }; }

    // ========== CARGA HORÁRIA DOS CURSOS ==========
    const courseDurationCache = new Map();
    const courseDisciplineCountCache = new Map();
    const courseDataCache = new Map();

    async function computeCourseTotalMinutes(courseId) {
        if (courseDurationCache.has(courseId)) return courseDurationCache.get(courseId);
        const courseMap = {
            administracao: 'cursos/portugues/graduacao/administracao/administracao-data.json',
            biologia: 'cursos/portugues/graduacao/biologia/biologia-data.json',
            accounting: 'cursos/ingles/graduacao/accounting/accounting-data.json',
            'ciencia-da-computacao': 'cursos/portugues/graduacao/ciencia-computacao/ciencia-computacao-data.json',
            'ciencias-de-la-computacion': 'cursos/espanhol/graduacao/ciencias-de-la-computacion/ciencias-de-la-computacion-data.json',
            matematica: 'cursos/portugues/graduacao/matematica/matematica-data.json',
            'matematica-licenciatura': 'cursos/portugues/graduacao/matematica-licenciatura/matematica-licenciatura-data.json',
            'matematica-em-espanhol': 'cursos/espanhol/graduacao/matematicas/matematicas-data.json',
            matematicas: 'cursos/espanhol/graduacao/matematicas/matematicas-data.json',
            computacao_grafica: 'cursos/portugues/pos-graduacao/computacao-grafica/computacao-grafica-data.json',
            embarcados: 'cursos/portugues/pos-graduacao/embarcados/embarcados-data.json',
            desenvolvimento_web: 'cursos/portugues/pos-graduacao/desenvolvimento-web/desenvolvimento-web-data.json',
            cybersecurity: 'cursos/portugues/pos-graduacao/cybersecurity/cybersecurity-data.json',
            devops: 'cursos/portugues/pos-graduacao/devops/devops-data.json',
            ciencia_de_dados: 'cursos/portugues/pos-graduacao/ciencia-de-dados/ciencia-de-dados-data.json',
            'ciencia-de-dados-bacharelado': 'cursos/portugues/graduacao/ciencia-de-dados/ciencia-de-dados-bacharelado-data.json',
            'computer-science': 'cursos/ingles/graduacao/computer-science/computer-science-data.json',
            'math': 'cursos/ingles/graduacao/math/math-data.json',
            'enem': 'cursos/portugues/ensino-medio/enem/enem-data.json',
            'espcex': 'cursos/portugues/ensino-medio/espcex/espcex-data.json',
            'analista-dados': 'cursos/portugues/trilha/analista-dados/analista-dados-data.json',
            'analista-datos': 'cursos/espanhol/trilha/analista-datos/analista-datos-data.json',
            'data-analyst': 'cursos/ingles/trilha/data-analyst/data-analyst-data.json',
            'microsoft-excel': 'cursos/portugues/trilha/microsoft-excel/microsoft-excel-data.json',
            'microsoft-excel-en': 'cursos/ingles/trilha/microsoft-excel/microsoft-excel-en-data.json',
            'microsoft-excel-es': 'cursos/espanhol/trilha/microsoft-excel/microsoft-excel-es-data.json',
            'power-bi': 'cursos/portugues/trilha/power-bi/power-bi-data.json',
            'power-bi-en': 'cursos/ingles/trilha/power-bi/power-bi-en-data.json',
            'power-bi-es': 'cursos/espanhol/trilha/power-bi/power-bi-es-data.json',
            'ingles': 'cursos/portugues/idiomas/ingles/ingles-data.json',
            'espanhol': 'cursos/portugues/idiomas/espanhol/espanhol-data.json',
            'espanhol-ingles': 'cursos/ingles/idiomas/espanhol-ingles/espanhol-ingles-data.json',
            'japones': 'cursos/portugues/idiomas/japones/japones-data.json',
            'portugues-brasileiro': 'cursos/ingles/idiomas/portugues-brasileiro/portugues-brasileiro-data.json',
            'japones-ingles': 'cursos/ingles/idiomas/japones-ingles/japones-ingles-data.json',
            'engenharia_computacao': 'cursos/portugues/graduacao/engenharia-computacao/engenharia-computacao-data.json',
            'engenharia-producao': 'cursos/portugues/graduacao/engenharia-producao/engenharia-producao-data.json',
            'letras': 'cursos/portugues/graduacao/letras/letras-data.json',
            'letras-portugues': 'cursos/portugues/graduacao/letras-portugues/letras-portugues-data.json',
            'pedagogia': 'cursos/portugues/graduacao/pedagogia/pedagogia-data.json',
            'gestao-publica': 'cursos/portugues/graduacao/gestao-publica/gestao-publica-data.json',
            'tecnologia-informacao': 'cursos/portugues/graduacao/tecnologia-informacao/tecnologia-informacao-data.json',
            'processos-gerenciais': 'cursos/portugues/graduacao/processos-gerenciais/processos-gerenciais-data.json',
            'fisica': 'cursos/portugues/graduacao/fisica/fisica-data.json',
            'quimica': 'cursos/portugues/graduacao/quimica/quimica-data.json'
        };
        const fileName = courseMap[courseId];
        if (!fileName) return 0;
        try {
            const response = await fetch(fileName, { cache: 'no-store' });
            if (!response.ok) throw new Error('Erro ao carregar dados do curso');
            const data = await response.json();
            courseDataCache.set(courseId, data);
            let totalMinutes = 0;
            let disciplineCount = 0;
            for (const stage of data.stages || []) {
                for (const discipline of stage.disciplines || []) {
                    disciplineCount += 1;
                    if ((discipline.type === 'external' || discipline.type === 'typing') && discipline.time) {
                        const mins = parseTime(discipline.time);
                        totalMinutes += mins || 0;
                    } else if (discipline.type === 'exercise') {
                        totalMinutes += getDurationFromDiscipline(discipline) || 30;
                    } else if (discipline.videoIds && Array.isArray(discipline.videoIds)) {
                        for (let idx = 0; idx < discipline.videoIds.length; idx++) {
                            const duration = 10 + (idx % 25) + 5;
                            totalMinutes += duration;
                        }
                    }
                }
            }
            courseDurationCache.set(courseId, totalMinutes);
            courseDisciplineCountCache.set(courseId, disciplineCount);
            return totalMinutes;
        } catch (error) {
            console.error(`Erro ao calcular carga horária para ${courseId}:`, error);
            return 0;
        }
    }

    window.getCourseCertificateSummary = async function(courseId) {
        const totalMinutes = await computeCourseTotalMinutes(courseId);
        return {
            totalMinutes,
            disciplineCount: courseDisciplineCountCache.get(courseId) || 0
        };
    };

    window.getCourseTranscriptData = async function(courseId) {
        await computeCourseTotalMinutes(courseId);
        const data = courseDataCache.get(courseId);
        if (!data) return null;
        const getDisciplineMinutes = discipline => {
            if ((discipline.type === 'external' || discipline.type === 'typing') && discipline.time) return parseTime(discipline.time) || 0;
            if (discipline.type === 'exercise') return getDurationFromDiscipline(discipline) || 30;
            return Array.isArray(discipline.videoIds) ? discipline.videoIds.reduce((total, _, index) => total + 15 + (index % 25), 0) : 0;
        };
        return {
            name: data.name || courseId,
            stages: (data.stages || []).map(stage => ({
                name: stage.name,
                disciplines: (stage.disciplines || []).map(discipline => ({
                    name: discipline.name,
                    totalMinutes: getDisciplineMinutes(discipline),
                    lessonCount: discipline.type === 'external' || discipline.type === 'typing' || discipline.type === 'exercise' ? 1 : (discipline.videoIds || []).length
                }))
            }))
        };
    };

    function formatDuration(minutes) {
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        if (hours === 0) return `${mins}min`;
        if (mins === 0) return `${hours}h`;
        return `${hours}h ${mins}min`;
    }

    // ========== NOTIFICAÇÕES ==========
    function sanitizeNotificationMessage(message) {
        return String(message ?? '')
            .replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}/gu, '')
            .replace(/[\uFE0F\u200D]/g, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
    }

    function showNotification(message, type = 'info') {
        const container = document.getElementById('notificationContainer');
        if (!container) return;
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        const cleanMessage = sanitizeNotificationMessage(message);
        const notificationIcons = {
            success: 'fa-check-circle',
            error: 'fa-circle-exclamation',
            warning: 'fa-triangle-exclamation',
            info: 'fa-circle-info'
        };
        const icon = notificationIcons[type] || notificationIcons.info;
        const accentColors = {
            success: '#10b981',
            error: '#ef4444',
            warning: '#f59e0b',
            info: '#6C8CFF'
        };
        const accentColor = accentColors[type] || accentColors.info;
        notification.innerHTML = `<div class="notification-content"><i class="fas ${icon}" aria-hidden="true"></i> <span>${escapeHtml(cleanMessage)}</span></div>`;
        notification.style.cssText = `
            background: var(--bg-card);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            border-left: 4px solid ${accentColor};
            border-radius: 16px;
            padding: 16px 24px;
            box-shadow: var(--card-shadow), var(--shadow-glow);
            color: var(--text-primary);
            font-size: 1rem;
            font-weight: 500;
            min-width: 320px;
            max-width: 420px;
            transform: translateX(120%);
            opacity: 0;
            transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1),
                        opacity 0.3s ease;
            border: 1px solid var(--border);
        `;
        container.appendChild(notification);
        void notification.offsetHeight;
        notification.style.transform = 'translateX(0)';
        notification.style.opacity = '1';
        setTimeout(() => {
            notification.style.transform = 'translateX(120%)';
            notification.style.opacity = '0';
            setTimeout(() => notification.remove(), 400);
        }, 4000);
    }
    window.showNotification = showNotification;

    function queueNotification(message, type = 'info') {
        notificationQueue.push({ message, type });
        if (!notificationActive) processNotificationQueue();
    }

    function processNotificationQueue() {
        if (notificationQueue.length === 0) { notificationActive = false; return; }
        notificationActive = true;
        const { message, type } = notificationQueue.shift();
        showNotification(message, type);
        setTimeout(processNotificationQueue, 4200);
    }

    function updateNotificationPosition() {
        const notificationContainer = document.getElementById('notificationContainer');
        const currentLessonPanel = document.querySelector('.current-lesson-panel');
        if (!notificationContainer || !currentLessonPanel) return;
        const panelRect = currentLessonPanel.getBoundingClientRect();
        const panelTop = panelRect.top;
        let desiredTop = panelTop - 10;
        desiredTop = Math.max(10, Math.min(desiredTop, window.innerHeight - 100));
        notificationContainer.style.top = `${desiredTop}px`;
    }

    function bindNotificationPositionUpdates() {
        updateNotificationPosition();
        window.addEventListener('resize', () => updateNotificationPosition());
        const lessonContent = document.getElementById('currentLessonPanelContent');
        if (lessonContent) {
            const observer = new MutationObserver(() => updateNotificationPosition());
            observer.observe(lessonContent, { childList: true, subtree: true, attributes: true });
        }
    }

    // ========== IMAGENS DOS CURSOS (SIMPLIFICADO) ==========
    function getCourseImagePath(courseId) {
        const folderMap = {
            administracao: 'cursos/portugues/graduacao/administracao/',
            biologia: 'cursos/portugues/graduacao/biologia/',
            accounting: 'cursos/ingles/graduacao/accounting/',
            'ciencia-da-computacao': 'cursos/portugues/graduacao/ciencia-computacao/',
            'ciencias-de-la-computacion': 'cursos/espanhol/graduacao/ciencias-de-la-computacion/',
            matematica: 'cursos/portugues/graduacao/matematica/',
            'matematica-licenciatura': 'cursos/portugues/graduacao/matematica-licenciatura/',
            'matematica-em-espanhol': 'cursos/espanhol/graduacao/matematicas/',
            'matematicas': 'cursos/espanhol/graduacao/matematicas/',
            'ciencia-de-dados-bacharelado': 'cursos/portugues/graduacao/ciencia-de-dados/',
            'computer-science': 'cursos/ingles/graduacao/computer-science/',
            'math': 'cursos/ingles/graduacao/math/',
            'computacao_grafica': 'cursos/portugues/pos-graduacao/computacao-grafica/',
            'embarcados': 'cursos/portugues/pos-graduacao/embarcados/',
            'desenvolvimento_web': 'cursos/portugues/pos-graduacao/desenvolvimento-web/',
            'cybersecurity': 'cursos/portugues/pos-graduacao/cybersecurity/',
            'devops': 'cursos/portugues/pos-graduacao/devops/',
            'ciencia_de_dados': 'cursos/portugues/pos-graduacao/ciencia-de-dados/',
            'enem': 'cursos/portugues/ensino-medio/enem/',
            'espcex': 'cursos/portugues/ensino-medio/espcex/',
            'analista-dados': 'cursos/portugues/trilha/analista-dados/',
            'analista-datos': 'cursos/espanhol/trilha/analista-datos/',
            'data-analyst': 'cursos/ingles/trilha/data-analyst/',
            'microsoft-excel': 'cursos/portugues/trilha/microsoft-excel/',
            'power-bi': 'cursos/portugues/trilha/power-bi/',
            'power-bi-en': 'cursos/ingles/trilha/power-bi/',
            'power-bi-es': 'cursos/espanhol/trilha/power-bi/',
            'microsoft-excel-en': 'cursos/ingles/trilha/microsoft-excel/',
            'microsoft-excel-es': 'cursos/espanhol/trilha/microsoft-excel/',
            'ingles': 'cursos/portugues/idiomas/ingles/',
            'espanhol': 'cursos/portugues/idiomas/espanhol/',
            'espanhol-ingles': 'cursos/ingles/idiomas/espanhol-ingles/',
            'japones': 'cursos/portugues/idiomas/japones/',
            'portugues-brasileiro': 'cursos/ingles/idiomas/portugues-brasileiro/',
            'japones-ingles': 'cursos/ingles/idiomas/japones-ingles/',
            'engenharia_computacao': 'cursos/portugues/graduacao/engenharia-computacao/',
            'engenharia-producao': 'cursos/portugues/graduacao/engenharia-producao/',
            'letras': 'cursos/portugues/graduacao/letras/',
            'letras-portugues': 'cursos/portugues/graduacao/letras-portugues/',
            'pedagogia': 'cursos/portugues/graduacao/pedagogia/',
            'gestao-publica': 'cursos/portugues/graduacao/gestao-publica/',
            'tecnologia-informacao': 'cursos/portugues/graduacao/tecnologia-informacao/',
            'processos-gerenciais': 'cursos/portugues/graduacao/processos-gerenciais/',
            'fisica': 'cursos/portugues/graduacao/fisica/',
            'quimica': 'cursos/portugues/graduacao/quimica/'
        };
        const basePath = folderMap[courseId] || '';
        if (basePath) {
            return `${basePath}imagen-card.png`;
        }
        return 'cursos/imagen-card.png';
    }

    // ========== CARREGAMENTO DE DADOS ==========
    async function loadCourseData(courseId) {
        const courseMap = {
            administracao: 'cursos/portugues/graduacao/administracao/administracao-data.json',
            biologia: 'cursos/portugues/graduacao/biologia/biologia-data.json',
            accounting: 'cursos/ingles/graduacao/accounting/accounting-data.json',
            'ciencia-da-computacao': 'cursos/portugues/graduacao/ciencia-computacao/ciencia-computacao-data.json',
            'ciencias-de-la-computacion': 'cursos/espanhol/graduacao/ciencias-de-la-computacion/ciencias-de-la-computacion-data.json',
            matematica: 'cursos/portugues/graduacao/matematica/matematica-data.json',
            'matematica-licenciatura': 'cursos/portugues/graduacao/matematica-licenciatura/matematica-licenciatura-data.json',
            'matematica-em-espanhol': 'cursos/espanhol/graduacao/matematicas/matematicas-data.json',
            matematicas: 'cursos/espanhol/graduacao/matematicas/matematicas-data.json',
            computacao_grafica: 'cursos/portugues/pos-graduacao/computacao-grafica/computacao-grafica-data.json',
            embarcados: 'cursos/portugues/pos-graduacao/embarcados/embarcados-data.json',
            desenvolvimento_web: 'cursos/portugues/pos-graduacao/desenvolvimento-web/desenvolvimento-web-data.json',
            cybersecurity: 'cursos/portugues/pos-graduacao/cybersecurity/cybersecurity-data.json',
            devops: 'cursos/portugues/pos-graduacao/devops/devops-data.json',
            ciencia_de_dados: 'cursos/portugues/pos-graduacao/ciencia-de-dados/ciencia-de-dados-data.json',
            'ciencia-de-dados-bacharelado': 'cursos/portugues/graduacao/ciencia-de-dados/ciencia-de-dados-bacharelado-data.json',
            'computer-science': 'cursos/ingles/graduacao/computer-science/computer-science-data.json',
            'math': 'cursos/ingles/graduacao/math/math-data.json',
            'enem': 'cursos/portugues/ensino-medio/enem/enem-data.json',
            'espcex': 'cursos/portugues/ensino-medio/espcex/espcex-data.json',
            'analista-dados': 'cursos/portugues/trilha/analista-dados/analista-dados-data.json',
            'analista-datos': 'cursos/espanhol/trilha/analista-datos/analista-datos-data.json',
            'data-analyst': 'cursos/ingles/trilha/data-analyst/data-analyst-data.json',
            'microsoft-excel': 'cursos/portugues/trilha/microsoft-excel/microsoft-excel-data.json',
            'microsoft-excel-en': 'cursos/ingles/trilha/microsoft-excel/microsoft-excel-en-data.json',
            'microsoft-excel-es': 'cursos/espanhol/trilha/microsoft-excel/microsoft-excel-es-data.json',
            'power-bi': 'cursos/portugues/trilha/power-bi/power-bi-data.json',
            'power-bi-en': 'cursos/ingles/trilha/power-bi/power-bi-en-data.json',
            'power-bi-es': 'cursos/espanhol/trilha/power-bi/power-bi-es-data.json',
            'ingles': 'cursos/portugues/idiomas/ingles/ingles-data.json',
            'espanhol': 'cursos/portugues/idiomas/espanhol/espanhol-data.json',
            'espanhol-ingles': 'cursos/ingles/idiomas/espanhol-ingles/espanhol-ingles-data.json',
            'japones': 'cursos/portugues/idiomas/japones/japones-data.json',
            'portugues-brasileiro': 'cursos/ingles/idiomas/portugues-brasileiro/portugues-brasileiro-data.json',
            'japones-ingles': 'cursos/ingles/idiomas/japones-ingles/japones-ingles-data.json',
            'engenharia_computacao': 'cursos/portugues/graduacao/engenharia-computacao/engenharia-computacao-data.json',
            'engenharia-producao': 'cursos/portugues/graduacao/engenharia-producao/engenharia-producao-data.json',
            'letras': 'cursos/portugues/graduacao/letras/letras-data.json',
            'letras-portugues': 'cursos/portugues/graduacao/letras-portugues/letras-portugues-data.json',
            'pedagogia': 'cursos/portugues/graduacao/pedagogia/pedagogia-data.json',
            'gestao-publica': 'cursos/portugues/graduacao/gestao-publica/gestao-publica-data.json',
            'tecnologia-informacao': 'cursos/portugues/graduacao/tecnologia-informacao/tecnologia-informacao-data.json',
            'processos-gerenciais': 'cursos/portugues/graduacao/processos-gerenciais/processos-gerenciais-data.json',
            'fisica': 'cursos/portugues/graduacao/fisica/fisica-data.json',
            'quimica': 'cursos/portugues/graduacao/quimica/quimica-data.json'
        };
        const fileName = courseMap[courseId];
        if (!fileName) throw new Error('Curso inválido');
        currentCourseFolder = fileName.split('/').slice(0, -1).join('/') + '/';
        try {
            const response = await fetch(fileName, { cache: 'no-store' });
            if (!response.ok) throw new Error('Erro ao carregar dados do curso');
            const courseData = await response.json();
            if (courseData.memoryCardsFile !== undefined) {
                if (typeof courseData.memoryCardsFile !== 'string' || !/^[^/\\]+\.json$/.test(courseData.memoryCardsFile)) {
                    throw new Error('Arquivo de cards de memorização inválido.');
                }
                const cardsUrl = new URL(courseData.memoryCardsFile, new URL(fileName, window.location.href));
                const cardsResponse = await fetch(cardsUrl, { cache: 'no-store' });
                if (!cardsResponse.ok) throw new Error(`Erro ao carregar cards de memorização: HTTP ${cardsResponse.status}`);
                const cardsData = await cardsResponse.json();
                if (!cardsData?.disciplines || typeof cardsData.disciplines !== 'object' || Array.isArray(cardsData.disciplines)) {
                    throw new Error('Arquivo de cards de memorização inválido.');
                }
                const disciplines = (courseData.stages || []).flatMap(stage => stage.disciplines || []);
                for (const [disciplineName, cards] of Object.entries(cardsData.disciplines)) {
                    const discipline = disciplines.find(item => item.name === disciplineName);
                    if (!discipline || !Array.isArray(cards)) {
                        throw new Error(`Cards inválidos para a disciplina ${disciplineName}.`);
                    }
                    discipline.memoryCards = cards;
                }
            }
            if (courseData.articlesFile !== undefined) {
                if (typeof courseData.articlesFile !== 'string' || !/^[^/\\]+\.json$/.test(courseData.articlesFile)) {
                    throw new Error('Arquivo de artigos inválido.');
                }
                const articlesUrl = new URL(courseData.articlesFile, new URL(fileName, window.location.href));
                const articlesResponse = await fetch(articlesUrl, { cache: 'no-store' });
                if (!articlesResponse.ok) throw new Error(`Erro ao carregar artigos: HTTP ${articlesResponse.status}`);
                const articlesData = await articlesResponse.json();
                if (!articlesData?.disciplines || typeof articlesData.disciplines !== 'object' || Array.isArray(articlesData.disciplines)) {
                    throw new Error('Arquivo de artigos inválido.');
                }
                const disciplines = (courseData.stages || []).flatMap(stage => stage.disciplines || []);
                for (const [disciplineName, articles] of Object.entries(articlesData.disciplines)) {
                    const discipline = disciplines.find(item => item.name === disciplineName);
                    if (!discipline || !Array.isArray(articles)) {
                        throw new Error(`Artigos inválidos para a disciplina ${disciplineName}.`);
                    }
                    const articleIds = new Set();
                    for (const article of articles) {
                        let sourceUrl;
                        try {
                            sourceUrl = new URL(article?.sourceUrl);
                        } catch {
                            throw new Error(`URL de fonte inválida em artigo da disciplina ${disciplineName}.`);
                        }
                        if (
                            !article
                            || typeof article.id !== 'string'
                            || !article.id.trim()
                            || articleIds.has(article.id)
                            || Boolean(article.beforeVideoId) === Boolean(article.afterVideoId)
                            || typeof article.title !== 'string'
                            || !article.title.trim()
                            || typeof article.sourceName !== 'string'
                            || !article.sourceName.trim()
                            || typeof article.sourceTitle !== 'string'
                            || !article.sourceTitle.trim()
                            || typeof article.relatedVideoTitle !== 'string'
                            || !article.relatedVideoTitle.trim()
                            || sourceUrl.protocol !== 'https:'
                            || sourceUrl.username
                            || sourceUrl.password
                            || !Number.isInteger(article.readingTimeMinutes)
                            || article.readingTimeMinutes < 1
                            || typeof article.summary !== 'string'
                            || !article.summary.trim()
                            || !Array.isArray(article.sections)
                            || article.sections.length === 0
                            || article.sections.some(section =>
                                !section
                                || typeof section.heading !== 'string'
                                || !section.heading.trim()
                                || !Array.isArray(section.paragraphs)
                                || section.paragraphs.length === 0
                                || section.paragraphs.some(paragraph => typeof paragraph !== 'string' || !paragraph.trim())
                            )
                        ) {
                            throw new Error(`Artigo inválido na disciplina ${disciplineName}.`);
                        }
                        articleIds.add(article.id);
                    }
                    discipline.articles = articles;
                }
            }
            return courseData;
        } catch (error) {
            console.error('Falha ao carregar dados do curso:', error);
            return null;
        }
    }

    // ========== RENDERIZAÇÃO DA PÁGINA INICIAL ==========
    async function createCourseCard(course) {
        const card = document.createElement('div');
        card.className = 'course-card animate-in';
        card.dataset.course = course.id;

        const imageUrl = getCourseImagePath(course.id);
        const durationText = '<div class="course-duration" aria-hidden="true"></div>';

        let progressPercent = 0;
        const key = `ulivre_course_${course.id}`;
        const saved = localStorage.getItem(key);
        if (saved) {
            try {
                const data = JSON.parse(saved);
                const watchedMap = data.watchedMap || [];
                const total = watchedMap.length;
                const watched = watchedMap.filter(v => v === true).length;
                progressPercent = total ? Math.floor((watched / total) * 100) : 0;
            } catch (e) {}
        }
        const buttonKey = progressPercent > 0 ? 'continue_studies' : 'start_course';

        let levelText = '';
        let typeText = '';
        if (course.courseLevel === 'graduacao') levelText = t('graduacao');
        else if (course.courseLevel === 'pos-graduacao') levelText = t('pos_graduacao');
        else if (course.courseLevel === 'ensino-medio') levelText = t('ensino_medio');
        else if (course.courseLevel === 'idiomas') levelText = t('idiomas');
        else if (course.courseLevel === 'trilha') levelText = t('trilha');

        if (course.courseType === 'bacharelado') typeText = t('bacharelado');
        else if (course.courseType === 'licenciatura') typeText = t('licenciatura');
        else if (course.courseType === 'tecnologo') typeText = t('tecnologo');

        const levelBadge = levelText ? `<span class="badge badge-course-level">${escapeHtml(levelText)}</span>` : '';
        const typeBadge = typeText ? `<span class="badge badge-course-type">${escapeHtml(typeText)}</span>` : '';
        const languageBadge = `<span class="badge badge-course-language badge-language-${getCourseLanguage(course)}">${escapeHtml(getCourseLanguageLabel(course))}</span>`;
        const roomHtml = course.room ? `<div class="course-room"><i class="fas fa-door-open"></i> Sala: ${escapeHtml(course.room)}</div>` : '';

        card.innerHTML = `
            <div class="course-image-wrapper">
                <img class="course-image" src="${imageUrl}" alt="${escapeHtml(course.name)}" 
                     onerror="this.onerror=null;this.src='cursos/imagen-card.png'">
                ${languageBadge}
            </div>
            <h2>${escapeHtml(course.name)}</h2>
            <div class="course-badges">${levelBadge}${typeBadge}</div>
            ${roomHtml}
            <p class="course-description" style="overflow: visible; -webkit-line-clamp: unset;">${escapeHtml(course.description)}</p>
            <div class="course-card-footer">
                ${durationText}
                <div class="course-progress-bar">
                    <div class="course-progress-fill" style="width: ${progressPercent}%;"></div>
                </div>
                <p>${t('course_progress')} <span class="course-progress-percent">${progressPercent}%</span></p>
                <button class="continue-btn" data-course="${course.id}" data-i18n="${buttonKey}">${t(buttonKey)}</button>
            </div>
        `;

        card.addEventListener('click', (e) => {
            if (!e.target.classList.contains('continue-btn')) {
                openCourse(course.id);
            }
        });
        const btn = card.querySelector('.continue-btn');
        if (btn) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openCourse(course.id);
            });
        }
        computeCourseTotalMinutes(course.id).then(totalMinutes => {
            if (totalMinutes <= 0) return;
            const durationElement = card.querySelector('.course-duration');
            if (!durationElement) return;
            durationElement.removeAttribute('aria-hidden');
            durationElement.innerHTML = `<i class="fas fa-clock"></i> ${t('course_hours_estimated')}: ${formatDuration(totalMinutes)}`;
        }).catch(error => {
            console.warn('[Cursos] Não foi possível calcular a duração:', course.id, error);
        });
        card.classList.add('visible');
        return card;
    }

    // ========== CARREGAR CURSOS ==========
    async function loadCourses() {
        console.log('[loadCourses] Iniciando carregamento de courses.json...');
        try {
            const response = await fetch('cursos/courses.json');
            if (!response.ok) {
                console.error('[loadCourses] HTTP error:', response.status);
                throw new Error(`Erro HTTP ${response.status}`);
            }
            const parsedCourses = await response.json();
            if (!Array.isArray(parsedCourses) ||
                !parsedCourses.every(course => course && typeof course.id === 'string' && course.id.trim() &&
                    typeof course.name === 'string' && course.name.trim())) {
                throw new Error('Estrutura inválida em courses.json');
            }
            allCourses = parsedCourses;
            console.log('[loadCourses] Cursos carregados:', allCourses.length);
            return true;
        } catch (error) {
            console.error('[loadCourses] Erro ao carregar cursos:', error);
            allCourses = [];
            return false;
        }
    }

    function getCoursePageSize() {
        let columnCount = 4;
        if (window.matchMedia('(max-width: 480px)').matches) columnCount = 1;
        else if (window.matchMedia('(max-width: 768px)').matches) columnCount = 2;
        else if (window.matchMedia('(max-width: 992px)').matches) columnCount = 3;
        return columnCount * 2;
    }

    function addLoadMoreButton(container, cards, renderCardList, limit = getCoursePageSize()) {
        if (cards.length <= limit) return;

        const hiddenCards = cards.slice(limit);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'load-more-btn';
        button.textContent = `${t('load_more')} (${hiddenCards.length})`;
        button.setAttribute('aria-label', `${t('load_more')} (${hiddenCards.length})`);

        button.addEventListener('click', () => {
            renderCardList(hiddenCards);
            button.remove();
        });

        container.appendChild(button);
    }

    // ========== RENDERIZAR CURSOS ==========
    const debouncedRenderCourseCards = debounce(renderCourseCards, 200);

    async function renderCourseCards() {
        if (_renderingCourses) {
            console.log('[renderCourseCards] Já em execução, ignorando.');
            return;
        }
        _renderingCourses = true;
        console.log('[renderCourseCards] Iniciando renderização...');

        const container = document.getElementById('carouselContainer');
        if (!container) {
            console.error('[renderCourseCards] #carouselContainer não encontrado');
            _renderingCourses = false;
            return;
        }

        container.innerHTML = '';

        if (allCourses.length === 0) {
            console.warn('[renderCourseCards] Nenhum curso carregado, tentando recarregar...');
            const loaded = await loadCourses();
            if (!loaded || allCourses.length === 0) {
                container.innerHTML = `<p class="error">${t('error_load_courses')}</p>`;
                _renderingCourses = false;
                return;
            }
        }

        // Filtros
        const searchTerm = document.getElementById('courseSearchInput')?.value?.trim().toLowerCase() || '';
        const normalizedSearch = searchTerm.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const scopeFilter = document.querySelector('#scopeChips .collection-tab.active')?.dataset.scope || 'all';
        const levelFilter = document.getElementById('levelChips')?.value || 'all';
        const languageFilter = document.getElementById('languageChips')?.value || 'all';

        let filteredCourses = allCourses.filter(course => {
            if (scopeFilter === 'my-courses' && !isCourseTrackedInProgress(course.id)) return false;
            if (levelFilter !== 'all' && course.courseLevel !== levelFilter) return false;
            if (languageFilter !== 'all' && getCourseLanguage(course) !== languageFilter) return false;
            if (searchTerm) {
                const name = (course.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const desc = (course.description || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                if (!name.includes(normalizedSearch) && !desc.includes(normalizedSearch)) return false;
            }
            return true;
        });

        const levels = ['ensino-medio', 'graduacao', 'pos-graduacao', 'idiomas', 'trilha'];
        const languagePriority = getCourseLanguagePriority();
        const grouped = Object.fromEntries(levels.map(level => [
            level,
            Object.fromEntries(languagePriority.map(language => [language, []]))
        ]));
        filteredCourses.forEach(course => {
            const levelCourses = grouped[course.courseLevel];
            levelCourses?.[getCourseLanguage(course)]?.push(course);
        });

        for (const level of levels) {
            for (const language of languagePriority) {
                const collator = new Intl.Collator(language === 'pt' ? 'pt-BR' : language, {
                    sensitivity: 'base',
                    numeric: true
                });
                grouped[level][language].sort((first, second) =>
                    collator.compare(first.name, second.name) || first.id.localeCompare(second.id)
                );
            }
        }

        const activeLevels = levelFilter === 'all' ? levels : [levelFilter];
        let hasCourses = false;

        for (const level of activeLevels) {
            const courses = languagePriority.flatMap(language => grouped[level][language]);
            if (courses.length === 0) continue;
            hasCourses = true;

            const useCarousel = (levelFilter === 'all' || level === 'graduacao' || level === 'ensino-medio' || level === 'trilha');

            if (level === 'graduacao' && levelFilter === 'graduacao') {
                const tipos = ['bacharelado', 'licenciatura', 'tecnologo'];
                const tipoMap = {
                    'bacharelado': 'Bacharelado',
                    'licenciatura': 'Licenciatura',
                    'tecnologo': 'Tecnólogo'
                };
                const groupedByType = {};
                tipos.forEach(t => groupedByType[t] = []);
                courses.forEach(course => {
                    const type = course.courseType || 'bacharelado';
                    if (groupedByType[type]) {
                        groupedByType[type].push(course);
                    } else {
                        groupedByType['bacharelado'].push(course);
                    }
                });

                for (const type of tipos) {
                    const typeCourses = groupedByType[type] || [];
                    if (typeCourses.length === 0) continue;
                    const typeLabel = tipoMap[type] || type;

                    const carouselWrapper = document.createElement('div');
                    carouselWrapper.className = 'carousel-wrapper';

                    const title = document.createElement('h3');
                    title.className = 'carousel-title';
                    title.textContent = typeLabel;
                    carouselWrapper.appendChild(title);

                    const carouselContainer = document.createElement('div');
                    carouselContainer.className = 'carousel-container';
                    carouselContainer.id = 'carousel-' + level + '_' + type;

                    const track = document.createElement('div');
                    track.className = 'carousel-track';

                    const cards = [];
                    for (const course of typeCourses) {
                        const card = await createCourseCard(course);
                        if (card) cards.push(card);
                    }

                    const slide = document.createElement('div');
                    slide.className = 'carousel-slide';
                    const visibleCount = getCoursePageSize();
                    const visibleCards = cards.slice(0, visibleCount);
                    for (const card of visibleCards) {
                        slide.appendChild(card);
                    }
                    track.appendChild(slide);

                    carouselContainer.appendChild(track);

                    addLoadMoreButton(slide, cards, (extraCards) => {
                        for (const card of extraCards) {
                            slide.appendChild(card);
                        }
                    }, visibleCount);

                    const prevBtn = document.createElement('button');
                    prevBtn.className = 'carousel-btn prev';
                    prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
                    const nextBtn = document.createElement('button');
                    nextBtn.className = 'carousel-btn next';
                    nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
                    carouselContainer.appendChild(prevBtn);
                    carouselContainer.appendChild(nextBtn);

                    const dotsContainer = document.createElement('div');
                    dotsContainer.className = 'carousel-dots';
                    const dot = document.createElement('span');
                    dot.className = 'carousel-dot active';
                    dot.dataset.index = 0;
                    dotsContainer.appendChild(dot);
                    carouselContainer.appendChild(dotsContainer);

                    prevBtn.style.display = 'none';
                    nextBtn.style.display = 'none';
                    dotsContainer.style.display = 'none';

                    carouselWrapper.appendChild(carouselContainer);
                    container.appendChild(carouselWrapper);
                }
                continue;
            }

            if (useCarousel) {
                const carouselWrapper = document.createElement('div');
                carouselWrapper.className = 'carousel-wrapper';

                const title = document.createElement('h3');
                title.className = 'carousel-title';
                const levelName = {
                    'ensino-medio': t('ensino_medio'),
                    'graduacao': t('graduacao'),
                    'pos-graduacao': t('pos_graduacao'),
                    'idiomas': t('idiomas'),
                    'trilha': t('trilha')
                }[level] || level;
                title.textContent = levelName;
                carouselWrapper.appendChild(title);

                const carouselContainer = document.createElement('div');
                carouselContainer.className = 'carousel-container';
                carouselContainer.id = 'carousel-' + level;

                const track = document.createElement('div');
                track.className = 'carousel-track';

                const cards = [];
                for (const course of courses) {
                    const card = await createCourseCard(course);
                    if (card) cards.push(card);
                }

                const slide = document.createElement('div');
                slide.className = 'carousel-slide';
                const visibleCount = getCoursePageSize();
                const visibleCards = cards.slice(0, visibleCount);
                for (const card of visibleCards) {
                    slide.appendChild(card);
                }
                track.appendChild(slide);

                carouselContainer.appendChild(track);

                addLoadMoreButton(slide, cards, (extraCards) => {
                    for (const card of extraCards) {
                        slide.appendChild(card);
                    }
                }, visibleCount);

                const prevBtn = document.createElement('button');
                prevBtn.className = 'carousel-btn prev';
                prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
                const nextBtn = document.createElement('button');
                nextBtn.className = 'carousel-btn next';
                nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
                carouselContainer.appendChild(prevBtn);
                carouselContainer.appendChild(nextBtn);

                const dotsContainer = document.createElement('div');
                dotsContainer.className = 'carousel-dots';
                const dot = document.createElement('span');
                dot.className = 'carousel-dot active';
                dot.dataset.index = 0;
                dotsContainer.appendChild(dot);
                carouselContainer.appendChild(dotsContainer);

                prevBtn.style.display = 'none';
                nextBtn.style.display = 'none';
                dotsContainer.style.display = 'none';

                carouselWrapper.appendChild(carouselContainer);
                container.appendChild(carouselWrapper);

            } else {
                const sectionTitle = document.createElement('h3');
                sectionTitle.className = 'section-title';
                const levelName = {
                    'ensino-medio': t('ensino_medio'),
                    'graduacao': t('graduacao'),
                    'pos-graduacao': t('pos_graduacao'),
                    'idiomas': t('idiomas')
                }[level] || level;
                sectionTitle.textContent = levelName;
                container.appendChild(sectionTitle);

                const gridWrapper = document.createElement('div');
                gridWrapper.className = 'simple-grid';
                gridWrapper.style.marginBottom = '2rem';

                const visibleCount = getCoursePageSize();
                const visibleCourses = courses.slice(0, visibleCount);
                for (const course of visibleCourses) {
                    const card = await createCourseCard(course);
                    if (card) {
                        card.classList.remove('animate-in');
                        card.style.opacity = '1';
                        card.style.transform = 'none';
                        gridWrapper.appendChild(card);
                    }
                }

                container.appendChild(gridWrapper);
                addLoadMoreButton(gridWrapper, courses, async (extraCourses) => {
                    for (const course of extraCourses) {
                        const card = await createCourseCard(course);
                        if (card) {
                            card.classList.remove('animate-in');
                            card.style.opacity = '1';
                            card.style.transform = 'none';
                            gridWrapper.appendChild(card);
                        }
                    }
                }, visibleCount);
            }
        }

        if (!hasCourses) {
            container.innerHTML = `<div class="empty-state"><i class="fas fa-search"></i><p>${t('no_courses_found')}</p></div>`;
        }

        _renderingCourses = false;
        console.log('[renderCourseCards] Renderização concluída.');
    }

    function isCourseTrackedInProgress(courseId) {
        if (!courseId) return false;

        const completedKey = `course_completed_${courseId}`;
        if (localStorage.getItem(completedKey) === 'true') {
            return true;
        }

        const saved = localStorage.getItem(`ulivre_course_${courseId}`);
        if (!saved) return false;

        try {
            const data = JSON.parse(saved);
            const watchedMap = Array.isArray(data?.watchedMap) ? data.watchedMap : [];
            const watchedCount = watchedMap.filter(Boolean).length;
            return watchedCount > 0 && watchedMap.length > 0;
        } catch (error) {
            return false;
        }
    }

    // ========== FILTROS DA PÁGINA INICIAL ==========
    function initHomeFilters() {
        const searchInput = document.getElementById('courseSearchInput');
        const scopeTabs = document.querySelectorAll('#scopeChips .collection-tab');
        const studyCalendarHomeBtn = document.getElementById('studyCalendarHomeBtn');
        const levelSelect = document.getElementById('levelChips');
        const languageSelect = document.getElementById('languageChips');
        const levelOptions = [
            { value: 'all', key: 'filter_all' },
            { value: 'graduacao', key: 'graduacao' },
            { value: 'pos-graduacao', key: 'pos_graduacao' },
            { value: 'ensino-medio', key: 'ensino_medio' },
            { value: 'idiomas', key: 'idiomas' },
            { value: 'trilha', key: 'trilha' }
        ];

        function syncAvailableLevelOptions() {
            if (!levelSelect) return;
            const selectedLanguage = languageSelect?.value || 'all';
            const availableLevels = new Set(allCourses
                .filter(course => selectedLanguage === 'all' || getCourseLanguage(course) === selectedLanguage)
                .map(course => course.courseLevel));
            const selectedLevel = levelSelect.value;
            const options = levelOptions
                .filter(option => option.value === 'all' || availableLevels.has(option.value))
                .map(option => {
                    const element = document.createElement('option');
                    element.value = option.value;
                    element.dataset.i18n = option.key;
                    element.textContent = t(option.key);
                    return element;
                });
            levelSelect.replaceChildren(...options);
            levelSelect.value = selectedLevel === 'all' || availableLevels.has(selectedLevel)
                ? selectedLevel
                : 'all';
        }

        syncAvailableLevelOptions();

        if (searchInput) {
            searchInput.addEventListener('input', debounce(() => {
                renderCourseCards();
            }, 300));
        }

        if (scopeTabs.length) {
            scopeTabs.forEach(tab => {
                tab.addEventListener('click', () => {
                    scopeTabs.forEach(item => {
                        item.classList.remove('active');
                        item.setAttribute('aria-selected', 'false');
                    });
                    tab.classList.add('active');
                    tab.setAttribute('aria-selected', 'true');
                    renderCourseCards();
                    if (tab.dataset.scope === 'my-courses') {
                        document.body.dataset.studyCalendarContext = 'my-courses';
                        document.getElementById('studyCalendarToggle')?.style.setProperty('display', 'flex', 'important');
                        studyCalendarHomeBtn?.removeAttribute('hidden');
                        window.showStudentCalendar?.();
                    } else {
                        delete document.body.dataset.studyCalendarContext;
                        document.getElementById('studyCalendarToggle')?.style.setProperty('display', 'none', 'important');
                        studyCalendarHomeBtn?.setAttribute('hidden', '');
                        window.hideStudyCalendar?.();
                    }
                });
            });
        }
        studyCalendarHomeBtn?.addEventListener('click', () => {
            document.body.dataset.studyCalendarContext = 'my-courses';
            document.getElementById('studyCalendarToggle')?.style.setProperty('display', 'flex', 'important');
            window.showStudentCalendar?.();
        });

        if (levelSelect) {
            levelSelect.addEventListener('change', renderCourseCards);
        }

        if (languageSelect) {
            languageSelect.addEventListener('change', () => {
                syncAvailableLevelOptions();
                renderCourseCards();
            });
        }
    }

    // ========== SLIDER ALEATÓRIO COM LOOP INFINITO E PREVIEW LATERAL ==========
    const ALL_SLIDES = [
        { course: 'analista-dados', img: 'cursos/portugues/trilha/analista-dados/slides.png', title: 'Analista de Dados', desc: 'Trilha completa com Excel, SQL, Power BI, Tableau, Estatística, Python e Git' },
        { course: 'analista-datos', img: 'cursos/espanhol/trilha/analista-datos/slides.png', title: 'Analista de Datos', desc: 'Ruta completa de análisis de datos con hojas de cálculo, SQL, Power BI, estadística, Python y control de versiones' },
        { course: 'data-analyst', img: 'cursos/ingles/trilha/data-analyst/slides.png', title: 'Data Analyst', desc: 'Complete English track with Excel, SQL, Power BI, Tableau, Statistics, Python and Git' },
        { course: 'microsoft-excel', img: 'cursos/portugues/trilha/microsoft-excel/slides.png', title: 'Microsoft Excel', desc: 'Aprenda Excel do nível básico ao avançado' },
        { course: 'microsoft-excel-en', img: 'cursos/ingles/trilha/microsoft-excel/slides.png', title: 'Microsoft Excel', desc: 'English Excel track with study techniques, typing practice, formulas, functions, charts and advanced analysis' },
        { course: 'microsoft-excel-es', img: 'cursos/espanhol/trilha/microsoft-excel/slides.png', title: 'Microsoft Excel', desc: 'Ruta en español de Excel con técnicas de estudio, mecanografía, fórmulas, funciones, gráficos y análisis avanzado' },
        { course: 'power-bi', img: 'cursos/portugues/trilha/power-bi/slides.png', title: 'Power BI', desc: 'Aprenda Power BI com modelagem, DAX, visualização e publicação de relatórios' },
        { course: 'power-bi-en', img: 'cursos/ingles/trilha/power-bi/slides.png', title: 'Power BI', desc: 'English-language Power BI track covering foundations, Power Query, data modeling, DAX, reports, and sharing' },
        { course: 'power-bi-es', img: 'cursos/espanhol/trilha/power-bi/slides.png', title: 'Power BI', desc: 'Ruta en español de Power BI con preparación de datos, modelado, DAX, visualizaciones y publicación' },
        { course: 'enem', img: 'cursos/portugues/ensino-medio/enem/slides.png', title: 'ENEM', desc: 'Preparação completa para o Exame Nacional do Ensino Médio' },
        { course: 'accounting', img: 'cursos/ingles/graduacao/accounting/slides.png', title: 'Accounting', desc: 'Financial accounting, management, taxation, auditing and business analysis' },
        { course: 'engenharia_computacao', img: 'cursos/portugues/graduacao/engenharia-computacao/slides.png', title: 'Engenharia de Computação', desc: 'Hardware, software, sistemas embarcados e automação' },
        { course: 'administracao', img: 'cursos/portugues/graduacao/administracao/slides.png', title: 'Administração', desc: 'Gestão de pessoas, finanças, marketing e estratégia' },
        { course: 'engenharia-producao', img: 'cursos/portugues/graduacao/engenharia-producao/slides.png', title: 'Engenharia de Produção', desc: 'Otimização de processos, logística, qualidade e sustentabilidade' },
        { course: 'gestao-publica', img: 'cursos/portugues/graduacao/gestao-publica/slides.png', title: 'Gestão Pública', desc: 'Administração pública, políticas públicas, gestão financeira e ética' },
        { course: 'matematica', img: 'cursos/portugues/graduacao/matematica/slides.png', title: 'Matemática', desc: 'Raciocínio lógico, álgebra, cálculo e fundamentos matemáticos' },
        { course: 'pedagogia', img: 'cursos/portugues/graduacao/pedagogia/slides.png', title: 'Pedagogia', desc: 'Formação de educadores, gestão escolar e práticas pedagógicas' },
        { course: 'letras', img: 'cursos/portugues/graduacao/letras/slides.png', title: 'Letras', desc: 'Língua, literatura, linguística e ensino de português' },
        { course: 'biologia', img: 'cursos/portugues/graduacao/biologia/slides.png', title: 'Biologia', desc: 'Fundamentos biológicos, pedagogia e práticas para o ensino de ciências' },
        { course: 'ciencia-da-computacao', img: 'cursos/portugues/graduacao/ciencia-computacao/slides.png', title: 'Ciência da Computação', desc: 'Algoritmos, programação, sistemas e fundamentos da computação' },
        { course: 'ciencias-de-la-computacion', img: 'cursos/espanhol/graduacao/ciencias-de-la-computacion/slides.png', title: 'Ciencias de la Computación', desc: 'Licenciatura en algoritmos, programación, matemáticas y sistemas computacionales' },
        { course: 'ciencia-de-dados-bacharelado', img: 'cursos/portugues/graduacao/ciencia-de-dados/slides.png', title: 'Ciência de Dados (Bacharelado)', desc: 'Programação, estatística, machine learning e análise de dados' },
        { course: 'computer-science', img: 'cursos/ingles/graduacao/computer-science/slides.png', title: 'Computer Science', desc: 'Full Computer Science curriculum in English' },
        { course: 'fisica', img: 'cursos/portugues/graduacao/fisica/slides.png', title: 'Física', desc: 'Fundamentos físicos, matemáticos e práticas para o ensino' },
        { course: 'letras-portugues', img: 'cursos/portugues/graduacao/letras-portugues/slides.png', title: 'Letras – Habilitação em Língua Portuguesa', desc: 'Linguística, literatura, gramática e ensino de português' },
        { course: 'matematica-licenciatura', img: 'cursos/portugues/graduacao/matematica-licenciatura/slides.png', title: 'Matemática (Licenciatura)', desc: 'Formação pedagógica e aprofundamento em conteúdos matemáticos' },
        { course: 'matematica-em-espanhol', img: 'cursos/espanhol/graduacao/matematicas/slides.png', title: 'Matemáticas en Español', desc: 'Licenciatura en álgebra, cálculo, geometría y didáctica matemática' },
        { course: 'math', img: 'cursos/ingles/graduacao/math/slides.png', title: 'Mathematics', desc: 'Complete Mathematics curriculum in English' },
        { course: 'processos-gerenciais', img: 'cursos/portugues/graduacao/processos-gerenciais/slides.png', title: 'Processos Gerenciais', desc: 'Gestão de processos, pessoas, finanças e estratégia' },
        { course: 'quimica', img: 'cursos/portugues/graduacao/quimica/slides.png', title: 'Química', desc: 'Fundamentos químicos, pedagógicos e práticas para o ensino' },
        { course: 'tecnologia-informacao', img: 'cursos/portugues/graduacao/tecnologia-informacao/slides.png', title: 'Tecnologia da Informação', desc: 'Programação, sistemas, redes, segurança e gestão de TI' },
        { course: 'espcex', img: 'cursos/portugues/ensino-medio/espcex/slides.png', title: 'EsPCEx', desc: 'Preparação completa para o concurso da Escola Preparatória de Cadetes do Exército' },
        { course: 'ciencia_de_dados', img: 'cursos/portugues/pos-graduacao/ciencia-de-dados/slides.png', title: 'Ciência de Dados (Pós)', desc: 'Análise de dados, estatística aplicada e reprodução de pesquisas' },
        { course: 'computacao_grafica', img: 'cursos/portugues/pos-graduacao/computacao-grafica/slides.png', title: 'Computação Gráfica', desc: 'Renderização, modelagem, GPU, OpenGL e ray tracing' },
        { course: 'cybersecurity', img: 'cursos/portugues/pos-graduacao/cybersecurity/slides.png', title: 'CyberSecurity', desc: 'Segurança cibernética, testes de invasão, engenharia reversa e conformidade' },
        { course: 'desenvolvimento_web', img: 'cursos/portugues/pos-graduacao/desenvolvimento-web/slides.png', title: 'Desenvolvimento Web', desc: 'HTML, CSS, JavaScript, React, Node.js e TypeScript' },
        { course: 'devops', img: 'cursos/portugues/pos-graduacao/devops/slides.png', title: 'DevOps', desc: 'Automação, CI/CD, containers, orquestração e infraestrutura como código' },
        { course: 'embarcados', img: 'cursos/portugues/pos-graduacao/embarcados/slides.png', title: 'Embarcados', desc: 'Microeletrônica, sistemas em tempo real, FPGA e IoT' },
        { course: 'portugues-brasileiro', img: 'cursos/ingles/idiomas/portugues-brasileiro/slides.png', title: 'Brazilian Portuguese', desc: 'Complete Portuguese course from A1 to C2 for English speakers' },
        { course: 'espanhol', img: 'cursos/portugues/idiomas/espanhol/slides.png', title: 'Espanhol', desc: 'Curso completo do nível A1 ao C2 para falantes de português' },
        { course: 'ingles', img: 'cursos/portugues/idiomas/ingles/slides.png', title: 'Inglês', desc: 'Curso completo do nível A1 ao C2 para falantes de português' },
        { course: 'japones-ingles', img: 'cursos/ingles/idiomas/japones-ingles/slides.png', title: 'Japanese (for English Speakers)', desc: 'Complete Japanese course from zero to intermediate for English speakers' },
        { course: 'japones', img: 'cursos/portugues/idiomas/japones/slides.png', title: 'Japonês', desc: 'Curso completo de japonês do zero com Hiragana, Katakana e prática com animes' },
        { course: 'espanhol-ingles', img: 'cursos/ingles/idiomas/espanhol-ingles/slides.png', title: 'Spanish (for English Speakers)', desc: 'Complete Spanish course from A1 to C2 for English speakers' }
    ];

    let sliderCurrentIndex = 0;
    let sliderInterval = null;
    const SLIDER_AUTO_PLAY_DELAY = 5000;
    const SLIDER_PEEK = 10;
    const SLIDER_SLIDE_WIDTH = 100 - 2 * SLIDER_PEEK;

    function getRandomSlides(count = 5) {
        const shuffled = [...ALL_SLIDES];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled.slice(0, count);
    }

    function createSlideElement(slide, index) {
        const slideDiv = document.createElement('div');
        slideDiv.className = 'home-slide';
        slideDiv.dataset.course = slide.course;
        const link = document.createElement('a');
        link.href = '#';
        link.className = 'home-slide-link';
        link.dataset.course = slide.course;
        const img = document.createElement('img');
        img.src = slide.img;
        img.alt = `${slide.title} - Universidade Livre`;
        img.loading = index === 1 ? 'eager' : 'lazy';
        img.decoding = 'async';
        if (index === 1) img.fetchPriority = 'high';
        const overlay = document.createElement('div');
        overlay.className = 'home-slide-overlay';
        overlay.innerHTML = `<h3>${escapeHtml(slide.title)}</h3><p>${escapeHtml(slide.desc)}</p>`;
        link.appendChild(img);
        link.appendChild(overlay);
        slideDiv.appendChild(link);
        return slideDiv;
    }

    function renderRandomSlides() {
        const track = document.querySelector('.home-slider-track');
        if (!track) return;

        const originals = getRandomSlides(5);
        if (originals.length === 0) return;

        const slidesWithClones = [
            { ...originals[originals.length - 1], isClone: true, originalIndex: originals.length - 1 },
            ...originals.map((s, i) => ({ ...s, isClone: false, originalIndex: i })),
            { ...originals[0], isClone: true, originalIndex: 0 }
        ];

        track.innerHTML = '';
        slidesWithClones.forEach((slide, idx) => {
            const slideDiv = createSlideElement(slide, idx);
            if (slide.isClone) {
                slideDiv.classList.add('clone');
            }
            track.appendChild(slideDiv);
        });

        window._sliderClones = slidesWithClones;

        setupSlider();
        setupSliderLinks();
        goToSlide(1, true);
    }

    function goToSlide(index, instant = false) {
        const track = document.querySelector('.home-slider-track');
        if (!track) return;
        const slides = track.querySelectorAll('.home-slide');
        const totalVisual = slides.length;
        if (totalVisual === 0) return;

        if (index < 0) index = totalVisual - 1;
        if (index >= totalVisual) index = 0;

        const translate = SLIDER_PEEK - index * SLIDER_SLIDE_WIDTH;
        track.style.transition = instant ? 'none' : 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
        track.style.transform = `translateX(${translate}%)`;

        const realIndex = index - 1;
        const dots = document.querySelectorAll('.home-slider-dots .dot');
        dots.forEach((dot, i) => dot.classList.toggle('active', i === realIndex));

        if (index === 0) {
            setTimeout(() => goToSlide(totalVisual - 2, true), 500);
        } else if (index === totalVisual - 1) {
            setTimeout(() => goToSlide(1, true), 500);
        }

        sliderCurrentIndex = index;
    }

    function nextSlide() {
        goToSlide(sliderCurrentIndex + 1);
    }

    function prevSlide() {
        goToSlide(sliderCurrentIndex - 1);
    }

    function startSliderAutoPlay() {
        if (sliderInterval) stopSliderAutoPlay();
        sliderInterval = setInterval(nextSlide, SLIDER_AUTO_PLAY_DELAY);
    }

    function stopSliderAutoPlay() {
        if (sliderInterval) {
            clearInterval(sliderInterval);
            sliderInterval = null;
        }
    }

    function setupSlider() {
        const track = document.querySelector('.home-slider-track');
        if (!track) return;
        const slides = track.querySelectorAll('.home-slide');
        if (slides.length === 0) return;

        const dotsContainer = document.querySelector('.home-slider-dots');
        if (dotsContainer) {
            dotsContainer.innerHTML = '';
            const totalOriginals = slides.length - 2;
            for (let i = 0; i < totalOriginals; i++) {
                const dot = document.createElement('span');
                dot.className = 'dot' + (i === 0 ? ' active' : '');
                dot.dataset.index = i;
                dot.addEventListener('click', () => {
                    goToSlide(i + 1);
                });
                dotsContainer.appendChild(dot);
            }
        }

        const prevBtn = document.querySelector('.home-slider-prev');
        const nextBtn = document.querySelector('.home-slider-next');
        if (prevBtn) {
            const newPrev = prevBtn.cloneNode(true);
            prevBtn.parentNode.replaceChild(newPrev, prevBtn);
            newPrev.addEventListener('click', prevSlide);
        }
        if (nextBtn) {
            const newNext = nextBtn.cloneNode(true);
            nextBtn.parentNode.replaceChild(newNext, nextBtn);
            newNext.addEventListener('click', nextSlide);
        }

        goToSlide(1, true);
        startSliderAutoPlay();

        const container = document.querySelector('.home-slider-container');
        if (container) {
            container.removeEventListener('mouseenter', stopSliderAutoPlay);
            container.removeEventListener('mouseleave', startSliderAutoPlay);
            container.addEventListener('mouseenter', stopSliderAutoPlay);
            container.addEventListener('mouseleave', startSliderAutoPlay);
        }
    }

    function setupSliderLinks() {
        const links = document.querySelectorAll('.home-slide-link');
        links.forEach(link => {
            link.removeEventListener('click', handleSlideClick);
            link.addEventListener('click', handleSlideClick);
        });
    }

    function handleSlideClick(e) {
        e.preventDefault();
        const courseId = this.dataset.course;
        if (courseId && typeof window.openCourse === 'function') {
            window.openCourse(courseId);
        } else {
            console.warn('[Slider] Curso não encontrado.');
        }
    }

    // ========== ABRIR CURSO ==========
    window.openCourse = async function(courseId) {
        if (!courseId) {
            console.error('[openCourse] courseId não fornecido');
            return;
        }
        console.log('[openCourse] Tentando abrir curso:', courseId);
        try {
            if (!playerInitializationPromise) {
                playerInitializationPromise = initializePlayers();
            }
            const courseData = await loadCourseData(courseId);
            if (!courseData) {
                console.error('[openCourse] Dados do curso não carregados para:', courseId);
                alert(t('course_data_load_error'));
                return;
            }
            const courseInfo = allCourses.find(c => c.id === courseId);
            currentCourseDetails = courseInfo
                ? { ...courseInfo, bio: courseInfo.bio || courseData.bio }
                : {
                    id: courseId,
                    name: courseData.name,
                    bio: courseData.bio,
                    courseLevel: courseData.type === 'Bacharelado' ? 'graduacao' : (courseData.type === 'Pós-graduação' ? 'pos-graduacao' : 'ensino-medio')
                };
            currentCourse = courseId;
            document.body.dataset.course = courseId;
            const studyCalendarToggle = document.getElementById('studyCalendarToggle');
            studyCalendarToggle?.style.setProperty('display', 'flex', 'important');
            studyCalendarToggle?.setAttribute('aria-hidden', 'false');
            document.getElementById('courseView')?.classList.remove('lesson-open');
            const backToDisciplineBtn = document.getElementById('backToDisciplineBtn');
            if (backToDisciplineBtn) backToDisciplineBtn.hidden = true;
            window.UniversidadeLivreAnalytics?.course(courseId, currentCourseDetails.name || courseData.name);
            initCourse(courseData);
            const homeScreen = document.getElementById("homeScreen");
            const courseView = document.getElementById("courseView");
            const homeFilters = document.getElementById('homeFilters');
            const slider = document.getElementById('homeSlider');

            if (slider) {
                slider.style.display = 'none';
                stopSliderAutoPlay();
            }

            homeScreen.style.transition = 'opacity 0.4s ease, transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
            homeScreen.style.opacity = '0';
            homeScreen.style.transform = 'scale(0.96)';

            setTimeout(() => {
                homeScreen.style.display = 'none';
                if (homeFilters) homeFilters.style.display = 'none';

                courseView.style.display = 'block';
                courseView.style.opacity = '0';
                courseView.style.transform = 'translateY(24px)';
                courseView.classList.add('active');

                void courseView.offsetHeight;

                courseView.style.transition = 'opacity 0.5s ease, transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
                courseView.style.opacity = '1';
                courseView.style.transform = 'translateY(0)';
            }, 400);

            loadTeamAndContributors(courseId);
            if (window.setCurrentCourseForHelp) window.setCurrentCourseForHelp(courseId);
            await loadLibraryBooks();
            await loadBooksForCourse(courseId);
            if (window.CursorTimeset) {
                window.CursorTimeset.registerGraduationEntry(courseId);
            }
            if (practiceTabButton) practiceTabButton.style.display = 'inline-flex';
            if (practiceTabContent) practiceTabContent.style.display = 'block';
            const currentLesson = lessons[currentLessonId];
            if (currentLesson && currentLesson.videos[0]) currentDiscipline = currentLesson.videos[0].title.split(' - ')[0];
            else {
                const books = await loadBooksForCourse(courseId);
                if (books && books.length > 0) {
                    for (let stage of stagesData) {
                        for (let disc of stage.disciplines) {
                            if (books.some(book => normalize(book.discipline) === normalize(disc.name))) {
                                currentDiscipline = disc.name;
                                break;
                            }
                        }
                        if (currentDiscipline) break;
                    }
                }
                if (!currentDiscipline && stagesData[0]?.disciplines[0]) currentDiscipline = stagesData[0].disciplines[0].name;
            }
            if (!currentDiscipline) {
                currentDiscipline = ensureCurrentDiscipline();
            }
            persistCommunityStudyContext();
            if (window.renderCourseIntroCard) {
                await window.renderCourseIntroCard(courseId, currentCourseDetails);
            }
            renderUnifiedCourseContent();
            expandCurrentLessonInUnifiedContent();
            renderCurrentLessonPanel();
            activeTab = 'bibliografia';
            activateTab('bibliografia');
            updateNotificationPosition();
            updatePracticeTabVisibility();
            renderProgressChart();
            setTimeout(() => {
                if (typeof window.applyTranslations === 'function') window.applyTranslations();
            }, 100);
        } catch (error) {
            console.error('[openCourse] Erro ao abrir curso:', error);
            alert(t('course_open_error'));
        }
    };

    window.showCurrentCourseStudyCalendar = function () {
        if (!currentCourse || !lessons.length) return false;
        window.showStudyCalendar?.(
            currentCourse,
            currentCourseDetails?.name || getCourseName(currentCourse),
            lessons
        );
        return true;
    };

    // ========== VOLTAR PARA HOME ==========
    function backToHome() {
        stopAllMedia({ resetPlaybackPosition: true });
        window.finishFloatingMedia?.();
        if (window.CursorTimeset) window.CursorTimeset.registerExit();
        window.hideStudyCalendar?.();
        delete document.body.dataset.course;
        delete document.body.dataset.studyCalendarContext;
        const studyCalendarToggle = document.getElementById('studyCalendarToggle');
        studyCalendarToggle?.style.setProperty('display', 'none', 'important');
        studyCalendarToggle?.setAttribute('aria-hidden', 'false');

        const homeScreen = document.getElementById("homeScreen");
        const courseView = document.getElementById("courseView");
        const homeFilters = document.getElementById('homeFilters');
        const slider = document.getElementById('homeSlider');

        courseView.style.transition = 'opacity 0.4s ease, transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
        courseView.style.opacity = '0';
        courseView.style.transform = 'translateY(20px)';

        setTimeout(() => {
            courseView.classList.remove('active');
            courseView.style.display = 'none';
            courseView.style.opacity = '1';
            courseView.style.transform = 'translateY(0)';

            if (homeScreen) {
                homeScreen.style.display = 'flex';
                homeScreen.style.opacity = '0';
                homeScreen.style.transform = 'scale(0.96)';
                void homeScreen.offsetHeight;
                homeScreen.style.transition = 'opacity 0.5s ease, transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
                homeScreen.style.opacity = '1';
                homeScreen.style.transform = 'scale(1)';
            }
            if (homeFilters) {
                homeFilters.style.display = 'flex';
                homeFilters.style.flexDirection = 'column';
                homeFilters.style.gap = '1rem';
            }
            if (slider) {
                slider.style.display = 'block';
                renderRandomSlides();
                startSliderAutoPlay();
            }
        }, 400);

        if (updateInterval) clearInterval(updateInterval);
    }

    // ========== FUNÇÕES DO CURSO ==========
    function convertStages(stagesDataRaw) {
        return stagesDataRaw.map(stage => ({
            name: stage.name,
            disciplines: stage.disciplines.map(discipline => ({
                name: discipline.name,
                type: discipline.type,
                bio: buildDisciplineBioText(discipline),
                videos: buildVideosFromDiscipline(discipline)
            }))
        }));
    }

    function buildDisciplineStudyGuidance(disciplineName) {
        const name = String(disciplineName || '').trim() || 'a disciplina';
        if (currentCourse === 'analista-datos') {
            return [
                `La disciplina ${name} combina fundamentos, práctica y revisión para desarrollar competencias aplicables al análisis de datos.`,
                'Cómo estudiarla: practica cada concepto con datos reales, explica tus decisiones y revisa los errores antes de avanzar.',
                'Consulta las lecturas recomendadas en español para ampliar los conceptos y reforzar los ejercicios de la disciplina.'
            ].join(' ');
        }
        return [
            `A disciplina ${name} combina fundamentos, prática e revisão contínua para que você entenda a base antes de avançar para exercícios e aplicações reais.`,
            'Como estudar do seu jeito: organize o conteúdo em tópicos, faça resumos com linguagem própria, resolva exemplos sem olhar a resposta e retorne ao material sempre que uma dúvida aparecer.',
            'Pesquisa na internet: complemente o estudo com vídeos didáticos, artigos, glossários e materiais acadêmicos para confirmar conceitos, exemplos e aplicações práticas.',
            'Biografia dos assuntos: relacione cada tema com sua origem, autores, contextos históricos e aplicações na vida real para construir uma visão mais ampla da matéria.',
            'Como estudar: foque em leitura guiada, exercícios progressivos, revisão em ciclos curtos e prática constante para transformar teoria em compreensão e memória.'
        ].join(' ');
    }

    function getDisciplineBioFallback(disciplineName) {
        const name = String(disciplineName || '').trim();
        if (!name) return '';
        return `${buildDisciplineStudyGuidance(name)}`;
    }

    function buildDisciplineBioText(discipline) {
        const baseBio = String(discipline?.bio || '').trim();
        const name = String(discipline?.name || '').trim();
        const guidance = buildDisciplineStudyGuidance(name);
        if (!baseBio) return guidance;
        if (currentCourse === 'analista-datos' || currentCourse === 'matematica-em-espanhol' || currentCourse === 'matematicas') return baseBio;
        if (baseBio.includes('Como estudar') || baseBio.includes('Pesquisa na internet') || baseBio.includes('Biografia dos assuntos')) {
            return baseBio;
        }
        return `${baseBio} ${guidance}`;
    }

    function buildVideosFromDiscipline(discipline) {
        let videos;
        if (discipline.type === 'external') {
            const duration = getDurationFromDiscipline(discipline) || 55;
            videos = [{
                id: 'external',
                title: discipline.name,
                url: discipline.externalUrl,
                platform: discipline.platformName,
                type: 'external',
                watched: false,
                time: 0,
                duration
            }];
        } else if (discipline.type === 'typing') {
            const duration = getDurationFromDiscipline(discipline) || 30;
            videos = [{
                id: 'typing',
                title: discipline.name,
                typingCourseUrl: discipline.typingCourseUrl,
                typingCourseUrls: discipline.typingCourseUrls,
                typingLayoutUrl: discipline.typingLayoutUrl,
                typingLayoutUrls: discipline.typingLayoutUrls,
                type: 'typing',
                watched: false,
                time: 0,
                duration
            }];
        } else if (discipline.type === 'exercise') {
            const duration = getDurationFromDiscipline(discipline) || 30;
            videos = [{ id: 'exercise', title: discipline.name, type: 'exercise', description: discipline.description || t('exercise_lesson_desc'), exerciseType: discipline.exerciseType || 'practice', watched: false, time: 0, duration: duration }];
        } else {
            const directVideoUrls = Array.isArray(discipline.videoUrls)
                ? discipline.videoUrls.filter(url => typeof url === 'string' && url.trim())
                : [];
            videos = directVideoUrls.length
                ? directVideoUrls.map((url, idx) => ({
                    id: discipline.videoIds?.[idx] || `media-${idx + 1}`,
                    title: `${discipline.name} - Aula ${idx + 1}`,
                    url: url.trim(),
                    duration: 10 + (idx % 25) + 5,
                    watched: false,
                    time: 0
                }))
                : buildVideosFromIds(discipline.videoIds, discipline.name);
        }
        const videosWithCards = addMemoryCardsToVideos(videos, discipline.memoryCards, discipline.name);
        return addArticlesToVideos(videosWithCards, discipline.articles, discipline.name);
    }

    function buildVideosFromIds(ids, baseTitle) {
        return ids.map((id, idx) => ({ id, title: `${baseTitle} - Aula ${idx+1}`, url: `https://www.youtube.com/embed/${id}`, duration: 10 + (idx % 25) + 5, watched: false, time: 0 }));
    }

    function addMemoryCardsToVideos(videos, memoryCards, disciplineName) {
        if (memoryCards === undefined) return videos;
        if (!Array.isArray(memoryCards)) {
            throw new Error(`Lista de cards de memorização inválida na disciplina ${disciplineName}.`);
        }
        if (memoryCards.length === 0) return videos;

        const cardsByVideoId = new Map();
        const cardIds = new Set();
        memoryCards.forEach(card => {
            const beforeVideoId = typeof card?.beforeVideoId === 'string' ? card.beforeVideoId.trim() : '';
            const afterVideoId = typeof card?.afterVideoId === 'string' ? card.afterVideoId.trim() : '';
            if (
                !card
                || typeof card.id !== 'string'
                || !card.id.trim()
                || Boolean(beforeVideoId) === Boolean(afterVideoId)
                || typeof card.title !== 'string'
                || !card.title.trim()
                || typeof card.hint !== 'string'
                || !card.hint.trim()
                || typeof card.answer !== 'string'
                || !card.answer.trim()
                || typeof card.details !== 'string'
                || !card.details.trim()
            ) {
                throw new Error(`Card de memorização inválido na disciplina ${disciplineName}.`);
            }
            if (cardIds.has(card.id)) {
                throw new Error(`ID de card de memorização duplicado na disciplina ${disciplineName}: ${card.id}`);
            }
            const referenceVideoId = beforeVideoId || afterVideoId;
            if (!videos.some(video => video.id === referenceVideoId)) {
                throw new Error(`Item de referência do card não encontrado na disciplina ${disciplineName}: ${referenceVideoId}`);
            }
            cardIds.add(card.id);
            const placements = cardsByVideoId.get(referenceVideoId) || { before: [], after: [] };
            placements[beforeVideoId ? 'before' : 'after'].push(card);
            cardsByVideoId.set(referenceVideoId, placements);
        });

        return videos.flatMap(video => {
            const placements = cardsByVideoId.get(video.id) || { before: [], after: [] };
            const createMemoryCard = card => ({
                id: `memory-card:${card.id}`,
                title: `${disciplineName} - ${card.title}`,
                type: 'memory-card',
                cardTitle: card.title,
                hint: card.hint,
                answer: card.answer,
                details: card.details,
                duration: 0,
                watched: false,
                time: 0
            });
            return [
                ...placements.before.map(createMemoryCard),
                video,
                ...placements.after.map(createMemoryCard)
            ];
        });
    }

    function addArticlesToVideos(videos, articles, disciplineName) {
        if (articles === undefined) return videos;
        if (!Array.isArray(articles)) {
            throw new Error(`Lista de artigos inválida na disciplina ${disciplineName}.`);
        }
        if (articles.length === 0) return videos;

        const articlesByVideoId = new Map();
        const articleIds = new Set();
        articles.forEach(article => {
            const beforeVideoId = typeof article?.beforeVideoId === 'string' ? article.beforeVideoId.trim() : '';
            const afterVideoId = typeof article?.afterVideoId === 'string' ? article.afterVideoId.trim() : '';
            if (
                !article
                || typeof article.id !== 'string'
                || !article.id.trim()
                || Boolean(beforeVideoId) === Boolean(afterVideoId)
                || typeof article.title !== 'string'
                || !article.title.trim()
                || typeof article.relatedVideoTitle !== 'string'
                || !article.relatedVideoTitle.trim()
                || typeof article.sourceUrl !== 'string'
                || !isValidUrl(article.sourceUrl)
                || typeof article.summary !== 'string'
                || !article.summary.trim()
                || !Array.isArray(article.sections)
                || article.sections.length === 0
            ) {
                throw new Error(`Artigo inválido na disciplina ${disciplineName}.`);
            }
            if (articleIds.has(article.id)) {
                throw new Error(`ID de artigo duplicado na disciplina ${disciplineName}: ${article.id}`);
            }
            const referenceVideoId = beforeVideoId || afterVideoId;
            if (!videos.some(video => video.id === referenceVideoId)) {
                throw new Error(`Item de referência do artigo não encontrado na disciplina ${disciplineName}: ${referenceVideoId}`);
            }
            articleIds.add(article.id);
            const placements = articlesByVideoId.get(referenceVideoId) || { before: [], after: [] };
            placements[beforeVideoId ? 'before' : 'after'].push(article);
            articlesByVideoId.set(referenceVideoId, placements);
        });

        return videos.flatMap(video => {
            const placements = articlesByVideoId.get(video.id) || { before: [], after: [] };
            const createArticle = article => ({
                id: `article:${article.id}`,
                title: `${disciplineName} - ${article.title}`,
                type: 'article',
                article,
                duration: article.readingTimeMinutes,
                watched: false,
                time: 0
            });
            return [
                ...placements.before.map(createArticle),
                video,
                ...placements.after.map(createArticle)
            ];
        });
    }

    function initCourse(courseData) {
        legacyProgressOrders = Array.isArray(courseData.legacyProgressOrders)
            ? courseData.legacyProgressOrders
            : [];
        stagesData = convertStages(courseData.stages);
        activeStageIndex = 0;
        const contentList = document.getElementById('unifiedContentList');
        if (contentList) delete contentList.dataset.stageSelected;
        rebuildDataStructures();
    }

    function rebuildDataStructures() {
        allVideosFlat = [];
        stagesData.forEach((stage, sIdx) => {
            stage.disciplines.forEach((disc, dIdx) => {
                disc.videos.forEach((video, vIdx) => allVideosFlat.push({ ...video, stageIdx: sIdx, disciplineIdx: dIdx, videoIdx: vIdx }));
            });
        });
        lessons = groupVideosIntoLessons(allVideosFlat, 60, 18);
        disciplineLessonsMap.clear();
        disciplineToLessonsMap.clear();
        stagesData.forEach((stage, sIdx) => {
            stage.disciplines.forEach(discipline => {
                const indices = [];
                lessons.forEach((l, idx) => {
                    if (l.videos.some(v => v.disciplineIdx === stage.disciplines.indexOf(discipline) && v.stageIdx === sIdx)) {
                        indices.push(idx);
                    }
                });
                disciplineLessonsMap.set(discipline.name, indices);
                disciplineToLessonsMap.set(discipline.name, indices);
            });
        });
        loadProgressForCourse(currentCourse);
        renderUnifiedCourseContent();
        renderCurrentLessonPanel();
    }

    function groupVideosIntoLessons(videos, targetMin = 60, tolerance = 18) {
        const lessons = [];
        let current = { videos: [], totalDuration: 0 };
        for (let v of videos) {
            const dur = v.duration;
            const currentContext = current.videos[0];
            const sameDiscipline = !currentContext ||
                (currentContext.stageIdx === v.stageIdx && currentContext.disciplineIdx === v.disciplineIdx);
            if (sameDiscipline && current.totalDuration + dur <= targetMin + tolerance) {
                current.videos.push(v);
                current.totalDuration += dur;
            } else {
                if (current.videos.length) lessons.push({ ...current, id: lessons.length, completed: false, unlocked: lessons.length === 0 });
                current = { videos: [v], totalDuration: dur };
            }

        }
        if (current.videos.length) lessons.push({ ...current, id: lessons.length, completed: false, unlocked: lessons.length === 0 });
        for (let i = 1; i < lessons.length; i++) lessons[i].unlocked = false;
        return lessons;
    }

    window.getStudyCalendarCourses = function() {
        return allCourses
            .filter(course => isCourseTrackedInProgress(course.id))
            .map(course => ({ id: course.id, name: course.name }));
    };

    window.getStudyCalendarDisciplines = function() {
        return stagesData.flatMap(stage => stage.disciplines || [])
            .filter(discipline => isDisciplineUnlocked(discipline.name))
            .map(discipline => ({
                id: discipline.name,
                name: discipline.name,
                lessons: (disciplineLessonsMap.get(discipline.name) || [])
                    .map(index => lessons[index])
                    .filter(Boolean)
            }));
    };

    window.loadStudyCalendarCourse = async function(courseId) {
        const courseData = await loadCourseData(courseId);
        if (!courseData) throw new Error('Não foi possível carregar o curso.');
        const courseInfo = allCourses.find(course => course.id === courseId);
        const temporaryStages = convertStages(courseData.stages);
        const disciplines = [];
        const videos = [];
        const disciplineIsUnlocked = (stageIndex, disciplineIndex) => {
            if (isExamExemptUser()) return true;
            const stage = temporaryStages[stageIndex];
            const previousStageComplete = temporaryStages
                .slice(0, stageIndex)
                .every(previous => previous.disciplines.every(item =>
                    isDisciplineRequirementSatisfiedForCourse(courseId, item.name)
                ));
            const previousDisciplinesComplete = stage.disciplines
                .slice(0, disciplineIndex)
                .every(item => isDisciplineRequirementSatisfiedForCourse(courseId, item.name));
            return previousStageComplete && previousDisciplinesComplete;
        };
        temporaryStages.forEach((stage, stageIndex) => stage.disciplines.forEach((discipline, disciplineIndex) => {
            if (!disciplineIsUnlocked(stageIndex, disciplineIndex)) return;
            const disciplineVideos = discipline.videos.map(video => ({
                ...video,
                stageIdx: stageIndex,
                disciplineIdx: disciplineIndex
            }));
            const disciplineLessons = groupVideosIntoLessons(disciplineVideos, 60, 18);
            disciplineLessons.forEach((lesson, index) => { lesson.id = index; });
            disciplines.push({
                id: `${stageIndex}-${disciplineIndex}`,
                name: discipline.name,
                lessons: disciplineLessons
            });
            videos.push(...disciplineVideos);
        }));
        return {
            id: courseId,
            name: courseInfo?.name || courseData.name || courseId,
            lessons: groupVideosIntoLessons(videos, 60, 18),
            disciplines
        };
    };

    function isDisciplineRequirementSatisfiedForCourse(courseId, disciplineName) {
        if (isExamExemptUser()) return true;
        return getDisciplineExamState(courseId, disciplineName).passed;
    }

    const COURSE_PROGRESS_ENDPOINT = '/api/course-progress.php';
    const COURSE_PROGRESS_CLIENT_KEY = 'ulivre_course_progress_client_id';
    let courseProgressPostTimer = null;

    function getCourseProgressClientId() {
        let clientId = localStorage.getItem(COURSE_PROGRESS_CLIENT_KEY);
        if (!/^[a-f0-9]{32}$/.test(clientId || '')) {
            const bytes = new Uint8Array(16);
            if (window.crypto?.getRandomValues) window.crypto.getRandomValues(bytes);
            else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
            clientId = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
            localStorage.setItem(COURSE_PROGRESS_CLIENT_KEY, clientId);
        }
        return clientId;
    }

    function applyCourseProgressData(courseId, data) {
        if (!data || typeof data !== 'object') return false;

        if (Array.isArray(data.watchedVideoKeys)) {
            const watchedKeys = new Set(data.watchedVideoKeys.filter(id => typeof id === 'string'));
            getVideoProgressKeys(allVideosFlat).forEach((id, idx) => {
                allVideosFlat[idx].watched = watchedKeys.has(id);
            });
        } else if (Array.isArray(data.watchedMap)) {
            data.watchedMap.forEach((watched, idx) => {
                if (allVideosFlat[idx]) allVideosFlat[idx].watched = watched === true;
            });
        }

        if (Array.isArray(data.videoPositions)) {
            data.videoPositions.forEach((position, idx) => {
                if (allVideosFlat[idx] && Number.isFinite(position)) {
                    allVideosFlat[idx].time = Math.max(0, position);
                }
            });
        }

        if (Number.isInteger(data.currentLessonId) && lessons[data.currentLessonId]) {
            currentLessonId = data.currentLessonId;
        }
        if (Number.isInteger(data.currentVideoInLesson)
            && lessons[currentLessonId]?.videos[data.currentVideoInLesson]) {
            currentVideoInLesson = data.currentVideoInLesson;
        }
        if (Array.isArray(data.completedLessons)) {
            lessons.forEach((lesson, idx) => {
                lesson.completed = data.completedLessons[idx] === true;
            });
        }
        syncVideosWatched();
        refreshLessonUnlocks();
        return true;
    }

    async function getServerCourseProgress(courseId) {
        const clientId = getCourseProgressClientId();
        const response = await fetch(
            `${COURSE_PROGRESS_ENDPOINT}?client_id=${encodeURIComponent(clientId)}&course_id=${encodeURIComponent(courseId)}`,
            { headers: { Accept: 'application/json' }, cache: 'no-store' }
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        return payload.progress || null;
    }

    function postServerCourseProgress(progress, keepalive = false) {
        const payload = JSON.stringify({
            client_id: getCourseProgressClientId(),
            course_id: currentCourse,
            progress
        });
        return fetch(COURSE_PROGRESS_ENDPOINT, {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: payload,
            cache: 'no-store',
            keepalive
        }).then(async response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.json();
        });
    }

    function queueServerCourseProgress(progress) {
        if (!progress || typeof progress !== 'object' || Array.isArray(progress) || Object.keys(progress).length === 0) {
            return;
        }
        const progressToSync = { ...progress };
        if (typeof progressToSync.time_updated !== 'string' || !Number.isFinite(Date.parse(progressToSync.time_updated))) {
            const timestamp = generateTimeSet();
            progressToSync.time_created = progressToSync.time_created || timestamp;
            progressToSync.time_updated = timestamp;
        }
        if (courseProgressPostTimer) clearTimeout(courseProgressPostTimer);
        courseProgressPostTimer = window.setTimeout(() => {
            courseProgressPostTimer = null;
            postServerCourseProgress(progressToSync).catch(error => {
                console.warn('[Progresso] Sincronização PHP indisponível; mantendo progresso local.', error);
            });
        }, 400);
    }

    function loadProgressForCourse(courseId) {
        const key = `ulivre_course_${courseId}`;
        const saved = localStorage.getItem(key);
        if (saved) {
            try {
                const data = JSON.parse(saved);
                let migratedLegacyProgress = false;
                if (Array.isArray(data.watchedVideoKeys)) {
                    const watchedKeys = new Set(data.watchedVideoKeys.filter(id => typeof id === 'string'));
                    getVideoProgressKeys(allVideosFlat).forEach((id, idx) => {
                        allVideosFlat[idx].watched = watchedKeys.has(id);
                    });
                } else {
                    const legacyOrder = legacyProgressOrders.find(order =>
                        Array.isArray(order?.videoIds)
                        && Array.isArray(data.watchedMap)
                        && order.videoIds.length === data.watchedMap?.length
                    );
                    if (legacyOrder) {
                        const watchedById = new Map(
                            legacyOrder.videoIds.map((id, idx) => [id, data.watchedMap[idx] === true])
                        );
                        allVideosFlat.forEach(video => {
                            video.watched = watchedById.get(video.id) === true;
                        });
                        migratedLegacyProgress = true;
                    } else {
                        data.watchedMap?.forEach((watched, idx) => {
                            if (allVideosFlat[idx]) allVideosFlat[idx].watched = watched;
                        });
                    }
                    if (Array.isArray(data.videoPositions)) {
                        data.videoPositions.forEach((position, idx) => {
                            if (allVideosFlat[idx] && Number.isFinite(position)) {
                                allVideosFlat[idx].time = Math.max(0, position);
                            }
                        });
                    }
                }
                if (migratedLegacyProgress) {
                    currentLessonId = lessons.findIndex(lesson => lesson.videos.some(video => !video.watched));
                    if (currentLessonId < 0) currentLessonId = 0;
                    currentVideoInLesson = lessons[currentLessonId]?.videos.findIndex(video => !video.watched) ?? 0;
                    if (currentVideoInLesson < 0) currentVideoInLesson = 0;
                } else {
                    if (data.currentLessonId !== undefined) currentLessonId = data.currentLessonId;
                    if (data.currentVideoInLesson !== undefined) currentVideoInLesson = data.currentVideoInLesson;
                }
                if (!lessons[currentLessonId]) currentLessonId = 0;
                if (!lessons[currentLessonId]?.videos[currentVideoInLesson]) currentVideoInLesson = 0;
                refreshLessonUnlocks();
                if (!lessons[currentLessonId]?.unlocked) {
                    currentLessonId = 0;
                    lessons.forEach((lesson, index) => {
                        if (lesson.unlocked) currentLessonId = index;
                    });
                    currentVideoInLesson = 0;
                }
            } catch (e) { console.error(`[Progresso] Erro ao parsear dados para ${courseId}:`, e); resetProgressForNewCourse(); }
        } else { resetProgressForNewCourse(); }

        getServerCourseProgress(courseId)
            .then(serverProgress => {
                if (!serverProgress) {
                    queueServerCourseProgress(JSON.parse(localStorage.getItem(key) || '{}'));
                    return;
                }
                let localProgress = {};
                try {
                    localProgress = JSON.parse(saved || '{}');
                } catch (_) {}
                const localUpdatedAt = Date.parse(localProgress.time_updated || '') || 0;
                const serverUpdatedAt = Date.parse(serverProgress.time_updated || '') || 0;
                if (serverUpdatedAt >= localUpdatedAt) {
                    localStorage.setItem(key, JSON.stringify(serverProgress));
                    applyCourseProgressData(courseId, serverProgress);
                    renderUnifiedCourseContent();
                    renderCurrentLessonPanel();
                } else {
                    queueServerCourseProgress(localProgress);
                }
            })
            .catch(error => {
                console.warn('[Progresso] Não foi possível consultar o progresso PHP; usando dados locais.', error);
            });
    }

    function getVideoProgressKeys(videos) {
        const occurrences = new Map();
        return videos.map(video => {
            const id = String(video.id);
            const occurrence = occurrences.get(id) || 0;
            occurrences.set(id, occurrence + 1);
            return `${id}:${occurrence}`;
        });
    }

    function resetProgressForNewCourse() {
        currentLessonId = 0;
        currentVideoInLesson = 0;
        allVideosFlat.forEach(v => v.watched = false);
        for (let i = 0; i < lessons.length; i++) { lessons[i].completed = false; lessons[i].unlocked = (i === 0); }
        notifiedDisciplines.clear();
        refreshLessonUnlocks();
    }

    function updatePracticeTabVisibility() {
        const practiceTab = document.getElementById('practiceTabBtn');
        if (!practiceTab) return;
        if (practiceTab.style.display !== 'inline-flex') {
            practiceTab.style.display = 'inline-flex';
        }
        if (currentCourse && !currentPracticeData && activeTab === 'pratica') {
            loadPracticeContent(currentCourse);
        }
    }

    function saveAllProgress() {
        if (!currentCourse) return;
        const watchedMap = allVideosFlat.map(v => v.watched);
        const progressKey = `ulivre_course_${currentCourse}`;
        let existing = {};
        try {
            const savedData = localStorage.getItem(progressKey);
            existing = savedData ? JSON.parse(savedData) : {};
        } catch (error) {
            console.warn(`[Progresso] Dados inválidos descartados para ${currentCourse}:`, error);
        }
        const now = generateTimeSet();
        const timeCreated = existing.time_created || now;
        const timeUpdated = now;
        const newData = {
            watchedMap,
            watchedVideoKeys: getVideoProgressKeys(allVideosFlat).filter((_, idx) => watchedMap[idx]),
            videoPositions: allVideosFlat.map(video => Number.isFinite(video.time) ? Math.max(0, video.time) : 0),
            completedLessons: lessons.map(lesson => lesson.completed === true),
            currentLessonId,
            currentVideoInLesson,
            time_created: timeCreated,
            time_updated: timeUpdated
        };
        localStorage.setItem(progressKey, JSON.stringify(newData));
        queueServerCourseProgress(newData);
        window.dispatchEvent(new CustomEvent('studyProgressUpdated', { detail: { courseId: currentCourse } }));
        syncCoursePointsToGameWallet();
        updateGlobalStats();
        updatePracticeTabVisibility();
        if (typeof renderProgressChart === 'function') renderProgressChart();
        if (document.getElementById('profileModal') && document.getElementById('profileModal').style.display === 'flex') {
            if (window.updateProfileModal) window.updateProfileModal();
        }
        checkCourseCompletion();
    }

    function saveProgressBeforeLeaving() {
        if (!currentCourse) return;

        let currentTime = null;
        if (videojsPlayer) {
            try {
                const time = videojsPlayer.currentTime();
                if (Number.isFinite(time)) currentTime = time;
            } catch (error) {
                console.warn('[Progresso] Não foi possível ler o tempo do Video.js.', error);
            }
        }
        if (currentTime === null && player && isPlayerReady) {
            try {
                const time = player.currentTime;
                if (Number.isFinite(time)) currentTime = time;
            } catch (error) {
                console.warn('[Progresso] Não foi possível ler o tempo do player.', error);
            }
        }
        if (currentTime === null) {
            const videoElement = document.querySelector('#videojs-player, #plyr-player video');
            const time = videoElement?.currentTime;
            if (Number.isFinite(time)) currentTime = time;
        }

        if (currentTime !== null) updateVideoProgress(currentTime);
        saveAllProgress();
        try {
            const progressKey = `ulivre_course_${currentCourse}`;
            const progress = JSON.parse(localStorage.getItem(progressKey) || '{}');
            const payload = JSON.stringify({
                client_id: getCourseProgressClientId(),
                course_id: currentCourse,
                progress
            });
            navigator.sendBeacon(
                COURSE_PROGRESS_ENDPOINT,
                new Blob([payload], { type: 'application/json' })
            );
        } catch (error) {
            console.warn('[Progresso] Não foi possível enviar o progresso ao encerrar.', error);
        }
    }

    window.addEventListener('beforeunload', saveProgressBeforeLeaving);
    window.addEventListener('pagehide', saveProgressBeforeLeaving);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') saveProgressBeforeLeaving();
    });

    function syncCoursePointsToGameWallet() {
        if (typeof window.syncAllCoursePointsToWallet === 'function') {
            window.syncAllCoursePointsToWallet();
        } else if (typeof window.updateProfileModal === 'function') {
            window.updateProfileModal();
        }
    }

    function updateGlobalStats() {
        let total = allVideosFlat.length, watched = allVideosFlat.filter(v => v.watched).length;
        let percent = total ? Math.floor((watched / total) * 100) : 0;
        const homeScreen = document.getElementById('homeScreen');
        if (homeScreen) {
            const courseCards = homeScreen.querySelectorAll('.course-card');
            courseCards.forEach(card => {
                if (card.dataset.course === currentCourse) {
                    const fillElem = card.querySelector('.course-progress-fill');
                    const percentElem = card.querySelector('.course-progress-percent');
                    if (fillElem) fillElem.style.width = `${percent}%`;
                    if (percentElem) percentElem.innerText = `${percent}%`;
                }
            });
        }
        const activity = window.CursorTimeset?.getPlatformActivitySummary?.() || { totalSeconds: 0, streakDays: 0 };
        const auditoriumTime = parseInt(localStorage.getItem('auditorio_total_time') || '0', 10);
        const totalTime = Math.max(0, Number(activity.totalSeconds) || 0) + Math.max(0, auditoriumTime);
        const totalTimeDisplay = document.getElementById("totalTimeDisplay");
        if (totalTimeDisplay) totalTimeDisplay.innerHTML = `${Math.floor(totalTime / 3600)}h ${Math.floor((totalTime % 3600) / 60)}m`;
        const streakDisplay = document.getElementById("streakDisplay");
        if (streakDisplay) streakDisplay.innerHTML = Math.max(0, Number(activity.streakDays) || 0);
    }

    updateGlobalStats();
    window.addEventListener('cursorActivityUpdated', updateGlobalStats);
    window.addEventListener('auditorioTimeUpdated', updateGlobalStats);
    window.addEventListener('languageChanged', updateGlobalStats);
    window.setInterval(updateGlobalStats, 5000);

    function syncVideosWatched() { allVideosFlat.forEach(v => { stagesData[v.stageIdx]?.disciplines[v.disciplineIdx]?.videos[v.videoIdx] && (stagesData[v.stageIdx].disciplines[v.disciplineIdx].videos[v.videoIdx].watched = v.watched); }); }

    function updateLessonCompletion(lessonId) {
        let lesson = lessons[lessonId];
        if (!lesson) return false;
        let allWatched = lesson.videos.every(v => v.watched);
        if (allWatched && !lesson.completed) {
            lesson.completed = true;
            refreshLessonUnlocks();
            renderCurrentLessonPanel();
            renderUnifiedCourseContent();
            expandCurrentLessonInUnifiedContent();
            queueNotification(t('lesson_completed', { id: lessonId + 1 }), 'success');
            window.dispatchEvent(new CustomEvent('lessonFeedback:lessonCompleted', {
                detail: {
                    courseId: currentCourse,
                    courseName: currentCourseDetails?.name || getCourseName(currentCourse),
                    disciplineName: getLessonDisciplineName(lesson),
                    lessonNumber: lessonId + 1
                }
            }));
            for (let [discName, lessonIds] of disciplineToLessonsMap.entries()) {
                if (lessonIds.includes(lessonId)) {
                    updateDisciplineCompletion(discName, lessonIds);
                }
            }
            return true;
        }
        return false;
    }

    function checkCourseCompletion() {
        if (!currentCourse) return;
        const courseView = document.getElementById('courseView');
        if (!courseView || courseView.style.display !== 'block') return;
        if (!allVideosFlat || allVideosFlat.length === 0) return;
        if (localStorage.getItem(`course_completed_${currentCourse}`) === 'true' && getFinalExamState(currentCourse).passed) return;

        const total = allVideosFlat.length;
        const watched = allVideosFlat.filter(v => v.watched).length;
        const progressPercent = total ? Math.floor((watched / total) * 100) : 0;

        updateFinalExamButton();
        if (progressPercent >= 100
            && (isExamExemptUser() || areAllDisciplineExamsPassed())
            && (isExamExemptUser() || getFinalExamState(currentCourse).passed)
            && !_progressJustHit100) {
            _progressJustHit100 = true;
            localStorage.setItem(`course_completed_${currentCourse}`, 'true');
            if (window._completionPopupTriggered) return;
            window._completionPopupTriggered = true;

            const courseName = currentCourseDetails?.name || getCourseName(currentCourse);
            const folderPath = currentCourseFolder;
            if (window.showFinalCompletionModal) {
                window.showFinalCompletionModal(currentCourse, courseName, folderPath);
            }
        }
    }

    const DISCIPLINE_QUIZ_TIME_LIMIT_MS = 3 * 60 * 60 * 1000;
    const FINAL_EXAM_TIME_LIMIT_MS = 5 * 60 * 60 * 1000;
    const DISCIPLINE_PASS_PERCENT = 70;
    const POWER_BI_DISCIPLINE_QUESTION_COUNT = 20;
    const QUIZ_RETRY_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
    let activeDisciplineQuizTimer = null;

    function getQuizRetryAvailableAt(state) {
        const retryAvailableAt = Number(state?.retryAvailableAt);
        return Number.isFinite(retryAvailableAt) && retryAvailableAt > 0 ? retryAvailableAt : null;
    }

    function isQuizRetryBlocked(state) {
        const retryAvailableAt = getQuizRetryAvailableAt(state);
        return retryAvailableAt !== null && retryAvailableAt > Date.now();
    }

    function formatQuizRetryDate(state) {
        const retryAvailableAt = getQuizRetryAvailableAt(state);
        return retryAvailableAt === null ? '' : new Date(retryAvailableAt).toLocaleDateString(document.documentElement.lang || 'pt-BR');
    }

    function normalizeDisciplineKey(value) {
        return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    }

    function getDisciplineExamStorageKey(courseId, disciplineName) {
        return `ulivre_discipline_exam_${courseId}_${normalizeDisciplineKey(disciplineName)}`;
    }

    function getDisciplineExamState(courseId, disciplineName) {
        if (!courseId || !disciplineName) return { passed: false, score: 0, total: 0, percent: 0, finishedAt: null, attempted: false, retryAvailableAt: null };
        const raw = localStorage.getItem(getDisciplineExamStorageKey(courseId, disciplineName));
        if (!raw) return { passed: false, score: 0, total: 0, percent: 0, finishedAt: null, attempted: false, retryAvailableAt: null };
        try {
            const parsed = JSON.parse(raw);
            return {
                passed: Boolean(parsed.passed),
                score: Number(parsed.score) || 0,
                total: Number(parsed.total) || 0,
                percent: Number(parsed.percent) || 0,
                finishedAt: parsed.finishedAt || null,
                attempted: Boolean(parsed.attempted),
                retryAvailableAt: getQuizRetryAvailableAt(parsed),
                timeRemainingMs: Number(parsed.timeRemainingMs) || 0
            };
        } catch (error) {
            return { passed: false, score: 0, total: 0, percent: 0, finishedAt: null, attempted: false, retryAvailableAt: null };
        }
    }

    function setDisciplineExamState(courseId, disciplineName, state) {
        if (!courseId || !disciplineName) return;
        localStorage.setItem(getDisciplineExamStorageKey(courseId, disciplineName), JSON.stringify(state));
    }

    function getCourseDisciplines() {
        const disciplines = [];
        (stagesData || []).forEach(stage => {
            (stage.disciplines || []).forEach(discipline => {
                if (discipline?.name) disciplines.push(discipline.name);
            });
        });
        return disciplines;
    }

    function areAllDisciplineExamsPassed() {
        const disciplines = getCourseDisciplines();
        return disciplines.length > 0 && disciplines.every(discipline => getDisciplineExamState(currentCourse, discipline).passed);
    }

    function getFinalExamStorageKey(courseId) {
        return `ulivre_final_exam_${courseId}`;
    }

    function getFinalExamState(courseId) {
        const fallback = { passed: false, score: 0, total: 0, percent: 0, attempted: false, finishedAt: null, retryAvailableAt: null, timeLimitMs: FINAL_EXAM_TIME_LIMIT_MS, timeRemainingMs: 0 };
        if (!courseId) return fallback;
        try {
            const parsed = JSON.parse(localStorage.getItem(getFinalExamStorageKey(courseId)) || 'null');
            return parsed ? { ...fallback, ...parsed } : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function isFinalExamUserAuthenticated() {
        return localStorage.getItem('ulivre_authenticated_session') === 'true'
            && localStorage.getItem('ulivre_onboarding_complete') === 'true'
            && Boolean(localStorage.getItem('userProfileName')?.trim())
            && Boolean(localStorage.getItem('userMatricula')?.trim());
    }

    function isExamExemptUser() {
        return localStorage.getItem('userMatricula')?.trim() === TEST_USER_MATRICULA;
    }

    function getFinalQuestionCount(courseId, disciplineName) {
        const level = currentCourseDetails?.courseLevel;
        const normalized = normalizeDisciplineKey(disciplineName);
        if (courseId === 'enem') return 45;
        if (courseId === 'espcex') return /matematica|portugues|gramatica|literatura|interpretacao/.test(normalized) ? 20 : 12;
        if (level === 'pos-graduacao') return 8 + Math.floor(Math.random() * 3);
        if (level === 'idiomas') return 9;
        return 5 + Math.floor(Math.random() * 3);
    }

    function buildFinalExamQuestions(courseId, bank) {
        return getCourseDisciplines().flatMap(disciplineName => {
            const count = getFinalQuestionCount(courseId, disciplineName);
            if (!count) return [];
            const questions = findDisciplineQuestions(bank, disciplineName);
            return [...questions].sort(() => Math.random() - 0.5).slice(0, count).map(question => ({ ...question, finalDiscipline: disciplineName }));
        }).sort(() => Math.random() - 0.5);
    }

    function updateFinalExamButton() {
        const card = document.querySelector('.final-exam-card');
        if (!card || !currentCourse) return;
        const videosComplete = allVideosFlat?.length > 0 && allVideosFlat.every(video => video.watched);
        const eligible = isFinalExamUserAuthenticated() && videosComplete
            && (isExamExemptUser() || areAllDisciplineExamsPassed());
        const finalState = getFinalExamState(currentCourse);
        const retryBlocked = isQuizRetryBlocked(finalState);
        const available = eligible && !finalState.passed && !retryBlocked;
        card.disabled = !available;
        card.classList.toggle('available', available);
        card.classList.toggle('completed', finalState.passed);
        card.setAttribute('aria-disabled', String(!available));
        const label = card.querySelector('.final-exam-card-status');
        if (label) label.textContent = finalState.passed
            ? t('final_exam_passed')
            : retryBlocked ? t('quiz_retry_locked', { date: formatQuizRetryDate(finalState) })
            : eligible ? t('final_exam_available') : t('final_exam_locked');
    }

    function showQuizRetryNotice(state) {
        const modal = document.getElementById('disciplineQuizModal');
        const title = document.getElementById('disciplineQuizTitle');
        const kicker = modal?.querySelector('.discipline-quiz-kicker');
        const questionEl = document.getElementById('disciplineQuizQuestion');
        const statusEl = document.getElementById('disciplineQuizStatus');
        const optionsEl = document.getElementById('disciplineQuizOptions');
        const navEl = document.getElementById('disciplineQuizNavigation');
        if (!modal || !title || !questionEl || !statusEl || !optionsEl || !navEl) return;

        stopDisciplineQuizTimer();
        title.textContent = t('quiz_retry_notice_title');
        if (kicker) kicker.textContent = t('quiz_retry_notice_title');
        statusEl.innerHTML = '';
        questionEl.innerHTML = `<div class="discipline-quiz-result"><p>${escapeHtml(t('quiz_retry_blocked', { date: formatQuizRetryDate(state) }))}</p></div>`;
        optionsEl.innerHTML = '';
        navEl.innerHTML = `<button type="button" class="discipline-quiz-nav-btn primary" id="disciplineQuizNoticeCloseBtn">${escapeHtml(t('close'))}</button>`;
        modal.dataset.quizState = '';
        modal.setAttribute('aria-hidden', 'false');
        modal.style.display = 'flex';
        document.getElementById('disciplineQuizNoticeCloseBtn')?.addEventListener('click', closeDisciplineQuiz);
    }

    function openFinalExam() {
        const finalState = getFinalExamState(currentCourse);
        if (isQuizRetryBlocked(finalState)) {
            showQuizRetryNotice(finalState);
            return;
        }
        if (!isFinalExamUserAuthenticated()) {
            alert(t('final_exam_login_required'));
            return;
        }
        if (!currentCourse
            || (!isExamExemptUser() && !areAllDisciplineExamsPassed())
            || !allVideosFlat?.every(video => video.watched)) {
            alert(t('final_exam_requirements'));
            return;
        }
        const modal = document.getElementById('disciplineQuizModal');
        const title = document.getElementById('disciplineQuizTitle');
        if (!modal || !title) return;
        const kicker = modal.querySelector('.discipline-quiz-kicker');
        if (kicker) kicker.textContent = t('discipline_quiz_title');
        loadCourseQuizBank(currentCourse).then(bank => {
            const questions = buildFinalExamQuestions(currentCourse, bank);
            if (!questions.length) {
                alert(t('final_exam_no_questions'));
                return;
            }
            const state = {
                finalExam: true,
                disciplineName: null,
                questions,
                currentIndex: 0,
                answers: new Array(questions.length).fill(null),
                startedAt: Date.now(),
                timeLimitMs: FINAL_EXAM_TIME_LIMIT_MS,
                timeRemainingMs: FINAL_EXAM_TIME_LIMIT_MS
            };
            title.textContent = `${currentCourseDetails?.name || getCourseName(currentCourse)} · ${t('final_exam_title')}`;
            modal.dataset.quizState = JSON.stringify(state);
            modal.setAttribute('aria-hidden', 'false');
            modal.style.display = 'flex';
            startDisciplineQuizTimer();
            renderDisciplineQuizQuestion();
        });
    }

    function isDisciplinePassed(disciplineName) {
        const state = getDisciplineExamState(currentCourse, disciplineName);
        return Boolean(state.passed);
    }

    function getLessonDisciplineName(lesson) {
        const firstVideo = lesson?.videos?.[0];
        return stagesData[firstVideo?.stageIdx]?.disciplines[firstVideo?.disciplineIdx]?.name || null;
    }

    function refreshLessonUnlocks() {
        lessons.forEach((lesson, index) => {
            lesson.completed = lesson.videos.every(video => video.watched);
            if (isExamExemptUser()) {
                lesson.unlocked = true;
                return;
            }
            if (index === 0) {
                lesson.unlocked = true;
                return;
            }

            const previousLesson = lessons[index - 1];
            const previousDiscipline = getLessonDisciplineName(previousLesson);
            const lessonDiscipline = getLessonDisciplineName(lesson);
            const sameDiscipline = previousDiscipline && previousDiscipline === lessonDiscipline;
            lesson.unlocked = previousLesson.completed &&
                (sameDiscipline || isDisciplineRequirementSatisfied(previousDiscipline));
        });
}

    function isDisciplineUnlocked(disciplineName) {
        if (!stagesData || !Array.isArray(stagesData) || !disciplineName) return false;
        const stageIndex = stagesData.findIndex(stage =>
            (stage.disciplines || []).some(discipline =>
                normalizeDisciplineKey(discipline.name) === normalizeDisciplineKey(disciplineName)
            )
        );
        if (stageIndex < 0 || !isStageUnlocked(stageIndex)) return false;
        const disciplineIndex = stagesData[stageIndex].disciplines.findIndex(discipline =>
            normalizeDisciplineKey(discipline.name) === normalizeDisciplineKey(disciplineName)
        );
        return disciplineIndex >= 0 && stagesData[stageIndex].disciplines
            .slice(0, disciplineIndex)
            .every(discipline => isDisciplineRequirementSatisfied(discipline.name));
    }

    function isStageComplete(stageIndex) {
        const stage = stagesData[stageIndex];
        return Boolean(stage?.disciplines?.length) &&
            stage.disciplines.every(discipline => isDisciplineRequirementSatisfied(discipline.name));
    }

    function isStageUnlocked(stageIndex) {
        return stageIndex === 0 || (stageIndex > 0 && isStageComplete(stageIndex - 1));
    }

    function isDisciplineRequirementSatisfied(disciplineName) {
        if (isExamExemptUser()) return true;
        const discipline = stagesData
            .flatMap(stage => stage.disciplines || [])
            .find(item => normalizeDisciplineKey(item.name) === normalizeDisciplineKey(disciplineName));
        return discipline?.type === 'typing'
            ? isDisciplineCompleted(disciplineName)
            : isDisciplinePassed(disciplineName);
    }

    function isDisciplineCompleted(disciplineName) {
        const lessonIds = disciplineToLessonsMap.get(disciplineName) || [];
        if (!lessonIds.length) return false;
        return lessonIds.every(lid => lessons[lid]?.completed === true);
    }

    function updateDisciplineCompletion(disciplineName, lessonIds) {
        const allLessonsCompleted = lessonIds.every(lid => lessons[lid]?.completed === true);
        if (allLessonsCompleted && !notifiedDisciplines.has(disciplineName)) {
            notifiedDisciplines.add(disciplineName);
            queueNotification(t('discipline_completed', { name: disciplineName }), 'success');
        }
    }

    function formatQuizCountdown(ms) {
        const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        return [hours, minutes, seconds].map(value => String(value).padStart(2, '0')).join(':');
    }

    function stopDisciplineQuizTimer() {
        if (activeDisciplineQuizTimer) {
            clearInterval(activeDisciplineQuizTimer);
            activeDisciplineQuizTimer = null;
        }
    }

    function updateDisciplineQuizTimerDisplay() {
        const modal = document.getElementById('disciplineQuizModal');
        if (!modal || modal.style.display === 'none') {
            stopDisciplineQuizTimer();
            return;
        }
        const timerEl = document.getElementById('disciplineQuizTimer');
        if (!timerEl) return;
        try {
            const state = JSON.parse(modal.dataset.quizState || '{}');
            if (!state || !state.startedAt) return;
            const remaining = Math.max(0, Number(state.timeLimitMs || DISCIPLINE_QUIZ_TIME_LIMIT_MS) - (Date.now() - Number(state.startedAt)));
            timerEl.textContent = t('quiz_time_remaining', { time: formatQuizCountdown(remaining) });
            state.timeRemainingMs = remaining;
            modal.dataset.quizState = JSON.stringify(state);
            if (remaining <= 0) {
                stopDisciplineQuizTimer();
                finalizeDisciplineQuiz(true);
            }
        } catch (error) {
            stopDisciplineQuizTimer();
        }
    }

    function startDisciplineQuizTimer() {
        stopDisciplineQuizTimer();
        const modal = document.getElementById('disciplineQuizModal');
        if (!modal) return;
        const update = () => updateDisciplineQuizTimerDisplay();
        update();
        activeDisciplineQuizTimer = setInterval(update, 1000);
    }

    function expandCurrentLessonInUnifiedContent() {
        const currentLesson = lessons[currentLessonId];
        if (!currentLesson) return;
        const firstVideo = currentLesson.videos[0];
        const stageIdx = firstVideo.stageIdx;
        const disciplineIdx = firstVideo.disciplineIdx;
        const disciplineName = stagesData[stageIdx]?.disciplines[disciplineIdx]?.name;
        if (!disciplineName) return;
        const stageDivs = document.querySelectorAll('.stage-group-unified');
        if (!stageDivs[stageIdx]) return;
        const stageDiv = stageDivs[stageIdx];
        const disciplinesList = stageDiv.querySelector('.disciplines-list');
        if (disciplinesList) disciplinesList.classList.add('open');
        const disciplineCards = stageDiv.querySelectorAll('.discipline-card');
        for (let i = 0; i < disciplineCards.length; i++) {
            const headerSpan = disciplineCards[i].querySelector('.discipline-header span');
            if (headerSpan && headerSpan.innerText.trim() === disciplineName) {
                const weeksContainer = disciplineCards[i].querySelector('.weeks-container');
                if (weeksContainer) weeksContainer.classList.add('open');
                break;
            }
        }
    }

    function stopAllMedia({ resetPlaybackPosition = false } = {}) {
        playbackLoadSequence++;
        pendingVideoObj = null;
        const isOfflinePlayback = document.querySelector('.player-section')?.classList.contains('offline-video-active');
        if (player && isPlayerReady) {
            try { player.pause(); } catch (e) { console.warn('[Media] Erro ao pausar Plyr:', e); }
        }
        if (videojsPlayer) {
            try {
                if (isOfflinePlayback || videojsPlayer.isYouTube?.()) videojsPlayer.reset();
                else videojsPlayer.pause();
            } catch (e) {
                console.warn('[Media] Erro ao parar Video.js:', e);
            }
        } else {
            const videojsElement = document.getElementById('videojs-player');
            if (videojsElement) {
                videojsElement.pause();
                if (isOfflinePlayback) {
                    videojsElement.removeAttribute('src');
                    videojsElement.load();
                }
            }
        }
        if (resetPlaybackPosition) {
            const currentVideo = lessons[currentLessonId]?.videos[currentVideoInLesson];
            if (currentVideo) currentVideo.time = 0;
            if (player && isPlayerReady) {
                try { player.currentTime = 0; } catch (e) { console.warn('[Media] Erro ao reiniciar o Plyr:', e); }
            }
            if (videojsPlayer && !isOfflinePlayback) {
                try { videojsPlayer.currentTime(0); } catch (e) { console.warn('[Media] Erro ao reiniciar o Video.js:', e); }
            }
            saveAllProgress();
        }
        document.querySelector('.player-section')?.classList.remove('offline-video-active');
        hideExternalLesson();
        if (updateInterval) clearInterval(updateInterval);
    }

    function showExternalLesson(video) {
        const container = document.getElementById('externalLessonContainer');
        const youtubeWrapper = document.getElementById('youtube-player');
        const volumeControlDiv = document.getElementById('volumeControl');
        if (!container) return;
        stopAllMedia();
        if (youtubeWrapper) youtubeWrapper.style.display = 'none';
        if (volumeControlDiv) volumeControlDiv.style.display = 'none';
        container.style.display = 'flex';
        container.innerHTML = `<div class="external-lesson-card">
            <div class="external-lesson-icon"><i class="fas fa-external-link-alt"></i></div>
            <h3>${escapeHtml(video.title)}</h3>
            <p>${t('external_lesson_desc')}</p>
            <div class="external-platform"><i class="fas fa-globe"></i> ${escapeHtml(video.platform || t('external_platform_default'))}</div>
            <p>${t('external_instruction')}</p>
            <div class="external-buttons">
                <button id="goToExternalBtn" class="external-btn external-btn-primary"><i class="fas fa-external-link-alt"></i> ${t('go_to_platform')}</button>
                <button id="markExternalWatchedBtn" class="external-btn external-btn-secondary"><i class="fas fa-check"></i> ${t('mark_watched')}</button>
            </div>
            <p style="font-size: 0.8rem; margin-top: 1rem; color: var(--text-secondary);">${t('external_footer_note')}</p>
        </div>`;
        const goBtn = document.getElementById('goToExternalBtn');
        if (goBtn) goBtn.addEventListener('click', () => { if (video.url && isValidUrl(video.url)) window.open(video.url, '_blank'); else alert(t('book_link_unavailable')); });
        const markBtn = document.getElementById('markExternalWatchedBtn');
        if (markBtn) markBtn.addEventListener('click', () => markCurrentVideoWatched());
    }

    function showTypingLesson(video) {
        const container = document.getElementById('externalLessonContainer');
        const youtubeWrapper = document.getElementById('youtube-player');
        const volumeControlDiv = document.getElementById('volumeControl');
        const videoWrapper = container?.closest('.video-wrapper');
        if (!container) return;
        stopAllMedia();
        if (youtubeWrapper) youtubeWrapper.style.display = 'none';
        if (volumeControlDiv) volumeControlDiv.style.display = 'none';
        videoWrapper?.classList.add('typing-lesson-active');
        container.style.display = 'flex';
        if (typeof window.UniversidadeLivreTypingTrainer?.mount !== 'function') {
            container.innerHTML = `<div class="typing-trainer typing-trainer--error">${t('typing_error')}</div>`;
            return;
        }
        window.UniversidadeLivreTypingTrainer.mount(container, {
            courseUrl: video.typingCourseUrl,
            courseUrls: video.typingCourseUrls,
            layoutUrl: video.typingLayoutUrl,
            layoutUrls: video.typingLayoutUrls,
            onComplete: () => markCurrentVideoWatched()
        });
    }

    function showYouTubeEmbedFallback(video) {
        const videoId = getYouTubeVideoId(video?.url);
        if (!videoId || youtubeEmbedFallbackActive) return;

        youtubeEmbedFallbackActive = true;
        const youtubeUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        const container = document.getElementById('externalLessonContainer');
        const youtubeWrapper = document.getElementById('youtube-player');
        const volumeControlDiv = document.getElementById('volumeControl');
        if (!container) return;

        stopAllMedia();
        if (youtubeWrapper) youtubeWrapper.style.display = 'none';
        if (volumeControlDiv) volumeControlDiv.style.display = 'none';
        container.style.display = 'flex';
        container.innerHTML = `<div class="external-lesson-card">
            <div class="external-lesson-icon"><i class="fab fa-youtube"></i></div>
            <h3>${escapeHtml(video.title)}</h3>
            <p>${t('youtube_embed_unavailable')}</p>
            <div class="external-platform"><i class="fab fa-youtube"></i> YouTube</div>
            <p>${t('youtube_embed_instruction')}</p>
            <div class="external-buttons">
                <a class="external-btn external-btn-primary" href="${safeAttr(youtubeUrl)}" target="_blank" rel="noopener noreferrer">
                    <i class="fas fa-external-link-alt"></i> ${t('open_on_youtube')}
                </a>
                <button id="markYouTubeUnavailableWatchedBtn" class="external-btn external-btn-secondary">
                    <i class="fas fa-check"></i> ${t('mark_watched')}
                </button>
            </div>
        </div>`;
        document.getElementById('markYouTubeUnavailableWatchedBtn')
            ?.addEventListener('click', () => markCurrentVideoWatched());
    }

    function showExerciseLesson(video) {
        const container = document.getElementById('externalLessonContainer');
        const youtubeWrapper = document.getElementById('youtube-player');
        const volumeControlDiv = document.getElementById('volumeControl');
        if (!container) return;
        stopAllMedia();
        if (youtubeWrapper) youtubeWrapper.style.display = 'none';
        if (volumeControlDiv) volumeControlDiv.style.display = 'none';
        container.style.display = 'flex';
        let exerciseTypeText = '';
        if (video.exerciseType === 'practice') exerciseTypeText = t('exercise_type_practice');
        else if (video.exerciseType === 'challenge') exerciseTypeText = t('exercise_type_challenge');
        else if (video.exerciseType === 'assessment') exerciseTypeText = t('exercise_type_assessment');
        else exerciseTypeText = t('exercise_type_practice');
        container.innerHTML = `<div class="external-lesson-card">
            <div class="external-lesson-icon"><i class="fas fa-tasks"></i></div>
            <h3>${escapeHtml(video.title)}</h3>
            <p>${escapeHtml(video.description)}</p>
            <div class="external-platform"><i class="fas fa-clock"></i> Duração: ${video.duration} min <i class="fas fa-tag" style="margin-left: 1rem;"></i> ${exerciseTypeText}</div>
            <p>${t('exercise_lesson_desc')}</p>
            <div class="external-buttons"><button id="markExerciseWatchedBtn" class="external-btn external-btn-primary"><i class="fas fa-check"></i> ${t('mark_watched')}</button></div>
        </div>`;
        const markBtn = document.getElementById('markExerciseWatchedBtn');
        if (markBtn) markBtn.addEventListener('click', () => markCurrentVideoWatched());
    }

    function showArticleLesson(video) {
        const container = document.getElementById('externalLessonContainer');
        const youtubeWrapper = document.getElementById('youtube-player');
        const volumeControlDiv = document.getElementById('volumeControl');
        if (!container) {
            console.error('[Aula] Contêiner do artigo não encontrado.');
            return;
        }
        stopAllMedia();
        if (youtubeWrapper) youtubeWrapper.style.display = 'none';
        if (volumeControlDiv) volumeControlDiv.style.display = 'none';
        container.classList.add('article-lesson-container');
        container.style.display = 'flex';

        const article = video.article;
        const sections = article.sections.map(section => `
            <section class="article-reader-section">
                <h3>${escapeHtml(section.heading)}</h3>
                ${section.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('')}
            </section>
        `).join('');
        container.innerHTML = `
            <article class="article-reader" aria-labelledby="articleReaderTitle">
                <header class="article-reader-header">
                    <span class="article-reader-label"><i class="fas fa-newspaper" aria-hidden="true"></i> Artigo</span>
                    <h2 id="articleReaderTitle">${escapeHtml(article.title)}</h2>
                    <span class="article-reader-time"><i class="fas fa-clock" aria-hidden="true"></i> ${article.readingTimeMinutes} min de leitura</span>
                    <p class="article-reader-related">Leitura complementar à aula: ${escapeHtml(article.relatedVideoTitle)}</p>
                </header>
                <p class="article-reader-summary">${escapeHtml(article.summary)}</p>
                ${sections}
                <footer class="article-reader-footer">
                    <p>Fonte: ${escapeHtml(article.sourceName)} — <a href="${safeAttr(article.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(article.sourceTitle)}</a></p>
                    <p>Esta leitura é um resumo didático. Consulte a publicação original para ver o conteúdo completo e atualizado.</p>
                    <button id="markArticleReadBtn" class="external-btn external-btn-primary" type="button"><i class="fas fa-check" aria-hidden="true"></i> Marcar artigo como lido</button>
                </footer>
            </article>
        `;
        document.getElementById('markArticleReadBtn')
            ?.addEventListener('click', () => markCurrentVideoWatched());
    }

    function showMemoryCardLesson(card) {
        const container = document.getElementById('lessonMemoryCardContainer');
        if (!container) {
            console.error('[Aula] Contêiner do card de memorização não encontrado.');
            return;
        }

        stopAllMedia();
        const youtubeWrapper = document.getElementById('youtube-player');
        const videojsShell = document.getElementById('videojs-player-shell');
        const videojsElement = document.getElementById('videojs-player');
        const volumeControlDiv = document.getElementById('volumeControl');
        if (youtubeWrapper) youtubeWrapper.style.display = 'none';
        if (videojsShell) videojsShell.hidden = true;
        if (videojsElement) videojsElement.hidden = true;
        if (volumeControlDiv) volumeControlDiv.style.display = 'none';

        const lesson = lessons[currentLessonId];
        const nextItem = lesson?.videos[currentVideoInLesson + 1];
        const nextActionLabel = nextItem?.type === 'memory-card'
            ? 'Ver próximo card'
            : nextItem?.type === 'article'
                ? 'Avançar para o artigo'
                : nextItem?.type === 'typing'
                    ? 'Iniciar treino de digitação'
                    : nextItem
                        ? 'Avançar para o próximo vídeo'
                        : 'Concluir card';
        container.innerHTML = `
            <section class="lesson-memory-card" aria-labelledby="lessonMemoryCardTitle">
                <header class="lesson-memory-card-heading">
                    <span><i class="fas fa-lightbulb" aria-hidden="true"></i> Memorização</span>
                    <h2 id="lessonMemoryCardTitle">${escapeHtml(card.cardTitle)}</h2>
                    <p>Tente lembrar a resposta antes de virar o card.</p>
                </header>
                <button class="lesson-memory-card-flip" type="button" aria-pressed="false">
                    <span class="lesson-memory-card-inner">
                        <span class="lesson-memory-card-face lesson-memory-card-front" data-memory-card-side="front" aria-hidden="false">
                            <span class="lesson-memory-card-label">Dica</span>
                            <strong>${escapeHtml(card.hint)}</strong>
                            <span class="lesson-memory-card-action">Virar para conferir <i class="fas fa-rotate" aria-hidden="true"></i></span>
                        </span>
                        <span class="lesson-memory-card-face lesson-memory-card-back" data-memory-card-side="back" aria-hidden="true">
                            <span class="lesson-memory-card-label">Resposta</span>
                            <strong>${escapeHtml(card.answer)}</strong>
                            <p class="lesson-memory-card-details">${escapeHtml(card.details)}</p>
                            <span class="lesson-memory-card-action">Voltar à dica <i class="fas fa-rotate" aria-hidden="true"></i></span>
                        </span>
                    </span>
                </button>
                <button class="lesson-memory-card-next" type="button">
                    ${nextActionLabel} <i class="fas fa-arrow-right" aria-hidden="true"></i>
                </button>
            </section>
        `;
        container.hidden = false;

        const flipButton = container.querySelector('.lesson-memory-card-flip');
        flipButton?.addEventListener('click', () => {
            const isFlipped = flipButton.getAttribute('aria-pressed') !== 'true';
            flipButton.setAttribute('aria-pressed', String(isFlipped));
            flipButton.classList.toggle('is-flipped', isFlipped);
            container.querySelector('[data-memory-card-side="front"]')?.setAttribute('aria-hidden', String(isFlipped));
            container.querySelector('[data-memory-card-side="back"]')?.setAttribute('aria-hidden', String(!isFlipped));
        });
        container.querySelector('.lesson-memory-card-next')?.addEventListener('click', nextVideo);
    }

    function hideExternalLesson() {
        const container = document.getElementById('externalLessonContainer');
        const memoryCardContainer = document.getElementById('lessonMemoryCardContainer');
        const videoWrapper = container?.closest('.video-wrapper');
        const youtubeWrapper = document.getElementById('youtube-player');
        const videojsElement = document.getElementById('videojs-player');
        const videojsShell = document.getElementById('videojs-player-shell');
        const volumeControlDiv = document.getElementById('volumeControl');
        videoWrapper?.classList.remove('typing-lesson-active');
        if (container) {
            container.style.display = 'none';
            container.classList.remove('article-lesson-container');
            container.innerHTML = '';
        }
        if (memoryCardContainer) { memoryCardContainer.hidden = true; memoryCardContainer.innerHTML = ''; }
        if (youtubeWrapper) youtubeWrapper.style.display = 'block';
        if (videojsShell) videojsShell.hidden = true;
        if (videojsElement) videojsElement.hidden = true;
        if (volumeControlDiv) volumeControlDiv.style.display = 'flex';
    }

    function getVideoMimeType(url) {
        const extension = String(url || '').split('?')[0].split('.').pop()?.toLowerCase();
        const mimeTypes = {
            mp4: 'video/mp4',
            webm: 'video/webm',
            ogv: 'video/ogg',
            ogg: 'video/ogg',
            m3u8: 'application/x-mpegURL'
        };
        return mimeTypes[extension] || 'video/mp4';
    }

    function isOfflineDownloadableVideo(value) {
        if (typeof value !== 'string') return false;
        try {
            const url = new URL(value);
            if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
            const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
            const videoId = getYouTubeVideoId(value);
            if (
                videoId
                && /^[A-Za-z0-9_-]{11}$/.test(videoId)
                && ['youtu.be', 'youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(hostname)
            ) return true;
            return url.protocol === 'https:' && /\.(mp4|webm)$/i.test(url.pathname);
        } catch {
            return false;
        }
    }

    function activateDirectVideoPlayer() {
        const youtubeWrapper = document.getElementById('youtube-player');
        const videojsElement = document.getElementById('videojs-player');
        const videojsShell = document.getElementById('videojs-player-shell');
        if (youtubeWrapper) youtubeWrapper.style.display = 'none';
        if (videojsShell) videojsShell.hidden = false;
        if (videojsElement) videojsElement.hidden = false;
        activePlayerType = 'videojs';
        document.querySelector('.player-section')?.classList.add('videojs-active');
    }

    function loadCurrentLesson() {
        let lesson = lessons[currentLessonId];
        if (!lesson || !lesson.unlocked) return;
        let video = lesson.videos[currentVideoInLesson] || lesson.videos[0];
        if (video) {
            const markWatchedBtn = document.getElementById('markWatchedBtn');
            if (markWatchedBtn) markWatchedBtn.hidden = video.type === 'memory-card' || video.type === 'article';
            if (video.type === 'memory-card') {
                loadCourseVideoDescription(null);
                showMemoryCardLesson(video);
                const titleEl = document.getElementById("currentVideoTitle");
                if (titleEl) titleEl.innerText = video.title;
            } else if (video.type === 'external') {
                loadCourseVideoDescription(null);
                stopAllMedia();
                showExternalLesson(video);
                const titleEl = document.getElementById("currentVideoTitle");
                if (titleEl) titleEl.innerText = video.title;
            } else if (video.type === 'article') {
                loadCourseVideoDescription(null);
                stopAllMedia();
                showArticleLesson(video);
                const titleEl = document.getElementById("currentVideoTitle");
                if (titleEl) titleEl.innerText = video.title;
            } else if (video.type === 'typing') {
                loadCourseVideoDescription(null);
                stopAllMedia();
                showTypingLesson(video);
                const titleEl = document.getElementById("currentVideoTitle");
                if (titleEl) titleEl.innerText = video.title;
            } else if (video.type === 'exercise') {
                loadCourseVideoDescription(null);
                stopAllMedia();
                showExerciseLesson(video);
                const titleEl = document.getElementById("currentVideoTitle");
                if (titleEl) titleEl.innerText = video.title;
            } else {
                hideExternalLesson();
                loadVideoInPlayer(video);
            }
        }
        updateCurrentDiscipline();
        renderCurrentLessonPanel(); renderUnifiedCourseContent();
        expandCurrentLessonInUnifiedContent();
        const lessonName = video.title || `${t('lesson_label', 'Aula')} ${currentLessonId + 1}`;
        window.UniversidadeLivreAnalytics?.discipline(currentCourse, currentDiscipline);
        window.UniversidadeLivreAnalytics?.lesson(currentCourse, currentDiscipline, lessonName);
        const stageName = stagesData[video.stageIdx]?.name || video.stageIdx;
        window.UniversidadeLivreAnalytics?.event('curso', 'aula-iniciada', {
            course: currentCourse,
            stage: stageName
        });
        updateNotificationPosition();
        if (window.CursorTimeset && currentCourse && currentDiscipline) {
            let context = 'discipline';
            if (activeTab === 'pratica') context = 'practice';
            else if (activeTab === 'bibliografia') context = 'bibliography';
            window.CursorTimeset.registerDisciplineEntry(currentCourse, currentDiscipline, context);
        }
    }

    function clearOfflineCaptionTrack() {
        if (!offlineCaptionTrack) return;
        if (videojsPlayer?.removeRemoteTextTrack) {
            videojsPlayer.removeRemoteTextTrack(offlineCaptionTrack);
        } else {
            offlineCaptionTrack.remove?.();
        }
        offlineCaptionTrack = null;
    }

    function configureDefaultCaptionActivation(loadSequence, media = videojsPlayer) {
        if (captionTrackListForActivation && captionTrackListChangeHandler) {
            captionTrackListForActivation.removeEventListener('addtrack', captionTrackListChangeHandler);
            captionTrackListForActivation.removeEventListener('change', captionTrackListChangeHandler);
        }
        if (captionActivationMedia && captionTrackListChangeHandler) {
            captionActivationMedia.removeEventListener('loadedmetadata', captionTrackListChangeHandler);
            captionActivationMedia.removeEventListener('playing', captionTrackListChangeHandler);
        }
        captionTrackListForActivation = null;
        captionActivationMedia = null;
        captionTrackListChangeHandler = null;

        const textTracks = typeof media?.textTracks === 'function' ? media.textTracks() : media?.textTracks;
        if (!textTracks) {
            defaultCaptionActivationHandler = null;
            return;
        }

        defaultCaptionActivationHandler = () => {
            if (loadSequence !== playbackLoadSequence) return;

            const captionTracks = Array.from(textTracks).filter(track =>
                track.kind === 'captions' || track.kind === 'subtitles'
            );
            if (!captionTracks.length) return;

            if (captionTracks.some(track => track.mode === 'showing')) {
                defaultCaptionActivationHandler = null;
                return;
            }

            const preferredLanguage = localStorage.getItem(CAPTION_LANGUAGE_STORAGE_KEY)
                || getCourseLanguage({
                    id: currentCourse,
                    language: currentCourseDetails?.language
                });
            const selectedTrack = captionTracks.find(track =>
                track.language?.split('-')[0].toLowerCase() === preferredLanguage.toLowerCase()
            ) || captionTracks[0];

            selectedTrack.mode = 'showing';
            defaultCaptionActivationHandler = null;
        };

        captionTrackListForActivation = textTracks;
        captionTrackListChangeHandler = () => defaultCaptionActivationHandler?.();
        textTracks.addEventListener?.('addtrack', captionTrackListChangeHandler);
        textTracks.addEventListener?.('change', captionTrackListChangeHandler);
        if (typeof media?.on !== 'function' && typeof media?.addEventListener === 'function') {
            captionActivationMedia = media;
            media.addEventListener('loadedmetadata', captionTrackListChangeHandler);
            media.addEventListener('playing', captionTrackListChangeHandler);
        }
        defaultCaptionActivationHandler();
    }

    function startLessonPlayback(loadSequence, playbackType) {
        if (loadSequence !== playbackLoadSequence || activePlayerType !== playbackType) return;
        try {
            let playResult;
            if (playbackType === 'youtube') {
                if (!player) return;
                playResult = player.play();
            } else if (videojsPlayer) {
                playResult = videojsPlayer.play();
            } else {
                playResult = document.getElementById('videojs-player')?.play();
            }
            if (playResult && typeof playResult.catch === 'function') {
                playResult.catch(error => {
                    if (loadSequence === playbackLoadSequence) {
                        console.warn('[Player] Não foi possível iniciar a reprodução automaticamente:', error);
                    }
                });
            }
        } catch (error) {
            console.warn('[Player] Não foi possível iniciar a reprodução automaticamente:', error);
        }
    }

    async function addOfflineCaptionTrack(videoUrl, language, loadSequence, location) {
        const offlineApi = window.universidadeLivreDesktop || window.universidadeLivreMobile;
        if (!offlineApi?.resolveOfflineSubtitle) return;
        try {
            const subtitleUrl = await offlineApi.resolveOfflineSubtitle(
                videoUrl,
                language,
                window.universidadeLivreMobile ? location : null
            );
            if (!subtitleUrl || loadSequence !== playbackLoadSequence || activePlayerType !== 'videojs') return;
            const labels = { pt: 'Português', en: 'English', es: 'Español' };
            if (videojsPlayer?.addRemoteTextTrack) {
                offlineCaptionTrack = videojsPlayer.addRemoteTextTrack({
                    kind: 'subtitles',
                    src: subtitleUrl,
                    srclang: language,
                    label: labels[language]
                }, false);
            } else {
                const videoElement = document.getElementById('videojs-player');
                if (!videoElement) return;
                const trackElement = document.createElement('track');
                trackElement.kind = 'subtitles';
                trackElement.src = subtitleUrl;
                trackElement.srclang = language;
                trackElement.label = labels[language];
                videoElement.appendChild(trackElement);
                offlineCaptionTrack = trackElement;
                configureDefaultCaptionActivation(loadSequence, videoElement);
            }
            defaultCaptionActivationHandler?.();
        } catch (error) {
            console.error('[Offline] Não foi possível carregar a legenda baixada:', error);
        }
    }

    function getOfflineVideoLocation(videoObj) {
        const stage = stagesData[videoObj.stageIdx];
        const discipline = stage?.disciplines?.[videoObj.disciplineIdx];
        if (!stage?.name || !discipline?.name) return null;
        return {
            language: getCourseLanguage({
                id: currentCourse,
                language: currentCourseDetails?.language
            }),
            category: currentCourseDetails?.courseLevel || 'outros',
            course: currentCourseDetails?.name || currentCourse,
            stage: stage.name,
            discipline: discipline.name
        };
    }

    function loadVideoInPlayer(videoObj) {
        const loadSequence = ++playbackLoadSequence;
        window.clearTimeout(youtubeStartupTimeout);
        youtubeStartupTimeout = null;
        loadCourseVideoDescription(videoObj);
        window.beginFloatingMedia?.();
        youtubeEmbedFallbackActive = false;
        const setVideoSource = (sourceUrl, isOffline = false) => {
            if (loadSequence !== playbackLoadSequence) return;
            const youtubeMatch = getYouTubeVideoId(sourceUrl);
            const videojsElement = document.getElementById('videojs-player');
            if (youtubeMatch) {
                if (!videojsPlayer?.useYouTube) {
                    console.error('[Player] O Video.js 10 não está disponível para reproduzir este vídeo.');
                    showYouTubeEmbedFallback(videoObj);
                    return;
                }
                if (player && isPlayerReady) player.pause();
                clearOfflineCaptionTrack();
                document.querySelector('.player-section')?.classList.remove('offline-video-active');
                activateDirectVideoPlayer();
                videojsPlayer.autoplay(true);
                let youtubePlaybackStarted = false;
                youtubeStartupTimeout = window.setTimeout(() => {
                    if (
                        loadSequence === playbackLoadSequence
                        && !youtubePlaybackStarted
                        && !youtubeEmbedFallbackActive
                    ) {
                        showYouTubeEmbedFallback(videoObj);
                    }
                }, 15000);
                videojsPlayer.one('playing', () => {
                    youtubePlaybackStarted = true;
                    window.clearTimeout(youtubeStartupTimeout);
                    youtubeStartupTimeout = null;
                });
                videojsPlayer.one('error', () => {
                    window.clearTimeout(youtubeStartupTimeout);
                    youtubeStartupTimeout = null;
                    if (loadSequence === playbackLoadSequence && !youtubePlaybackStarted) {
                        showYouTubeEmbedFallback(videoObj);
                    }
                });
                videojsPlayer.useYouTube(sourceUrl);
                configureDefaultCaptionActivation(loadSequence);
                videojsPlayer.volume(playerVolume / 100);
                videojsPlayer.one('loadedmetadata', () => {
                    if (loadSequence !== playbackLoadSequence) return;
                    if (videoObj.time > 5) videojsPlayer.currentTime(videoObj.time);
                    else updateVideoProgress(videojsPlayer.currentTime() || 0);
                    startLessonPlayback(loadSequence, 'videojs');
                });
            } else if (videojsPlayer && videojsElement) {
                clearOfflineCaptionTrack();
                document.querySelector('.player-section')?.classList.toggle('offline-video-active', isOffline);
                activateDirectVideoPlayer();
                videojsPlayer.reset();
                videojsPlayer.autoplay(true);
                videojsPlayer.controls(true);
                configureDefaultCaptionActivation(loadSequence);
                videojsPlayer.one('loadedmetadata', () => {
                    if (loadSequence !== playbackLoadSequence) return;
                    if (videoObj.time > 5) videojsPlayer.currentTime(videoObj.time);
                    else updateVideoProgress(videojsPlayer.currentTime() || 0);
                });
                videojsPlayer.one('canplay', () => startLessonPlayback(loadSequence, 'videojs'));
                videojsPlayer.src({ src: sourceUrl, type: getVideoMimeType(sourceUrl) });
                videojsPlayer.ready(() => {
                    if (loadSequence !== playbackLoadSequence) return;
                    videojsPlayer.volume(playerVolume / 100);
                    if (isOffline) {
                        const language = getCourseLanguage({
                            id: currentCourse,
                            language: currentCourseDetails?.language
                        });
                        addOfflineCaptionTrack(videoObj.url, language, loadSequence, getOfflineVideoLocation(videoObj));
                    }
                    videojsPlayer.focus();
                });
            } else if (videojsElement) {
                clearOfflineCaptionTrack();
                document.querySelector('.player-section')?.classList.toggle('offline-video-active', isOffline);
                activateDirectVideoPlayer();
                videojsElement.autoplay = true;
                videojsElement.controls = true;
                configureDefaultCaptionActivation(loadSequence, videojsElement);
                videojsElement.onloadedmetadata = () => {
                    if (loadSequence !== playbackLoadSequence) return;
                    if (videoObj.time > 5) videojsElement.currentTime = videoObj.time;
                    updateVideoProgress(videojsElement.currentTime || 0);
                    if (isOffline) {
                        const language = getCourseLanguage({
                            id: currentCourse,
                            language: currentCourseDetails?.language
                        });
                        addOfflineCaptionTrack(videoObj.url, language, loadSequence, getOfflineVideoLocation(videoObj));
                    }
                };
                videojsElement.oncanplay = () => startLessonPlayback(loadSequence, 'videojs');
                videojsElement.ontimeupdate = () => updateVideoProgress(videojsElement.currentTime || 0);
                videojsElement.onplaying = () => onPlayerStateChange('playing');
                videojsElement.onpause = () => onPlayerStateChange('pause');
                videojsElement.onended = () => onPlayerStateChange('ended');
                videojsElement.focus();
                videojsElement.src = sourceUrl;
                videojsElement.load();
            }
        };
        const offlineApi = window.universidadeLivreDesktop || window.universidadeLivreMobile;
        if (offlineApi && isOfflineDownloadableVideo(videoObj.url)) {
            offlineApi.resolveOfflineVideo(videoObj.url, getOfflineVideoLocation(videoObj))
                .then(offlineUrl => setVideoSource(offlineUrl || videoObj.url, Boolean(offlineUrl)))
                .catch(error => {
                    console.error('[Offline] Não foi possível localizar o vídeo baixado:', error);
                    setVideoSource(videoObj.url);
                });
        } else {
            setVideoSource(videoObj.url);
        }
        const titleEl = document.getElementById("currentVideoTitle");
        if (titleEl) titleEl.innerText = videoObj.title;
        updateVideoProgress(videoObj.time || 0);
        saveAllProgress();
    }

    async function loadCourseVideoDescription(videoObj) {
        const content = document.getElementById('videoDescriptionContent');
        const requestSequence = ++videoDescriptionRequestSequence;
        if (!content) return;
        content.textContent = '';

        const videoId = getYouTubeVideoId(videoObj?.url);
        if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return;

        content.textContent = t('loading', 'Carregando...');
        try {
            let result;
            if (typeof window.universidadeLivreMobile?.getYouTubeDescription === 'function') {
                result = await window.universidadeLivreMobile.getYouTubeDescription({ videoId });
            } else {
                const endpoint = new URL('api/youtube-description.php', window.location.href);
                endpoint.searchParams.set('id', videoId);
                const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
                const contentType = response.headers.get('content-type') || '';
                if (!contentType.toLowerCase().includes('application/json')) {
                    throw new Error(`O serviço de descrição retornou ${contentType || 'uma resposta sem tipo definido'} em vez de JSON.`);
                }
                result = await response.json();
                if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
            }
            if (requestSequence !== videoDescriptionRequestSequence) return;
            if (result.videoId !== videoId || typeof result.description !== 'string') {
                throw new Error('A resposta do serviço de descrição não é válida.');
            }
            const description = result.description.trim();
            if (description) {
                renderVideoDescription(content, description);
            } else {
                content.textContent = t('no_description', 'Sem descrição disponível.');
            }
        } catch (error) {
            if (requestSequence !== videoDescriptionRequestSequence) return;
            console.error('[Cursos] Não foi possível carregar a descrição do vídeo:', error);
            content.textContent = t('no_description', 'Sem descrição disponível.');
        }
    }

    function renderVideoDescription(content, description) {
        const urlPattern = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
        const fragment = document.createDocumentFragment();
        let lastIndex = 0;
        let match;

        while ((match = urlPattern.exec(description)) !== null) {
            const matchedUrl = match[0];
            let urlText = matchedUrl;
            while (/[.,!?;:)\]}]$/.test(urlText)) {
                const closingPair = { ')': '(', ']': '[', '}': '{' }[urlText.at(-1)];
                if (closingPair) {
                    const closingCount = [...urlText].filter(character => character === urlText.at(-1)).length;
                    const openingCount = [...urlText].filter(character => character === closingPair).length;
                    if (closingCount <= openingCount) break;
                }
                urlText = urlText.slice(0, -1);
            }
            const trailingPunctuation = matchedUrl.slice(urlText.length);
            const href = urlText.toLowerCase().startsWith('www.') ? `https://${urlText}` : urlText;

            fragment.append(document.createTextNode(description.slice(lastIndex, match.index)));

            const parsedUrl = URL.canParse(href) ? new URL(href) : null;
            if (parsedUrl && ['http:', 'https:'].includes(parsedUrl.protocol) && parsedUrl.hostname) {
                const link = document.createElement('a');
                link.href = parsedUrl.href;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = urlText;
                fragment.append(link);
            } else {
                fragment.append(document.createTextNode(urlText));
            }

            fragment.append(document.createTextNode(trailingPunctuation));
            lastIndex = match.index + matchedUrl.length;
        }

        fragment.append(document.createTextNode(description.slice(lastIndex)));
        content.replaceChildren(fragment);
    }

    function getYouTubeVideoId(value) {
        if (!value || typeof value !== 'string') return null;
        try {
            const url = new URL(value, window.location.href);
            const hostname = url.hostname.replace(/^www\./, '').toLowerCase();
            if (hostname === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
            if (hostname === 'youtube.com' || hostname === 'm.youtube.com' || hostname === 'youtube-nocookie.com') {
                if (url.pathname === '/watch') return url.searchParams.get('v');
                const pathParts = url.pathname.split('/').filter(Boolean);
                if (pathParts[0] === 'embed' || pathParts[0] === 'shorts' || pathParts[0] === 'live') {
                    return pathParts[1] || null;
                }
            }
        } catch (error) {
            console.warn('[Player] URL de vídeo inválida:', value, error);
        }
        return null;
    }

    function markCurrentVideoWatched() {
        let lesson = lessons[currentLessonId];
        if (!lesson) return;
        let currentVideo = lesson.videos[currentVideoInLesson];
        if (!currentVideo.watched) {
            currentVideo.watched = true;
            syncVideosWatched();
            let completed = updateLessonCompletion(currentLessonId);
            if (completed) {
                if (currentVideoInLesson + 1 < lesson.videos.length) {
                    currentVideoInLesson++;
                    loadCurrentLesson();
                } else if (currentLessonId + 1 < lessons.length && lessons[currentLessonId + 1].unlocked) {
                    currentLessonId++;
                    currentVideoInLesson = 0;
                    loadCurrentLesson();
                } else {
                    alert(t('all_videos_completed'));
                }
            } else {
                if (currentVideoInLesson + 1 < lesson.videos.length) {
                    currentVideoInLesson++;
                    loadCurrentLesson();
                }
            }
            saveAllProgress();
            renderCurrentLessonPanel();
            renderUnifiedCourseContent();
            expandCurrentLessonInUnifiedContent();
            updateCurrentDiscipline();
            updateNotificationPosition();
        } else {
            alert(t('video_already_watched'));
        }
    }

    function nextVideo() {
        let lesson = lessons[currentLessonId];
        if (!lesson) return;
        const currentItem = lesson.videos[currentVideoInLesson];
        if (currentItem?.type === 'memory-card' && !currentItem.watched) {
            currentItem.watched = true;
            syncVideosWatched();
            updateLessonCompletion(currentLessonId);
        }
        if (currentVideoInLesson + 1 < lesson.videos.length) {
            currentVideoInLesson++;
            loadCurrentLesson();
        } else if (currentLessonId + 1 < lessons.length && lessons[currentLessonId + 1].unlocked) {
            currentLessonId++;
            currentVideoInLesson = 0;
            loadCurrentLesson();
        } else {
            alert(t('next_locked'));
        }
        if (currentItem?.type === 'memory-card') saveAllProgress();
    }
    function prevVideo() {
        if (currentVideoInLesson > 0) {
            currentVideoInLesson--;
            loadCurrentLesson();
        } else if (currentLessonId > 0) {
            currentLessonId--;
            currentVideoInLesson = lessons[currentLessonId].videos.length - 1;
            loadCurrentLesson();
        } else {
            alert(t('first_video'));
        }
    }

    function updateCurrentDiscipline() {
        let lesson = lessons[currentLessonId];
        if (!lesson) return;
        const discipline = lesson.videos[0].title.split(' - ')[0];
        if (currentDiscipline !== discipline) {
            currentDiscipline = discipline;
            persistCommunityStudyContext();
            const bibliografiaTab = document.getElementById('bibliografia-tab');
            if (bibliografiaTab && bibliografiaTab.classList.contains('active')) {
                renderBooksFilteredByDiscipline(currentDiscipline);
            }
            if (activeTab === 'notas') renderCourseNotes();
        }
    }

    function renderCurrentLessonPanel() {
        let container = document.getElementById("currentLessonPanelContent");
        if (!container) return;
        let lesson = lessons[currentLessonId];
        if (!lesson) { container.innerHTML = `<p>${t('loading')}</p>`; return; }
        let watched = lesson.videos.filter(v => v.watched).length;
        let percent = (watched / lesson.videos.length) * 100;
        const hasNonVideoContent = lesson.videos.some(video => video.type === 'memory-card' || video.type === 'article');
        const lessonItemLabel = t(hasNonVideoContent ? 'lesson_items' : 'videos');
        let html = `<div class="current-lesson-info">
                        <strong>${t('lesson_label')} ${currentLessonId + 1}</strong> · ${Math.round(lesson.totalDuration)} min<br>
                        <small>${watched}/${lesson.videos.length} ${lessonItemLabel}</small>
                        <div class="lesson-progress-bar" style="margin-top:4px;">
                            <div class="lesson-progress-fill" style="width:${percent}%;"></div>
                        </div>
                    </div>
                    <div class="current-lesson-videos">`;
        lesson.videos.forEach((v, idx) => {
            let isCurrent = idx === currentVideoInLesson;
            let watchedClass = v.watched ? 'watched' : '';
            html += `<div class="current-video-item ${watchedClass}" data-video-index="${idx}">
                        <i class="fas ${isCurrent ? 'fa-play-circle' : (v.watched ? 'fa-check-circle' : 'fa-circle')}"></i> ${escapeHtml(v.title)}
                    </div>`;
        });
        html += `</div>`;
        container.innerHTML = html;
        container.querySelectorAll('.current-video-item').forEach(el => {
            let idx = parseInt(el.dataset.videoIndex, 10);
            if (!isNaN(idx) && lessons[currentLessonId].unlocked) el.addEventListener('click', () => { currentVideoInLesson = idx; loadCurrentLesson(); });
        });
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
        updateNotificationPosition();
    }

    function formatDownloadEta(seconds) {
        if (!Number.isFinite(seconds) || seconds < 0) return t('download_eta_calculating');
        const totalSeconds = Math.ceil(seconds);
        let duration;
        if (totalSeconds >= 3600) {
            duration = t('download_time_hours_minutes', {
                hours: Math.floor(totalSeconds / 3600),
                minutes: Math.floor((totalSeconds % 3600) / 60)
            });
        } else if (totalSeconds >= 60) {
            duration = t('download_time_minutes_seconds', {
                minutes: Math.floor(totalSeconds / 60),
                seconds: totalSeconds % 60
            });
        } else {
            duration = t('download_time_seconds', { seconds: totalSeconds });
        }
        return t('download_eta_remaining', { time: duration });
    }

    function openStageDownloadProgress(
        stageName,
        totalCount,
        completedBefore = 0,
        stageTotal = totalCount,
        stageVideoIndexes = []
    ) {
        const modal = document.getElementById('stageDownloadProgressModal');
        const closeButton = document.getElementById('stageDownloadProgressClose');
        const stage = document.getElementById('stageDownloadProgressStage');
        const status = document.getElementById('stageDownloadProgressStatus');
        const current = document.getElementById('stageDownloadProgressCurrent');
        const progressBar = document.getElementById('stageDownloadProgressBar');
        const count = document.getElementById('stageDownloadProgressCount');
        const percent = document.getElementById('stageDownloadProgressPercent');
        const eta = document.getElementById('stageDownloadProgressEta');
        if (!modal || !closeButton || !stage || !status || !current || !progressBar || !count || !percent || !eta) {
            throw new Error('A janela de progresso do download não está disponível.');
        }

        stage.textContent = stageName;
        current.textContent = '';
        status.textContent = t('download_progress_preparing');
        count.textContent = t('download_progress_count', { completed: completedBefore, total: stageTotal });
        percent.textContent = t('download_progress_percent', {
            percent: Math.floor(completedBefore / Math.max(1, stageTotal) * 100)
        });
        eta.textContent = t('download_eta_calculating');
        if (completedBefore > 0) {
            progressBar.value = completedBefore / Math.max(1, stageTotal) * 100;
        } else {
            progressBar.removeAttribute('value');
        }
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');

        let estimatedRemainingSeconds = null;
        let etaUpdatedAt = Date.now();
        let highestDisplayedCompleted = completedBefore;
        let highestDisplayedPercent = completedBefore / Math.max(1, stageTotal) * 100;
        const renderEta = () => {
            eta.textContent = estimatedRemainingSeconds === null
                ? t('download_eta_calculating')
                : formatDownloadEta(Math.max(0, estimatedRemainingSeconds - (Date.now() - etaUpdatedAt) / 1000));
        };
        const etaTimer = setInterval(renderEta, 1000);
        const close = () => {
            clearInterval(etaTimer);
            modal.hidden = true;
            modal.setAttribute('aria-hidden', 'true');
            closeButton.removeEventListener('click', close);
            document.removeEventListener('keydown', onKeyDown);
        };
        const onKeyDown = event => {
            if (event.key === 'Escape' && !modal.hidden) close();
        };
        closeButton.addEventListener('click', close);
        document.addEventListener('keydown', onKeyDown);
        closeButton.focus();

        return {
            close,
            update(progress) {
                const total = stageTotal;
                let completed = completedBefore
                    + (Number.isFinite(progress.completedCount) ? progress.completedCount : 0);
                const currentPercent = Number.isFinite(progress.videoPercent) ? progress.videoPercent : 0;
                let stagePercent = Number.isFinite(progress.overallPercent)
                    ? Math.min(100, Math.max(0, (
                        completedBefore + (total - completedBefore) * progress.overallPercent / 100
                    ) / Math.max(1, total) * 100))
                    : Math.min(100, Math.max(0, (
                        completed + (['downloading', 'saving'].includes(progress.status) ? currentPercent / 100 : 0)
                    ) / Math.max(1, total) * 100));
                if (window.universidadeLivreMobile) {
                    completed = Math.min(stageTotal, Math.max(highestDisplayedCompleted, completed));
                    highestDisplayedCompleted = completed;
                    stagePercent = Math.min(100, Math.max(highestDisplayedPercent, stagePercent));
                    highestDisplayedPercent = stagePercent;
                }
                if (progress.status === 'starting' && !Number.isFinite(progress.videoPercent)) {
                    progressBar.removeAttribute('value');
                } else {
                    progressBar.value = stagePercent;
                }
                count.textContent = t('download_progress_count', { completed, total });
                percent.textContent = t('download_progress_percent', { percent: Math.floor(stagePercent) });
                current.textContent = progress.currentTitle || '';
                if (progress.status === 'complete' || progress.status === 'error') {
                    estimatedRemainingSeconds = null;
                    eta.textContent = '';
                    clearInterval(etaTimer);
                } else if (Number.isFinite(progress.estimatedRemainingSeconds)
                    && progress.estimatedRemainingSeconds >= 0) {
                    estimatedRemainingSeconds = progress.estimatedRemainingSeconds;
                    etaUpdatedAt = Date.now();
                    renderEta();
                } else if (progress.status === 'starting'
                    || progress.status === 'retrying'
                    || progress.status === 'video-failed') {
                    estimatedRemainingSeconds = null;
                    eta.textContent = t('download_eta_calculating');
                } else if (progress.status === 'waiting-network') {
                    estimatedRemainingSeconds = null;
                    eta.textContent = t('download_progress_waiting_network');
                } else if (estimatedRemainingSeconds === null) {
                    renderEta();
                }

                if (progress.status === 'starting') {
                    status.textContent = t('download_progress_preparing');
                } else if (progress.status === 'waiting-network') {
                    status.textContent = t('download_progress_waiting_network');
                } else if (progress.status === 'downloading') {
                    status.textContent = t('download_progress_video', {
                        current: Number.isInteger(stageVideoIndexes[progress.currentIndex - 1])
                            ? stageVideoIndexes[progress.currentIndex - 1] + 1
                            : progress.currentIndex,
                        total
                    });
                } else if (progress.status === 'saving') {
                    status.textContent = t('download_progress_saving');
                } else if (progress.status === 'retrying') {
                    status.textContent = t('download_progress_retrying', {
                        attempt: progress.attempt,
                        reason: progress.retryReason || t('download_progress_retrying_unknown')
                    });
                } else if (progress.status === 'video-complete') {
                    status.textContent = t('download_progress_video_done');
                } else if (progress.status === 'video-failed') {
                    status.textContent = t('download_progress_video_failed');
                } else if (progress.status === 'complete') {
                    status.textContent = progress.failedCount
                        ? t('download_progress_finished_partial', {
                            downloaded: completed,
                            failed: progress.failedCount
                        })
                        : t('download_progress_finished');
                    current.textContent = '';
                } else if (progress.status === 'error') {
                    status.textContent = t('download_stage_error');
                    eta.textContent = '';
                }
            }
        };
    }

    function renderUnifiedCourseContent() {
        let container = document.getElementById("unifiedContentList");
        if (!container) return;
        const courseView = document.getElementById('courseView');
        const lessonViewOpen = courseView?.classList.contains('lesson-open');
        const heading = document.querySelector('#unifiedCourseContent .course-content-heading h3');
        if (heading) {
            heading.innerHTML = lessonViewOpen
                ? `<i class="fas fa-book-open"></i> ${t('course_content_discipline')}`
                : `<i class="fas fa-book-open"></i> ${t('course_content_course')}`;
        }
        updateFinalExamButton();
        container.innerHTML = "";
        if (!stagesData.length) return;

        if (activeStageIndex === null || !isStageUnlocked(activeStageIndex)) {
            activeStageIndex = stagesData.findIndex((_, index) => isStageUnlocked(index));
            if (activeStageIndex < 0) activeStageIndex = 0;
        }

        if (activeStageIndex === 0 && !container.dataset.stageSelected) {
            const heading = document.createElement('div');
            heading.className = 'content-flow-intro';
            heading.innerHTML = `<strong>${t('choose_stage')}</strong><span>${t('stage_unlock_hint')}</span>`;
            container.appendChild(heading);
        }

        if (container.dataset.stageSelected === 'true') {
            const backButton = document.createElement('button');
            backButton.type = 'button';
            backButton.className = 'stage-back-btn';
            backButton.innerHTML = `<i class="fas fa-arrow-left"></i> ${t('all_stages')}`;
            backButton.addEventListener('click', () => {
                delete container.dataset.stageSelected;
                activeStageIndex = 0;
                renderUnifiedCourseContent();
            });
            container.appendChild(backButton);
            renderDisciplineCards(container, stagesData[activeStageIndex], activeStageIndex);
        } else {
            const stagesGrid = document.createElement('div');
            stagesGrid.className = 'stages-card-grid';
            const hasStartedCourse = allVideosFlat.some(video => video.watched) || currentLessonId > 0;
            if (currentDiscipline) {
                const continueCard = document.createElement('div');
                continueCard.className = 'continue-course-card';
                continueCard.setAttribute('role', 'button');
                continueCard.setAttribute('tabindex', '0');
                const requiresExam = !isExamExemptUser()
                    && hasStartedCourse
                    && isDisciplineCompleted(currentDiscipline)
                    && !isDisciplinePassed(currentDiscipline);
                const continueLabel = !hasStartedCourse
                    ? t('start_course')
                    : requiresExam ? t('take_discipline_exam') : t('continue_course');
                const continueDescription = !hasStartedCourse
                    ? t('start_course_description', { discipline: currentDiscipline })
                    : requiresExam
                        ? t('take_discipline_exam_description', { discipline: currentDiscipline })
                        : t('continue_course_description', { discipline: currentDiscipline });
                continueCard.innerHTML = `
                    <i class="fas ${!hasStartedCourse ? 'fa-rocket' : requiresExam ? 'fa-clipboard-question' : 'fa-play-circle'} fa-lg"></i>
                    <div><strong>${continueLabel}</strong><small>${escapeHtml(continueDescription)}</small></div>
                    <i class="fas fa-chevron-right continue-course-arrow"></i>`;
                const continueCourse = () => {
                    if (requiresExam) {
                        openDisciplineQuiz(currentDiscipline);
                    } else {
                        selectDiscipline(currentDiscipline);
                    }
                };
                continueCard.addEventListener('click', continueCourse);
                continueCard.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        continueCourse();
                    }
                });
                stagesGrid.appendChild(continueCard);
            }
            stagesData.forEach((stage, stageIdx) => {
                const unlocked = isStageUnlocked(stageIdx);
                const completedCount = stage.disciplines.filter(discipline => isDisciplinePassed(discipline.name)).length;
                const stageCardContainer = document.createElement('div');
                stageCardContainer.className = 'stage-card-container';
                const stageCard = document.createElement('button');
                stageCard.type = 'button';
                stageCard.className = `stage-card ${unlocked ? '' : 'stage-card-locked'} ${isStageComplete(stageIdx) ? 'stage-card-complete' : ''}`;
                stageCard.disabled = !unlocked;
                stageCard.innerHTML = `
                    <span class="stage-card-icon"><i class="fas ${unlocked ? (isStageComplete(stageIdx) ? 'fa-check' : 'fa-layer-group') : 'fa-lock'}"></i></span>
                    <span class="stage-card-body">
                        <strong>${escapeHtml(stage.name)}</strong>
                        <small>${t('stage_disciplines_approved', { completed: completedCount, total: stage.disciplines.length })}</small>
                    </span>
                    <i class="fas fa-chevron-right stage-card-arrow"></i>`;
                stageCardContainer.appendChild(stageCard);
                if (unlocked) {
                    stageCard.addEventListener('click', () => {
                        activeStageIndex = stageIdx;
                        container.dataset.stageSelected = 'true';
                        renderUnifiedCourseContent();
                    });
                }
                const downloadApi = window.universidadeLivreDesktop || window.universidadeLivreMobile;
                if (downloadApi) {
                    const subtitleLanguage = getCourseLanguage({
                        id: currentCourse,
                        language: currentCourseDetails?.language
                    });
                    const downloadLocation = {
                        language: subtitleLanguage,
                        category: currentCourseDetails?.courseLevel || 'outros',
                        course: currentCourseDetails?.name || currentCourse,
                        stage: stage.name
                    };
                    const downloadableVideos = stage.disciplines.flatMap(discipline =>
                        discipline.videos
                            .filter(video =>
                                video.type !== 'external'
                                && video.type !== 'exercise'
                                && video.type !== 'article'
                                && typeof video.title === 'string'
                                && video.title.length <= 300
                                && isOfflineDownloadableVideo(video.url)
                            )
                            .map(video => ({
                                title: video.title,
                                url: video.url,
                                location: {
                                    ...downloadLocation,
                                    discipline: discipline.name
                                }
                            }))
                    );
                    const downloadButton = document.createElement('button');
                    downloadButton.type = 'button';
                    downloadButton.className = 'stage-download-btn';
                    let downloadedIndexes = [];
                    let partialIndexes = [];
                    let statusReady = false;
                    let statusError = false;
                    let isBusy = false;
                    const applyDownloadStatus = status => {
                        if (!Array.isArray(status.downloadedIndexes)) {
                            throw new Error('O progresso dos downloads da etapa é inválido.');
                        }
                        downloadedIndexes = status.downloadedIndexes;
                        partialIndexes = window.universidadeLivreMobile
                            && Array.isArray(status.partialIndexes)
                            ? status.partialIndexes
                            : [];
                    };
                    const updateDownloadButton = () => {
                        const downloadedCount = downloadedIndexes.length;
                        const isComplete = downloadableVideos.length > 0
                            && downloadedCount === downloadableVideos.length;
                        let label;
                        let icon;
                        if (isBusy) {
                            label = t(isComplete ? 'download_stage_removing' : 'download_stage_in_progress');
                            icon = 'fa-spinner fa-spin';
                        } else if (!statusReady) {
                            label = t('download_stage_checking');
                            icon = 'fa-spinner fa-spin';
                        } else if (!downloadableVideos.length) {
                            label = t('download_stage');
                            icon = 'fa-download';
                        } else if (statusError) {
                            label = t('download_stage_status_error');
                            icon = 'fa-triangle-exclamation';
                        } else if (isComplete) {
                            label = t('download_stage_delete');
                            icon = 'fa-trash';
                        } else if (downloadedCount > 0 || partialIndexes.length > 0) {
                            label = t('download_stage_continue');
                            icon = 'fa-download';
                        } else {
                            label = t('download_stage');
                            icon = 'fa-download';
                        }
                        downloadButton.disabled = isBusy
                            || !statusReady
                            || statusError
                            || !downloadableVideos.length;
                        downloadButton.title = statusError || isComplete
                            ? label
                            : downloadableVideos.length
                                ? t('download_stage_title', { count: downloadableVideos.length })
                                : t('download_stage_unavailable');
                        downloadButton.setAttribute('aria-label', label);
                        downloadButton.innerHTML = `<i class="fas ${icon}" aria-hidden="true"></i><span>${label}</span>`;
                    };
                    updateDownloadButton();
                    downloadButton.addEventListener('click', async () => {
                        if (!downloadableVideos.length) {
                            alert(t('download_stage_unavailable'));
                            return;
                        }
                        if (downloadButton.disabled || isBusy) return;
                        const requestedRemove = downloadedIndexes.length === downloadableVideos.length;
                        isBusy = true;
                        updateDownloadButton();
                        if (window.universidadeLivreMobile) {
                            try {
                                const latestStatus = await downloadApi.getStageDownloadStatus({
                                    videos: downloadableVideos,
                                    language: subtitleLanguage
                                });
                                applyDownloadStatus(latestStatus);
                                statusError = false;
                            } catch (error) {
                                console.error('[Offline] Não foi possível atualizar o progresso antes da retomada:', error);
                                statusError = true;
                                isBusy = false;
                                statusReady = true;
                                updateDownloadButton();
                                alert(t('download_stage_status_error'));
                                return;
                            }
                        }
                        const isComplete = downloadedIndexes.length === downloadableVideos.length;
                        if (isComplete !== requestedRemove) {
                            isBusy = false;
                            statusReady = true;
                            updateDownloadButton();
                            return;
                        }
                        updateDownloadButton();
                        if (isComplete) {
                            try {
                                await downloadApi.removeStageDownloads({ videos: downloadableVideos, language: subtitleLanguage });
                                downloadedIndexes = [];
                                partialIndexes = [];
                                const status = await downloadApi.getStageDownloadStatus({ videos: downloadableVideos, language: subtitleLanguage });
                                applyDownloadStatus(status);
                                statusError = false;
                            } catch (error) {
                                console.error('[Offline] Não foi possível apagar os downloads da etapa:', error);
                                alert(t('download_stage_remove_error'));
                            } finally {
                                isBusy = false;
                                statusReady = true;
                                updateDownloadButton();
                            }
                            return;
                        }
                        const downloadedSet = new Set(downloadedIndexes);
                        const pendingIndexes = downloadableVideos
                            .map((_, index) => index)
                            .filter(index => !downloadedSet.has(index));
                        const videosToDownload = pendingIndexes.map(index => downloadableVideos[index]);
                        let progressWindow;
                        let removeProgressListener = () => {};
                        try {
                            const downloadId = window.crypto.randomUUID();
                            progressWindow = openStageDownloadProgress(
                                stage.name,
                                videosToDownload.length,
                                downloadedIndexes.length,
                                downloadableVideos.length,
                                pendingIndexes
                            );
                            removeProgressListener = downloadApi.onDownloadProgress(progress => {
                                if (progress.downloadId !== downloadId) return;
                                progressWindow.update(progress);
                            });
                            const result = await downloadApi.downloadStage({
                                videos: videosToDownload,
                                language: subtitleLanguage,
                                downloadId
                            });
                            progressWindow.update({
                                status: 'complete',
                                processedCount: videosToDownload.length,
                                completedCount: result.downloaded,
                                failedCount: result.failed.length,
                                totalCount: videosToDownload.length,
                                videoPercent: 100,
                                overallPercent: 100,
                                estimatedRemainingSeconds: 0
                            });
                            if (result.failed.length) {
                                console.warn('[Offline] Algumas videoaulas não puderam ser baixadas:', result.failed);
                                const firstFailure = result.failed[0];
                                const failureMessage = String(firstFailure.error || t('download_stage_error')).slice(0, 800);
                                alert(`${t('download_stage_partial', {
                                    downloaded: result.downloaded,
                                    failed: result.failed.length
                                })}\n\n${firstFailure.title}: ${failureMessage}`);
                            }
                        } catch (error) {
                            console.error('[Offline] Não foi possível baixar a etapa:', error);
                            progressWindow?.update({ status: 'error' });
                            const errorMessage = error?.message || t('download_stage_error');
                            alert(errorMessage);
                        } finally {
                            removeProgressListener();
                            try {
                                const status = await downloadApi.getStageDownloadStatus({ videos: downloadableVideos, language: subtitleLanguage });
                                applyDownloadStatus(status);
                                statusError = false;
                            } catch (error) {
                                console.error('[Offline] Não foi possível verificar os downloads da etapa:', error);
                                statusError = true;
                            }
                            isBusy = false;
                            statusReady = true;
                            updateDownloadButton();
                        }
                    });
                    stageCardContainer.appendChild(downloadButton);
                    if (downloadableVideos.length) {
                        downloadApi.getStageDownloadStatus({ videos: downloadableVideos, language: subtitleLanguage }).then(status => {
                            applyDownloadStatus(status);
                            statusReady = true;
                            updateDownloadButton();
                        }).catch(error => {
                            console.error('[Offline] Não foi possível verificar os downloads da etapa:', error);
                            statusError = true;
                            statusReady = true;
                            updateDownloadButton();
                        });
                    } else {
                        statusReady = true;
                        updateDownloadButton();
                    }
                }
                stagesGrid.appendChild(stageCardContainer);
            });
            container.appendChild(stagesGrid);
            const finalExamCard = document.createElement('button');
            finalExamCard.type = 'button';
            finalExamCard.className = 'final-exam-card';
            finalExamCard.innerHTML = `
                <span class="final-exam-card-icon"><i class="fas fa-trophy"></i></span>
                <span class="final-exam-card-body">
                    <strong data-i18n="final_exam_button">Prova final</strong>
                    <small class="final-exam-card-status"></small>
                </span>
                <i class="fas fa-chevron-right final-exam-card-arrow"></i>`;
            finalExamCard.addEventListener('click', () => {
                if (!finalExamCard.disabled) openFinalExam();
            });
            container.appendChild(finalExamCard);
            updateFinalExamButton();
        }
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    function renderDisciplineCards(container, stage, stageIdx) {
        if (!stage) return;
        const lessonViewOpen = document.getElementById('courseView')?.classList.contains('lesson-open');
        const visibleDisciplines = lessonViewOpen && currentDiscipline
            ? stage.disciplines.filter(discipline => normalizeDisciplineKey(discipline.name) === normalizeDisciplineKey(currentDiscipline))
            : stage.disciplines;
        if (lessonViewOpen && visibleDisciplines.length) {
            const closeButton = document.createElement('button');
            closeButton.type = 'button';
            closeButton.className = 'stage-back-btn';
            closeButton.innerHTML = `<i class="fas fa-arrow-left"></i> ${t('back_to_disciplines')}`;
            closeButton.addEventListener('click', () => {
                stopAllMedia();
                document.getElementById('courseView')?.classList.remove('lesson-open');
                renderUnifiedCourseContent();
            });
            container.appendChild(closeButton);
        }
        const header = document.createElement('div');
        header.className = 'selected-stage-heading';
        const disciplineCountLabel = t(
            visibleDisciplines.length === 1 ? 'disciplines_in_stage' : 'disciplines_in_stage_plural',
            { count: visibleDisciplines.length }
        );
        header.innerHTML = `<span class="stage-card-icon"><i class="fas fa-layer-group"></i></span><div><strong>${escapeHtml(stage.name)}</strong><small>${disciplineCountLabel}</small></div>`;
        container.appendChild(header);

        const grid = document.createElement('div');
        grid.className = 'discipline-card-grid';
        visibleDisciplines.forEach(discipline => {
            const lessonsIndices = disciplineLessonsMap.get(discipline.name) || [];
            const lessonsForDisc = lessonsIndices.map(i => lessons[i]).filter(Boolean);
            const totalV = lessonsForDisc.reduce((sum, lesson) => sum + lesson.videos.length, 0);
            const watchedV = lessonsForDisc.reduce((sum, lesson) => sum + lesson.videos.filter(video => video.watched).length, 0);
            const discPercent = totalV ? Math.round((watchedV / totalV) * 100) : 0;
            const disciplineCompleted = isDisciplineCompleted(discipline.name);
            const disciplinePassed = isDisciplinePassed(discipline.name);
            const disciplineExamState = getDisciplineExamState(currentCourse, discipline.name);
            const retryBlocked = isQuizRetryBlocked(disciplineExamState);
            const disciplineUnlocked = isDisciplineUnlocked(discipline.name);
            const card = document.createElement('article');
            card.className = `discipline-card ${disciplineUnlocked ? '' : 'discipline-locked'} ${disciplinePassed ? 'discipline-passed' : ''}`;
            card.innerHTML = `
                <button class="discipline-card-heading" type="button" ${disciplineUnlocked ? '' : 'disabled'}><span class="discipline-card-icon"><i class="fas ${disciplinePassed ? 'fa-check' : 'fa-book-open'}"></i></span><span><strong>${escapeHtml(discipline.name)}</strong><small>${t('discipline_content_progress', { percent: discPercent })}</small></span></button>
                <div class="discipline-progress-track"><span style="width:${discPercent}%"></span></div>
                <div class="discipline-card-actions">
                    <button class="discipline-lessons-btn" type="button" ${disciplineUnlocked ? '' : 'disabled'}><i class="fas fa-play"></i> ${t('view_lessons')}</button>
                    <button class="discipline-quiz-btn" type="button" ${(!disciplineUnlocked || !disciplineCompleted || disciplinePassed || retryBlocked) ? 'disabled' : ''}><i class="fas fa-clipboard-question"></i> ${disciplinePassed ? t('approved') : retryBlocked ? t('quiz_retry_locked', { date: formatQuizRetryDate(disciplineExamState) }) : t('discipline_quiz_button')}</button>
                </div>
                <div class="weeks-container"></div>`;

            const weeksContainer = card.querySelector('.weeks-container');
            const lessonsButton = card.querySelector('.discipline-lessons-btn');
            const quizButton = card.querySelector('.discipline-quiz-btn');
            const weeks = [];
            for (let i = 0; i < lessonsForDisc.length; i += 5) weeks.push(lessonsForDisc.slice(i, i + 5));
            weeks.forEach((week, weekIndex) => {
                const weekDiv = document.createElement('div');
                weekDiv.className = 'week-group';
                weekDiv.innerHTML = `<div class="week-title">${t('week')} ${weekIndex + 1}</div>`;
                week.forEach(lesson => {
                    const lessonId = lessons.indexOf(lesson);
                    const lessonDiv = document.createElement('div');
                    lessonDiv.className = `lesson-item ${lesson.completed ? 'completed' : ''}`;
                    lessonDiv.innerHTML = `<span><i class="fas fa-play-circle"></i> ${t('lesson_label')} ${lessonId + 1}</span><span>${Math.round(lesson.totalDuration)}min</span>`;
                    lessonDiv.addEventListener('click', () => {
                        if (!lessons[lessonId]?.unlocked) {
                            alert(t('lesson_locked'));
                            return;
                        }
                        currentLessonId = lessonId;
                        currentVideoInLesson = 0;
                        loadCurrentLesson();
                    });
                    weekDiv.appendChild(lessonDiv);
                });
                weeksContainer.appendChild(weekDiv);
            });
            if (lessonViewOpen) weeksContainer.classList.add('open');
            lessonsButton?.addEventListener('click', () => {
                weeksContainer.classList.toggle('open');
                if (disciplineUnlocked) selectDiscipline(discipline.name);
            });
            quizButton?.addEventListener('click', () => {
                if (!disciplineCompleted) {
                    alert(t('discipline_quiz_locked'));
                    return;
                }
                openDisciplineQuiz(discipline.name);
            });
            grid.appendChild(card);
        });
        container.appendChild(grid);
    }

    function selectDiscipline(disciplineName) {
        if (!isDisciplineUnlocked(disciplineName)) {
            alert(t('discipline_locked'));
            return;
        }
        const lessonIds = disciplineToLessonsMap.get(disciplineName) || [];
        const availableLessons = lessonIds.filter(lessonId => lessons[lessonId]?.unlocked);
        const currentLessonForDiscipline = lessonIds.includes(currentLessonId) && lessons[currentLessonId]?.unlocked &&
            lessons[currentLessonId].videos.some(video => !video.watched)
            ? currentLessonId
            : availableLessons.find(lessonId => lessons[lessonId].videos.some(video => !video.watched));
        const nextLessonId = currentLessonForDiscipline ?? availableLessons[0];
        if (nextLessonId === undefined) {
            alert(t('lesson_locked'));
            return;
        }
        currentLessonId = nextLessonId;
        const lesson = lessons[currentLessonId];
        activeStageIndex = lesson.videos[0].stageIdx;
        const contentList = document.getElementById('unifiedContentList');
        if (contentList) contentList.dataset.stageSelected = 'true';
        const firstUnwatchedVideo = lesson.videos.findIndex(video => !video.watched);
        currentVideoInLesson = firstUnwatchedVideo >= 0 ? firstUnwatchedVideo : 0;
        document.getElementById('courseView')?.classList.add('lesson-open');
        const backToDisciplineBtn = document.getElementById('backToDisciplineBtn');
        if (backToDisciplineBtn) backToDisciplineBtn.hidden = false;
        loadCurrentLesson();
        document.querySelector('.player-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function backToDiscipline() {
        stopAllMedia({ resetPlaybackPosition: true });
        window.finishFloatingMedia?.();
        document.getElementById('courseView')?.classList.remove('lesson-open');
        const backToDisciplineBtn = document.getElementById('backToDisciplineBtn');
        if (backToDisciplineBtn) backToDisciplineBtn.hidden = true;
        renderUnifiedCourseContent();
    }

    window.__handleUniversidadeLivreAndroidBack = function() {
        const courseView = document.getElementById('courseView');
        if (courseView?.classList.contains('lesson-open')) {
            backToDiscipline();
            return true;
        }

        const contentList = document.getElementById('unifiedContentList');
        if (contentList?.dataset.stageSelected === 'true') {
            delete contentList.dataset.stageSelected;
            activeStageIndex = 0;
            renderUnifiedCourseContent();
            return true;
        }

        if (courseView?.style.display === 'block' || courseView?.classList.contains('active')) {
            backToHome();
            return true;
        }

        return false;
    };

    const disciplineQuizCache = new Map();

    function getCourseQuizFile(courseId) {
        const courseMap = {
            administracao: 'cursos/portugues/graduacao/administracao/administracao-quiz.json',
            biologia: 'cursos/portugues/graduacao/biologia/biologia-quiz.json',
            accounting: 'cursos/ingles/graduacao/accounting/accounting-quiz.json',
            'ciencia-da-computacao': 'cursos/portugues/graduacao/ciencia-computacao/ciencia-computacao-quiz.json',
            'ciencias-de-la-computacion': 'cursos/espanhol/graduacao/ciencias-de-la-computacion/ciencias-de-la-computacion-quiz.json',
            matematica: 'cursos/portugues/graduacao/matematica/matematica-quiz.json',
            'matematica-licenciatura': 'cursos/portugues/graduacao/matematica-licenciatura/matematica-licenciatura-quiz.json',
            matematicas: 'cursos/espanhol/graduacao/matematicas/matematicas-quiz.json',
            computacao_grafica: 'cursos/portugues/pos-graduacao/computacao-grafica/computacao-grafica-quiz.json',
            embarcados: 'cursos/portugues/pos-graduacao/embarcados/embarcados-quiz.json',
            desenvolvimento_web: 'cursos/portugues/pos-graduacao/desenvolvimento-web/desenvolvimento-web-quiz.json',
            cybersecurity: 'cursos/portugues/pos-graduacao/cybersecurity/cybersecurity-quiz.json',
            devops: 'cursos/portugues/pos-graduacao/devops/devops-quiz.json',
            ciencia_de_dados: 'cursos/portugues/pos-graduacao/ciencia-de-dados/ciencia-de-dados-quiz.json',
            'ciencia-de-dados-bacharelado': 'cursos/portugues/graduacao/ciencia-de-dados/ciencia-de-dados-bacharelado-quiz.json',
            'computer-science': 'cursos/ingles/graduacao/computer-science/computer-science-quiz.json',
            'math': 'cursos/ingles/graduacao/math/math-quiz.json',
            'enem': 'cursos/portugues/ensino-medio/enem/enem-quiz.json',
            'espcex': 'cursos/portugues/ensino-medio/espcex/espcex-quiz.json',
            'analista-dados': 'cursos/portugues/trilha/analista-dados/analista-dados-quiz.json',
            'analista-datos': 'cursos/espanhol/trilha/analista-datos/analista-datos-quiz.json',
            'data-analyst': 'cursos/ingles/trilha/data-analyst/data-analyst-quiz.json',
            'microsoft-excel': 'cursos/portugues/trilha/microsoft-excel/microsoft-excel-quiz.json',
            'microsoft-excel-en': 'cursos/ingles/trilha/microsoft-excel/microsoft-excel-en-quiz.json',
            'microsoft-excel-es': 'cursos/espanhol/trilha/microsoft-excel/microsoft-excel-es-quiz.json',
            'power-bi': 'cursos/portugues/trilha/power-bi/power-bi-quiz.json',
            'power-bi-en': 'cursos/ingles/trilha/power-bi/power-bi-en-quiz.json',
            'power-bi-es': 'cursos/espanhol/trilha/power-bi/power-bi-es-quiz.json',
            'ingles': 'cursos/portugues/idiomas/ingles/ingles-quiz.json',
            'espanhol': 'cursos/portugues/idiomas/espanhol/espanhol-quiz.json',
            'espanhol-ingles': 'cursos/ingles/idiomas/espanhol-ingles/espanhol-ingles-quiz.json',
            'japones': 'cursos/portugues/idiomas/japones/japones-quiz.json',
            'portugues-brasileiro': 'cursos/ingles/idiomas/portugues-brasileiro/portugues-brasileiro-quiz.json',
            'japones-ingles': 'cursos/ingles/idiomas/japones-ingles/japones-ingles-quiz.json',
            'engenharia_computacao': 'cursos/portugues/graduacao/engenharia-computacao/engenharia-computacao-quiz.json',
            'engenharia-producao': 'cursos/portugues/graduacao/engenharia-producao/engenharia-producao-quiz.json',
            'letras': 'cursos/portugues/graduacao/letras/letras-quiz.json',
            'letras-portugues': 'cursos/portugues/graduacao/letras-portugues/letras-portugues-quiz.json',
            'pedagogia': 'cursos/portugues/graduacao/pedagogia/pedagogia-quiz.json',
            'gestao-publica': 'cursos/portugues/graduacao/gestao-publica/gestao-publica-quiz.json',
            'tecnologia-informacao': 'cursos/portugues/graduacao/tecnologia-informacao/tecnologia-informacao-quiz.json',
            'processos-gerenciais': 'cursos/portugues/graduacao/processos-gerenciais/processos-gerenciais-quiz.json',
            'fisica': 'cursos/portugues/graduacao/fisica/fisica-quiz.json',
            'quimica': 'cursos/portugues/graduacao/quimica/quimica-quiz.json'
        };
        return courseMap[courseId] || null;
    }

    function createFallbackQuizQuestions(disciplineName, count = 50) {
        const topicBase = (disciplineName || 'disciplina').trim();
        const tokens = topicBase.split(/\s+/).slice(0, 6);
        const domainWords = tokens.length ? tokens : ['disciplina', 'estudo', 'conhecimento'];
        const questionSeeds = [
            'Qual conceito é essencial para o domínio desta disciplina?',
            'Qual alternativa melhor descreve a aplicação prática desta temática?',
            'Por que essa habilidade é importante no contexto acadêmico?',
            'Qual elemento deve ser priorizado na análise do tema?',
            'Qual abordagem costuma gerar melhor compreensão do conteúdo?',
            'Em uma situação prática, qual decisão é mais adequada?',
            'Qual é a característica central dessa área de estudo?',
            'Qual ferramenta ou método é mais indicado para aprofundar o assunto?',
            'O que distingue a teoria da prática nesta disciplina?',
            'Qual afirmação melhor resume a competência esperada?'
        ];

        return Array.from({ length: count }, (_, index) => {
            const baseQuestion = questionSeeds[index % questionSeeds.length];
            const correctIndex = index % 4;
            const optionPool = [
                'Compreender os fundamentos e aplicar com raciocínio crítico.',
                'Memorizar respostas sem relacionar ao contexto.',
                'Evitar análise prática e focar apenas na teoria isolada.',
                'Priorizar solução mecânica em vez de entendimento conceitual.'
            ];
            const options = [
                optionPool[(correctIndex + 0) % optionPool.length],
                optionPool[(correctIndex + 1) % optionPool.length],
                optionPool[(correctIndex + 2) % optionPool.length],
                optionPool[(correctIndex + 3) % optionPool.length]
            ];
            const correctAnswer = options[correctIndex];
            const topicPhrase = domainWords.join(' ');
            return {
                id: `${normalize(disciplineName || 'disciplina')}-${index + 1}`,
                discipline: disciplineName,
                question: `${baseQuestion} Considere o tema ${topicPhrase}.`,
                options,
                correctIndex,
                correctAnswer,
                explanation: `A melhor resposta está ligada à compreensão conceitual e à aplicação crítica de ${topicPhrase}, em vez de memorização mecânica.`
            };
        });
    }

    async function loadCourseQuizBank(courseId) {
        if (disciplineQuizCache.has(courseId)) {
            return disciplineQuizCache.get(courseId);
        }
        const fileName = getCourseQuizFile(courseId);
        if (!fileName) {
            return [];
        }
        try {
            const response = await fetch(fileName);
            if (!response.ok) {
                throw new Error('Quiz não disponível para este curso');
            }
            const data = await response.json();
            disciplineQuizCache.set(courseId, data || []);
            return data || [];
        } catch (error) {
            console.warn('[Quiz] Arquivo de prova não encontrado para o curso:', courseId, error);
            disciplineQuizCache.set(courseId, []);
            return [];
        }
    }

    function findDisciplineQuestions(disciplineBank, disciplineName) {
        if (!Array.isArray(disciplineBank)) return [];
        const normalizedTarget = normalize(disciplineName || '');
        for (const item of disciplineBank) {
            if (normalize(item?.name || item?.discipline || '') === normalizedTarget) {
                return Array.isArray(item.questions) ? item.questions : [];
            }
        }
        return [];
    }

    function sampleQuizQuestions(questions, count) {
        const shuffled = [...questions];
        for (let index = shuffled.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
        }
        return shuffled.slice(0, count);
    }

    function buildQuizStateFromQuestions(disciplineName, questions, questionCount = 10) {
        const pool = Array.isArray(questions) && questions.length ? questions : createFallbackQuizQuestions(disciplineName, 50);
        const selected = [...pool].sort(() => Math.random() - 0.5).slice(0, questionCount);
        return {
            disciplineName,
            questions: selected,
            currentIndex: 0,
            answers: new Array(selected.length).fill(null),
            completed: false,
            startedAt: Date.now(),
            timeLimitMs: DISCIPLINE_QUIZ_TIME_LIMIT_MS,
            timeRemainingMs: DISCIPLINE_QUIZ_TIME_LIMIT_MS
        };
    }

    function openDisciplineQuiz(disciplineName) {
        const modal = document.getElementById('disciplineQuizModal');
        const title = document.getElementById('disciplineQuizTitle');
        if (!modal || !title) return;

        if (!isDisciplineCompleted(disciplineName) || !isDisciplineUnlocked(disciplineName)) {
            alert(t('discipline_quiz_locked'));
            return;
        }

        const courseId = currentCourse;
        if (!courseId) {
            alert(t('quiz_course_required'));
            return;
        }
        const examState = getDisciplineExamState(courseId, disciplineName);
        if (isQuizRetryBlocked(examState)) {
            showQuizRetryNotice(examState);
            return;
        }

        const openModal = async () => {
            const kicker = modal.querySelector('.discipline-quiz-kicker');
            if (kicker) kicker.textContent = t('discipline_quiz_title');
            let bank = await loadCourseQuizBank(courseId);
            let questions = findDisciplineQuestions(bank, disciplineName);
            if (!questions.length) {
                questions = createFallbackQuizQuestions(disciplineName, 50);
            }
            if (courseId === 'power-bi' || courseId === 'power-bi-en' || courseId === 'power-bi-es') {
                questions = sampleQuizQuestions(questions, POWER_BI_DISCIPLINE_QUESTION_COUNT);
            }
            const questionCount = courseId === 'power-bi' || courseId === 'power-bi-en' || courseId === 'power-bi-es'
                ? POWER_BI_DISCIPLINE_QUESTION_COUNT
                : 10;
            const state = buildQuizStateFromQuestions(disciplineName, questions, questionCount);
            title.textContent = `${disciplineName} · ${t('discipline_quiz_title')}`;
            modal.dataset.quizState = JSON.stringify(state);
            modal.setAttribute('aria-hidden', 'false');
            modal.style.display = 'flex';
            startDisciplineQuizTimer();
            renderDisciplineQuizQuestion();
        };

        openModal();
    }

    function renderDisciplineQuizQuestion() {
        const modal = document.getElementById('disciplineQuizModal');
        const statusEl = document.getElementById('disciplineQuizStatus');
        const questionEl = document.getElementById('disciplineQuizQuestion');
        const optionsEl = document.getElementById('disciplineQuizOptions');
        const navEl = document.getElementById('disciplineQuizNavigation');
        if (!modal || !statusEl || !questionEl || !optionsEl || !navEl) return;

        let state = null;
        try {
            state = JSON.parse(modal.dataset.quizState || '{}');
        } catch (e) {
            return;
        }

        if (!state || !Array.isArray(state.questions) || !state.questions.length) return;

        const current = state.questions[state.currentIndex];
        const answered = state.answers[state.currentIndex];
        const remaining = Math.max(0, Number(state.timeLimitMs || DISCIPLINE_QUIZ_TIME_LIMIT_MS) - (Date.now() - Number(state.startedAt || Date.now())));
        const progressLabel = t('quiz_question_progress', {
            current: state.currentIndex + 1,
            total: state.questions.length
        });
        const examLabel = state.finalExam ? `${t('final_exam_title')} · ` : '';
        statusEl.innerHTML = `<span>${escapeHtml(examLabel + progressLabel)}</span><span id="disciplineQuizTimer">${escapeHtml(t('quiz_time_remaining', { time: formatQuizCountdown(remaining) }))}</span>`;
        questionEl.innerHTML = `<strong>${escapeHtml(current.question)}</strong>`;

        optionsEl.innerHTML = current.options.map((option, index) => `
            <label class="discipline-quiz-option ${answered === index ? 'selected' : ''}">
                <input type="radio" name="disciplineQuizOption" value="${index}" ${answered === index ? 'checked' : ''}>
                <span>${escapeHtml(option)}</span>
            </label>
        `).join('');
        window.renderLatex?.(questionEl);
        window.renderLatex?.(optionsEl);

        optionsEl.querySelectorAll('input[name="disciplineQuizOption"]').forEach(input => {
            input.addEventListener('change', (event) => {
                const answerIndex = Number(event.target.value);
                state.answers[state.currentIndex] = answerIndex;
                modal.dataset.quizState = JSON.stringify(state);
                renderDisciplineQuizQuestion();
            });
        });

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'discipline-quiz-nav-btn secondary';
        prevBtn.textContent = 'Anterior';
        prevBtn.disabled = state.currentIndex === 0;
        prevBtn.onclick = () => {
            if (state.currentIndex > 0) {
                state.currentIndex -= 1;
                modal.dataset.quizState = JSON.stringify(state);
                renderDisciplineQuizQuestion();
            }
        };

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'discipline-quiz-nav-btn primary';
        nextBtn.textContent = state.currentIndex === state.questions.length - 1 ? 'Finalizar' : 'Próxima';
        nextBtn.onclick = () => {
            if (remaining <= 0) {
                finalizeDisciplineQuiz(true);
                return;
            }
            if (state.currentIndex < state.questions.length - 1) {
                state.currentIndex += 1;
                modal.dataset.quizState = JSON.stringify(state);
                renderDisciplineQuizQuestion();
            } else {
                finalizeDisciplineQuiz();
            }
        };

        navEl.innerHTML = '';
        navEl.appendChild(prevBtn);
        navEl.appendChild(nextBtn);
    }

    function finalizeDisciplineQuiz(autoTimeout = false) {
        const modal = document.getElementById('disciplineQuizModal');
        const statusEl = document.getElementById('disciplineQuizStatus');
        const questionEl = document.getElementById('disciplineQuizQuestion');
        const optionsEl = document.getElementById('disciplineQuizOptions');
        const navEl = document.getElementById('disciplineQuizNavigation');
        if (!modal || !statusEl || !questionEl || !optionsEl || !navEl) return;

        try {
            const state = JSON.parse(modal.dataset.quizState || '{}');
            if (!state || !Array.isArray(state.questions)) return;

            stopDisciplineQuizTimer();

            let score = 0;
            const summary = state.questions.map((q, idx) => {
                const answerIndex = state.answers[idx];
                const correct = answerIndex === q.correctIndex;
                if (correct) score += 1;
                const answerText = correct
                    ? t('quiz_correct_answer')
                    : t('quiz_correct_answer_label', { answer: q.options[q.correctIndex] });
                return `\n${idx + 1}. ${correct ? '✅' : '❌'} ${escapeHtml(q.question)}<br><small>${escapeHtml(answerText)}</small>`;
            }).join('<br>');

            const percent = Math.round((score / state.questions.length) * 100);
            const passed = percent >= DISCIPLINE_PASS_PERCENT;
            const disciplineName = state.disciplineName || currentDiscipline;
            const resultState = {
                passed,
                score,
                total: state.questions.length,
                percent,
                attempted: true,
                finishedAt: Date.now(),
                retryAvailableAt: passed ? null : Date.now() + QUIZ_RETRY_COOLDOWN_MS,
                userName: localStorage.getItem('userProfileName') || '',
                userNumber: localStorage.getItem('userNumber') || `UL-${localStorage.getItem('userMatricula') || ''}`,
                matricula: localStorage.getItem('userMatricula') || '',
                courseName: currentCourseDetails?.name || getCourseName(currentCourse),
                courseLevel: currentCourseDetails?.courseLevel || '',
                timeLimitMs: Number(state.timeLimitMs || FINAL_EXAM_TIME_LIMIT_MS),
                timeRemainingMs: Math.max(0, Number(state.timeRemainingMs || (Number(state.timeLimitMs || DISCIPLINE_QUIZ_TIME_LIMIT_MS) - (Date.now() - Number(state.startedAt || Date.now())))))
            };
            if (state.finalExam) {
                localStorage.setItem(getFinalExamStorageKey(currentCourse), JSON.stringify({ ...resultState, attempted: true }));
            } else {
                setDisciplineExamState(currentCourse, disciplineName, resultState);
                if (passed) refreshLessonUnlocks();
            }
            syncCoursePointsToGameWallet();

            statusEl.innerHTML = `<span>${autoTimeout ? t('quiz_time_expired') : t('quiz_final_result')}</span><strong>${score}/${state.questions.length}</strong>`;
            const retryMessage = passed ? '' : `<p>${escapeHtml(t('quiz_retry_wait', { date: formatQuizRetryDate(resultState) }))}</p>`;
            questionEl.innerHTML = `<div class='discipline-quiz-result'><h3>${escapeHtml(t('quiz_result_score', { score, total: state.questions.length }))}</h3><p>${escapeHtml(t('quiz_result_percent', { percent }))}</p>${passed ? `<p><strong>${escapeHtml(state.finalExam ? t('final_exam_passed_result') : t('quiz_passed'))}</strong></p>` : `<p><strong>${escapeHtml(t('quiz_failed'))}</strong> ${escapeHtml(t('quiz_pass_requirement', { percent: DISCIPLINE_PASS_PERCENT }))}</p>${retryMessage}`}</div>`;
            optionsEl.innerHTML = `<div class="discipline-quiz-summary">${summary}</div>`;
            window.renderLatex?.(optionsEl);
            navEl.innerHTML = '<button type="button" class="discipline-quiz-nav-btn primary" id="disciplineQuizCloseBtn">Fechar</button>';
            document.getElementById('disciplineQuizCloseBtn')?.addEventListener('click', () => {
                closeDisciplineQuiz();
                if (state.finalExam && passed) {
                    localStorage.setItem(`course_completed_${currentCourse}`, 'true');
                    if (window.showFinalCompletionModal) {
                        window.showFinalCompletionModal(currentCourse, currentCourseDetails?.name || getCourseName(currentCourse), currentCourseFolder);
                    }
                }
            });

            if (passed && !state.finalExam) {
                const currentStageIndex = stagesData.findIndex(stage =>
                    (stage.disciplines || []).some(discipline =>
                        normalizeDisciplineKey(discipline.name) === normalizeDisciplineKey(disciplineName)
                    )
                );
                const nextStage = stagesData[currentStageIndex + 1];
                if (currentStageIndex >= 0 && nextStage && isStageComplete(currentStageIndex)) {
                    queueNotification(`A etapa "${nextStage.name}" foi desbloqueada.`, 'success');
                }
            }

            renderUnifiedCourseContent();
        } catch (e) {
            console.error('[Quiz] Erro ao finalizar prova:', e);
        }
    }

    function closeDisciplineQuiz() {
        const modal = document.getElementById('disciplineQuizModal');
        if (!modal) return;
        stopDisciplineQuizTimer();
        modal.setAttribute('aria-hidden', 'true');
        modal.style.display = 'none';
        modal.dataset.quizState = '';
    }

    function attachDisciplineQuizModalHandlers() {
        const modal = document.getElementById('disciplineQuizModal');
        const closeBtn = document.querySelector('.close-discipline-quiz');
        if (!modal || !closeBtn) return;
        closeBtn.addEventListener('click', closeDisciplineQuiz);
    }

    // ========== BIBLIOTECA ==========
    async function loadLibraryBooks() {
        try {
            const response = await fetch('biblioteca/books.json');
            if (!response.ok) throw new Error('Erro ao carregar livros da biblioteca');
            const books = await response.json();
            libraryBooksMap.clear();
            books.forEach(book => libraryBooksMap.set(normalize(book.title), book));
            return true;
        } catch (error) {
            console.error('Erro ao carregar biblioteca:', error);
            return false;
        }
    }

    async function loadBooksForCourse(courseId) {
        if (booksCache.has(courseId)) return booksCache.get(courseId);
        const bookFiles = {
            administracao: 'cursos/portugues/graduacao/administracao/administracao-books.json',
            biologia: 'cursos/portugues/graduacao/biologia/biologia-books.json',
            accounting: 'cursos/ingles/graduacao/accounting/accounting-books.json',
            'ciencia-da-computacao': 'cursos/portugues/graduacao/ciencia-computacao/ciencia-computacao-books.json',
            'ciencias-de-la-computacion': 'cursos/espanhol/graduacao/ciencias-de-la-computacion/ciencias-de-la-computacion-books.json',
            matematica: 'cursos/portugues/graduacao/matematica/matematica-books.json',
            'matematica-licenciatura': 'cursos/portugues/graduacao/matematica-licenciatura/matematica-licenciatura-books.json',
            'matematica-em-espanhol': 'cursos/espanhol/graduacao/matematicas/matematicas-books.json',
            matematicas: 'cursos/espanhol/graduacao/matematicas/matematicas-books.json',
            math: 'cursos/ingles/graduacao/math/math-books.json',
            computacao_grafica: 'cursos/portugues/pos-graduacao/computacao-grafica/computacao-grafica-books.json',
            embarcados: 'cursos/portugues/pos-graduacao/embarcados/embarcados-books.json',
            desenvolvimento_web: 'cursos/portugues/pos-graduacao/desenvolvimento-web/desenvolvimento-web-books.json',
            cybersecurity: 'cursos/portugues/pos-graduacao/cybersecurity/cybersecurity-books.json',
            devops: 'cursos/portugues/pos-graduacao/devops/devops-books.json',
            ciencia_de_dados: 'cursos/portugues/pos-graduacao/ciencia-de-dados/ciencia-de-dados-books.json',
            'ciencia-de-dados-bacharelado': 'cursos/portugues/graduacao/ciencia-de-dados/ciencia-de-dados-books.json',
            'computer-science': 'cursos/ingles/graduacao/computer-science/computer-science-books.json',
            'enem': 'cursos/portugues/ensino-medio/enem/enem-books.json',
            'espcex': 'cursos/portugues/ensino-medio/espcex/espcex-books.json',
            'analista-dados': 'cursos/portugues/trilha/analista-dados/analista-dados-books.json',
            'analista-datos': 'cursos/espanhol/trilha/analista-datos/analista-datos-books.json',
            'data-analyst': 'cursos/ingles/trilha/data-analyst/data-analyst-books.json',
            'microsoft-excel-es': 'cursos/espanhol/trilha/microsoft-excel/microsoft-excel-es-books.json',
            'microsoft-excel-en': 'cursos/ingles/trilha/microsoft-excel/microsoft-excel-en-books.json',
            'microsoft-excel': 'cursos/portugues/trilha/microsoft-excel/microsoft-excel-books.json',
            'power-bi': 'cursos/portugues/trilha/power-bi/power-bi-books.json',
            'power-bi-en': 'cursos/ingles/trilha/power-bi/power-bi-en-books.json',
            'power-bi-es': 'cursos/espanhol/trilha/power-bi/power-bi-es-books.json',
            'ingles': 'cursos/portugues/idiomas/ingles/ingles-books.json',
            'espanhol': 'cursos/portugues/idiomas/espanhol/espanhol-books.json',
            'espanhol-ingles': 'cursos/ingles/idiomas/espanhol-ingles/espanhol-ingles-books.json',
            'japones': 'cursos/portugues/idiomas/japones/japones-books.json',
            'portugues-brasileiro': 'cursos/ingles/idiomas/portugues-brasileiro/portugues-brasileiro-books.json',
            'japones-ingles': 'cursos/ingles/idiomas/japones-ingles/japones-ingles-books.json',
            'engenharia_computacao': 'cursos/portugues/graduacao/engenharia-computacao/engenharia-computacao-books.json',
            'engenharia-producao': 'cursos/portugues/graduacao/engenharia-producao/engenharia-producao-books.json',
            'letras': 'cursos/portugues/graduacao/letras/letras-books.json',
            'letras-portugues': 'cursos/portugues/graduacao/letras-portugues/letras-portugues-books.json',
            'pedagogia': 'cursos/portugues/graduacao/pedagogia/pedagogia-books.json',
            'gestao-publica': 'cursos/portugues/graduacao/gestao-publica/gestao-publica-books.json',
            'tecnologia-informacao': 'cursos/portugues/graduacao/tecnologia-informacao/tecnologia-informacao-books.json',
            'processos-gerenciais': 'cursos/portugues/graduacao/processos-gerenciais/processos-gerenciais-books.json',
            'fisica': 'cursos/portugues/graduacao/fisica/fisica-books.json',
            'quimica': 'cursos/portugues/graduacao/quimica/quimica-books.json'
        };
        const fileName = bookFiles[courseId];
        if (!fileName) return [];
        try {
            const response = await fetch(fileName);
            if (!response.ok) return [];
            const books = await response.json();
            booksCache.set(courseId, books);
            return books;
        } catch (error) {
            console.error(`[Livros] Erro ao carregar ${fileName}:`, error);
            return [];
        }
    }

    function isPlaceholderCoverUrl(url) {
        if (!url || typeof url !== 'string') return false;
        const value = String(url).trim().toLowerCase();
        return value.includes('placehold.co')
            || value.includes('placeholder')
            || value.includes('via.placeholder')
            || value.includes('capa-generica')
            || value.includes('sem-capa')
            || value.includes('image_unavailable')
            || value.includes('book-cover') && value.includes('data:image/svg+xml');
    }

    function sanitizeCoverUrl(url) {
        if (!url || typeof url !== 'string') return null;
        const value = String(url).trim();
        if (!value || value === 'null' || value === 'undefined') return null;
        return isPlaceholderCoverUrl(value) ? null : value;
    }

    function getIsbnCoverUrl(book) {
        const isbn = String(book?.isbn || '').replace(/[^0-9Xx]/g, '');
        return isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg` : null;
    }

    const curatedCoverUrls = {
        'aprendendo a aprender': 'https://covers.openlibrary.org/b/id/13387593-L.jpg',
        'hábitos atômicos': 'https://books.google.com/books/content?id=qI6iDwAAQBAJ&printsec=frontcover&img=1&zoom=5&source=gbs_gdata',
        'trabalho focado': 'https://books.google.com/books/content?id=b6ZqDwAAQBAJ&printsec=frontcover&img=1&zoom=5&source=gbs_gdata'
    };

    function getCuratedCoverUrl(book) {
        const title = normalize(book?.title);
        return title ? curatedCoverUrls[title] || null : null;
    }

    async function fetchWithTimeout(url, options = {}, timeoutMs = 2500) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        try {
            return await fetch(url, { ...options, signal: controller.signal });
        } finally {
            clearTimeout(timeout);
        }
    }

    async function fetchOfficialCoverForBook(book) {
        const localCover = sanitizeCoverUrl(book?.cover);
        const curatedCover = getCuratedCoverUrl(book);
        if (curatedCover && curatedCover !== localCover) return curatedCover;

        const isbnCover = getIsbnCoverUrl(book);
        if (isbnCover && isbnCover !== localCover) {
            try {
                const verify = await fetchWithTimeout(isbnCover, { method: 'HEAD' });
                if (verify.ok) return isbnCover;
            } catch (error) {
                // tenta a busca textual quando o ISBN não entrega capa válida
            }
        }
        if (localCover) return null;

        const query = [book?.title, book?.author].filter(Boolean).join(' ');
        if (!query) return null;

        try {
            const googleResponse = await fetchWithTimeout(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=1`);
            if (googleResponse.ok) {
                const googleData = await googleResponse.json();
                const volume = googleData.items?.[0]?.volumeInfo;
                const googleCover = volume?.imageLinks
                    ? volume.imageLinks.extraLarge || volume.imageLinks.large || volume.imageLinks.medium || volume.imageLinks.thumbnail || volume.imageLinks.smallThumbnail || null
                    : null;
                if (googleCover) return googleCover;
            }
        } catch (error) {
            console.debug('[Cover] Google Books sem capa oficial para este item.', error);
        }

        try {
            const openLibraryResponse = await fetchWithTimeout(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=1`);
            if (!openLibraryResponse.ok) return null;
            const openLibraryData = await openLibraryResponse.json();
            const doc = openLibraryData.docs?.[0];
            if (!doc) return null;
            if (doc.cover_i) return `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`;
            if (Array.isArray(doc.isbn) && doc.isbn.length > 0) {
                const coverIsbn = String(doc.isbn[0]).replace(/[^0-9Xx]/g, '');
                if (coverIsbn) return `https://covers.openlibrary.org/b/isbn/${coverIsbn}-L.jpg`;
            }
        } catch (error) {
            console.debug('[Cover] Open Library sem capa oficial para este item.', error);
        }

        return null;
    }

    function findBookInLibrary(bibliographyBook) { return libraryBooksMap.get(normalize(bibliographyBook.title)) || null; }
    function goToLibrary(bookTitle) { localStorage.setItem('highlightBook', bookTitle); window.open('biblioteca/biblioteca.html', '_blank'); }

    function createEmptyBookCover(title) {
        const fallback = document.createElement('div');
        fallback.className = 'book-cover book-cover-empty';
        fallback.innerHTML = `<i class="fas fa-book-open"></i><span>${escapeHtml(title || t('no_description'))}</span>`;
        return fallback;
    }

    function ensureCurrentDiscipline() {
        if (currentDiscipline) return currentDiscipline;
        for (const stage of stagesData || []) {
            for (const disc of stage.disciplines || []) {
                if (disc.name) {
                    currentDiscipline = disc.name;
                    return currentDiscipline;
                }
            }
        }
        return null;
    }

    async function renderBooksFilteredByDiscipline(discipline) {
        const container = document.getElementById('booksList');
        if (!container) return;
        container.innerHTML = '';
        if (!discipline) {
            discipline = ensureCurrentDiscipline();
            if (!discipline) {
                container.innerHTML = `<div class="bibliografia-heading">${t('tab_bibliography')}</div><p>${t('loading')}</p>`;
                return;
            }
        }
        const books = await loadBooksForCourse(currentCourse);
        if (!books || books.length === 0) {
            container.innerHTML = `<div class="bibliografia-heading">${t('tab_bibliography')}</div><p>${t('no_books')}</p>`;
            return;
        }
        const normalizedDiscipline = normalize(discipline);
        const filteredBooks = books.filter(book => {
            const bookDiscipline = normalize(book.discipline);
            return bookDiscipline === normalizedDiscipline
                || bookDiscipline.includes(normalizedDiscipline)
                || normalizedDiscipline.includes(bookDiscipline);
        });
        const headingText = `${t('tab_bibliography')} — ${discipline}`;
        const booksToRender = filteredBooks.length > 0 ? filteredBooks : books;
        if (booksToRender.length === 0) {
            container.innerHTML = `<div class="bibliografia-heading">${escapeHtml(headingText)}</div><p>${t('no_books')}</p>`;
            return;
        }
        const fallbackHeading = filteredBooks.length > 0
            ? headingText
            : `${t('tab_bibliography')} — Bibliografia do curso`;

        const cardsHtml = await Promise.all(booksToRender.map(async book => {
            let detailsHtml = '';
            if (book.edition) detailsHtml += `<span>${escapeHtml(book.edition)}</span>`;
            if (book.year) detailsHtml += `<span>${escapeHtml(book.year)}</span>`;
            if (book.publisher) detailsHtml += `<span>${escapeHtml(book.publisher)}</span>`;
            if (book.language) detailsHtml += `<span>${escapeHtml(book.language)}</span>`;
            if (book.isbn) detailsHtml += `<span>ISBN: ${escapeHtml(book.isbn)}</span>`;
            if (book.category) detailsHtml += `<span>${escapeHtml(book.category)}</span>`;

            const existsInLibrary = !!findBookInLibrary(book);
            const officialCover = await fetchOfficialCoverForBook(book);
            const primaryCover = sanitizeCoverUrl(book.cover) || officialCover || '';
            const fallbackCover = primaryCover === officialCover ? getIsbnCoverUrl(book) : officialCover;
            const fallbackAttribute = fallbackCover && fallbackCover !== primaryCover
                ? ` data-fallback-cover="${safeAttr(fallbackCover)}"`
                : '';
            const coverMarkup = primaryCover
                ? `<img class="book-cover" src="${escapeHtml(primaryCover)}" alt="${escapeHtml(book.title)}" loading="eager"${fallbackAttribute}>`
                : `<div class="book-cover book-cover-empty"><i class="fas fa-book-open"></i><span>${escapeHtml(book.title)}</span></div>`;

            return `<div class="book-card animate-in">
                        <div class="book-left">${coverMarkup}</div>
                        <div class="book-right">
                            <div class="book-title">${escapeHtml(book.title)}</div>
                            <div class="book-author"><i class="fas fa-user"></i> ${escapeHtml(book.author)}</div>
                            ${detailsHtml ? `<div class="book-details">${detailsHtml}</div>` : ''}
                            <div class="book-description">${escapeHtml(book.description || t('no_description'))}</div>
                            <div class="book-actions">
                                <button class="book-details-btn" data-link="${safeAttr(book.link || '')}" ${!book.link ? 'disabled' : ''}>${t('book_details')}</button>
                                ${existsInLibrary ? `<button class="go-to-library-btn" data-title="${safeAttr(book.title)}">${t('go_to_library')}</button>` : ''}
                            </div>
                        </div>
                    </div>`;
        }));

        container.innerHTML = `<div class="bibliografia-heading animate-in">${escapeHtml(fallbackHeading)}</div><div class="books-container">${cardsHtml.join('')}</div>`;
        container.querySelectorAll('.book-cover').forEach(image => {
            const replaceWithFallback = () => {
                const fallback = image.dataset.fallbackCover;
                if (!fallback || image.dataset.fallbackAttempted === 'true') {
                    image.replaceWith(createEmptyBookCover(image.alt));
                    return;
                }
                image.dataset.fallbackAttempted = 'true';
                image.src = fallback;
            };
            image.addEventListener('error', replaceWithFallback);
            image.addEventListener('load', () => {
                if (image instanceof HTMLImageElement && image.naturalWidth <= 1) replaceWithFallback();
            });
            if (image instanceof HTMLImageElement && image.complete && image.naturalWidth <= 1) {
                replaceWithFallback();
            }
        });
        document.querySelectorAll('.book-details-btn').forEach(btn => btn.addEventListener('click', () => { const link = btn.getAttribute('data-link'); if (link && isValidUrl(link)) window.open(link, '_blank'); else alert(t('book_link_unavailable')); }));
        document.querySelectorAll('.go-to-library-btn').forEach(btn => btn.addEventListener('click', () => goToLibrary(btn.getAttribute('data-title'))));
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    // ========== TIME E CONTRIBUIDORES ==========
    async function loadTeamAndContributors(courseId) {
        const teamFiles = {
            administracao: 'cursos/portugues/graduacao/administracao/team-administracao.json',
            biologia: 'cursos/portugues/graduacao/biologia/team-biologia.json',
            accounting: 'cursos/ingles/graduacao/accounting/team-accounting.json',
            'ciencia-da-computacao': 'cursos/portugues/graduacao/ciencia-computacao/team-computacao.json',
            matematica: 'cursos/portugues/graduacao/matematica/team-matematica.json',
            'matematica-licenciatura': 'cursos/portugues/graduacao/matematica-licenciatura/team-matematica-licenciatura.json',
            matematicas: 'cursos/espanhol/graduacao/matematicas/team-matematicas.json',
            computacao_grafica: 'cursos/portugues/pos-graduacao/computacao-grafica/team-computacao-grafica.json',
            embarcados: 'cursos/portugues/pos-graduacao/embarcados/team-embarcados.json',
            desenvolvimento_web: 'cursos/portugues/pos-graduacao/desenvolvimento-web/team-desenvolvimento-web.json',
            cybersecurity: 'cursos/portugues/pos-graduacao/cybersecurity/team-cybersecurity.json',
            devops: 'cursos/portugues/pos-graduacao/devops/team-devops.json',
            ciencia_de_dados: 'cursos/portugues/pos-graduacao/ciencia-de-dados/team-ciencia-de-dados.json',
            'ciencia-de-dados-bacharelado': 'cursos/portugues/graduacao/ciencia-de-dados/team-ciencia-de-dados-bacharelado.json',
            'computer-science': 'cursos/ingles/graduacao/computer-science/team-computer-science.json',
            'ciencias-de-la-computacion': 'cursos/espanhol/graduacao/ciencias-de-la-computacion/team-ciencias-de-la-computacion.json',
            'math': 'cursos/ingles/graduacao/math/team-math.json',
            'enem': 'cursos/portugues/ensino-medio/enem/team-enem.json',
            'espcex': 'cursos/portugues/ensino-medio/espcex/team-espcex.json',
            'analista-dados': 'cursos/portugues/trilha/analista-dados/team-analista-dados.json',
            'analista-datos': 'cursos/espanhol/trilha/analista-datos/team-analista-datos.json',
            'data-analyst': 'cursos/ingles/trilha/data-analyst/team-data-analyst.json',
            'microsoft-excel': 'cursos/portugues/trilha/microsoft-excel/team-microsoft-excel.json',
            'microsoft-excel-en': 'cursos/ingles/trilha/microsoft-excel/team-microsoft-excel-en.json',
            'microsoft-excel-es': 'cursos/espanhol/trilha/microsoft-excel/team-microsoft-excel-es.json',
            'power-bi': 'cursos/portugues/trilha/power-bi/team-power-bi.json',
            'power-bi-en': 'cursos/ingles/trilha/power-bi/team-power-bi-en.json',
            'power-bi-es': 'cursos/espanhol/trilha/power-bi/team-power-bi-es.json',
            'ingles': 'cursos/portugues/idiomas/ingles/team-ingles.json',
            'espanhol': 'cursos/portugues/idiomas/espanhol/team-espanhol.json',
            'espanhol-ingles': 'cursos/ingles/idiomas/espanhol-ingles/team-espanhol-ingles.json',
            'japones': 'cursos/portugues/idiomas/japones/team-japones.json',
            'portugues-brasileiro': 'cursos/ingles/idiomas/portugues-brasileiro/team-portugues-brasileiro.json',
            'japones-ingles': 'cursos/ingles/idiomas/japones-ingles/team-japones-ingles.json',
            'engenharia_computacao': 'cursos/portugues/graduacao/engenharia-computacao/team-engenharia-computacao.json',
            'engenharia-producao': 'cursos/portugues/graduacao/engenharia-producao/team-engenharia-producao.json',
            'letras': 'cursos/portugues/graduacao/letras/team-letras.json',
            'letras-portugues': 'cursos/portugues/graduacao/letras-portugues/team-letras-portugues.json',
            'pedagogia': 'cursos/portugues/graduacao/pedagogia/team-pedagogia.json',
            'gestao-publica': 'cursos/portugues/graduacao/gestao-publica/team-gestao-publica.json',
            'tecnologia-informacao': 'cursos/portugues/graduacao/tecnologia-informacao/team-tecnologia-informacao.json',
            'processos-gerenciais': 'cursos/portugues/graduacao/processos-gerenciais/team-processos-gerenciais.json',
            'fisica': 'cursos/portugues/graduacao/fisica/team-fisica.json',
            'quimica': 'cursos/portugues/graduacao/quimica/team-quimica.json'
        };
        const fileName = teamFiles[courseId];
        if (!fileName) return;
        try {
            const response = await fetch(fileName);
            if (!response.ok) throw new Error('Erro ao carregar dados do time');
            const data = await response.json();
            renderTeam(data.time);
        } catch (error) {
            console.error('Erro ao carregar time:', error);
            const teamContainer = document.getElementById('team-grid');
            if (teamContainer) teamContainer.innerHTML = `<p>${t('no_team')}</p>`;
            if (typeof window.applyTranslations === 'function') window.applyTranslations();
        }
    }

    function renderTeam(team) {
        const container = document.getElementById('team-grid');
        if (!container) return;
        if (!team || team.length === 0) { container.innerHTML = `<p>${t('no_team')}</p>`; return; }
        container.innerHTML = team.map(member => {
            const link = member.github || member.url || '#';
            return `<div class="member-card animate-in">
                <img class="member-photo" src="${member.image || 'img/team/default-avatar.png'}" alt="${escapeHtml(member.name)}" onerror="this.src='img/team/default-avatar.png'">
                <div class="member-name"><a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(member.name)}</a></div>
                <div class="member-role">${escapeHtml(member.role)}</div>
                <div class="member-year">${escapeHtml(member.year)}</div>
                <div class="member-desc">${escapeHtml(member.description)}</div>
            </div>`;
        }).join('');
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    // ========== PRÁTICA ==========
    async function loadPracticeContent(courseId) {
        if (activeTab !== 'pratica') return;
        const container = document.getElementById('practiceContent');
        if (!container) return;
        container.innerHTML = '';
        let practiceData = null;
        try {
            const specificUrl = `cursos/portugues/ensino-medio/enem/pratica-enem.json`;
            const specificResponse = await fetch(specificUrl);
            if (specificResponse.ok) {
                practiceData = await specificResponse.json();
            }
        } catch (e) {}
        if (!practiceData) {
            try {
                const globalResponse = await fetch('cursos/pratica/practice-global.json');
                if (globalResponse.ok) {
                    practiceData = await globalResponse.json();
                } else {
                    throw new Error('Arquivo global não encontrado');
                }
            } catch (error) {
                console.error('[Prática] Erro ao carregar conteúdo:', error);
                container.innerHTML = `<p>${t('practice_unavailable')}</p>`;
                if (typeof window.applyTranslations === 'function') window.applyTranslations();
                return;
            }
        }
        currentPracticeData = practiceData;
        if (activeTab !== 'pratica') return;
        const searchHtml = `
            <div class="practice-search-wrapper">
                <i class="fas fa-search search-icon"></i>
                <input type="text" id="practiceSearchInput" class="practice-search-input" placeholder="${t('search_practice_placeholder')}" data-i18n-placeholder="search_practice_placeholder">
            </div>
            <label class="practice-category-filter">
                <span data-i18n="practice_category_filter">${t('practice_category_filter')}</span>
                <select id="practiceCategorySelect" class="practice-category-select" data-i18n-aria="practice_category_filter"></select>
            </label>
        `;
        let introHtml = '';
        if (currentPracticeData.intro) {
            let introText = '';
            if (typeof currentPracticeData.intro === 'object') {
                introText = currentPracticeData.intro[getCurrentLanguage()] || currentPracticeData.intro['pt-br'] || '';
            } else {
                introText = currentPracticeData.intro;
            }
            introHtml = `<div class="practice-intro animate-in">${escapeHtml(introText)}</div>`;
        }
        const gridContainerHtml = '<div id="practiceGridContainer" class="practice-grid"></div>';
        container.innerHTML = searchHtml + introHtml + gridContainerHtml;
        practiceSearchInput = document.getElementById('practiceSearchInput');
        updatePracticeCategoryOptions();
        renderPracticeGrid(currentPracticeData);
        if (practiceSearchInput) {
            practiceSearchInput.addEventListener('input', debounce(() => filterPracticeGrid(), 300));
        }
        document.getElementById('practiceCategorySelect')?.addEventListener('change', event => {
            practiceCategoryFilter = event.target.value;
            filterPracticeGrid();
        });
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    function updatePracticeCategoryOptions() {
        const select = document.getElementById('practiceCategorySelect');
        if (!select || !currentPracticeData?.platforms) return;
        const categories = [...new Set(currentPracticeData.platforms
            .map(platform => platform.category)
            .filter(category => typeof category === 'string' && category))];
        if (practiceCategoryFilter !== 'all' && !categories.includes(practiceCategoryFilter)) {
            practiceCategoryFilter = 'all';
        }
        select.innerHTML = [
            `<option value="all" data-i18n="practice_category_all">${t('practice_category_all')}</option>`,
            ...categories.map(category => {
                const key = `practice_category_${category}`;
                return `<option value="${escapeHtml(category)}" data-i18n="${escapeHtml(key)}">${t(key)}</option>`;
            })
        ].join('');
        select.value = practiceCategoryFilter;
    }

    function renderPracticeGrid(practiceData) {
        if (activeTab !== 'pratica') return;
        const gridContainer = document.getElementById('practiceGridContainer');
        if (!gridContainer) return;
        if (!practiceData.platforms || practiceData.platforms.length === 0) {
            gridContainer.innerHTML = `<p>${t('no_practice')}</p>`;
            if (typeof window.applyTranslations === 'function') window.applyTranslations();
            return;
        }
        let html = '';
        const lang = getCurrentLanguage();
        practiceData.platforms.forEach(platform => {
            let titulo = '';
            if (typeof platform.titulo === 'object') {
                titulo = platform.titulo[lang] || platform.titulo['pt-br'] || '';
            } else {
                titulo = platform.titulo || '';
            }
            let descricao = '';
            if (typeof platform.descricao === 'object') {
                descricao = platform.descricao[lang] || platform.descricao['pt-br'] || '';
            } else {
                descricao = platform.descricao || '';
            }
            const imagem = platform.imagem || 'https://placehold.co/400x200/1F2933/9CA3AF?text=Prática';
            const link = platform.link || '#';
            html += `<div class="practice-platform-card animate-in">
                        <div class="practice-platform-image"><img src="${escapeHtml(imagem)}" alt="${escapeHtml(titulo)}" loading="lazy" onerror="this.src='https://placehold.co/400x200/1F2933/9CA3AF?text=${encodeURIComponent(titulo)}'"></div>
                        <div class="practice-platform-content">
                            <h3>${escapeHtml(titulo)}</h3>
                            <p>${escapeHtml(descricao)}</p>
                            <a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" class="practice-platform-btn"><i class="fas fa-external-link-alt"></i> ${t('access_practice')}</a>
                        </div>
                    </div>`;
        });
        gridContainer.innerHTML = html;
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    function filterPracticeGrid() {
        if (activeTab !== 'pratica') return;
        if (!currentPracticeData) return;
        const searchTerm = practiceSearchInput?.value.trim().toLowerCase() || '';
        const lang = getCurrentLanguage();
        const filteredPlatforms = currentPracticeData.platforms.filter(platform => {
            let titulo = '';
            if (typeof platform.titulo === 'object') {
                titulo = platform.titulo[lang] || platform.titulo['pt-br'] || '';
            } else {
                titulo = platform.titulo || '';
            }
            let descricao = '';
            if (typeof platform.descricao === 'object') {
                descricao = platform.descricao[lang] || platform.descricao['pt-br'] || '';
            } else {
                descricao = platform.descricao || '';
            }
            const matchesSearch = !searchTerm || titulo.toLowerCase().includes(searchTerm) || descricao.toLowerCase().includes(searchTerm);
            const matchesCategory = practiceCategoryFilter === 'all' || platform.category === practiceCategoryFilter;
            return matchesSearch && matchesCategory;
        });
        renderPracticeGrid({ intro: currentPracticeData.intro, platforms: filteredPlatforms });
    }

    // ========== ABAS ==========
    function activateTab(tabId) {
        const tabBtn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
        const tabContent = document.getElementById(`${tabId}-tab`);
        if (!tabBtn || !tabContent) return;
        activeTab = tabId;
        document.querySelectorAll('.tab-content').forEach(content => {
            content.style.display = 'none';
            content.classList.remove('active');
        });
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        tabContent.style.display = 'block';
        tabContent.classList.add('active');
        tabBtn.classList.add('active');
        if (tabId === 'bibliografia') {
            if (!currentDiscipline) {
                currentDiscipline = ensureCurrentDiscipline();
                if (!currentDiscipline) {
                    if (stagesData.length > 0 && stagesData[0].disciplines.length > 0) {
                        currentDiscipline = stagesData[0].disciplines[0].name;
                    }
                }
            }
            if (currentDiscipline) {
                renderBooksFilteredByDiscipline(currentDiscipline);
                if (window.CursorTimeset && currentCourse && currentDiscipline) {
                    window.CursorTimeset.registerDisciplineEntry(currentCourse, currentDiscipline, 'bibliography');
                }
            }
        } else if (tabId === 'pratica') {
            if (currentCourse) {
                loadPracticeContent(currentCourse);
                if (window.CursorTimeset && currentDiscipline) {
                    window.CursorTimeset.registerDisciplineEntry(currentCourse, currentDiscipline, 'practice');
                }
            }
        } else if (tabId === 'notas') {
            renderCourseNotes();
        } else if (tabId === 'team') {
            const teamGrid = document.getElementById('team-grid');
            if (teamGrid && teamGrid.innerHTML === '') loadTeamAndContributors(currentCourse);
        } else if (tabId === 'video-description') {
            const video = lessons[currentLessonId]?.videos[currentVideoInLesson];
            loadCourseVideoDescription(video || null);
        } else if (tabId === 'contributors') {
            renderContributorsTab();
        } else if (tabId === 'license') {
            renderLicenseTab();
        }
        setTimeout(() => {
            if (typeof window.applyTranslations === 'function') window.applyTranslations();
        }, 50);
    }

    function initTabs() {
        const tabBtns = document.querySelectorAll('.tab-btn');
        tabBtns.forEach(btn => btn.addEventListener('click', () => activateTab(btn.getAttribute('data-tab'))));
    }

    // ========== CONTRIBUIDORES ==========
    async function loadContributors(courseId) {
        const teamFiles = {
            administracao: 'cursos/portugues/graduacao/administracao/team-administracao.json',
            biologia: 'cursos/portugues/graduacao/biologia/team-biologia.json',
            accounting: 'cursos/ingles/graduacao/accounting/team-accounting.json',
            'ciencia-da-computacao': 'cursos/portugues/graduacao/ciencia-computacao/team-computacao.json',
            matematica: 'cursos/portugues/graduacao/matematica/team-matematica.json',
            'matematica-licenciatura': 'cursos/portugues/graduacao/matematica-licenciatura/team-matematica-licenciatura.json',
            matematicas: 'cursos/espanhol/graduacao/matematicas/team-matematicas.json',
            computacao_grafica: 'cursos/portugues/pos-graduacao/computacao-grafica/team-computacao-grafica.json',
            embarcados: 'cursos/portugues/pos-graduacao/embarcados/team-embarcados.json',
            desenvolvimento_web: 'cursos/portugues/pos-graduacao/desenvolvimento-web/team-desenvolvimento-web.json',
            cybersecurity: 'cursos/portugues/pos-graduacao/cybersecurity/team-cybersecurity.json',
            devops: 'cursos/portugues/pos-graduacao/devops/team-devops.json',
            ciencia_de_dados: 'cursos/portugues/pos-graduacao/ciencia-de-dados/team-ciencia-de-dados.json',
            'ciencia-de-dados-bacharelado': 'cursos/portugues/graduacao/ciencia-de-dados/team-ciencia-de-dados-bacharelado.json',
            'computer-science': 'cursos/ingles/graduacao/computer-science/team-computer-science.json',
            'ciencias-de-la-computacion': 'cursos/espanhol/graduacao/ciencias-de-la-computacion/team-ciencias-de-la-computacion.json',
            'math': 'cursos/ingles/graduacao/math/team-math.json',
            'enem': 'cursos/portugues/ensino-medio/enem/team-enem.json',
            'espcex': 'cursos/portugues/ensino-medio/espcex/team-espcex.json',
            'analista-dados': 'cursos/portugues/trilha/analista-dados/team-analista-dados.json',
            'analista-datos': 'cursos/espanhol/trilha/analista-datos/team-analista-datos.json',
            'data-analyst': 'cursos/ingles/trilha/data-analyst/team-data-analyst.json',
            'microsoft-excel': 'cursos/portugues/trilha/microsoft-excel/team-microsoft-excel.json',
            'microsoft-excel-en': 'cursos/ingles/trilha/microsoft-excel/team-microsoft-excel-en.json',
            'microsoft-excel-es': 'cursos/espanhol/trilha/microsoft-excel/team-microsoft-excel-es.json',
            'power-bi-en': 'cursos/ingles/trilha/power-bi/team-power-bi-en.json',
            'power-bi-es': 'cursos/espanhol/trilha/power-bi/team-power-bi-es.json',
            'ingles': 'cursos/portugues/idiomas/ingles/team-ingles.json',
            'espanhol': 'cursos/portugues/idiomas/espanhol/team-espanhol.json',
            'espanhol-ingles': 'cursos/ingles/idiomas/espanhol-ingles/team-espanhol-ingles.json',
            'japones': 'cursos/portugues/idiomas/japones/team-japones.json',
            'portugues-brasileiro': 'cursos/ingles/idiomas/portugues-brasileiro/team-portugues-brasileiro.json',
            'japones-ingles': 'cursos/ingles/idiomas/japones-ingles/team-japones-ingles.json',
            'engenharia_computacao': 'cursos/portugues/graduacao/engenharia-computacao/team-engenharia-computacao.json',
            'engenharia-producao': 'cursos/portugues/graduacao/engenharia-producao/team-engenharia-producao.json',
            'letras': 'cursos/portugues/graduacao/letras/team-letras.json',
            'letras-portugues': 'cursos/portugues/graduacao/letras-portugues/team-letras-portugues.json',
            'pedagogia': 'cursos/portugues/graduacao/pedagogia/team-pedagogia.json',
            'gestao-publica': 'cursos/portugues/graduacao/gestao-publica/team-gestao-publica.json',
            'tecnologia-informacao': 'cursos/portugues/graduacao/tecnologia-informacao/team-tecnologia-informacao.json',
            'processos-gerenciais': 'cursos/portugues/graduacao/processos-gerenciais/team-processos-gerenciais.json',
            'fisica': 'cursos/portugues/graduacao/fisica/team-fisica.json',
            'quimica': 'cursos/portugues/graduacao/quimica/team-quimica.json'
        };
        const fileName = teamFiles[courseId];
        if (!fileName) return [];
        try {
            const response = await fetch(fileName);
            if (!response.ok) throw new Error('Erro ao carregar contribuidores');
            const data = await response.json();
            return data.contributors || [];
        } catch (error) {
            console.error('Erro ao carregar contribuidores:', error);
            return [];
        }
    }

    async function renderContributorsTab() {
        const container = document.getElementById('contributors-grid');
        if (!container) return;
        const contributors = await loadContributors(currentCourse);
        if (!contributors.length) { container.innerHTML = `<p>${t('no_contributors')}</p>`; return; }
        let html = '';
        contributors.forEach(contributor => {
            const isNew = contributor.isNew === true;
            const link = contributor.github || contributor.url || '#';
            const role = typeof contributor.role === 'string' ? contributor.role.trim() : '';
            const year = typeof contributor.year === 'string' ? contributor.year.trim() : '';
            const description = typeof contributor.description === 'string' ? contributor.description.trim() : '';
            html += `<div class="member-card ${isNew ? 'new-contributor' : ''} animate-in">
                        <img class="member-photo" src="${escapeHtml(contributor.image || 'https://placehold.co/60x60/1F2933/9CA3AF?text=?')}" alt="${escapeHtml(contributor.name)}" onerror="this.src='https://placehold.co/60x60/1F2933/9CA3AF?text=?'">
                        <div class="member-name"><a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(contributor.name)}</a>${isNew ? `<span class="new-badge">${t('new_badge')}</span>` : ''}</div>
                        ${role ? `<div class="member-role">${escapeHtml(role)}</div>` : ''}
                        ${year ? `<div class="member-year">${escapeHtml(year)}</div>` : ''}
                        ${description ? `<div class="member-desc">${escapeHtml(description)}</div>` : ''}
                    </div>`;
        });
        container.innerHTML = html;
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    // ========== LICENÇA ==========
    let _licenseCache = null;

    async function loadLicenseData() {
        if (_licenseCache) return _licenseCache;
        try {
            const response = await fetch('cursos/license.json');
            if (!response.ok) throw new Error('Erro ao carregar dados da licença');
            _licenseCache = await response.json();
            return _licenseCache;
        } catch (error) {
            console.error('Erro ao carregar license.json:', error);
            return null;
        }
    }

    async function renderLicenseTab() {
        const container = document.getElementById('license-content');
        if (!container) return;
        const data = await loadLicenseData();
        if (!data) { container.innerHTML = `<p>${t('license_load_error')}</p>`; return; }
        let html = '';
        if (data.license) {
            html += `<div class="license-card animate-in">
                        <div class="license-icon"><i class="fas fa-certificate"></i></div>
                        <div class="license-title">${t('course_license')}</div>
                        <div class="license-text">${escapeHtml(data.license.text)}</div>
                        <a href="${escapeHtml(data.license.url)}" target="_blank" rel="noopener noreferrer" class="license-btn"><i class="fas fa-external-link-alt"></i> ${t('learn_more')}</a>
                    </div>`;
        }
        const courseBio = currentCourseDetails?.bio;
        if (courseBio || data.bio) {
            html += `<div class="bio-section animate-in"><h3><i class="fas fa-users"></i> ${t('bio_title')}</h3><p>${escapeHtml(courseBio || data.bio)}</p></div>`;
        }
        if (data.distributor) html += `<div class="distributor-section animate-in"><h3><i class="fas fa-truck"></i> ${t('distributor_title')}</h3><p>${escapeHtml(data.distributor)}</p></div>`;
        if (data.tutoria && data.tutoria.links && data.tutoria.links.length) {
            let linksHtml = '<ul class="tutoria-info">';
            data.tutoria.links.forEach(link => linksHtml += `<li><a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer"><i class="fas fa-comment"></i> ${escapeHtml(link.name)}</a></li>`);
            linksHtml += '</ul>';
            html += `<div class="tutoria-section animate-in"><h3><i class="fas fa-chalkboard-teacher"></i> ${t('tutoria_title')}</h3>${linksHtml}</div>`;
        }
        if (!html) html = `<p>${t('license_no_info')}</p>`;
        container.innerHTML = html;
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    // ========== NOTAS DO CURSO ==========
    function getCurrentCourseDiscipline() {
        return (stagesData || []).flatMap(stage => stage.disciplines || [])
            .find(discipline => discipline.name === currentDiscipline);
    }

    function getCourseNoteLessonNumber() {
        const discipline = getCurrentCourseDiscipline();
        const currentVideo = lessons[currentLessonId]?.videos[currentVideoInLesson];
        if (!discipline || !currentVideo) return '';
        const videoIndex = discipline.videos.findIndex(video => video.id === currentVideo.id);
        return videoIndex >= 0 ? videoIndex + 1 : '';
    }

    function renderCourseNotes() {
        const container = document.getElementById('courseNotesContent');
        if (!container) return;
        const lessonNumber = getCourseNoteLessonNumber();
        const notesUrl = new URL('notas/notas.html', window.location.href);
        notesUrl.searchParams.set('embed', 'discipline');
        notesUrl.searchParams.set('courseId', currentCourse);
        notesUrl.searchParams.set('discipline', currentDiscipline);
        if (lessonNumber) notesUrl.searchParams.set('lesson', String(lessonNumber));
        else notesUrl.searchParams.delete('lesson');

        const existingFrame = container.querySelector('.course-notes-frame');
        const sameContext = existingFrame?.dataset.courseId === currentCourse
            && existingFrame?.dataset.discipline === currentDiscipline;
        const frame = sameContext
            ? existingFrame
            : document.createElement('iframe');
        if (frame !== existingFrame) {
            frame.className = 'course-notes-frame';
            frame.title = t('course_notes_title');
            frame.dataset.courseId = currentCourse;
            frame.dataset.discipline = currentDiscipline;
            frame.src = notesUrl.href;
        }

        const header = document.createElement('div');
        header.className = 'course-notes-header';
        const heading = document.createElement('div');
        const title = document.createElement('h3');
        title.innerHTML = `<i class="fas fa-note-sticky" aria-hidden="true"></i> ${escapeHtml(t('course_notes_title'))}`;
        const discipline = document.createElement('p');
        discipline.textContent = currentDiscipline || t('select_discipline');
        heading.append(title, discipline);

        const openLink = document.createElement('a');
        openLink.className = 'course-notes-link';
        openLink.href = notesUrl.href;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.innerHTML = `<i class="fas fa-up-right-from-square" aria-hidden="true"></i> ${escapeHtml(t('course_notes_open'))}`;

        header.append(heading, openLink);
        if (frame === existingFrame) {
            const existingHeader = container.querySelector('.course-notes-header');
            if (existingHeader) existingHeader.replaceWith(header);
            else container.prepend(header);
        } else {
            container.replaceChildren(header, frame);
        }
    }

    // ========== GRÁFICO DE PROGRESSO ==========
    function renderProgressChart() {
        const chartContainer = document.getElementById('progressChartContainer');
        if (!chartContainer) return;
        const total = allVideosFlat.length;
        const watched = allVideosFlat.filter(v => v.watched).length;
        const percent = total ? (watched / total) * 100 : 0;
        const courseName = currentCourseDetails?.name || getCourseName(currentCourse);
        const courseLevel = currentCourseDetails?.courseLevel;
        const levelText = courseLevel === 'graduacao' ? t('graduacao')
            : courseLevel === 'pos-graduacao' ? t('pos_graduacao')
                : courseLevel === 'ensino-medio' ? t('ensino_medio')
                    : courseLevel === 'idiomas' ? t('idiomas')
                        : courseLevel === 'trilha' ? t('trilha') : '';
        const courseType = courseLevel === 'graduacao' ? currentCourseDetails?.courseType : '';
        const typeText = courseType === 'bacharelado' ? t('bacharelado')
            : courseType === 'licenciatura' ? t('licenciatura')
                : courseType === 'tecnologo' ? t('tecnologo') : '';
        chartContainer.innerHTML = `
            <div class="progress-chart animate-in visible" style="margin: 1rem 0; padding: 0.5rem; background: var(--bg-tertiary); border-radius: 12px;">
                <div class="progress-course-heading">
                    <strong>${escapeHtml(courseName)}</strong>
                    <div class="progress-course-level">
                        ${levelText ? `<span>${escapeHtml(levelText)}</span>` : ''}
                        ${typeText ? `<span>${escapeHtml(typeText)}</span>` : ''}
                    </div>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                    <span>${t('course_progress')}</span>
                    <span>${Math.round(percent)}%</span>
                </div>
                <div style="background: var(--bg-secondary); border-radius: 10px; overflow: hidden;">
                    <div style="width: ${percent}%; background: var(--gradient-primary); height: 20px; border-radius: 10px;"></div>
                </div>
            </div>
        `;
    }

    // ========== PLAYERS (VIDEO.JS 10) ==========
    function exposeWebPlayerCaptionAndPipControls() {
        if (window.universidadeLivreDesktop) return;

        const shadowRoot = document.querySelector('video-skin')?.shadowRoot;
        if (!shadowRoot) {
            throw new Error('Não foi possível acessar os controles do player web.');
        }

        const keepVisible = (element, display) => {
            if (!element) return;
            element.style.setProperty('display', display, 'important');
            element.hidden = false;
            new MutationObserver(() => {
                if (element.hidden) element.hidden = false;
            }).observe(element, { attributes: true, attributeFilter: ['hidden'] });
        };

        const captionsButton = shadowRoot.querySelector('media-captions-button');
        keepVisible(shadowRoot.querySelector('media-pip-button'), 'grid');

        const captionsGroup = shadowRoot.querySelector('media-captions-radio-group');
        keepVisible(captionsGroup, 'flex');
        const captionsMenu = captionsGroup?.closest('media-menu-content');
        if (captionsMenu?.id) {
            const captionsMenuButton = shadowRoot.querySelector(
                `media-menu-item[commandfor="${CSS.escape(captionsMenu.id)}"]`
            );
            keepVisible(captionsMenuButton, 'flex');
            if (captionsButton) {
                captionsButton.menuFor = captionsMenu.id;
                keepVisible(captionsButton, 'grid');
            }
        }
    }

    async function initializePlayers() {
        const videojsElement = document.getElementById('videojs-player');
        const loadStylesheet = href => new Promise((resolve, reject) => {
            const stylesheet = document.createElement('link');
            stylesheet.rel = 'stylesheet';
            stylesheet.href = href;
            stylesheet.onload = resolve;
            stylesheet.onerror = () => reject(new Error(`Não foi possível carregar o estilo do player: ${href}`));
            document.head.appendChild(stylesheet);
            window.setTimeout(() => reject(new Error(`Tempo esgotado ao carregar o estilo do player: ${href}`)), 5000);
        });
        const loadScript = src => new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = () => reject(new Error(`Não foi possível carregar o script do player: ${src}`));
            document.head.appendChild(script);
            window.setTimeout(() => reject(new Error(`Tempo esgotado ao carregar o script do player: ${src}`)), 5000);
        });
        if (!videojsElement) return;
        videojsElement.classList.remove('video-js', 'vjs-default-skin');
        videojsElement.removeAttribute('controls');
        try {
            const withTimeout = promise => Promise.race([
                promise,
                new Promise((_, reject) => window.setTimeout(
                    () => reject(new Error('Tempo esgotado ao inicializar componentes do player')),
                    5000
                ))
            ]);
            await Promise.all([
                loadStylesheet('base/video/videojs-v10.bundle.css'),
                loadScript('base/video/videojs-v10.bundle.js'),
                withTimeout(customElements.whenDefined('media-i18n')),
                withTimeout(customElements.whenDefined('video-player')),
                withTimeout(customElements.whenDefined('video-skin')),
                withTimeout(customElements.whenDefined('youtube-video'))
            ]);
            exposeWebPlayerCaptionAndPipControls();
            const createAdapter = window.UniversidadeLivreVideoJs10?.createCompatibilityAdapter;
            if (typeof createAdapter !== 'function') {
                throw new Error('O player Video.js 10 não foi inicializado corretamente.');
            }
            videojsPlayer = createAdapter(videojsElement);
            videojsPlayer.volume(playerVolume / 100);
            videojsPlayer.on('loadedmetadata', () => defaultCaptionActivationHandler?.());
            videojsPlayer.on('playing', () => defaultCaptionActivationHandler?.());
            videojsPlayer.on('playing', () => {
                onPlayerStateChange('playing');
            });
            videojsPlayer.on('pause', () => onPlayerStateChange('pause'));
            videojsPlayer.on('ended', () => onPlayerStateChange('ended'));
            videojsPlayer.on('timeupdate', () => updateVideoProgress(videojsPlayer.currentTime() || 0));
            videojsPlayer.on('volumechange', () => {
                const volume = Math.round((videojsPlayer.volume() || 0) * 100);
                updateVolumePercentage(volume);
                if (!videojsPlayer.muted()) {
                    playerVolume = volume;
                    localStorage.setItem(VOLUME_STORAGE_KEY, volume);
                }
            });
            videojsPlayer.on('error', () => {
                const error = videojsPlayer.error();
                console.warn('[Video.js] Não foi possível carregar o vídeo:', error?.message || 'erro desconhecido');
            });
            videojsPlayer.ready(() => {
                const shouldStartLesson = window._startLessonScheduled;
                window._startLessonScheduled = false;
                if (pendingVideoObj) {
                    const videoToLoad = pendingVideoObj;
                    pendingVideoObj = null;
                    loadVideoInPlayer(videoToLoad);
                } else if (shouldStartLesson) {
                    loadCurrentLesson();
                }
            });
        } catch (error) {
            console.error('[Player] Não foi possível iniciar o Video.js 10:', error);
            videojsElement.controls = true;
            videojsElement.addEventListener('volumechange', () => {
                const volume = Math.round(videojsElement.volume * 100);
                updateVolumePercentage(volume);
                if (!videojsElement.muted) {
                    playerVolume = volume;
                    localStorage.setItem(VOLUME_STORAGE_KEY, volume);
                }
            });
        }
    }

    function updateAvailableQualities() {
        const select = document.getElementById('videoQualitySelect');
        const embed = player?.embed;
        if (!select || !embed?.getAvailableQualityLevels) return;
        let levels;
        try {
            levels = embed.getAvailableQualityLevels();
        } catch (error) {
            console.warn('[Player] Não foi possível consultar as qualidades:', error);
            return;
        }
        if (!Array.isArray(levels) || levels.length === 0) {
            select.disabled = false;
            if (!select.options.length || select.options[0].value !== 'auto') {
                select.replaceChildren(new Option('Auto', 'auto'));
            }
            return;
        }
        const qualityOrder = ['hd1080', 'hd720', 'large', 'medium', 'small'];
        const labels = {
            hd1080: '1080p',
            hd720: '720p',
            large: '480p',
            medium: '360p',
            small: '240p'
        };
        const highestLevel = levels.includes('highres') ? 'hd1080' : levels
            .filter(level => qualityOrder.includes(level))
            .sort((first, second) => qualityOrder.indexOf(first) - qualityOrder.indexOf(second))[0];
        const availableLevels = highestLevel
            ? qualityOrder.slice(qualityOrder.indexOf(highestLevel))
            : levels.filter(level => labels[level]);
        select.replaceChildren(new Option('Auto', 'auto'));
        availableLevels.forEach(level => {
            select.appendChild(new Option(labels[level], level));
        });
        select.disabled = availableLevels.length === 0;
        select.value = 'auto';
    }

    function resetQualityOptions() {
        const select = document.getElementById('videoQualitySelect');
        if (!select) return;
        select.replaceChildren(new Option('Auto', 'auto'));
        select.disabled = false;
    }

    function scheduleQualityOptions() {
        let attempts = 0;
        const refresh = () => {
            updateAvailableQualities();
            attempts += 1;
            const select = document.getElementById('videoQualitySelect');
            if (select?.options.length <= 1 && attempts < 20) {
                setTimeout(refresh, 250);
            }
        };
        refresh();
    }

    function resetAudioTrackOptions() {
        const select = document.getElementById('audioTrackSelect');
        const button = document.getElementById('audioTrackBtn');
        const control = select?.closest('.audio-track-control');
        if (!select) return;
        select.replaceChildren(new Option('Original', 'original'));
        select.disabled = false;
        if (button) button.disabled = false;
        if (control) control.hidden = true;
        button?.setAttribute('aria-expanded', 'false');
        control?.classList.remove('is-open');
    }

    function setCaptionLanguage(languageCode) {
        const language = languageCode || 'pt';
        localStorage.setItem(CAPTION_LANGUAGE_STORAGE_KEY, language);
        const playerSelect = document.getElementById('captionLanguageSelect');
        if (playerSelect) playerSelect.value = language;
        if (videojsPlayer) {
            const tracks = videojsPlayer.textTracks?.();
            if (!tracks) return;
            for (let index = 0; index < tracks.length; index += 1) {
                const track = tracks[index];
                const trackLanguage = track.language?.split('-')[0].toLowerCase();
                track.mode = trackLanguage === language.toLowerCase() ? 'showing' : 'disabled';
            }
        }
    }

    function getYouTubeAudioApi() {
        return videojsPlayer?.getYouTubeAudioApi?.() || null;
    }

    function updateAvailableAudioTracks() {
        const select = document.getElementById('audioTrackSelect');
        const embed = getYouTubeAudioApi();
        const control = select?.closest('.audio-track-control');
        const button = document.getElementById('audioTrackBtn');
        if (!select || !embed?.getAvailableAudioTracks) {
            if (control) control.hidden = true;
            if (button) button.disabled = true;
            return;
        }
        if (embed.addEventListener && !embed.__universidadeLivreAudioTrackListener) {
            embed.__universidadeLivreAudioTrackListener = true;
            embed.addEventListener('onApiChange', scheduleAudioTrackOptions);
        }

        const readTrackId = (track) => {
            if (!track || typeof track !== 'object') return null;
            const candidates = [
                track.id,
                track.trackId,
                track.audioTrackId,
                track.audioTrackID,
                track.track_id,
                track.audioTrackInfo?.id,
                track.audioTrackInfo?.trackId,
                track.languageCode,
                track.language_code,
                track.language
            ];
            const value = candidates.find(candidate => candidate !== undefined && candidate !== null && candidate !== '');
            return value === undefined || value === null ? null : String(value);
        };

        const readTrackLabel = (track, index) => {
            if (!track || typeof track !== 'object') return `Faixa ${index + 1}`;
            return track.displayName || track.label || track.name || track.languageName ||
                track.audioTrackInfo?.displayName || track.audioTrackInfo?.languageName ||
                track.language || track.languageCode || track.language_code || `Faixa ${index + 1}`;
        };

        const isOriginalTrack = (track) => {
            if (!track || typeof track !== 'object') return false;
            const kind = String(track.kind || track.role || track.type || '').toLowerCase();
            return track.isOriginal === true ||
                ['original', 'default', 'main', 'primary'].includes(kind);
        };

        let tracks;
        try {
            tracks = embed.getAvailableAudioTracks();
        } catch (error) {
            console.warn('[Player] Não foi possível consultar as faixas de áudio:', error);
            return;
        }
        if (!Array.isArray(tracks)) {
            tracks = tracks && typeof tracks[Symbol.iterator] === 'function'
                ? Array.from(tracks)
                : tracks && typeof tracks === 'object'
                    ? Object.values(tracks)
                    : [];
        }

        const normalizedTracks = tracks
            .map((track, index) => {
                if (typeof track === 'string') {
                    return { id: String(track), displayName: track, kind: 'alternative' };
                }
                if (!track || typeof track !== 'object') return null;
                const id = readTrackId(track);
                if (!id) return null;
                const normalizedTrack = {
                    ...track,
                    id,
                    kind: track.kind || (isOriginalTrack(track) || id === 'original' ? 'original' : 'alternative'),
                    displayName: readTrackLabel(track, index)
                };
                return normalizedTrack;
            })
            .filter(Boolean)
            .filter((track, index, allTracks) =>
                allTracks.findIndex(candidate => candidate.id === track.id) === index
            );

        if (normalizedTracks.length === 0) {
            select.disabled = true;
            const button = document.getElementById('audioTrackBtn');
            if (button) button.disabled = true;
            if (control) control.hidden = true;
            return;
        }

        const originalTrack = normalizedTracks.find(track =>
            track.kind === 'original' || isOriginalTrack(track) || track.id === 'original' || track.id === 'default'
        ) || normalizedTracks[0];
        const originalTrackId = originalTrack?.id || 'original';
        const alternativeTracks = normalizedTracks.filter(track =>
            track.id !== originalTrackId &&
            track.kind !== 'original' &&
            !isOriginalTrack(track)
        );
        select.replaceChildren(new Option(t('audio_track_original'), originalTrackId));
        alternativeTracks.forEach(track => {
            const optionValue = track.id;
            if ([...select.options].some(option => option.value === optionValue)) return;
            select.appendChild(new Option(
                track.displayName || t('audio_track'),
                optionValue
            ));
        });

        const currentTrack = typeof embed.getAudioTrack === 'function' ? embed.getAudioTrack() : null;
        const currentTrackId = currentTrack && readTrackId(currentTrack);

        if (!currentTrackId && originalTrack?.id && typeof embed.setAudioTrack === 'function') {
            try {
                embed.setAudioTrack(originalTrack.id);
            } catch (error) {
                console.warn('[Player] Não foi possível selecionar a faixa original:', error);
            }
        }

        const selectedValue = [...select.options].some(option => String(option.value) === String(currentTrackId))
            ? String(currentTrackId)
            : originalTrackId;
        select.value = selectedValue;
        const hasAlternativeTracks = alternativeTracks.length > 0;
        select.disabled = !hasAlternativeTracks;
        if (button) button.disabled = !hasAlternativeTracks;
        if (control) control.hidden = !hasAlternativeTracks;
    }

    function scheduleAudioTrackOptions() {
        let attempts = 0;
        const refresh = () => {
            updateAvailableAudioTracks();
            attempts += 1;
            const select = document.getElementById('audioTrackSelect');
            if (select?.options.length <= 1 && attempts < 40) setTimeout(refresh, 500);
        };
        refresh();
    }

    function onPlayerStateChange(state) {
        const currentVideo = lessons[currentLessonId]?.videos[currentVideoInLesson];
        if (currentVideo && (currentVideo.type === 'external' || currentVideo.type === 'exercise' || currentVideo.type === 'memory-card' || currentVideo.type === 'article')) return;
        if (state === 'playing') {
            if (updateInterval) clearInterval(updateInterval);
        } else if (state === 'pause' || state === 'ended') {
            if (updateInterval) clearInterval(updateInterval);
            if (state === 'ended') {
                window.finishFloatingMedia?.();
                if (lessons[currentLessonId]?.videos[currentVideoInLesson]) markCurrentVideoWatched();
            }
        }
        saveAllProgress();
    }

    function updateVideoProgress(ct) {
        const elapsedSeconds = Number.isFinite(ct) ? Math.max(0, ct) : 0;
        if (lessons[currentLessonId]?.videos[currentVideoInLesson]) {
            lessons[currentLessonId].videos[currentVideoInLesson].time = elapsedSeconds;
        }
    }

    function startLesson() {
        loadCurrentLesson();
    }

    // ========== ONBOARDING ==========
    function initOnboarding() {
        const onboardingComplete = localStorage.getItem('ulivre_onboarding_complete');
        const hasName = localStorage.getItem('userProfileName');
        if (!onboardingComplete || !hasName) {
            setTimeout(() => {
                if (window.startOnboarding) {
                    window.startOnboarding();
                } else {
                    console.warn('[Main] Módulo onboarding não encontrado.');
                }
            }, 800);
        } else {
            console.log('[Main] Onboarding já concluído e perfil preenchido.');
        }
    }

    // ========== INICIALIZAÇÃO ==========
    const savedLang = localStorage.getItem('selectedLanguage') || 'pt-br';
    console.log('[Main] Idioma inicial:', savedLang);

    // Aguarda o i18n central ser carregado
    if (window.i18n && typeof window.i18n.setLanguage === 'function') {
        await window.i18n.setLanguage(savedLang);
    } else {
        console.warn('[Main] i18n central não disponível, usando fallback.');
        // Fallback: carregar traduções manualmente
        try {
            const response = await fetch(`base/lang/${savedLang}.json`);
            if (response.ok) {
                window.__translations = await response.json();
                if (window.applyTranslations) window.applyTranslations();
            }
        } catch (e) {
            console.warn('[Main] Fallback de tradução falhou:', e);
        }
    }

    // Carregar cursos e renderizar
    console.log('[Main] Carregando cursos...');
    const coursesLoaded = await loadCourses();
    if (!coursesLoaded) {
        console.error('[Main] Falha ao carregar cursos. A página pode não funcionar corretamente.');
        const container = document.getElementById('carouselContainer');
        if (container) {
            container.innerHTML = `<p class="error">${t('error_load_courses')}</p>`;
        }
    } else {
        console.log('[Main] Cursos carregados com sucesso.');
        renderRandomSlides();
        setupSlider();
        setupSliderLinks();
        await renderCourseCards();
        initHomeFilters();
        const sharedCourseId = new URLSearchParams(window.location.search).get('curso');
        const normalizedSharedCourseId = sharedCourseId === 'computacao'
            ? 'ciencia-da-computacao'
            : sharedCourseId;
        if (normalizedSharedCourseId && allCourses.some(course => course.id === normalizedSharedCourseId)) {
            const sharedCourse = allCourses.find(course => course.id === normalizedSharedCourseId);
            window.UniversidadeLivreAnalytics?.sharedCourse(
                normalizedSharedCourseId,
                sharedCourse?.name
            );
            await openCourse(normalizedSharedCourseId);
        }
    }

    // O acesso às páginas é livre; o cadastro/login é aberto pelo botão do menu.

    const backToHomeBtn = document.getElementById("backToHomeBtn");
    if (backToHomeBtn) backToHomeBtn.addEventListener("click", backToHome);
    const backToDisciplineBtn = document.getElementById("backToDisciplineBtn");
    if (backToDisciplineBtn) backToDisciplineBtn.addEventListener("click", backToDiscipline);
    const markWatchedBtn = document.getElementById("markWatchedBtn");
    if (markWatchedBtn) markWatchedBtn.addEventListener("click", markCurrentVideoWatched);

    loadSavedVolume();

    initTabs();
    bindNotificationPositionUpdates();

    // ========== REAGIR A MUDANÇAS DE IDIOMA ==========
    window.addEventListener('languageChanged', function(e) {
        const lang = e.detail.lang || 'pt-br';
        console.log('[Main] Idioma alterado para:', lang);
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
        const quizModal = document.getElementById('disciplineQuizModal');
        if (quizModal?.style.display === 'flex') {
            try {
                const quizState = JSON.parse(quizModal.dataset.quizState || '{}');
                const quizTitle = document.getElementById('disciplineQuizTitle');
                if (quizTitle) {
                    quizTitle.textContent = quizState.finalExam
                        ? `${currentCourseDetails?.name || getCourseName(currentCourse)} · ${t('final_exam_title')}`
                        : `${quizState.disciplineName || currentDiscipline} · ${t('discipline_quiz_title')}`;
                }
                renderDisciplineQuizQuestion();
            } catch (error) {
                console.error('[Main] Erro ao atualizar o idioma da prova:', error);
            }
        }
        if (currentCourse) {
            renderCurrentLessonPanel();
            renderUnifiedCourseContent();
            if (activeTab === 'bibliografia' && typeof renderBooksFilteredByDiscipline === 'function') {
                renderBooksFilteredByDiscipline(currentDiscipline);
            } else if (activeTab === 'contributors' && typeof renderContributorsTab === 'function') {
                renderContributorsTab();
            } else if (activeTab === 'license' && typeof renderLicenseTab === 'function') {
                renderLicenseTab();
            } else if (activeTab === 'team') {
                const teamGrid = document.getElementById('team-grid');
                if (teamGrid && typeof loadTeamAndContributors === 'function') {
                    loadTeamAndContributors(currentCourse);
                }
            } else if (activeTab === 'pratica' && typeof currentPracticeData !== 'undefined' && currentPracticeData && typeof renderPracticeGrid === 'function') {
                updatePracticeCategoryOptions();
                renderPracticeGrid(currentPracticeData);
                filterPracticeGrid();
            }
        }
        const homeScreen = document.getElementById('homeScreen');
        if (homeScreen && homeScreen.style.display !== 'none' && !_renderingCourses) {
            renderCourseCards();
        }
        setupSliderLinks();
        const slider = document.getElementById('homeSlider');
        if (slider && slider.style.display !== 'none') {
            renderRandomSlides();
            goToSlide(1, true);
            startSliderAutoPlay();
        }
    });

    console.log('[Main] Inicialização concluída com sucesso.');
    window.__applicationReady = true;
    window.dispatchEvent(new Event('applicationReady'));
});
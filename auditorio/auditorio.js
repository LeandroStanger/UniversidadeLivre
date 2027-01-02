// auditorio/auditorio.js – Versão 5.0 – COMPLETO E OTIMIZADO
// Player YouTube + YouTube Data API v3
// Com Shorts, categorias temáticas, prioridade de idioma, lives e podcasts
// Filtro por canais via canais.json (fallback se não encontrado)
// Tratamento de cota excedida e cache de 24h
// Tradução completa via i18n central (window.t) com fallback mínimo
// CORREÇÃO: Usa módulo central i18n se disponível
// CORREÇÃO: Fallback mínimo embutido apenas para chaves críticas
// CORREÇÃO: applyTranslationsToUI() chamada após cada mudança de idioma
// CORREÇÃO: Reconstrução forçada dos chips após refreshAllItems()

// ========== VARIÁVEIS GLOBAIS ==========
let allVideos = [];
let allItems = [];
let currentTypeFilter = 'all';
let currentLanguageFilter = 'all';
let currentSubjectFilter = 'all';
let currentSearchTerm = '';
let currentLang = 'pt-br';
let translations = {};
let offlineCardStatusRequestId = 0;

let player = null;
let videoPlayerAdapter = null;
let playerReady = false;
let currentVideoId = null;
let playbackRequestId = 0;
let updateTimer = null;
let youtubeStartupTimer = null;
let videoProgress = {};
let audioMode = false;
let captionsEnabled = false;

const metadataCache = new Map();
const languageCache = new Map();
let francAllDetector = null;
let francReadyPromise = null;

// ========== CONTROLE DE COTA ==========
let apiQuotaExceeded = false;

// ========== CONTADOR DE HORAS ASSISTIDAS ==========
const AUDITORIO_TIME_KEY = 'auditorio_total_time';
let totalWatchTime = 0;
let watchInterval = null;
let isWatching = false;

function loadWatchTime() {
    const saved = localStorage.getItem(AUDITORIO_TIME_KEY);
    if (saved) {
        totalWatchTime = parseInt(saved, 10) || 0;
    }
    return totalWatchTime;
}

function saveWatchTime() {
    localStorage.setItem(AUDITORIO_TIME_KEY, totalWatchTime.toString());
    try {
        const event = new CustomEvent('auditorioTimeUpdated', {
            detail: { seconds: totalWatchTime }
        });
        window.dispatchEvent(event);
    } catch (e) {}
    try {
        const storageEvent = new StorageEvent('storage', {
            key: AUDITORIO_TIME_KEY,
            newValue: totalWatchTime.toString()
        });
        window.dispatchEvent(storageEvent);
    } catch (e) {}
}

function startWatchTimer() {
    if (watchInterval) return;
    isWatching = true;
    watchInterval = setInterval(() => {
        if (isWatching && player && playerReady && player.getPlayerState) {
            const state = player.getPlayerState();
            if (state === 1) {
                totalWatchTime += 1;
                if (totalWatchTime % 10 === 0) saveWatchTime();
            }
        } else {
            const offlineVideo = document.getElementById('offlineVideoPlayer');
            if (isWatching && offlineVideo && !offlineVideo.paused) {
                totalWatchTime += 1;
                if (totalWatchTime % 10 === 0) saveWatchTime();
            }
        }
    }, 1000);
}

function stopWatchTimer() {
    isWatching = false;
    if (watchInterval) {
        clearInterval(watchInterval);
        watchInterval = null;
    }
    saveWatchTime();
}

// ========== CONFIGURAÇÕES DE APIs ==========
const YOUTUBE_API_KEY_STORAGE_KEY = 'ulivre_youtube_data_api_key';
function getYouTubeApiKey() {
    if (localStorage.getItem(`${YOUTUBE_API_KEY_STORAGE_KEY}_enabled`) === 'false') return '';
    return localStorage.getItem(YOUTUBE_API_KEY_STORAGE_KEY)?.trim() || '';
}
function hasYouTubeApiKey() {
    return Boolean(getYouTubeApiKey());
}

const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;

let channelFilters = { video: [], podcast: [], live: [], shorts: [] };

// ========== SUPRESSÃO DE LOGS ESPECÍFICOS DO YOUTUBE ==========
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

console.error = function(...args) {
    const msg = args[0]?.toString() || '';
    if (msg.includes('postMessage') || msg.includes('web-share') || msg.includes('Unrecognized feature')) {
        return;
    }
    originalConsoleError.apply(console, args);
};

console.warn = function(...args) {
    const msg = args[0]?.toString() || '';
    if (msg.includes('postMessage') || msg.includes('web-share') || msg.includes('Unrecognized feature')) {
        return;
    }
    originalConsoleWarn.apply(console, args);
};

// ========== UTILITÁRIOS ==========
function normalizeText(text) { return (text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function escapeHtml(s){return s?String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])):'';}
function getCachedOrFetch(cacheKey, fetchFn, ttl = CACHE_TTL) {
    if (cache.has(cacheKey)) {
        const cached = cache.get(cacheKey);
        if (Date.now() - cached.timestamp < ttl) return Promise.resolve(cached.data);
    }
    return fetchFn().then(data => { cache.set(cacheKey, { data, timestamp: Date.now() }); return data; });
}

// ========== I18N COM FALLBACK MÍNIMO ==========
// Usa o módulo central i18n se disponível, senão fallback próprio
async function loadTranslations(lang) {
    // Tenta usar o módulo central i18n
    if (window.i18n && typeof window.i18n.loadTranslations === 'function') {
        try {
            await window.i18n.loadTranslations(lang);
            translations = window.i18n.getTranslations ? window.i18n.getTranslations() : {};
            if (Object.keys(translations).length > 0) {
                console.log('[Auditório] Traduções carregadas do módulo central i18n');
                return true;
            }
        } catch (e) {
            console.warn('[Auditório] Falha ao carregar do módulo central:', e);
        }
    }

    // Fallback: tenta carregar o arquivo JSON diretamente
    const paths = [
        `/base/lang/${lang}.json`,
        `../base/lang/${lang}.json`,
        `base/lang/${lang}.json`,
        `./base/lang/${lang}.json`
    ];
    for (const path of paths) {
        try {
            const response = await fetch(path);
            if (response.ok) {
                translations = await response.json();
                console.log(`[Auditório] Traduções carregadas de ${path}`);
                return true;
            }
        } catch (e) { /* continua */ }
    }
    // Fallback mínimo: apenas chaves críticas
    console.warn('[Auditório] Nenhum arquivo de tradução encontrado. Usando fallback mínimo.');
    translations = {};
    return false;
}

async function loadFrancDetector() {
    if (francReadyPromise) return francReadyPromise;
    francReadyPromise = import('https://esm.sh/franc@6?bundle')
        .then(module => {
            francAllDetector = module.francAll;
            console.log('[Auditório] Detector franc carregado.');
        })
        .catch(() => {
            francAllDetector = null;
            console.warn('[Auditório] Detector franc indisponível. Usando detecção local.');
        });
    return francReadyPromise;
}

// Função t() com fallback mínimo
function t(key, fallback = '') {
    // Se window.t estiver disponível (módulo central), usa-o
    if (window.t && typeof window.t === 'function') {
        try {
            const translated = window.t(key);
            if (translated && translated !== key) return translated;
        } catch (e) {
            // fallback
        }
    }
    return translations[key] || fallback || key;
}

function getSubjectName(subject) { return t(`subject_${subject}`, subject); }
function getLanguageName(langCode) {
    const languageKey = langCode || 'undefined';
    return t(`lang_${languageKey}`, t('lang_undefined', 'Indefinido'));
}

function normalizeLanguageCode(language) {
    if (typeof language !== 'string') return null;
    const code = language.trim().toLowerCase().split(/[-_]/)[0];
    return code && (Object.prototype.hasOwnProperty.call(LANG_STOPWORDS, code) || SCRIPT_LANGUAGE_CODES.has(code)) ? code : null;
}

function updateAuditorioLanguageSelector(lang) {
    if (typeof window.updateLanguageSelector === 'function') {
        window.updateLanguageSelector(lang);
        return;
    }
    const ptBtn = document.getElementById('langPtBtn');
    const enBtn = document.getElementById('langEnBtn');
    const esBtn = document.getElementById('langEsBtn');
    ptBtn?.classList.toggle('active', lang === 'pt-br');
    enBtn?.classList.toggle('active', lang === 'en');
    esBtn?.classList.toggle('active', lang === 'es');
}

function applyTranslationsToUI() {
    // Atualiza elementos com data-i18n
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const text = t(key);
        if (text && text !== key) {
            if (el.tagName === 'INPUT') {
                el.placeholder = text;
            } else {
                // Preserva ícone se existir
                const icon = el.querySelector('i');
                if (icon) {
                    const iconClone = icon.cloneNode(true);
                    el.innerHTML = '';
                    el.appendChild(iconClone);
                    el.appendChild(document.createTextNode(' ' + text));
                } else {
                    el.innerText = text;
                }
            }
        }
    });
    // Título da página
    document.title = t('auditorio_page_title', 'Auditório · Universidade Livre');
    // Barra de pesquisa
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.placeholder = t('search_videos_placeholder', 'Buscar vídeos ou podcasts...');
    // Botão aleatório
    const randomBtn = document.querySelector('#randomVideoBtn span');
    if (randomBtn) randomBtn.innerText = t('random_btn', 'Estou com sorte!');
    // Rótulos dos filtros
    const typeFilterSpan = document.querySelector('.type-filter span');
    if (typeFilterSpan) typeFilterSpan.innerText = t('filter_by_type', 'Filtrar por tipo:');
    const playerLabels = [
        ['playPauseBtn', 'player_play_pause'],
        ['muteUnmuteBtn', 'player_mute'],
        ['audioModeBtn', 'audio_mode'],
        ['closePlayerBtn', 'close_player']
    ];
    playerLabels.forEach(([id, key]) => {
        const control = document.getElementById(id);
        if (control) control.title = t(key);
    });
    // Perfil
    if (typeof window.updateProfileButton === 'function') {
        window.updateProfileButton();
    }
    // Notas
    const notasLink = document.querySelector('a[href="../notas/notas.html"]');
    if (notasLink) {
        const span = notasLink.querySelector('span');
        if (span) span.innerText = t('notas_heading', 'Notas');
        else {
            const icon = notasLink.querySelector('i');
            notasLink.innerHTML = '';
            if (icon) notasLink.appendChild(icon);
            const newSpan = document.createElement('span');
            newSpan.setAttribute('data-i18n', 'notas_heading');
            newSpan.innerText = t('notas_heading', 'Notas');
            notasLink.appendChild(newSpan);
        }
    }
    console.log('[Auditório] Traduções aplicadas.');
}

// ========== SISTEMA DE DECISÃO AUTOMÁTICA PARA SHORTS ==========
function isShortVideo(item) {
    if (item.type === 'shorts') return true;
    if (item.url && item.url.includes('/shorts/')) return true;
    if (item.categoryId && (item.categoryId === '42' || item.categoryId === '43')) return true;

    let score = 0;
    if (item.duration !== undefined && item.duration <= 60) score += 40;

    const title = (item.title || '').toLowerCase();
    const desc = (item.description || '').toLowerCase();

    if (title.includes('#shorts') || title.includes('#short')) score += 35;
    if (desc.includes('#shorts') || desc.includes('#short')) score += 15;
    if (title.includes('shorts') || title.includes('short')) score += 25;
    if (desc.includes('shorts') || desc.includes('short')) score += 10;

    const shortKeywords = ['curto', 'curta', 'rápido', 'rapido', 'shorts', 'short'];
    if (shortKeywords.some(kw => title.includes(kw))) score += 10;
    if (shortKeywords.some(kw => desc.includes(kw))) score += 5;

    if (/#shorts/i.test(title)) score += 20;
    if (/short/i.test(title) && !/long|extended|full/i.test(title)) score += 10;

    if (item.duration !== undefined && item.duration <= 30 && !title.includes('podcast') && !title.includes('live')) {
        score += 30;
    }

    return score >= 40;
}

// ========== MAPEAMENTO DE CATEGORIAS ==========
const categoryToSubject = {
    '1': 'arte', '2': 'automotive', '10': 'arte', '15': 'ciencia', '17': 'esportes',
    '18': 'shorts', '19': 'viagem', '20': 'games', '21': 'cinema', '22': 'tecnologia',
    '23': 'humor', '24': 'entretenimento', '25': 'noticias', '26': 'autoajuda',
    '27': 'educacao', '28': 'ciencia', '29': 'tecnologia', '30': 'cinema',
    '31': 'games', '32': 'cinema', '33': 'cinema', '34': 'humor', '35': 'cinema',
    '36': 'cinema', '37': 'cinema', '38': 'cinema', '39': 'cinema', '40': 'cinema',
    '41': 'cinema', '42': 'shorts', '43': 'shorts', '44': 'cinema'
};

const categoryNameMap = {
    'education': 'educacao', 'science & technology': 'ciencia', 'science': 'ciencia',
    'technology': 'tecnologia', 'music': 'arte', 'film & animation': 'arte',
    'sports': 'esportes', 'gaming': 'games', 'people & blogs': 'outros',
    'entertainment': 'entretenimento', 'news & politics': 'noticias',
    'howto & style': 'autoajuda', 'travel & events': 'viagem', 'comedy': 'humor',
    'autos & vehicles': 'automotive', 'pets & animals': 'ciencia',
    'nonprofits & activism': 'tecnologia', 'movies': 'cinema', 'shorts': 'shorts'
};

function mapCategoryToSubject(categoryId, categoryTitle) {
    if (categoryId && categoryToSubject[categoryId]) return categoryToSubject[categoryId];
    if (categoryTitle) {
        const lower = categoryTitle.toLowerCase();
        for (const [key, subject] of Object.entries(categoryNameMap)) {
            if (lower.includes(key)) return subject;
        }
    }
    return 'outros';
}

function detectSubjectLocal(title, description) {
    const categoryKeywords = {
        tecnologia: ['programação','software','hardware','código','algoritmo','inteligência artificial','machine learning','dados','cloud','computação','python','javascript','java','c++','react','node','api','devops','segurança','hacker','cyber','blockchain','web','mobile','aplicativo','framework','backend','frontend','banco de dados','sql','nosql','docker','kubernetes','linux','windows','mac','android','ios','tecnologia','inovação','digital','internet','rede','servidor'],
        ciencia: ['ciência','pesquisa','laboratório','experimento','física','química','biologia','astronomia','cosmologia','genética','evolução','ecologia','neurociência','robótica','nanotecnologia','biotecnologia','sustentabilidade','meio ambiente','clima','planeta','universo','galáxia','buraco negro','partícula','átomo','molécula','science','research','experiment','physics','chemistry','biology','astronomy'],
        matematica: ['matemática','álgebra','geometria','cálculo','trigonometria','estatística','probabilidade','equação','função','gráfico','número','frações','aritmética','teorema','math','algebra','calculus','geometry','statistics'],
        filosofia: ['filosofia','pensamento','ética','moral','existencialismo','metafísica','epistemologia','lógica','aristóteles','platão','sócrates','nietzsche','kant','hegel','philosophy'],
        literatura: ['literatura','livro','escritor','poesia','romance','conto','crônica','ensaio','biblioteca','ler','autor','clássico','ficção','fantasia','aventura','drama','literary','book','writer','poem','novel','fiction'],
        psicologia: ['psicologia','comportamento','mente','cognitivo','emoções','freud','jung','psicanálise','terapia','transtorno','ansiedade','depressão','psychology'],
        economia: ['economia','mercado','finanças','investimento','capitalismo','socialismo','inflação','juros','pib','desemprego','economy','finance'],
        politica: ['política','governo','democracia','ditadura','eleições','partido','congresso','senado','presidente','diplomacia','politics'],
        saude: ['saúde','medicina','doença','tratamento','cura','vacina','hospital','clínica','nutrição','exercício','bem-estar','health','medicine'],
        educacao: ['educação','ensino','aprendizagem','escola','universidade','professor','aluno','pedagogia','didática','education','learning'],
        arte: ['arte','pintura','escultura','música','dança','teatro','cinema','fotografia','arquitetura','design','art','music'],
        esportes: ['esporte','futebol','basquete','vôlei','tênis','corrida','natação','olimpíadas','esportes','sports'],
        negocios: ['negócios','empreendedorismo','startup','empresa','gestão','liderança','marketing','vendas','business','entrepreneurship'],
        viagem: ['viagem','turismo','destino','aventura','exploração','travel','tourism'],
        religiao: ['religião','deus','bíblia','cristianismo','islamismo','budismo','hinduísmo','espiritualidade','fé','religion'],
        autoajuda: ['autoajuda','desenvolvimento pessoal','motivação','produtividade','sucesso','hábitos','self-help'],
        culinaria: ['culinária','receita','gastronomia','cozinha','chef','comida','bebida','cooking','food']
    };
    const fullText = normalizeText(title + ' ' + description);
    const scores = {};
    for (const cat in categoryKeywords) scores[cat] = 0;
    for (const [cat, keywords] of Object.entries(categoryKeywords)) {
        for (const kw of keywords) if (fullText.includes(normalizeText(kw))) scores[cat] += 1;
    }
    let best = 'outros', max = 0;
    for (const [cat, score] of Object.entries(scores)) if (score > max) { max = score; best = cat; }
    return best;
}

// ========== YOUTUBE API ==========
async function performYouTubeSearch(query, maxResults, { type, podcastMode, liveMode, shortsMode, channelId }) {
    const apiKey = getYouTubeApiKey();
    if (!apiKey) return [];
    
    let searchTerm = query;
    if (podcastMode) searchTerm = `${query} podcast`;
    else if (liveMode) searchTerm = query;
    else if (shortsMode) searchTerm = `${query} shorts`;
    
    const cacheKey = `yt_${normalizeText(searchTerm)}_${type}_${podcastMode}_${liveMode}_${shortsMode}_${maxResults}_${channelId || 'none'}`;
    
    return getCachedOrFetch(cacheKey, async () => {
        try {
            const url = new URL('https://www.googleapis.com/youtube/v3/search');
            url.searchParams.append('part', 'snippet');
            url.searchParams.append('q', searchTerm);
            url.searchParams.append('type', type);
            url.searchParams.append('maxResults', maxResults);
            url.searchParams.append('key', apiKey);
            url.searchParams.append('videoEmbeddable', 'true');
            if (channelId) {
                url.searchParams.append('channelId', channelId);
            }
            if (liveMode) {
                url.searchParams.append('eventType', 'live');
                url.searchParams.append('type', 'video');
            }
            if (podcastMode) {
                url.searchParams.append('videoDuration', 'long');
            }
            if (shortsMode) {
                url.searchParams.append('videoDuration', 'short');
            }
            if (currentLanguageFilter !== 'all') {
                url.searchParams.append('relevanceLanguage', currentLanguageFilter);
            }
            
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000);
            const response = await fetch(url.toString(), { signal: controller.signal });
            clearTimeout(timeoutId);
            
            if (!response.ok) {
                const errorData = await response.json();
                if (errorData.error?.message?.includes('quota')) {
                    apiQuotaExceeded = true;
                }
                return [];
            }
            const data = await response.json();
            const videoIds = data.items.map(item => item.id.videoId).filter(Boolean);
            const details = await fetchVideoDetails(videoIds);
            
            return data.items.map(item => {
                const snippet = item.snippet;
                const videoId = item.id.videoId;
                const detail = details[videoId] || {};
                let itemType = 'video';
                if (liveMode) itemType = 'live';
                else if (podcastMode) itemType = 'podcast';
                else if (shortsMode) itemType = 'shorts';
                
                const tempItem = { title: snippet.title, description: snippet.description, url: `https://www.youtube.com/watch?v=${videoId}` };
                if (isShortVideo(tempItem)) {
                    itemType = 'shorts';
                }
                const language = normalizeLanguageCode(detail.language) || detectLanguageLocal(snippet.title, snippet.description);
                const subject = detail.categoryId ? mapCategoryToSubject(detail.categoryId, detail.categoryTitle) : detectSubjectLocal(snippet.title, snippet.description);
                return {
                    id: `yt_${videoId}`,
                    videoId,
                    title: snippet.title,
                    description: detail.description || snippet.description || '',
                    descriptionIsComplete: typeof detail.description === 'string',
                    thumbnail: snippet.thumbnails?.high?.url || snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url,
                    type: itemType,
                    subject,
                    language,
                    url: `https://www.youtube.com/watch?v=${videoId}`,
                    source: 'YouTube',
                    publishedAt: snippet.publishedAt,
                    channelTitle: snippet.channelTitle,
                    duration: detail.duration,
                    categoryId: detail.categoryId,
                    isLive: liveMode || snippet.liveBroadcastContent === 'live',
                    isPlaylist: false
                };
            });
        } catch (e) {
            return [];
        }
    }, CACHE_TTL);
}

async function searchYouTube(query, maxResults = 30, options = {}) {
    if (apiQuotaExceeded) return [];
    if (!hasYouTubeApiKey()) return [];
    const { type = 'video', podcastMode = false, liveMode = false, shortsMode = false, channelIds = [] } = options;
    
    if (channelIds.length === 0) {
        return await performYouTubeSearch(query, maxResults, { type, podcastMode, liveMode, shortsMode, channelId: null });
    }
    
    if (channelIds.length === 1) {
        return await performYouTubeSearch(query, maxResults, { type, podcastMode, liveMode, shortsMode, channelId: channelIds[0] });
    }
    
    const resultsPerChannel = Math.ceil(maxResults / channelIds.length);
    const allPromises = channelIds.map(channelId => 
        performYouTubeSearch(query, resultsPerChannel, { type, podcastMode, liveMode, shortsMode, channelId })
    );
    
    const allResponses = await Promise.allSettled(allPromises);
    let combined = [];
    for (const res of allResponses) {
        if (res.status === 'fulfilled' && Array.isArray(res.value)) {
            combined = combined.concat(res.value);
        }
    }
    const seen = new Set();
    const unique = combined.filter(item => {
        if (seen.has(item.videoId)) return false;
        seen.add(item.videoId);
        return true;
    });
    return unique.slice(0, maxResults);
}

async function fetchVideoDetails(videoIds) {
    if (!videoIds.length || apiQuotaExceeded || !hasYouTubeApiKey()) return {};
    const apiKey = getYouTubeApiKey();
    const cacheKey = `details_${videoIds.sort().join(',')}`;
    return getCachedOrFetch(cacheKey, async () => {
        try {
            const url = new URL('https://www.googleapis.com/youtube/v3/videos');
            url.searchParams.append('part', 'snippet,contentDetails');
            url.searchParams.append('id', videoIds.join(','));
            url.searchParams.append('key', apiKey);
            const response = await fetch(url.toString());
            if (!response.ok) {
                const errorData = await response.json();
                if (errorData.error?.message?.includes('quota')) apiQuotaExceeded = true;
                return {};
            }
            const data = await response.json();
            const details = {};
            data.items.forEach(item => {
                const videoId = item.id;
                const snippet = item.snippet;
                const contentDetails = item.contentDetails;
                let language = normalizeLanguageCode(snippet.defaultAudioLanguage || snippet.defaultLanguage);
                if (!language) language = detectLanguageLocal(snippet.title, snippet.description);
                languageCache.set(videoId, language);
                let durationSec = 0;
                const durationStr = contentDetails?.duration || '';
                const match = durationStr.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
                if (match) {
                    const hours = parseInt(match[1] || '0');
                    const minutes = parseInt(match[2] || '0');
                    const seconds = parseInt(match[3] || '0');
                    durationSec = hours * 3600 + minutes * 60 + seconds;
                }
                details[videoId] = {
                    language,
                    duration: durationSec,
                    categoryId: snippet.categoryId,
                    categoryTitle: snippet.categoryTitle || '',
                    description: snippet.description || ''
                };
            });
            return details;
        } catch (e) { return {}; }
    }, CACHE_TTL * 2);
}

// ========== DETECÇÃO DE IDIOMA ULTRACOMPLETA ==========
const LANG_STOPWORDS = {
    pt: 'de que e para com uma por mais como sua este esta você também sobre pode anos entre ser muito casa trabalho vida tempo pessoas país mundo brasil português porque está estão são foram era tinha eles nós ter fazer dizer ir ver estar haver poder dever querer não então bem mal hoje amanhã ontem ção ções mente dade'.split(' '),
    en: 'the and for with you this are have from they know your can more about just like people time year good work life world english will was were been has had their them would could should make get see use tion sion ment ness'.split(' '),
    es: 'el la de y que en por con para como su sobre este esta usted años vida trabajo personas español los las se ha han está están era eran muy bien gracias hola ser tener hacer decir ir ver dar ción dad mente'.split(' '),
    fr: 'le la de et que en pour par avec comme sur ce cette vous plus années vie travail personnes français sont étaient étaient avoir être ils elles faire dire aller voir prendre ment tion eux euse'.split(' '),
    de: 'der die und für mit von sich auf nach als über diese dieser sie mehr jahre leben arbeit menschen deutsch ist sind war wurden wurden wurden sein haben werden können müssen keit heit ung schaft'.split(' '),
    it: 'il la di e che per con come su questo questa lei più anni vita lavoro persone italiano sono era erano stato stata essere avere fare dire andare vedere dare zione mento ità'.split(' '),
    ru: 'и в не на я что с по а он как его но из они за русский год жизнь это было были быть сказать мочь хотеть знать думать ность ение овать'.split(' '),
    zh: '的 了 是 我 不 在 人 有 他 这 中 大 来 上 国 为 子 你 说 中文 也 个 们 到 去 看 好 什么 没有 可以 自己 因为 所以'.split(' '),
    ja: 'です ます た ない れる よう から まで て が を に の は 日本語 これ それ あれ 私 あなた する いる ある なる こと もの'.split(' '),
    ko: '은 는 이 가 을 를 에 에서 으로 로 한국어 그 저 이것 저것 사람 년 일 하다 있다 않다 없다 그리고 또한 습니다'.split(' '),
    ar: 'في من أن على هذا هذه الذي التي عن مع بعد قبل عند خلال العربية كان كانت يكون لي لك له لها ما لا إلى حتى قد'.split(' '),
    hi: 'है हैं और के में से पर यह वह इस उस हिंदी कर करना होना जाना देना लेना का की को ने तक बाद पहले'.split(' '),
    nl: 'de het een van in op voor met dat dit deze nederlands zijn hebben worden kunnen moeten niet wel maar ook nog al veel mensen'.split(' '),
    sv: 'och att det som en på för med av den detta svenska vara ha kunna skola vilja inte men eller om när där här han hon'.split(' '),
    pl: 'i w na z do po przez dla ten ta to polski być mieć móc chcieć nie tak jak co który jego jej ich się już'.split(' '),
    tr: 've bir bu şu o için ile gibi kadar sonra türkçe olmak etmek yapmak gelmek gitmek değil mi da de ya ki çok daha en'.split(' '),
    cs: 'a být je v na s z do od pro za po pri jako i ale které který že se si svůj tento tato toto český'.split(' '),
    el: 'και η το ο να δεν είναι σε για από με που τα της του τους τις ένα μια αυτό αυτή αυτές ελληνικ'.split(' '),
    fi: 'ja on se ei että oli ovat kuin kun kanssa mutta myös kuin hän me hän te he tämä tässä suomi suomen'.split(' '),
    he: 'את של על לא זה עם גם אם כי או היא הוא אבל אשר עד בין כמו כל עוד כך אחת אחד ישראל עברית'.split(' '),
    hu: 'és hogy a az egy ez azt is nem van de ha már mint még csak el meg mit ki be le fel magyar'.split(' '),
    id: 'dan yang di untuk dengan pada adalah itu dalam ini saya kamu dia kita mereka apa bisa ada tidak akan juga indonesia'.split(' '),
    no: 'og det å er jeg ikke du en den vi de at som skal har til med for av norsk'.split(' '),
    ro: 'și de la cu în pe care din ce ca sau dar pentru acest această română este sunt ați au fost'.split(' '),
    sk: 'a byť je v na s z do od pre po pri ako i ale ktorý ktorá ktoré že sa si svoj tento slovensk'.split(' '),
    th: 'ที่ เป็น ไม่ ได้ และ ใน มี ว่า ไป มา ต้อง จะ ของ โดย กับ สำหรับ เรา คุณ เขา มัน นี้ ภาษาไทย'.split(' '),
    vi: 'và của một là không có trong cho với những được khi từ bởi nếu nhưng mà tôi anh chúng ta nó họ tiếng việt'.split(' '),
    bg: 'и на за да не се от в със по като или че след до при а но български това тази тези'.split(' '),
    ca: 'i de que el la en per amb un una aquest aquesta nosaltres vosaltres ells elles català'.split(' '),
    da: 'og at det er jeg du den en de vi at som skal har til med for af dansk'.split(' '),
    et: 'ja see on et ei kui siis ka ning aga või ette eest eesti'.split(' '),
    hr: 'i je u na za od s do iz po pri jer ali ili da ne bi će hrvatski'.split(' '),
    lt: 'ir yra su į iš per nuo po prie bet arba kad kaip šis ši šitas šita lietuvių'.split(' '),
    lv: 'un ir uz no ar pa pēc pie bet vai ka kā šis šī latviešu'.split(' '),
    ms: 'dan yang di untuk pada dengan itu ini saya kamu dia kita mereka apa bisa ada tidak akan juga malaysia'.split(' '),
    sl: 'in je v na z s do od za po pri ker ali če da ne bi slovenski'.split(' '),
    sr: 'и је у на за од са из по при јер или ако да не би ће српски'.split(' '),
    uk: 'і в на з до для по при про як що це цей ця ці український'.split(' '),
    fa: 'و در به از با که این آن برای است را که تا از اما یا اگر چون فارسی'.split(' '),
    bn: 'এবং এর মধ্যে যে জন্য সঙ্গে হয় না কর এই ওই আমি তুমি সে আমরা তারা বাংলা'.split(' '),
    ta: 'மற்றும் இந்த ஒரு என்று உள்ளது நான் நீங்கள் அவர் அவள் அது நாங்கள் நீங்கள் அவர்கள் தமிழ்'.split(' '),
    te: 'మరియు ఈ ఒక అని ఉంది నేను నువ్వు అతను ఆమె అది మేము మీరు వారు తెలుగు'.split(' '),
    ml: 'ഒപ്പം ഈ ഒരു എന്ന് ഉണ്ട് ഞാൻ നീ അവൻ അവൾ അത് ഞങ്ങൾ നിങ്ങൾ അവർ മലയാളം'.split(' '),
    kn: 'ಮತ್ತು ಈ ಒಂದು ಎಂದು ಇದೆ ನಾನು ನೀನು ಅವನು ಅವಳು ಅದು ನಾವು ನೀವು ಅವರು ಕನ್ನಡ'.split(' '),
    mr: 'आणि हे एक की आहे मी तू तो ती ते आम्ही तुम्ही ते मराठी'.split(' '),
    gu: 'અને આ એક કે છે હું તું તે તેણી તે અમે તમે તેઓ ગુજરાતી'.split(' '),
    pa: 'ਅਤੇ ਇਹ ਇੱਕ ਕਿ ਹੈ ਮੈਂ ਤੂੰ ਉਹ ਉਹ ਇਹ ਅਸੀਂ ਤੁਸੀਂ ਉਹ ਪੰਜਾਬੀ'.split(' ')
};

const SCRIPT_LANGUAGE_CODES = new Set(['or', 'si', 'lo', 'bo', 'my', 'km', 'ka', 'hy', 'am', 'ber']);

function detectScript(text) {
    if (!text) return null;
    if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
    if (/[\u3040-\u309F]/.test(text)) return 'ja';
    if (/[\u30A0-\u30FF]/.test(text)) return 'ja';
    if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
    if (/[\u0900-\u097F]/.test(text)) return 'hi';
    if (/[\u0980-\u09FF]/.test(text)) return 'bn';
    if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
    if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
    if (/[\u0B00-\u0B7F]/.test(text)) return 'or';
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
    if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
    if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
    if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
    if (/[\u0D80-\u0DFF]/.test(text)) return 'si';
    if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
    if (/[\u0E80-\u0EFF]/.test(text)) return 'lo';
    if (/[\u0F00-\u0FFF]/.test(text)) return 'bo';
    if (/[\u1000-\u109F]/.test(text)) return 'my';
    if (/[\u1780-\u17FF]/.test(text)) return 'km';
    if (/[\u0600-\u06FF]/.test(text)) return 'ar';
    if (/[\u0750-\u077F]/.test(text)) return 'ar';
    if (/[\uFB50-\uFDFF]/.test(text)) return 'ar';
    if (/[\uFE70-\uFEFF]/.test(text)) return 'ar';
    if (/[\u0590-\u05FF]/.test(text)) return 'he';
    if (/[\uFB1D-\uFB4F]/.test(text)) return 'he';
    if (/[\u0400-\u04FF]/.test(text)) return 'ru';
    if (/[\u0500-\u052F]/.test(text)) return 'ru';
    if (/[\u2DE0-\u2DFF]/.test(text)) return 'ru';
    if (/[\uA640-\uA69F]/.test(text)) return 'ru';
    if (/[\u0370-\u03FF]/.test(text)) return 'el';
    if (/[\u10A0-\u10FF]/.test(text)) return 'ka';
    if (/[\u0530-\u058F]/.test(text)) return 'hy';
    if (/[\u1200-\u137F]/.test(text)) return 'am';
    if (/[\u2D30-\u2D7F]/.test(text)) return 'ber';
    return null;
}

function detectLanguageLocal(title, description = '') {
    const text = (title + ' ' + description).trim();
    if (!text) return null;
    const scriptLang = detectScript(text);
    if (scriptLang) return scriptLang;
    const francLang = detectLanguageWithFranc(text);
    if (francLang) return francLang;
    const words = text.toLowerCase().split(/[\s,.;!?()\[\]{}"':-]+/).filter(w => w.length > 1);
    const scores = {};
    for (const lang in LANG_STOPWORDS) scores[lang] = 0;
    for (const word of words) {
        for (const lang in LANG_STOPWORDS) {
            if (LANG_STOPWORDS[lang].includes(word)) {
                scores[lang] += 1;
            }
        }
    }
    const normalized = text.toLowerCase();
    if (normalized.match(/[áàâãéêíóôõúüç]/i)) scores.pt = (scores.pt || 0) + 10;
    if (normalized.match(/[áéíóúüñ¿¡]/i)) scores.es = (scores.es || 0) + 10;
    if (normalized.match(/[àâçéèêëîïôœùûüÿ]/i)) scores.fr = (scores.fr || 0) + 10;
    if (normalized.match(/[äöüß]/i)) scores.de = (scores.de || 0) + 10;
    if (normalized.match(/[àèéìíîòóùú]/i)) scores.it = (scores.it || 0) + 8;
    if (normalized.match(/[áéíóúýðþæö]/i)) scores.en = (scores.en || 0) + 2;
    if (normalized.match(/[åäö]/i)) scores.sv = (scores.sv || 0) + 5;
    if (normalized.match(/[æøå]/i)) scores.no = (scores.no || 0) + 5;
    if (normalized.match(/[ěščřžýáíé]/i)) scores.cs = (scores.cs || 0) + 5;
    if (normalized.match(/[ąčęėįšųūž]/i)) scores.lt = (scores.lt || 0) + 5;
    let bestLang = null;
    let maxScore = 0;
    for (const lang in scores) {
        if (scores[lang] > maxScore) {
            maxScore = scores[lang];
            bestLang = lang;
        }
    }
    const rankedScores = Object.values(scores).sort((a, b) => b - a);
    const secondBestScore = rankedScores[1] || 0;
    if (!bestLang || maxScore < 2 || maxScore - secondBestScore < 1) return null;
    return bestLang;
}

const FRANC_LANGUAGE_MAP = {
    amh: 'am', ara: 'ar', ben: 'bn', bul: 'bg', cat: 'ca', ces: 'cs',
    dan: 'da', deu: 'de', ell: 'el', eng: 'en', est: 'et', fas: 'fa',
    fin: 'fi', fra: 'fr', guj: 'gu',
    heb: 'he', hin: 'hi', hrv: 'hr', hun: 'hu', ind: 'id', ita: 'it',
    jpn: 'ja', kan: 'kn', kor: 'ko', lav: 'lv', lit: 'lt', mal: 'ml',
    mar: 'mr', msa: 'ms', nld: 'nl', nob: 'no', pan: 'pa', pol: 'pl',
    por: 'pt', ron: 'ro', rus: 'ru', slk: 'sk', slv: 'sl', spa: 'es',
    srp: 'sr', swe: 'sv', tam: 'ta', tel: 'te', tha: 'th', tur: 'tr',
    ukr: 'uk', vie: 'vi', zho: 'zh'
};

function detectLanguageWithFranc(text) {
    if (!francAllDetector || text.length < 20) return null;
    try {
        const candidates = francAllDetector(text, {
            only: Object.keys(FRANC_LANGUAGE_MAP),
            minLength: 20
        });
        const [best, second] = candidates;
        if (!best || best[0] === 'und') return null;
        const bestScore = best[1];
        const secondScore = second?.[1] || 0;
        if (bestScore < 0.75 || bestScore - secondScore < 0.08) return null;
        return FRANC_LANGUAGE_MAP[best[0]] || null;
    } catch (_) {
        return null;
    }
}

// ========== BUSCA UNIFICADA ==========
const languagePriority = { 'pt':1, 'en':2, 'es':3, 'zh':4, 'fr':5, 'de':6, 'it':7, 'ja':8, 'ru':9, 'ar':10, 'hi':11, 'ko':12 };

async function searchAllContent(query, filterType = 'all') {
    let results = [];
    let channelIds = [];
    if (filterType === 'podcast') channelIds = channelFilters.podcast || [];
    else if (filterType === 'live') channelIds = channelFilters.live || [];
    else if (filterType === 'shorts') channelIds = channelFilters.shorts || [];
    else if (filterType === 'video') channelIds = channelFilters.video || [];
    else channelIds = channelFilters.video || [];
    if (filterType === 'podcast') results = await searchYouTube(query, 30, { podcastMode: true, channelIds });
    else if (filterType === 'live') results = await searchYouTube(query, 30, { liveMode: true, channelIds });
    else if (filterType === 'shorts') results = await searchYouTube(query, 30, { shortsMode: true, channelIds });
    else if (filterType === 'video') results = await searchYouTube(query, 30, { channelIds });
    else {
        const [videos, podcasts, lives, shorts] = await Promise.all([
            searchYouTube(query, 12, { channelIds: channelFilters.video || [] }),
            searchYouTube(query, 12, { podcastMode: true, channelIds: channelFilters.podcast || [] }),
            searchYouTube(query, 8, { liveMode: true, channelIds: channelFilters.live || [] }),
            searchYouTube(query, 8, { shortsMode: true, channelIds: channelFilters.shorts || [] })
        ]);
        results = [...videos, ...podcasts, ...lives, ...shorts];
    }
    results.sort((a, b) => {
            const langA = a.language?.slice(0,2) || '';
            const langB = b.language?.slice(0,2) || '';
        const priorityA = languagePriority[langA] || 99;
        const priorityB = languagePriority[langB] || 99;
        if (priorityA !== priorityB) return priorityA - priorityB;
        if (a.isLive && !b.isLive) return -1;
        if (!a.isLive && b.isLive) return 1;
        return 0;
    });
    return results;
}

// ========== VÍDEOS LOCAIS ==========
async function loadVideosFromJSON() {
    try {
        const r = await fetch('videos.json');
        if (!r.ok) return [];
        const data = await r.json();
        console.log('[Videos] Arquivo videos.json carregado. Itens:', data.length);

        const result = data.map((item, idx) => {
            const isPlaylist = item.url && (item.url.includes('playlist?list=') || item.url.includes('&list='));
            
            let videoId = null;
            if (!isPlaylist) {
                videoId = extractVideoId(item.url);
            }

            if (!isPlaylist && !videoId) {
                console.warn('[Videos] ID não extraído para:', item.title);
                return null;
            }

            let itemType = item.type || 'video';
            if (itemType === 'story' || itemType === 'short') {
                itemType = 'shorts';
            }

            const finalVideoId = isPlaylist ? `playlist_${idx}` : videoId;

            let language = normalizeLanguageCode(item.language);
            if (!language) {
                language = detectLanguageLocal(item.title, item.description || '');
            }

            let subject = item.subject;
            if (!subject) {
                subject = detectSubjectLocal(item.title, item.description || '');
            }

            const thumbnail = isPlaylist 
                ? (item.thumbnail || 'https://placehold.co/120x90/1F2933/9CA3AF?text=Playlist')
                : (item.thumbnail || `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`);

            const videoObj = {
                id: `local_${idx}`,
                videoId: finalVideoId,
                title: item.title,
                description: item.description || '',
                descriptionIsComplete: false,
                thumbnail: thumbnail,
                type: itemType,
                subject: subject,
                language: language,
                url: item.url,
                source: 'Local',
                isLive: itemType === 'live',
                isPlaylist: isPlaylist,
                originalUrl: item.url
            };

            if (idx < 5) {
                console.log(`[Videos] Item ${idx}:`, {
                    title: item.title,
                    type: itemType,
                    language: language,
                    subject: subject,
                    isPlaylist: isPlaylist
                });
            }

            return videoObj;
        }).filter(v => v !== null);

        console.log(`[Videos] ${result.length} itens (vídeos + playlists) carregados com sucesso.`);
        return result;
    } catch (e) {
        console.error('[Videos] Erro ao carregar videos.json:', e);
        return [];
    }
}

function extractVideoId(url) {
    if (!url) return null;
    const patterns = [
        /youtube\.com\/shorts\/([^?#]+)/i,
        /youtube\.com\/watch\?v=([^&?#]+)/i,
        /youtu\.be\/([^?#]+)/i,
        /youtube\.com\/embed\/([^?#]+)/i,
        /youtube\.com\/v\/([^?#]+)/i,
        /youtube\.com\/e\/([^?#]+)/i
    ];
    for (const p of patterns) {
        const match = url.match(p);
        if (match && match[1]) {
            return match[1].split('?')[0].split('&')[0];
        }
    }
    return null;
}

// ========== ATUALIZAÇÃO PRINCIPAL ==========
const tvRadioLiveItems = [
    {
        videoId: 'tv',
        source: 'auditorio-live-shortcut',
        type: 'live',
        isLive: true,
        isExternal: true,
        title: 'TV',
        titleKey: 'tv_live_card_title',
        descriptionKey: 'tv_live_card_description',
        description: 'Assista a canais de televisão ao vivo pela internet e explore uma programação variada de diferentes lugares, direto do seu dispositivo.',
        url: 'https://famelack.com/tv',
        iconClass: 'fa-tv',
        subject: 'tv_radio',
        language: 'pt',
        descriptionMaxLength: 140,
        showLanguageBadge: false
    },
    {
        videoId: 'radio',
        source: 'auditorio-live-shortcut',
        type: 'live',
        isLive: true,
        isExternal: true,
        title: 'Rádio',
        titleKey: 'radio_live_card_title',
        descriptionKey: 'radio_live_card_description',
        description: 'Ouça estações de rádio ao vivo pela internet e descubra músicas, notícias e programas de diferentes lugares, direto do seu dispositivo.',
        url: 'https://famelack.com/radio',
        iconClass: 'fa-broadcast-tower',
        subject: 'tv_radio',
        language: 'pt',
        descriptionMaxLength: 140,
        showLanguageBadge: false
    },
    {
        videoId: 'drive-from-home',
        source: 'auditorio-live-shortcut',
        type: 'live',
        isExternal: true,
        title: 'Dirija de casa!',
        description: 'Dirija virtualmente por mais de 1.000 cidades ao redor do mundo ouvindo rádios FM locais. Escolha uma cidade e aproveite a viagem virtual.',
        titleKey: 'drive_from_home_card_title',
        descriptionKey: 'drive_from_home_card_description',
        isExternalLink: true,
        url: 'https://drivefromhome.com',
        iconClass: 'fa-car',
        subject: 'tv_radio',
        showLanguageBadge: false
    }
];

async function refreshAllItems(term = '') {
    showLoading();
    try {
        const timeoutPromise = new Promise(resolve => setTimeout(() => resolve([]), 15000));
        const [localVideos, onlineContent] = await Promise.allSettled([
            loadVideosFromJSON(),
            apiQuotaExceeded ? Promise.resolve([]) : Promise.race([
                term.length >= 2 ? searchAllContent(term, currentTypeFilter) : searchAllContent('popular', currentTypeFilter),
                timeoutPromise
            ])
        ]);
        const localItems = (localVideos.status === 'fulfilled' ? localVideos.value : []);
        const onlineItems = (onlineContent.status === 'fulfilled' ? onlineContent.value : []);
        const seen = new Set();
        const merged = [...localItems, ...onlineItems, ...tvRadioLiveItems].filter(item => {
            const key = `${item.videoId}|${item.source}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
        allItems = merged;
        console.log(`[Auditório] Total de ${allItems.length} itens (${localItems.length} locais, ${onlineItems.length} online).`);
        buildLanguageChips(allItems);
        // Reconstruir chips após atualização
        updateAllContent();
        // Aplicar traduções novamente para garantir
        applyTranslationsToUI();
    } catch (e) { console.error('Erro ao carregar itens:', e); }
    finally { hideLoading(); }
}

// ========== PLAYER YOUTUBE ==========
function createPlayer(videoId, startSeconds = 0, sourceUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId || '')}`) {
    if (!videoPlayerAdapter) return false;
    clearTimeout(youtubeStartupTimer);
    const requestId = playbackRequestId;
    playerReady = false;
    try {
        videoPlayerAdapter.autoplay(true);
        videoPlayerAdapter.useYouTube(sourceUrl);
        videoPlayerAdapter.one('error', () => {
            if (currentVideoId !== videoId || !videoPlayerAdapter.isYouTube()) return;
            const youtubeErrorCode = videoPlayerAdapter.error()?.data?.youtubeErrorCode;
            onPlayerError({ data: youtubeErrorCode });
        });
        videoPlayerAdapter.one('loadedmetadata', () => {
            if (startSeconds > 0) videoPlayerAdapter.currentTime(startSeconds);
            videoPlayerAdapter.play().catch(error => {
                console.warn('[Auditório] A reprodução automática foi bloqueada:', error);
            });
        });
        currentVideoId = videoId;
        youtubeStartupTimer = window.setTimeout(() => {
            if (requestId !== playbackRequestId || currentVideoId !== videoId || player?.getPlayerState?.() === 1) return;
            showPlayerError(
                t('player_error_generic', 'Erro no player.'),
                /^[A-Za-z0-9_-]{11}$/.test(videoId)
            );
        }, 15000);
        document.getElementById('playerContainer').classList.add('videojs-active');
        document.getElementById('playerContainer').style.display = 'block';
        resetPlayerOptions();
        return true;
    } catch (error) {
        console.error('[Auditório] Não foi possível iniciar o player integrado:', error);
        showPlayerError(t('player_error_generic', 'Erro no player.'));
        return false;
    }
}
function resetPlayerOptions() {
    const quality = document.getElementById('videoQualitySelect');
    const audio = document.getElementById('audioTrackSelect');
    if (quality) quality.replaceChildren(new Option('Auto', 'auto'));
    if (audio) audio.replaceChildren(new Option('Original', 'original'));
    captionsEnabled = false;
    document.getElementById('captionsToggleBtn')?.classList.remove('active');
    populateQualityOptions();
    populateAudioOptions();
}
function updateAuditorioVolumePercentage(value) {
    const output = document.getElementById('volumePercentage');
    if (output) output.textContent = `${Math.max(0, Math.min(100, Number(value) || 0))}%`;
}
function populateQualityOptions() {
    const select = document.getElementById('videoQualitySelect');
    if (!select || !playerReady || !player?.getAvailableQualityLevels) return;
    const labels = { highres: '2160p', hd2160: '2160p', hd1440: '1440p', hd1080: '1080p', hd720: '720p', large: '480p', medium: '360p', small: '240p' };
    const levels = player.getAvailableQualityLevels() || [];
    select.replaceChildren(new Option('Auto', 'auto'));
    [...new Set(levels)].forEach(level => select.appendChild(new Option(labels[level] || level, level)));
    select.disabled = select.options.length <= 1;
}
function scheduleQualityOptions() {
    let attempts = 0;
    const refresh = () => {
        populateQualityOptions();
        if (document.getElementById('videoQualitySelect')?.options.length <= 1 && attempts++ < 30) {
            setTimeout(refresh, 500);
        }
    };
    refresh();
}
function getAudioApi() {
    return player && typeof player.getAvailableAudioTracks === 'function' ? player : null;
}
function populateAudioOptions() {
    const select = document.getElementById('audioTrackSelect');
    const api = getAudioApi();
    const control = select?.closest('.player-select');
    if (!select || !api) {
        if (control) control.hidden = true;
        return;
    }
    let tracks = [];
    try { tracks = api.getAvailableAudioTracks() || []; } catch (error) {
        console.warn('[Auditório] Não foi possível consultar faixas de áudio:', error);
        if (control) control.hidden = true;
        return;
    }
    if (!Array.isArray(tracks)) tracks = Object.values(tracks);
    const readId = track => String(track?.id || track?.trackId || track?.audioTrackId || track?.languageCode || '');
    const original = tracks.find(track => track?.kind === 'original') || tracks[0];
    const originalId = readId(original) || 'original';
    select.replaceChildren(new Option('Original', originalId));
    tracks.forEach(track => {
        const id = readId(track);
        if (!id || id === originalId) return;
        const label = track.displayName || track.languageName || track.language || track.languageCode || 'Faixa de áudio';
        select.appendChild(new Option(label, id));
    });
    const hasAlternatives = select.options.length > 1;
    select.disabled = !hasAlternatives;
    if (control) control.hidden = !hasAlternatives;
}
function toggleCaptions() {
    if (!playerReady || !player?.loadModule) return;
    const button = document.getElementById('captionsToggleBtn');
    try {
        if (captionsEnabled) {
            player.unloadModule('captions');
        } else {
            player.loadModule('captions');
            player.setOption('captions', 'track', { languageCode: document.getElementById('captionLanguageSelect')?.value || (currentLang === 'en' ? 'en' : 'pt') });
        }
        captionsEnabled = !captionsEnabled;
        button?.classList.toggle('active', captionsEnabled);
    } catch (error) {
        console.warn('[Auditório] Não foi possível alternar legendas:', error);
    }
}
function toggleFullscreen() {
    const container = document.getElementById('playerContainer');
    if (!container) return;
    if (document.fullscreenElement) {
        document.exitFullscreen?.();
    } else {
        container.requestFullscreen?.();
    }
}
function updateAvailableCaptionLanguages() {
    const select = document.getElementById('captionLanguageSelect');
    if (!select) return;
    Array.from(select.options).forEach(option => {
        option.hidden = false;
    });
    select.disabled = false;
}

function onPlayerReady(event) {
    playerReady = true;
    const duration = player.getDuration();
    document.getElementById('durationDisplay').textContent = `-${formatTime(duration)}`;
    document.getElementById('progressBar').max = duration;
    const savedVolume = localStorage.getItem('yt_player_volume');
    const volSlider = document.getElementById('volumeSlider');
    if (savedVolume !== null && volSlider) { player.setVolume(parseInt(savedVolume)); volSlider.value = savedVolume; }
    updateAuditorioVolumePercentage(volSlider?.value || player.getVolume?.() || 100);
    scheduleQualityOptions();
    populateAudioOptions();
    updateAvailableCaptionLanguages();
    setTimeout(updateAvailableCaptionLanguages, 500);
    player.addEventListener?.('onApiChange', () => {
        populateQualityOptions();
        populateAudioOptions();
        updateAvailableCaptionLanguages();
    });
    setTimeout(() => {
        populateQualityOptions();
        populateAudioOptions();
    }, 500);
    let attempts = 0;
    const refreshAudio = () => {
        populateAudioOptions();
        if (document.getElementById('audioTrackSelect')?.options.length <= 1 && attempts++ < 20) {
            setTimeout(refreshAudio, 500);
        }

    };
    refreshAudio();
    startProgressUpdate();
}
function onPlayerStateChange(event) {
    const btn = document.getElementById('playPauseBtn');
    if (!btn || !playerReady) return;
    if (event.data === 1) {
        clearTimeout(youtubeStartupTimer);
        document.querySelector('.player-error')?.remove();
        btn.innerHTML = '<i class="fas fa-pause"></i>';
        startProgressUpdate();
        startWatchTimer();
    } else if (event.data === 2) {
        clearTimeout(youtubeStartupTimer);
        btn.innerHTML = '<i class="fas fa-play"></i>';
        stopProgressUpdate();
        stopWatchTimer();
    } else if (event.data === 0) {
        btn.innerHTML = '<i class="fas fa-play"></i>';
        stopProgressUpdate();
        stopWatchTimer();
        window.finishFloatingMedia?.();
        reportVideoFeedback(t('auditorio_title', 'Auditório'));
    }
    saveVideoProgress();
}
function reportVideoFeedback(location, title = document.getElementById('playerTitle')?.textContent, videoId = currentVideoId) {
    if (!title) return;
    window.dispatchEvent(new CustomEvent('lessonFeedback:videoCompleted', {
        detail: { location, title, videoId }
    }));
}
function onPlayerError(e) {
    let msg = t('player_error_generic', 'Erro no player.');
    if (e.data === 2) msg = t('player_error_removed', 'Vídeo removido.');
    else if (e.data === 5) msg = t('player_error_issue', 'Problema no player.');
    else if (e.data === 100) msg = t('player_error_not_found', 'Vídeo não encontrado.');
    stopProgressUpdate();
    stopWatchTimer();
    playerReady = false;
    showPlayerError(msg, [5, 101, 150].includes(e.data));
}
function showPlayerError(msg, canOpenOnYouTube = false) {
    const w = document.querySelector('.player-wrapper');
    if (w) {
        let errorOverlay = w.querySelector('.player-error');
        if (!errorOverlay) {
            errorOverlay = document.createElement('div');
            errorOverlay.className = 'player-error';
            w.appendChild(errorOverlay);
        }
        const openButton = canOpenOnYouTube && currentVideoId
            ? `<a class="external-btn external-btn-primary" href="https://www.youtube.com/watch?v=${encodeURIComponent(currentVideoId)}" target="_blank" rel="noopener noreferrer"><i class="fab fa-youtube"></i> ${t('open_on_youtube', 'Assistir no YouTube')}</a>`
            : '';
        errorOverlay.innerHTML = `<i class="fas fa-exclamation-triangle"></i><p>${msg}</p>${openButton}`;
    }
    const playButton = document.getElementById('playPauseBtn');
    if (playButton) playButton.innerHTML = '<i class="fas fa-play"></i>';
}
function startProgressUpdate() {
    if (updateTimer) clearInterval(updateTimer);
    updateTimer = setInterval(() => {
        if (playerReady && player && player.getCurrentTime) {
            const ct = player.getCurrentTime();
            document.getElementById('currentTimeDisplay').textContent = formatTime(ct);
            document.getElementById('durationDisplay').textContent = `-${formatTime(Math.max(0, player.getDuration() - ct))}`;
            document.getElementById('progressBar').value = ct;
            if (Math.floor(ct) % 5 === 0) saveVideoProgress();
        }
    }, 500);
}
function stopProgressUpdate() { if (updateTimer) { clearInterval(updateTimer); updateTimer = null; } }
function saveVideoProgress() { if (currentVideoId && playerReady) { videoProgress[currentVideoId] = player.getCurrentTime(); localStorage.setItem('yt_video_progress', JSON.stringify(videoProgress)); } }
function loadVideoProgress(id) { const s = localStorage.getItem('yt_video_progress'); if (s) try { return JSON.parse(s)[id] || 0; } catch(e) {} return 0; }
function formatTime(s) { const h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sec = Math.floor(s%60); return h>0 ? `${h}:${m.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}` : `${m}:${sec.toString().padStart(2,'0')}`; }
function toggleAudioMode() {
    audioMode = !audioMode;
    const c = document.getElementById('playerContainer'), b = document.getElementById('audioModeBtn');
    if (!c || !b) return;
    c.classList.toggle('audio-mode', audioMode); b.classList.toggle('audio-active', audioMode);
    b.innerHTML = audioMode ? '<i class="fas fa-video"></i>' : '<i class="fas fa-headphones"></i>';
}
function setupPlayerControls() {
    const playBtn = document.getElementById('playPauseBtn'), muteBtn = document.getElementById('muteUnmuteBtn'), volSlider = document.getElementById('volumeSlider'), progBar = document.getElementById('progressBar'), audioBtn = document.getElementById('audioModeBtn'), closeBtn = document.getElementById('closePlayerBtn');
    if (playBtn) playBtn.addEventListener('click', () => { if (!playerReady) return; player.getPlayerState() === 1 ? player.pauseVideo() : player.playVideo(); });
    if (muteBtn) muteBtn.addEventListener('click', () => { if (!playerReady) return; player.isMuted() ? (player.unMute(), muteBtn.innerHTML='<i class="fas fa-volume-up"></i>') : (player.mute(), muteBtn.innerHTML='<i class="fas fa-volume-mute"></i>'); });
    if (volSlider) volSlider.addEventListener('input', e => { if (!playerReady) return; const v = +e.target.value; player.setVolume(v); updateAuditorioVolumePercentage(v); localStorage.setItem('yt_player_volume', v); muteBtn.innerHTML = v===0 ? '<i class="fas fa-volume-mute"></i>' : '<i class="fas fa-volume-up"></i>'; });
    if (progBar) progBar.addEventListener('input', e => { if (!playerReady) return; player.seekTo(+e.target.value, true); });
    document.getElementById('playbackSpeedSelect')?.addEventListener('change', e => {
        if (playerReady && player?.setPlaybackRate) player.setPlaybackRate(Number(e.target.value));
    });
    document.getElementById('videoQualitySelect')?.addEventListener('change', e => {
        if (playerReady && player?.setPlaybackQuality) player.setPlaybackQuality(e.target.value === 'auto' ? 'default' : e.target.value);
    });
    document.getElementById('audioTrackSelect')?.addEventListener('change', e => {
        const api = getAudioApi();
        if (!api?.setAudioTrack) return;
        try { api.setAudioTrack(e.target.value); } catch (error) { console.warn('[Auditório] Não foi possível alterar a faixa:', error); }
    });
    document.getElementById('captionsToggleBtn')?.addEventListener('click', toggleCaptions);
    document.getElementById('captionLanguageSelect')?.addEventListener('change', event => {
        if (!captionsEnabled || !playerReady || !player?.setOption) return;
        try { player.setOption('captions', 'track', { languageCode: event.target.value }); } catch (error) {
            console.warn('[Auditório] Não foi possível alterar o idioma da legenda:', error);
        }
    });
    document.getElementById('fullscreenToggleBtn')?.addEventListener('click', toggleFullscreen);
    if (audioBtn) audioBtn.addEventListener('click', toggleAudioMode);
    if (closeBtn) closeBtn.addEventListener('click', closePlayer);
}
function closePlayer() {
    playbackRequestId++;
    clearTimeout(youtubeStartupTimer);
    window.finishFloatingMedia?.();
    const modal = document.getElementById('playerModal');
    if (modal) {
        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
    }
    const externalFrame = document.getElementById('externalLiveFrame');
    if (externalFrame) externalFrame.src = 'about:blank';
    document.getElementById('externalLiveContainer').hidden = true;
    document.querySelector('.player-wrapper').style.display = '';
    document.querySelector('.custom-player-controls').style.display = '';
    document.getElementById('playerContainer').style.display = 'block';
    if (player) { try { player.stopVideo(); } catch (error) {
        console.warn('[Auditório] Não foi possível encerrar o vídeo anterior:', error);
    } }
    videoPlayerAdapter?.reset();
    document.getElementById('playerContainer').classList.remove('videojs-active');
    const offlineVideo = document.getElementById('offlineVideoPlayer');
    if (offlineVideo) {
        offlineVideo.pause();
        offlineVideo.removeAttribute('src');
        offlineVideo.load();
        offlineVideo.hidden = true;
    }
    const youtubePlayer = document.getElementById('youtubePlayer');
    if (youtubePlayer) youtubePlayer.style.display = '';
    document.querySelector('.player-error')?.remove();
    stopProgressUpdate(); currentVideoId = null; audioMode = false; playerReady = false;
    stopWatchTimer();
    document.getElementById('playerContainer').classList.remove('audio-mode');
    const audioModeButton = document.getElementById('audioModeBtn');
    if (audioModeButton) {
        audioModeButton.classList.remove('audio-active');
        audioModeButton.innerHTML = '<i class="fas fa-headphones"></i>';
    }
}
function getNoDescriptionText() {
    return t('no_description', 'Sem descrição disponível.');
}
function setPlayerDescription(description) {
    const element = document.getElementById('playerDescription');
    if (!element) return;

    const text = typeof description === 'string' && description.trim()
        ? description
        : getNoDescriptionText();
    const fragment = document.createDocumentFragment();
    const urlPattern = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
    let textPosition = 0;

    for (const match of text.matchAll(urlPattern)) {
        let url = match[0];
        let trailingPunctuation = '';
        while (/[.,!?;:]$/.test(url)) {
            trailingPunctuation = url.slice(-1) + trailingPunctuation;
            url = url.slice(0, -1);
        }
        while (
            url.endsWith(')')
            && (url.match(/\)/g) || []).length > (url.match(/\(/g) || []).length
        ) {
            trailingPunctuation = ')' + trailingPunctuation;
            url = url.slice(0, -1);
        }

        fragment.appendChild(document.createTextNode(text.slice(textPosition, match.index)));
        const href = /^www\./i.test(url) ? `https://${url}` : url;
        try {
            const parsedUrl = new URL(href);
            if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
                fragment.appendChild(document.createTextNode(url));
            } else {
                const link = document.createElement('a');
                link.href = parsedUrl.href;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.textContent = url;
                fragment.appendChild(link);
            }
        } catch {
            fragment.appendChild(document.createTextNode(url));
        }
        fragment.appendChild(document.createTextNode(trailingPunctuation));
        textPosition = match.index + match[0].length;
    }

    fragment.appendChild(document.createTextNode(text.slice(textPosition)));
    element.replaceChildren(fragment);
}

async function fetchFullVideoDescription(videoId, requestId, fallbackDescription) {
    if (!videoId) return;
    if (typeof fallbackDescription !== 'string' || !fallbackDescription.trim()) {
        setPlayerDescription(t('loading', 'Carregando...'));
    }

    try {
        let result;
        if (typeof window.universidadeLivreMobile?.getYouTubeDescription === 'function') {
            result = await window.universidadeLivreMobile.getYouTubeDescription({ videoId });
        } else {
            const endpoint = new URL('../api/youtube-description.php', window.location.href);
            endpoint.searchParams.set('id', videoId);
            const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
            const contentType = response.headers.get('content-type') || '';
            if (!contentType.toLowerCase().includes('application/json')) {
                throw new Error(`O serviço de descrição retornou ${contentType || 'uma resposta sem tipo definido'} em vez de JSON.`);
            }
            result = await response.json();
            if (!response.ok) {
                throw new Error(result.error || `HTTP ${response.status}`);
            }
        }
        if (requestId !== playbackRequestId) return;
        if (result.videoId !== videoId || typeof result.description !== 'string') {
            throw new Error('A resposta do serviço de descrição não é válida.');
        }
        if (result.description.trim()) setPlayerDescription(result.description);
        else if (!fallbackDescription?.trim()) setPlayerDescription(getNoDescriptionText());
    } catch (error) {
        if (requestId === playbackRequestId) {
            console.error('[YouTube] Não foi possível carregar a descrição completa:', error);
            if (!fallbackDescription?.trim()) setPlayerDescription(getNoDescriptionText());
        }
    }
}

function playExternalLiveItem(item) {
    playbackRequestId++;
    clearTimeout(youtubeStartupTimer);
    const modal = document.getElementById('playerModal');
    const frame = document.getElementById('externalLiveFrame');
    const externalContainer = document.getElementById('externalLiveContainer');
    if (!modal || !frame || !externalContainer) return;

    const title = item.titleKey ? t(item.titleKey, item.title) : item.title;
    const description = t(item.descriptionKey, item.description || '');
    window.beginFloatingMedia?.();
    window.UniversidadeLivreAnalytics?.media('auditorio', item.videoId, title);
    if (player) { try { player.stopVideo(); } catch (error) {
        console.warn('[Auditório] Não foi possível encerrar o vídeo anterior:', error);
    } }
    const offlineVideo = document.getElementById('offlineVideoPlayer');
    if (offlineVideo) {
        offlineVideo.pause();
        offlineVideo.removeAttribute('src');
        offlineVideo.load();
        offlineVideo.hidden = true;
    }
    const offlineButton = document.getElementById('offlineMediaBtn');
    if (offlineButton) offlineButton.hidden = true;
    const offlineDeleteButton = document.getElementById('offlineMediaDeleteBtn');
    if (offlineDeleteButton) offlineDeleteButton.hidden = true;
    stopProgressUpdate();
    stopWatchTimer();
    playerReady = false;
    currentVideoId = null;

    document.getElementById('playerTitle').textContent = title;
    setPlayerDescription(description);
    document.querySelector('.player-wrapper').style.display = 'none';
    document.querySelector('.custom-player-controls').style.display = 'none';
    document.getElementById('playerContainer').classList.remove('audio-mode');
    externalContainer.hidden = false;
    frame.title = title;
    frame.src = item.url;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
}
function playVideo(videoId, title, description, sourceUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId || '')}`, fetchYouTubeDescription = false) {
    const requestId = ++playbackRequestId;
    const shouldFetchYouTubeDescription = fetchYouTubeDescription
        || typeof window.universidadeLivreMobile?.getYouTubeDescription === 'function';
    const loadFullDescription = () => {
        if (shouldFetchYouTubeDescription) {
            fetchFullVideoDescription(videoId, requestId, description);
        }
    };
    try {
        player?.pauseVideo();
    } catch (error) {
        console.warn('[Auditório] Não foi possível pausar o vídeo anterior:', error);
    }
    const currentOfflineVideo = document.getElementById('offlineVideoPlayer');
    if (currentOfflineVideo) {
        currentOfflineVideo.pause();
        window.UniversidadeLivreOfflineMedia?.clearOfflineSubtitleTracks(currentOfflineVideo);
    }
    const externalFrame = document.getElementById('externalLiveFrame');
    if (externalFrame) externalFrame.src = 'about:blank';
    document.getElementById('externalLiveContainer').hidden = true;
    const button = document.getElementById('offlineMediaBtn');
    const deleteButton = document.getElementById('offlineMediaDeleteBtn');
    const offlineMedia = window.UniversidadeLivreOfflineMedia;
    if (button && offlineMedia) {
        offlineMedia.bindButton(button, sourceUrl, title, offlineUrl => {
            if (!offlineUrl || requestId !== playbackRequestId) return;
            const offlineRequestId = ++playbackRequestId;
            if (shouldFetchYouTubeDescription) {
                fetchFullVideoDescription(videoId, offlineRequestId, description);
            }
            playOfflineVideo(videoId, title, description, offlineUrl, sourceUrl, offlineRequestId);
        }, 'auditorio');
    }
    if (deleteButton && offlineMedia) {
        offlineMedia.bindDeleteButton(deleteButton, sourceUrl, title, () => {
            const offlineVideo = document.getElementById('offlineVideoPlayer');
            if (currentVideoId === videoId && offlineVideo && !offlineVideo.hidden) {
                playVideoOnline(videoId, title, description, sourceUrl);
            }
        }, 'auditorio');
    }

    const playOnline = () => {
        if (requestId !== playbackRequestId) return;
        playVideoOnline(videoId, title, description, sourceUrl);
        loadFullDescription();
    };

    if (offlineMedia?.isSupported(sourceUrl)) {
        offlineMedia.resolve(sourceUrl, 'auditorio').then(offlineUrl => {
            if (requestId !== playbackRequestId) return;
            if (offlineUrl) {
                playOfflineVideo(videoId, title, description, offlineUrl, sourceUrl, requestId);
                loadFullDescription();
                return;
            }
            playOnline();
        }).catch(error => {
            console.error('[Offline] Não foi possível resolver a mídia do auditório:', error);
            playOnline();
        });
    } else {
        playOnline();
    }
}

function playOfflineVideo(videoId, title, description, offlineUrl, sourceUrl, requestId) {
    const modal = document.getElementById('playerModal');
    const video = document.getElementById('offlineVideoPlayer');
    if (!modal || !video) return;
    clearTimeout(youtubeStartupTimer);
    if (player) { try { player.stopVideo(); } catch (error) {
        console.warn('[Auditório] Não foi possível encerrar o player online:', error);
    } }
    stopProgressUpdate();
    stopWatchTimer();
    playerReady = false;
    currentVideoId = videoId;
    window.beginFloatingMedia?.();
    window.UniversidadeLivreAnalytics?.media('auditorio', videoId, title);
    document.getElementById('playerTitle').textContent = title;
    setPlayerDescription(description);
    document.getElementById('playerContainer').style.display = 'block';
    document.getElementById('playerContainer').classList.add('videojs-active');
    const externalFrame = document.getElementById('externalLiveFrame');
    if (externalFrame) externalFrame.src = 'about:blank';
    document.querySelector('.player-wrapper').style.display = '';
    document.querySelector('.custom-player-controls').style.display = 'none';
    document.getElementById('playerContainer').classList.remove('audio-mode');
    document.getElementById('externalLiveContainer').hidden = true;
    const youtubePlayer = document.getElementById('youtubePlayer');
    if (youtubePlayer) youtubePlayer.style.display = 'none';
    videoPlayerAdapter.reset();
    videoPlayerAdapter.src(offlineUrl);
    video.hidden = false;
    const captionSelect = document.getElementById('captionLanguageSelect');
    const captionLanguage = ['pt', 'en', 'es'].includes(captionSelect?.value)
        ? captionSelect.value
        : currentLang?.startsWith('en') ? 'en' : currentLang?.startsWith('es') ? 'es' : 'pt';
    const offlineMedia = window.UniversidadeLivreOfflineMedia;
    offlineMedia?.clearOfflineSubtitleTracks(video);
    offlineMedia?.attachOfflineSubtitleTrack(
        video,
        sourceUrl,
        captionLanguage,
        { type: 'auditorio' },
        () => requestId === playbackRequestId && !video.hidden
    ).catch(error => console.error('[Offline] Não foi possível carregar a legenda do Auditório:', error));
    const savedTime = loadVideoProgress(videoId);
    video.onloadedmetadata = () => {
        if (savedTime > 0) video.currentTime = savedTime;
    };
    video.onerror = () => {
        if (requestId !== playbackRequestId) return;
        console.error('[Offline] O arquivo baixado não pôde ser reproduzido; tentando reprodução online.');
        playVideoOnline(videoId, title, description, sourceUrl);
    };
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    video.play().catch(error => {
        console.warn('[Offline] A reprodução automática foi bloqueada:', error);
    });
    startWatchTimer();
    video.ontimeupdate = () => {
        if (!currentVideoId) return;
        videoProgress[currentVideoId] = video.currentTime;
        localStorage.setItem('yt_video_progress', JSON.stringify(videoProgress));
    };
    video.onended = () => {
        window.finishFloatingMedia?.();
        reportVideoFeedback(t('auditorio_title', 'Auditório'), title, videoId);
    };
}

function playVideoOnline(videoId, title, description, sourceUrl) {
    const offlineVideo = document.getElementById('offlineVideoPlayer');
    if (offlineVideo) {
        offlineVideo.pause();
        offlineVideo.onerror = null;
        offlineVideo.removeAttribute('src');
        offlineVideo.load();
        offlineVideo.hidden = true;
    }
    const youtubePlayer = document.getElementById('youtubePlayer');
    if (youtubePlayer) youtubePlayer.style.display = '';
    const externalFrame = document.getElementById('externalLiveFrame');
    if (externalFrame) externalFrame.src = 'about:blank';
    document.getElementById('externalLiveContainer').hidden = true;
    document.querySelector('.player-wrapper').style.display = '';
    document.querySelector('.custom-player-controls').style.display = '';
    window.beginFloatingMedia?.();
    window.UniversidadeLivreAnalytics?.media('auditorio', videoId, title);
    document.getElementById('playerTitle').textContent = title;
    setPlayerDescription(description);
    const modal = document.getElementById('playerModal');
    if (modal) {
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
    }
    const container = document.getElementById('playerContainer');
    container.style.display = 'block';
    container.classList.add('videojs-active');
    container.classList.toggle('audio-mode', audioMode);
    document.getElementById('audioModeBtn')?.classList.toggle('audio-active', audioMode);
    currentVideoId = videoId;
    document.querySelector('.fallback-message')?.remove();
    document.querySelector('.player-error')?.remove();
    document.getElementById('playPauseBtn').style.display = 'flex';
    document.querySelector('.progress-container').style.display = 'flex';
    document.querySelector('.volume-control').style.display = 'flex';
    const start = loadVideoProgress(videoId);
    if (!createPlayer(videoId, start, sourceUrl)) {
        showPlayerError(t('player_error_generic', 'Erro no player.'));
    }
}

// ========== RENDERIZAÇÃO ==========
function getSubjectIcon(s){
    const i={'tecnologia':'fa-microchip','ciencia':'fa-flask','matematica':'fa-calculator','historia':'fa-landmark','literatura':'fa-book','filosofia':'fa-brain','psicologia':'fa-face-smile','economia':'fa-chart-line','politica':'fa-landmark','saude':'fa-heart-pulse','educacao':'fa-graduation-cap','arte':'fa-palette','esportes':'fa-futbol','negocios':'fa-briefcase','viagem':'fa-plane','religiao':'fa-church','autoajuda':'fa-person-walking','culinaria':'fa-utensils','shorts':'fa-film','tv_radio':'fa-tower-broadcast','outros':'fa-tag'};
    return i[s]||'fa-tag';
}
function formatDuration(sec) {
    if (!sec) return '';
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h > 0) {
        return t('duration_format', '{{hours}}h {{minutes}}min')
            .replace('{{hours}}', h)
            .replace('{{minutes}}', m);
    }
    return `${m} ${t('minutes_abbr', 'min')}`;
}
function createVideoCardHTML(v) {
    let badge = '';
    if (v.isLive) badge = `<span class="video-badge live"><i class="fas fa-live"></i> ${t('badge_live', 'AO VIVO')}</span>`;
    else if (v.type === 'podcast') badge = `<span class="video-badge podcast"><i class="fas fa-podcast"></i> ${t('badge_podcast', 'PODCAST')}</span>`;
    else if (v.type === 'shorts') badge = `<span class="video-badge shorts"><i class="fas fa-film"></i> ${t('badge_shorts', 'SHORTS')}</span>`;
    if (v.isPlaylist) {
        badge += ` <span class="video-badge playlist" style="background: #6C8CFF; color: white;"><i class="fas fa-list"></i> ${t('badge_playlist', 'PLAYLIST')}</span>`;
    }

    const subjectName = getSubjectName(v.subject);
    const subjectIcon = getSubjectIcon(v.subject);
    const categoryBadge = `<span class="category-badge"><i class="fas ${subjectIcon}"></i> ${subjectName}</span>`;
    const language = normalizeLanguageCode(v.language);
    const languageBadge = language
        ? `<span class="language-badge"><i class="fas fa-language"></i> ${getLanguageName(language)}</span>`
        : '';
    const title = v.titleKey ? t(v.titleKey, v.title) : v.title;
    const description = v.descriptionKey
        ? t(v.descriptionKey, v.description || (v.title === 'TV' ? 'Watch live television channels.' : 'Listen to live radio stations.'))
        : v.description;
    const descriptionText = description || getNoDescriptionText();
    const descriptionCharacters = Array.from(descriptionText);
    const visibleDescription = v.descriptionMaxLength && descriptionCharacters.length > v.descriptionMaxLength
        ? `${descriptionCharacters.slice(0, v.descriptionMaxLength - 1).join('').trimEnd()}…`
        : descriptionText;
    const visibleLanguageBadge = v.showLanguageBadge === false ? '' : languageBadge;
    const offlineDownloadedBadge = !v.isExternal && !v.isExternalLink && !v.isPlaylist
        ? `<span class="offline-download-badge" hidden><i class="fas fa-circle-check" aria-hidden="true"></i> ${t('auditorio_offline_downloaded', 'Baixado · toque para continuar')}</span>`
        : '';
    const cardDescription = v.isExternalLink
        ? `<div class="video-description video-description-full">${escapeHtml(visibleDescription)}</div>`
        : !v.isExternal && !v.isPlaylist && typeof description === 'string' && description.trim()
            ? `<div class="video-description">${escapeHtml(visibleDescription)}</div>`
            : '';

    const cardStart = v.isExternalLink
        ? `<a class="video-card external-site-card" href="${escapeHtml(v.url)}" target="_blank" rel="noopener noreferrer">`
        : v.isExternal
        ? `<a class="video-card external-live-card" href="${v.url}" data-live-item="${escapeHtml(v.videoId)}" aria-haspopup="dialog" aria-controls="playerModal">`
        : `<div class="video-card" data-type="${v.type}" data-video-id="${v.videoId}" data-title="${escapeHtml(v.title)}" data-description="${escapeHtml(v.description)}" data-description-is-complete="${v.descriptionIsComplete === true ? 'true' : 'false'}" data-thumbnail="${escapeHtml(v.thumbnail)}" data-channel="${escapeHtml(v.channelTitle||'')}" data-is-playlist="${v.isPlaylist ? 'true' : 'false'}" data-url="${escapeHtml(v.url)}">`;
    const thumbnail = v.isExternal
        ? `<div class="video-thumb external-live-thumb"><i class="fas ${v.iconClass}" aria-hidden="true"></i>${badge}</div>`
        : `<div class="video-thumb"><img src="${v.thumbnail}" alt="${escapeHtml(v.title)}" loading="lazy" onerror="this.src='https://img.youtube.com/vi/${v.videoId}/hqdefault.jpg';">${badge}</div>`;
    return `${cardStart}
        ${thumbnail}
        <div class="video-info">
            <div class="video-title">${escapeHtml(title)}</div>
            ${cardDescription}
            <div class="video-meta">
                ${offlineDownloadedBadge}
                ${visibleLanguageBadge}
                ${v.duration ? `<span class="duration-badge"><i class="fas fa-clock"></i> ${formatDuration(v.duration)}</span>` : ''}
                ${categoryBadge}
            </div>
        </div>
    ${v.isExternal ? '</a>' : '</div>'}`;
}

function refreshOfflineCardStatuses(container) {
    const api = window.universidadeLivreDesktop || window.universidadeLivreMobile;
    if (!api?.getStageDownloadStatus || !container) return;

    const cards = [...container.querySelectorAll('.video-card[data-url]')]
        .filter(card => card.dataset.isPlaylist !== 'true');
    if (!cards.length) return;

    const requestId = ++offlineCardStatusRequestId;
    const language = currentLang.startsWith('en') ? 'en' : currentLang.startsWith('es') ? 'es' : 'pt';
    api.getStageDownloadStatus({
        language,
        videos: cards.map(card => ({
            title: card.dataset.title,
            url: card.dataset.url,
            location: { type: 'auditorio' }
        }))
    }).then(status => {
        if (requestId !== offlineCardStatusRequestId) return;
        const downloadedIndexes = new Set(status.downloadedIndexes || []);
        cards.forEach((card, index) => {
            const downloaded = downloadedIndexes.has(index);
            const badge = card.querySelector('.offline-download-badge');
            if (!badge) return;
            badge.hidden = !downloaded;
            card.dataset.offlineDownloaded = downloaded ? 'true' : 'false';
        });
    }).catch(error => {
        console.error('[Offline] Não foi possível verificar as aulas baixadas do Auditório:', error);
    });
}

function bindVideoCardClicks(cards) {
    cards.forEach(card => {
        if (card.classList.contains('external-site-card')) {
            card.addEventListener('click', event => {
                const desktopApp = window.universidadeLivreDesktop;
                if (typeof desktopApp?.openExternalUrl === 'function') {
                    event.preventDefault();
                    desktopApp.openExternalUrl(card.href).catch(error => {
                        console.error('[Auditório] Não foi possível abrir o link externo:', error);
                    });
                    return;
                }

                const popup = window.open(card.href, 'driveFromHomeWindow', 'popup=yes,width=1280,height=800,resizable=yes,scrollbars=yes');
                if (popup) {
                    event.preventDefault();
                    popup.opener = null;
                }
            });
            return;
        }
        if (card.classList.contains('external-live-card')) {
            card.addEventListener('click', event => {
                event.preventDefault();
                const liveItem = tvRadioLiveItems.find(item => item.videoId === card.dataset.liveItem);
                if (liveItem) playExternalLiveItem(liveItem);
            });
            return;
        }
        card.addEventListener('click', () => {
            const isPlaylist = card.dataset.isPlaylist === 'true';
            if (isPlaylist) {
                const url = card.dataset.url;
                if (url) window.open(url, '_blank');
            } else {
                playVideo(
                    card.dataset.videoId,
                    card.dataset.title,
                    card.dataset.description,
                    card.dataset.url,
                    card.dataset.descriptionIsComplete !== 'true'
                );
            }
        });
    });
}

function renderUnifiedGrid(items) {
    const container = document.getElementById('videosContainer');
    if (!container) return;
    if (!items.length) { container.innerHTML = `<div class="empty-state"><i class="fas fa-film"></i><p>${t('no_videos', 'Nenhum item encontrado.')}</p></div>`; return; }
    const subjects = [...new Set(items.map(i => i.subject))].sort((a,b) => a==='outros'?1:b==='outros'?-1:a.localeCompare(b));
    const itemsBySubject = subjects.map(subject => items.filter(item => item.subject === subject));
    let html = '';
    for (const [index, subject] of subjects.entries()) {
        const subjectItems = itemsBySubject[index];
        html += `<div class="category-block"><div class="category-header"><div class="category-title"><i class="fas ${getSubjectIcon(subject)}"></i> ${getSubjectName(subject)}</div><div class="category-count">${subjectItems.length} ${t('items', 'itens')}</div></div><div class="category-grid unified-grid" data-category-index="${index}"></div><button class="load-more-videos" type="button" data-category-index="${index}"><i class="fas fa-chevron-down" aria-hidden="true"></i><span>${t('load_more', 'Ver mais')}</span></button></div>`;
    }
    container.innerHTML = html;
    container.querySelectorAll('.category-grid').forEach(grid => {
        const categoryIndex = Number(grid.dataset.categoryIndex);
        const categoryItems = itemsBySubject[categoryIndex];
        const columnCount = Math.max(1, getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length);
        const pageSize = columnCount * 3;
        const visibleItems = categoryItems.slice(0, pageSize);
        grid.innerHTML = visibleItems.map(createVideoCardHTML).join('');
        bindVideoCardClicks(grid.querySelectorAll('.video-card'));

        const button = grid.parentElement.querySelector('.load-more-videos');
        if (categoryItems.length <= pageSize) {
            button.remove();
        } else {
            button.dataset.visibleCount = String(visibleItems.length);
            button.dataset.pageSize = String(pageSize);
        }
    });
    container.querySelectorAll('.load-more-videos').forEach(button => {
        button.addEventListener('click', () => {
            const categoryIndex = Number(button.dataset.categoryIndex);
            const grid = container.querySelector(`.category-grid[data-category-index="${categoryIndex}"]`);
            const categoryItems = itemsBySubject[categoryIndex];
            if (!grid || !categoryItems) return;

            const pageSize = Number(button.dataset.pageSize);
            const start = Number(button.dataset.visibleCount);
            const nextItems = categoryItems.slice(start, start + pageSize);
            const previousCount = grid.children.length;
            grid.insertAdjacentHTML('beforeend', nextItems.map(createVideoCardHTML).join(''));
            bindVideoCardClicks(Array.from(grid.children).slice(previousCount));
            refreshOfflineCardStatuses(container);

            const visibleCount = start + nextItems.length;
            button.dataset.visibleCount = String(visibleCount);
            if (visibleCount >= categoryItems.length) button.remove();
        });
    });
    refreshOfflineCardStatuses(container);
}
async function handleSearch() {
    const term = document.getElementById('searchInput')?.value.trim().toLowerCase() || '';
    currentSearchTerm = term;
    await refreshAllItems(term);
}
function updateAllContent() {
    const subjectsWithPrimaryLanguage = new Set(allItems.filter(matchesPrimaryContentLanguage).map(item => item.subject));
    let filtered = allItems.filter(item => {
        if (currentSearchTerm && !item.title.toLowerCase().includes(currentSearchTerm) && !(item.description||'').toLowerCase().includes(currentSearchTerm)) return false;
        if (currentTypeFilter !== 'all' && item.type !== currentTypeFilter) return false;
        if (!matchesSelectedContentLanguage(item)) return false;
        if (currentLanguageFilter !== 'all' && !subjectsWithPrimaryLanguage.has(item.subject)) return false;
        if (currentSubjectFilter !== 'all' && item.subject !== currentSubjectFilter) return false;
        return true;
    });
    const languageOrder = getSelectedContentLanguages();
    if (languageOrder.length) {
        const getLanguagePriority = item => {
            const index = languageOrder.indexOf(normalizeLanguageCode(item.language));
            return index === -1 ? languageOrder.length : index;
        };
        filtered.sort((first, second) => getLanguagePriority(first) - getLanguagePriority(second));
    }
    console.log(`[Filtro] Tipo: ${currentTypeFilter}, Itens filtrados: ${filtered.length} de ${allItems.length}`);
    renderUnifiedGrid(filtered);
    applyTranslationsToUI();
}
function buildTypeChips() {
    const c = document.getElementById('typeChips'); if (!c) return;
    const types = [
        {value:'all',label:t('all', 'Todos'),icon:'fa-globe'},
        {value:'video',label:t('type_video', 'Vídeos'),icon:'fa-play-circle'},
        {value:'podcast',label:t('type_podcast', 'Podcasts'),icon:'fa-podcast'},
        {value:'live',label:t('type_live', 'Lives'),icon:'fa-live'},
        {value:'shorts',label:t('type_shorts', 'Shorts'),icon:'fa-film'}
    ];
    c.innerHTML = types.map(type => `<button class="type-tab ${currentTypeFilter===type.value?'active':''}" type="button" role="tab" aria-selected="${currentTypeFilter===type.value}" data-type="${type.value}"><i class="fas ${type.icon}"></i> ${type.label}</button>`).join('');
    c.querySelectorAll('.type-tab').forEach(ch => ch.addEventListener('click', async () => {
        currentTypeFilter = ch.dataset.type;
        buildTypeChips();
        await refreshAllItems(currentSearchTerm);
        // Reaplicar traduções para garantir
        applyTranslationsToUI();
    }));
}
function buildLanguageChips(items = allItems) {
    const langs = [...new Set(items.map(i => normalizeLanguageCode(i.language)).filter(l => l))];
    const c = document.getElementById('languageChips'); if (!c) return;
    const options = [{ value: 'all', label: t('all', 'Todos') }, ...langs.map(language => ({ value: language, label: getLanguageName(language) }))];
    c.innerHTML = options.map(option => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`).join('');
    if (options.some(option => option.value === currentLanguageFilter)) c.value = currentLanguageFilter;
    else {
        currentLanguageFilter = 'all';
        c.value = 'all';
    }
    c.onchange = () => {
        currentLanguageFilter = c.value;
        buildSubjectFilter();
        updateAllContent();
        applyTranslationsToUI();
    };
    buildSubjectFilter();
}
function getSelectedContentLanguages() {
    if (currentLanguageFilter === 'all') return [];
    return currentLanguageFilter === 'en' ? ['en', 'es'] : [currentLanguageFilter];
}
function matchesSelectedContentLanguage(item) {
    const languages = getSelectedContentLanguages();
    return !languages.length || languages.includes(normalizeLanguageCode(item.language));
}
function matchesPrimaryContentLanguage(item) {
    return currentLanguageFilter === 'all' || normalizeLanguageCode(item.language) === currentLanguageFilter;
}
function buildSubjectFilter() {
    const select = document.getElementById('subjectFilter');
    if (!select) return;

    const subjects = [...new Set(allItems.filter(matchesPrimaryContentLanguage).map(item => item.subject))]
        .sort((first, second) => first === 'outros' ? 1 : second === 'outros' ? -1 : getSubjectName(first).localeCompare(getSubjectName(second), currentLang));
    if (currentSubjectFilter !== 'all' && !subjects.includes(currentSubjectFilter)) currentSubjectFilter = 'all';

    const options = [
        { value: 'all', label: t('auditorio_all_subjects', 'Todos os assuntos') },
        ...subjects.map(subject => ({ value: subject, label: getSubjectName(subject) }))
    ];
    select.innerHTML = options.map(option => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`).join('');
    select.value = currentSubjectFilter;
    select.onchange = () => {
        currentSubjectFilter = select.value;
        updateAllContent();
    };
}
function setupAuditorioFilterMenu() {
    const wrapper = document.getElementById('auditorioFilterDropdown');
    const toggle = document.getElementById('auditorioFilterToggle');
    const menu = document.getElementById('auditorioFilterMenu');
    const closeButton = document.getElementById('closeAuditorioFilterMenu');
    const clearButton = document.getElementById('clearAuditorioFilters');
    if (!wrapper || !toggle || !menu) return;

    const setOpen = open => {
        menu.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.addEventListener('click', () => setOpen(menu.hidden));
    closeButton?.addEventListener('click', () => {
        setOpen(false);
        toggle.focus();
    });
    clearButton?.addEventListener('click', () => {
        currentLanguageFilter = 'all';
        currentSubjectFilter = 'all';
        buildLanguageChips(allItems);
        updateAllContent();
    });
    document.addEventListener('click', event => {
        if (!wrapper.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !menu.hidden) {
            setOpen(false);
            toggle.focus();
        }
    });
}
function playRandomItem() {
    if (!allItems.length) return;
    const item = allItems[Math.floor(Math.random()*allItems.length)];
    if (item.isPlaylist) {
        if (item.url) window.open(item.url, '_blank');
    } else {
        playVideo(item.videoId, item.title, item.description, item.url, item.descriptionIsComplete !== true);
    }
}
function showLoading() { document.getElementById('videosContainer').innerHTML = `<div class="loading-skeleton"><div class="spinner"></div><p>${t('loading', 'Carregando...')}</p></div>`; }
function hideLoading() {}

// ========== CARREGAR FILTRO DE CANAIS ==========
async function loadChannelFilters() {
    try {
        const response = await fetch('canais.json');
        if (!response.ok) {
            console.warn('[Auditório] canais.json não encontrado, usando fallback vazio.');
            channelFilters = { video: [], podcast: [], live: [], shorts: [] };
            return;
        }
        const data = await response.json();
        if (data.video) channelFilters.video = data.video;
        if (data.podcast) channelFilters.podcast = data.podcast;
        if (data.live) channelFilters.live = data.live;
        if (data.shorts) channelFilters.shorts = data.shorts;
    } catch (e) {
        console.warn('[Auditório] Erro ao carregar canais.json:', e);
        channelFilters = { video: [], podcast: [], live: [], shorts: [] };
    }
}

// ========== INICIALIZAÇÃO ==========
document.addEventListener('DOMContentLoaded', async () => {
    const refreshYouTubeApiContent = () => {
        cache.clear();
        apiQuotaExceeded = false;
        refreshAllItems(currentSearchTerm);
    };
    window.addEventListener('youtubeApiKeyChanged', refreshYouTubeApiContent);
    window.addEventListener('storage', event => {
        if (event.key === YOUTUBE_API_KEY_STORAGE_KEY || event.key === `${YOUTUBE_API_KEY_STORAGE_KEY}_enabled`) refreshYouTubeApiContent();
    });

    loadWatchTime();
    console.log('[Auditório] Horas assistidas carregadas:', totalWatchTime);

    const savedLang = localStorage.getItem('selectedLanguage') || (navigator.language?.startsWith('pt') ? 'pt-br' : navigator.language?.startsWith('es') ? 'es' : 'en');
    currentLang = savedLang;
    await loadTranslations(currentLang);
    await loadFrancDetector();
    applyTranslationsToUI();
    updateAuditorioLanguageSelector(currentLang);
    
    const langPtBtn = document.getElementById('langPtBtn'), langEnBtn = document.getElementById('langEnBtn');
    const langEsBtn = document.getElementById('langEsBtn');
    if (langPtBtn) langPtBtn.addEventListener('click', async () => {
        await loadTranslations('pt-br');
        currentLang = 'pt-br';
        localStorage.setItem('selectedLanguage', 'pt-br');
        applyTranslationsToUI();
        updateAuditorioLanguageSelector('pt-br');
        await refreshAllItems(currentSearchTerm);
        // Reforça a tradução dos filtros
        buildTypeChips();
        buildLanguageChips(allItems);
        window.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang: 'pt-br' } }));
    });
    if (langEnBtn) langEnBtn.addEventListener('click', async () => {
        await loadTranslations('en');
        currentLang = 'en';
        localStorage.setItem('selectedLanguage', 'en');
        applyTranslationsToUI();
        updateAuditorioLanguageSelector('en');
        await refreshAllItems(currentSearchTerm);
        // Reforça a tradução dos filtros
        buildTypeChips();
        buildLanguageChips(allItems);
        window.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang: 'en' } }));
    });
    if (langEsBtn) langEsBtn.addEventListener('click', async () => {
        await loadTranslations('es');
        currentLang = 'es';
        localStorage.setItem('selectedLanguage', 'es');
        applyTranslationsToUI();
        updateAuditorioLanguageSelector('es');
        await refreshAllItems(currentSearchTerm);
        buildTypeChips();
        buildLanguageChips(allItems);
        window.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang: 'es' } }));
    });
    updateAuditorioLanguageSelector(currentLang);
    
    try {
        const videoElement = document.getElementById('offlineVideoPlayer');
        videoPlayerAdapter = await window.UniversidadeLivreCourseVideoPlayer.create(videoElement);
        player = window.UniversidadeLivreCourseVideoPlayer.createLegacyAdapter(videoPlayerAdapter);
        videoPlayerAdapter.on('loadedmetadata', onPlayerReady);
        player.addEventListener('onStateChange', onPlayerStateChange);
        videoPlayerAdapter.on('timeupdate', () => {
            if (!currentVideoId) return;
            videoProgress[currentVideoId] = videoPlayerAdapter.currentTime() || 0;
            localStorage.setItem('yt_video_progress', JSON.stringify(videoProgress));
        });
        videoPlayerAdapter.on('ended', () => window.finishFloatingMedia?.());
    } catch (error) {
        console.error('[Auditório] Não foi possível iniciar o player dos cursos:', error);
        showPlayerError(t('player_error_generic', 'Erro no player.'));
    }
    await loadChannelFilters();
    setupPlayerControls();
    setupAuditorioFilterMenu();
    document.getElementById('searchInput').addEventListener('input', handleSearch);
    document.getElementById('randomVideoBtn').addEventListener('click', playRandomItem);
    const requestedType = new URLSearchParams(window.location.search).get('tipo');
    if (['all', 'video', 'podcast', 'live', 'shorts'].includes(requestedType)) {
        currentTypeFilter = requestedType;
    }
    await refreshAllItems('');
    buildTypeChips();
    buildLanguageChips(allItems);
    updateAllContent();
    window.__applicationReady = true;
    window.dispatchEvent(new Event('applicationReady'));
});

// ========== REAGIR A MUDANÇAS DE IDIOMA ==========
window.addEventListener('languageChanged', async function(e) {
    const lang = e.detail.lang || 'pt-br';
    if (lang !== currentLang) {
        currentLang = lang;
        await loadTranslations(lang);
        applyTranslationsToUI();
        updateAuditorioLanguageSelector(lang);
        // Reforça a reconstrução dos filtros
        buildTypeChips();
        buildLanguageChips(allItems);
        updateAllContent();
        // Atualiza o botão de perfil se necessário
        if (typeof window.updateProfileButton === 'function') {
            window.updateProfileButton();
        }
        // Atualiza o botão "Notas"
        const notasLink = document.querySelector('a[href="../notas/notas.html"]');
        if (notasLink) {
            const span = notasLink.querySelector('span');
            if (span) span.innerText = t('notas_heading', 'Notas');
        }
    }
});
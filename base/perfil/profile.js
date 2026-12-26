// perfil/profile.js – Versão 31.0 – COMPLETO E OTIMIZADO
// =========================================================
// CORREÇÃO: Não sobrescreve window.t (usa i18n central)
// CORREÇÃO: Verificações de nulidade em TODOS os elementos DOM
// CORREÇÃO: Detecta o caminho dos avatares em páginas raiz e internas
// CORREÇÃO: Validação robusta de estrutura de dados na importação
// CORREÇÃO: Integração total com i18n central (usa window.t)
// CORREÇÃO: Logs detalhados para depuração
// CORREÇÃO: Suporte a todos os cursos
// CORREÇÃO: Fallback para estruturas antigas de arquivos
// CORREÇÃO: Tratamento de exceções individuais
// CORREÇÃO: Sincronização com módulo de Onboarding
// CORREÇÃO: Exportação criptografada com checksum
// CORREÇÃO: Importação com verificação de integridade
// CORREÇÃO: Fechamento do modal com clique no overlay e tecla ESC
// CORREÇÃO: Scroll do modal funcionando (overflow-y: auto no body)

(function() {
    'use strict';

    console.log('[Profile] Inicializando módulo v31.0...');

    // ========== CONSTANTES ==========
    const PROFILE_LOGO_URL = new URL(
        '../logo-da-universidade-livre.png',
        document.currentScript?.src || document.baseURI
    ).href;
    const PROFILE_COVER_BASE_URL = new URL(
        'img/capa/',
        document.currentScript?.src || document.baseURI
    ).href;
    const PROFILE_GAME_ASSETS_URL = new URL(
        '../../comunidade/jogo/',
        document.currentScript?.src || document.baseURI
    ).href;
    const PROFILE_COVERS = [
        { file: 'capa-campo-aberto.webp', labelKey: 'profile_cover_field' },
        { file: 'capa-trator-por-do-sol.webp', labelKey: 'profile_cover_tractor_sunset' },
        { file: 'capa-trilha-bosque.webp', labelKey: 'profile_cover_forest_trail' },
        { file: 'capa-floresta-neblina.webp', labelKey: 'profile_cover_forest_mist' },
        { file: 'capa-lago-azul.webp', labelKey: 'profile_cover_blue_lake' },
        { file: 'capa-montanhas-nevadas.webp', labelKey: 'profile_cover_snowy_mountains' },
        { file: 'capa-paisagem-natural.webp', labelKey: 'profile_cover_open_landscape' },
        { file: 'capa-moinhos-de-vento.webp', labelKey: 'profile_cover_wind_turbines' },
        { file: 'capa-trem-na-serra.webp', labelKey: 'profile_cover_mountain_train' },
        { file: 'capa-montanhas-do-himalaia.webp', labelKey: 'profile_cover_himalayan_mountains' },
        { file: 'capa-picos-da-serra.webp', labelKey: 'profile_cover_mountain_peaks' },
        { file: 'capa-floresta-verde.webp', labelKey: 'profile_cover_green_forest' },
        { file: 'capa-campo-de-trigo.webp', labelKey: 'profile_cover_wheat_field' },
        { file: 'capa-lago-banff.webp', labelKey: 'profile_cover_banff_lake' },
        { file: 'capa-trilhos-na-floresta.webp', labelKey: 'profile_cover_forest_railway' },
        { file: 'capa-monte-machhapuchhre.webp', labelKey: 'profile_cover_machhapuchhre' },
        { file: 'capa-floresta-iluminada.webp', labelKey: 'profile_cover_sunlit_forest' },
        { file: 'capa-rio-entre-montanhas.webp', labelKey: 'profile_cover_mountain_river' },
        { file: 'capa-colinas-verdes.webp', labelKey: 'profile_cover_green_hills' },
        { file: 'capa-arvore-solitaria.webp', labelKey: 'profile_cover_lone_tree' },
        { file: 'capa-lago-da-montanha.webp', labelKey: 'profile_cover_mountain_lake' },
        { file: 'capa-campo-agricola.webp', labelKey: 'profile_cover_farmland' },
        { file: 'capa-lago-alpino.webp', labelKey: 'profile_cover_alpine_lake' },
        { file: 'capa-ponte-na-neblina.webp', labelKey: 'profile_cover_foggy_bridge' },
        { file: 'capa-casa-a-beira-dagua.webp', labelKey: 'profile_cover_lakeside_house' },
        { file: 'capa-colinas-douradas.webp', labelKey: 'profile_cover_golden_hills' },
        { file: 'capa-cachorros.webp', labelKey: 'profile_cover_dogs' },
        { file: 'capa-lago-turquesa.webp', labelKey: 'profile_cover_turquoise_lake' },
        { file: 'capa-montanhas-verdes.webp', labelKey: 'profile_cover_green_mountains' },
        { file: 'capa-cachoeira.webp', labelKey: 'profile_cover_waterfall' },
        { file: 'capa-montanha-ao-amanhecer.webp', labelKey: 'profile_cover_mountain_dawn' },
        { file: 'capa-vale-das-montanhas.webp', labelKey: 'profile_cover_mountain_valley' },
        { file: 'capa-praia-dos-penhascos.jpg', labelKey: 'profile_cover_rocky_beach' },
        { file: 'capa-costa-azul.jpg', labelKey: 'profile_cover_blue_coast' },
        { file: 'capa-amanhecer-na-costa.jpg', labelKey: 'profile_cover_dawn_coast' },
        { file: 'capa-falesia-marinha.jpg', labelKey: 'profile_cover_sea_cliffs' }
    ];
    const DEFAULT_PROFILE_COVER = PROFILE_COVERS.find(cover => cover.file === 'capa-floresta-neblina.webp') || PROFILE_COVERS[0];
    const LIVRE_COIN_LOGO_URL = new URL(
        '../../comunidade/Livre Coin/Livre Coin.png',
        document.currentScript?.src || document.baseURI
    ).href;
    const STORAGE_KEYS = {
        NAME: 'userProfileName',
        AVATAR: 'userAvatar',
        COVER: 'userProfileCover',
        GENDER: 'userGender',
        COUNTRY: 'userCountry',
        BIRTH_DATE: 'userBirthDate',
        REGION: 'userRegion',
        PASSWORD: 'userPasswordHash',
        MATRICULA: 'userMatricula',
        USER_NUMBER: 'userNumber'
    };
    const YOUTUBE_API_KEY_STORAGE_KEY = 'ulivre_youtube_data_api_key';
    const GOOGLE_BOOKS_API_KEY_STORAGE_KEY = 'ulivre_google_books_api_key';
    const LIBRARY_PROVIDER_KEY_PREFIX = 'ulivre_library_provider_key_';
    const LIBRARY_API_SOURCE_STORAGE_PREFIX = 'ulivre_library_api_source_';
    const LIBRARY_KEYLESS_API_SOURCES = [
        { id: 'gutenberg', nameKey: 'library_source_gutenberg_name', descriptionKey: 'library_source_gutenberg_description' },
        { id: 'internet-archive', nameKey: 'library_source_internet_archive_name', descriptionKey: 'library_source_internet_archive_description' },
        { id: 'open-library', nameKey: 'library_source_open_library_name', descriptionKey: 'library_source_open_library_description' },
        { id: 'standard-ebooks', nameKey: 'library_source_standard_ebooks_name', descriptionKey: 'library_source_standard_ebooks_description' },
        { id: 'doab', nameKey: 'library_source_doab_name', descriptionKey: 'library_source_doab_description' },
        { id: 'arxiv', nameKey: 'library_source_arxiv_name', descriptionKey: 'library_source_arxiv_description' },
        { id: 'semantic-scholar', nameKey: 'library_source_semantic_scholar_name', descriptionKey: 'library_source_semantic_scholar_description' },
        { id: 'openalex', nameKey: 'library_source_openalex_name', descriptionKey: 'library_source_openalex_description' },
        { id: 'crossref', nameKey: 'library_source_crossref_name', descriptionKey: 'library_source_crossref_description' }
    ];
    const LIBRARY_API_PROVIDERS = [
        { id: 'bookshare', name: 'Bookshare', descriptionKey: 'library_provider_bookshare_description', accessKey: 'library_provider_access_bookshare', accessUrl: 'https://www.bookshare.org/partner-with-us/technology-developers/', statusKey: 'library_provider_status_partner' },
        { id: 'bibliomundi', name: 'Bibliomundi', descriptionKey: 'library_provider_bibliomundi_description', accessKey: 'library_provider_access_bibliomundi', accessUrl: 'https://bibliomundi.com/', statusKey: 'library_provider_status_unverified' },
        { id: 'fliphtml5', name: 'FlipHTML5', descriptionKey: 'library_provider_fliphtml5_description', accessKey: 'library_provider_access_fliphtml5', accessUrl: 'https://help.fliphtml5.com/', statusKey: 'library_provider_status_unverified' },
        { id: 'teneo', name: 'Teneo Book Generation', descriptionKey: 'library_provider_teneo_description', accessKey: 'library_provider_access_teneo', accessUrl: 'https://www.teneo.ai/contact', statusKey: 'library_provider_status_unverified' },
        { id: 'apify-gutenberg', name: 'Apify · Project Gutenberg Scraper', descriptionKey: 'library_provider_apify_description', accessKey: 'library_provider_access_apify', accessUrl: 'https://console.apify.com/settings/integrations', statusKey: 'library_provider_status_backend', serverOnly: true, serverNoteKey: 'library_provider_key_server_only' },
        { id: 'openai-chatgpt', name: 'OpenAI · ChatGPT API', descriptionKey: 'library_provider_openai_description', accessKey: 'library_provider_access_openai', accessUrl: 'https://platform.openai.com/api-keys', statusKey: 'library_provider_status_backend', serverOnly: true, serverNoteKey: 'library_provider_key_openai_server_only' },
        { id: 'bokbasen', name: 'Bokbasen', descriptionKey: 'library_provider_bokbasen_description', accessKey: 'library_provider_access_bokbasen', accessUrl: 'https://www.bokbasen.no/hjelp/fa-tilgang-til-metadata', statusKey: 'library_provider_status_partner' },
        { id: 'oclc', name: 'OCLC BIBLIOTHECAnext', descriptionKey: 'library_provider_oclc_description', accessKey: 'library_provider_access_oclc', accessUrl: 'https://www.oclc.org/developer/api/oclc-apis.html', statusKey: 'library_provider_status_partner' },
        { id: 'overdrive', name: 'OverDrive', descriptionKey: 'library_provider_overdrive_description', accessKey: 'library_provider_access_overdrive', accessUrl: 'https://developer.overdrive.com/', statusKey: 'library_provider_status_partner' },
        { id: 'dust-stream-book', name: 'Dust (Stream Book)', descriptionKey: 'library_provider_dust_description', accessKey: 'library_provider_access_dust', accessUrl: 'https://dust.tt/', statusKey: 'library_provider_status_unverified' },
        { id: 'leanpub', name: 'Leanpub', descriptionKey: 'library_provider_leanpub_description', accessKey: 'library_provider_access_leanpub', accessUrl: 'https://leanpub.com/account/api_key', statusKey: 'library_provider_status_account', serverOnly: true, serverNoteKey: 'library_provider_key_leanpub_server_only' }
    ];

    function getApiEnabledStorageKey(apiKeyStorageKey) {
        return `${apiKeyStorageKey}_enabled`;
    }

    function isStoredApiEnabled(apiKeyStorageKey) {
        if (!localStorage.getItem(apiKeyStorageKey)) return false;
        return localStorage.getItem(getApiEnabledStorageKey(apiKeyStorageKey)) !== 'false';
    }

    const AUDITORIO_TIME_KEY = 'auditorio_total_time';
    const COUNTRY_LIFE_PLAYTIME_KEY = 'ulivre_country_life_playtime_ms';
    const BUTECO_FIGHTING_PLAYTIME_KEY = 'ulivre_buteco_fighting_playtime_ms';
    const PES6_PLAYTIME_KEY = 'ulivre_pes6_playtime_ms';
    const STUDY_CALENDAR_STORAGE_PREFIX = 'ulivre_study_schedule_';
    const GAME_PROGRESS_KEYS = [
        'ulivre_ttt_scores',
        'ulivre_chess_scores',
        'ulivre_impostor_scores',
        'ulivre_hangman_scores',
        'ulivre_checkers_scores',
        'ulivre_roulette_wallets',
        'ulivre_uno_scores',
        'ulivre_bicho_wallets',
        'ulivre_slots_wallets',
        'ulivre_poker_wallets',
        'ulivre_blackjack_wallets',
        'ulivre_bacara_wallets',
        'ulivre_bingo_wallets',
        'ulivre_bitcoin_stats',
        COUNTRY_LIFE_PLAYTIME_KEY,
        BUTECO_FIGHTING_PLAYTIME_KEY,
        PES6_PLAYTIME_KEY,
        'ulivre_livre_coins_wallet'
    ];
    const TEST_ADMIN_MATRICULA = '20260815064514840';
    const PASSWORD_MIN_LENGTH = 8;
    const PASSWORD_REQUIREMENTS = {
        minLength: PASSWORD_MIN_LENGTH,
        hasUpper: /[A-Z]/,
        hasLower: /[a-z]/,
        hasNumber: /[0-9]/,
        hasSpecial: /[^A-Za-z0-9]/
    };

    // ========== LISTA DE AVATARES PADRÃO ==========
    const DEFAULT_AVATARS = [
        { key: 'avatar_aguia', file: 'Aguia.png' },
        { key: 'avatar_guepardo', file: 'Guepardo.png' },
        { key: 'avatar_gato', file: 'Gato.png' },
        { key: 'avatar_cachorro', file: 'Cachorro.png' },
        { key: 'avatar_passaro', file: 'Passaro.png' },
        { key: 'avatar_papagaio_do_mar', file: 'Paragaio-do-mar.png' },
        { key: 'avatar_pato', file: 'Pato.png' },
        { key: 'avatar_galo', file: 'Galo.png' },
        { key: 'avatar_flamingo', file: 'Flamingo.png' },
        { key: 'avatar_cavalo', file: 'Cavalo.png' },
        { key: 'avatar_dragao_barbudo', file: 'Dragao-barbudo.png' },
        { key: 'avatar_leao', file: 'Leao.png' },
        { key: 'avatar_urso', file: 'Urso.png' },
        { key: 'avatar_columba_livia', file: 'Columba-livia.png' },
        { key: 'avatar_coruja', file: 'Coruja.png' },
        { key: 'avatar_pastor_alemao', file: 'Pastor-alemao.png' },
        { key: 'avatar_papagaio_verdadeiro', file: 'Papagaio-verdadeiro.png' },
        { key: 'avatar_arara_azul_grande', file: 'Arara-azul-grande.png' },
        { key: 'avatar_arara_caninde', file: 'Arara-caninde.png' },
        { key: 'avatar_capivara', file: 'Capivara.png' },
        { key: 'avatar_lobo', file: 'Lobo.png' },
        { key: 'avatar_esquilo', file: 'Esquilo.png' },
        { key: 'avatar_zebra', file: 'Zebra.png' },
        { key: 'avatar_beija_flor', file: 'Beija-flor.png' }
    ];

    const COUNTRY_CODES = 'AF AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW'.split(' ');

    const COUNTRY_SUBDIVISIONS = {
        BR: 'Acre|Alagoas|Amapá|Amazonas|Bahia|Ceará|Distrito Federal|Espírito Santo|Goiás|Maranhão|Mato Grosso|Mato Grosso do Sul|Minas Gerais|Pará|Paraíba|Paraná|Pernambuco|Piauí|Rio de Janeiro|Rio Grande do Norte|Rio Grande do Sul|Rondônia|Roraima|Santa Catarina|São Paulo|Sergipe|Tocantins'.split('|'),
        US: 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|District of Columbia'.split('|'),
        CA: 'Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Northwest Territories|Nova Scotia|Nunavut|Ontario|Prince Edward Island|Quebec|Saskatchewan|Yukon'.split('|'),
        AU: 'Australian Capital Territory|New South Wales|Northern Territory|Queensland|South Australia|Tasmania|Victoria|Western Australia'.split('|'),
        MX: 'Aguascalientes|Baja California|Baja California Sur|Campeche|Chiapas|Chihuahua|Ciudad de México|Coahuila|Colima|Durango|Guanajuato|Guerrero|Hidalgo|Jalisco|México|Michoacán|Morelos|Nayarit|Nuevo León|Oaxaca|Puebla|Querétaro|Quintana Roo|San Luis Potosí|Sinaloa|Sonora|Tabasco|Tamaulipas|Tlaxcala|Veracruz|Yucatán|Zacatecas'.split('|'),
        AR: 'Buenos Aires|Catamarca|Chaco|Chubut|Córdoba|Corrientes|Entre Ríos|Formosa|Jujuy|La Pampa|La Rioja|Mendoza|Misiones|Neuquén|Río Negro|Salta|San Juan|San Luis|Santa Cruz|Santa Fe|Santiago del Estero|Tierra del Fuego|Tucumán|Ciudad Autónoma de Buenos Aires'.split('|')
    };

    function getCountryOptions(language, selectedCountry = '') {
        const locale = language === 'en' ? 'en' : language === 'es' ? 'es' : 'pt-BR';
        let displayNames;
        try {
            displayNames = new Intl.DisplayNames([locale], { type: 'region' });
        } catch (_) {
            displayNames = null;
        }
        return COUNTRY_CODES
            .map(code => ({ code, name: displayNames?.of(code) || code }))
            .sort((first, second) => first.name.localeCompare(second.name, locale))
            .map(country => `<option value="${country.code}"${country.code === selectedCountry ? ' selected' : ''}>${country.name}</option>`)
            .join('');
    }

    // ========== MAPA DE NOMES DE CURSOS TRADUZIDOS ==========
    const COURSE_NAMES = {
        'analista-datos': { pt: 'Analista de Datos', en: 'Data Analyst (Spanish)', es: 'Analista de Datos' },
        'administracao': { pt: 'Administração', en: 'Administration' },
        'accounting': { pt: 'Accounting', en: 'Accounting' },
        'biologia': { pt: 'Biologia', en: 'Biology' },
        'ciencia_de_dados': { pt: 'Ciência de Dados', en: 'Data Science' },
        'ciencia-de-dados-bacharelado': { pt: 'Ciência de Dados (Bacharelado)', en: 'Data Science (Bachelor)' },
        'ciencia-da-computacao': { pt: 'Ciência da Computação', en: 'Computer Science' },
        'ciencias-de-la-computacion': { pt: 'Ciencias de la Computación', en: 'Computer Science', es: 'Ciencias de la Computación' },
        'computacao': { pt: 'Ciência da Computação', en: 'Computer Science' },
        'computer_science': { pt: 'Ciência da Computação', en: 'Computer Science' },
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

    const COURSE_TYPES = {
        accounting: 'bacharelado',
        administracao: 'bacharelado',
        biologia: 'licenciatura',
        'ciencia-de-dados-bacharelado': 'bacharelado',
        'ciencia-da-computacao': 'bacharelado',
        'ciencias-de-la-computacion': 'licenciatura',
        'computer-science': 'bacharelado',
        'engenharia-producao': 'bacharelado',
        engenharia_computacao: 'bacharelado',
        fisica: 'licenciatura',
        'gestao-publica': 'tecnologo',
        letras: 'licenciatura',
        'letras-portugues': 'licenciatura',
        matematica: 'bacharelado',
        'matematica-licenciatura': 'licenciatura',
        'matematica-em-espanhol': 'licenciatura',
        matematicas: 'licenciatura',
        math: 'bacharelado',
        pedagogia: 'licenciatura',
        'processos-gerenciais': 'tecnologo',
        quimica: 'licenciatura',
        'tecnologia-informacao': 'bacharelado'
    };

    const DISCIPLINE_NAMES = {
        'administracao': { pt: 'Administração', en: 'Administration' },
        'algoritmos': { pt: 'Algoritmos', en: 'Algorithms' },
        'arquitetura-de-computadores': { pt: 'Arquitetura de Computadores', en: 'Computer Architecture' },
        'banco-de-dados': { pt: 'Banco de Dados', en: 'Databases' },
        'calculo': { pt: 'Cálculo', en: 'Calculus' },
        'ciencia-da-computacao': { pt: 'Ciência da Computação', en: 'Computer Science' },
        'engenharia-de-software': { pt: 'Engenharia de Software', en: 'Software Engineering' },
        'estrutura-de-dados': { pt: 'Estrutura de Dados', en: 'Data Structures' },
        'matematica': { pt: 'Matemática', en: 'Mathematics' },
        'programacao': { pt: 'Programação', en: 'Programming' },
        'sistemas-operacionais': { pt: 'Sistemas Operacionais', en: 'Operating Systems' },
        'redes-de-computadores': { pt: 'Redes de Computadores', en: 'Computer Networks' }
    };

    // ========== TRADUÇÃO (usa window.t com fallback) ==========
    function t(key, replacements = {}) {
        if (window.t && typeof window.t === 'function') {
            try {
                return window.t(key, replacements);
            } catch (e) { /* fallback */ }
        }
        let text = key;
        for (const [k, v] of Object.entries(replacements)) {
            text = text.replace(new RegExp(`{{${k}}}`, 'g'), v);
        }
        return text;
    }

    function getCourseName(courseId) {
        const nameObj = COURSE_NAMES[courseId];
        if (!nameObj) return courseId;
        const currentLanguage = window.getCurrentLanguage && window.getCurrentLanguage();
        const lang = currentLanguage === 'en' ? 'en' : currentLanguage === 'es' ? 'es' : 'pt';
        return nameObj[lang] || nameObj.pt || courseId;
    }

    function getCertificateCourseName(certificate) {
        const courseId = String(certificate?.courseId || '').toLowerCase();
        const rawCourseName = String(certificate?.courseName || '').trim();
        const normalizedCourseName = rawCourseName
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[_\s]+/g, '-');
        if (['ciencia-da-computacao', 'computer-science', 'computer_science', 'computacao'].includes(courseId)
            || ['ciencia-da-computacao', 'computer-science', 'computacao'].includes(normalizedCourseName)) {
            return t('computer_science') || ((window.getCurrentLanguage?.() === 'en')
                ? 'Computer Science'
                : 'Ciência da Computação');
        }
        if (courseId === 'engenharia_computacao') {
            return (window.getCurrentLanguage?.() === 'en')
                ? 'Computer Engineering'
                : 'Engenharia de Computação';
        }
        return certificate?.courseName || getCourseName(certificate?.courseId);
    }

    function getDisciplineName(disciplineId) {
        const originalName = String(disciplineId || '');
        const normalizedId = originalName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const nameObj = DISCIPLINE_NAMES[normalizedId];
        const lang = (window.getCurrentLanguage && window.getCurrentLanguage()) || 'pt-br';
        if (nameObj) return nameObj[lang] || nameObj.pt;
        const englishWords = {
            algoritmos: 'Algorithms', arquitetura: 'Architecture', banco: 'Database', calculo: 'Calculus',
            ciencia: 'Science', computadores: 'Computers', computacao: 'Computing', dados: 'Data',
            engenharia: 'Engineering', estrutura: 'Structure', fundamentos: 'Foundations', matematica: 'Mathematics',
            programacao: 'Programming', redes: 'Networks', sistemas: 'Systems', software: 'Software'
        };
        return (lang === 'en' ? normalizedId : originalName).replace(/[-_]/g, ' ').split(/\s+/).filter(Boolean).map(word => {
            const translated = lang === 'en' ? (englishWords[word] || word) : word;
            return translated.charAt(0).toUpperCase() + translated.slice(1);
        }).join(' ');
    }

    // ========================================================================
    // FUNÇÕES AUXILIARES
    // ========================================================================
    function generateMatricula() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hour = String(now.getHours()).padStart(2, '0');
        const minute = String(now.getMinutes()).padStart(2, '0');
        const second = String(now.getSeconds()).padStart(2, '0');
        const millisecond = String(now.getMilliseconds()).padStart(3, '0');
        return year + month + day + hour + minute + second + millisecond;
    }

    function getMatricula() {
        let matricula = localStorage.getItem(STORAGE_KEYS.MATRICULA);
        if (!matricula) {
            matricula = generateMatricula();
            localStorage.setItem(STORAGE_KEYS.MATRICULA, matricula);
        }
        return matricula;
    }

    function getUserNumber() {
        let number = localStorage.getItem(STORAGE_KEYS.USER_NUMBER);
        if (!number) {
            number = `UL-${getMatricula()}`;
            localStorage.setItem(STORAGE_KEYS.USER_NUMBER, number);
        }
        return number;
    }

    function getAuditorioHours() {
        const timeInSeconds = parseInt(localStorage.getItem(AUDITORIO_TIME_KEY) || '0', 10);
        const hours = Math.floor(timeInSeconds / 3600);
        const minutes = Math.floor((timeInSeconds % 3600) / 60);
        return {
            seconds: timeInSeconds,
            hours: hours,
            minutes: minutes,
            formatted: hours > 0 ? hours + 'h ' + minutes + 'min' : minutes + 'min'
        };
    }

    function updateAuditorioTimeDisplay() {
        const auditTime = getAuditorioHours();
        const el = document.getElementById('profileAuditorioTime');
        if (el) el.textContent = auditTime.formatted;
    }

    function formatPlatformSeconds(seconds) {
        const totalMinutes = Math.max(0, Math.floor(Number(seconds || 0) / 60));
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return hours ? `${hours}h ${minutes}min` : `${minutes}min`;
    }

    function renderActivityDetails() {
        const container = document.getElementById('profileActivityDetails');
        if (!container) return;
        const summary = window.CursorTimeset?.getPlatformActivitySummary?.() || { totalSeconds: 0, streakDays: 0, activeDays: 0, periods: [] };
        const totalSeconds = summary.totalSeconds + getAuditorioHours().seconds;
        const currentLanguage = window.getCurrentLanguage?.();
        const locale = currentLanguage === 'en' ? 'en-US' : currentLanguage === 'es' ? 'es-ES' : 'pt-BR';
        const formatDate = value => value ? new Date(value).toLocaleString(locale) : t('profile_not_available');
        const formatDay = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString(locale) : t('profile_not_available');
        const periods = [...(summary.periods || [])].reverse();
        const streakLabel = summary.streakDays === 1 ? t('profile_current_streak_singular') : t('profile_current_streak');
        const activeDaysLabel = summary.activeDays === 1 ? t('profile_active_day_singular') : t('profile_active_days');
        const periodsLabel = periods.length === 1 ? t('profile_activity_period_singular') : t('profile_activity_periods');
        const streakValue = summary.streakDays ? `${summary.streakDays} ${streakLabel}` : t('profile_no_streak');
        const activeDaysValue = `${summary.activeDays} ${activeDaysLabel}`;
        container.innerHTML = `<div class="profile-activity-stats"><div><strong>${formatPlatformSeconds(totalSeconds)}</strong><small>${escapeHtml(t('profile_platform_total'))}</small></div><div><strong>${escapeHtml(streakValue)}</strong><small>${escapeHtml(t('profile_current_streak'))}</small></div><div><strong>${escapeHtml(activeDaysValue)}</strong><small>${escapeHtml(t('profile_active_days'))}</small></div></div><h4>${escapeHtml(periodsLabel)}</h4>${periods.length ? `<div class="profile-activity-periods">${periods.map(period => `<article><strong>${escapeHtml(formatDay(period.date))}</strong><span>${escapeHtml(t('profile_activity_started'))}: ${escapeHtml(formatDate(period.start))}</span><span>${escapeHtml(t('profile_activity_ended'))}: ${escapeHtml(formatDate(period.end))}</span><small>${escapeHtml(t('profile_activity_duration'))}: ${formatPlatformSeconds(period.seconds)}</small></article>`).join('')}</div>` : `<p class="profile-transcript-empty">${escapeHtml(t('profile_no_activity'))}</p>`}`;
    }

    // ========== SISTEMA DE NOTIFICAÇÕES ==========
    function sanitizeToastMessage(message) {
        return String(message ?? '')
            .replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}/gu, '')
            .replace(/[\uFE0F\u200D]/g, '')
            .replace(/\s{2,}/g, ' ')
            .trim();
    }

    function showToast(message, type = 'info') {
        if (window.queueNotification && typeof window.queueNotification === 'function') {
            window.queueNotification(message, type);
            return;
        }
        const existing = document.getElementById('customToast');
        if (existing) existing.remove();
        const toast = document.createElement('div');
        toast.id = 'customToast';
        toast.style.cssText =
            'position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);' +
            'background: var(--bg-card); backdrop-filter: blur(12px);' +
            'padding: 16px 32px; border-radius: 16px;' +
            'border: 1px solid var(--border);' +
            'box-shadow: var(--modal-shadow);' +
            'color: var(--text-primary);' +
            'font-size: 1rem; font-weight: 500; z-index: 9999;' +
            'transition: opacity 0.3s ease, transform 0.3s ease;' +
            'max-width: 90%; text-align: center;';
        toast.textContent = sanitizeToastMessage(message);
        if (type === 'success') toast.style.borderLeft = '4px solid #22c55e';
        else if (type === 'error') toast.style.borderLeft = '4px solid #ef4444';
        else toast.style.borderLeft = '4px solid #6C8CFF';
        document.body.appendChild(toast);
        requestAnimationFrame(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateX(-50%) translateY(0)';
        });
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(-50%) translateY(20px)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // ========== LIMPEZA DE OBJETOS ==========
    function cleanObject(obj, maxDepth = 15) {
        const seen = new WeakSet();
        let depth = 0;

        function clean(value) {
            if (typeof value !== 'object' || value === null) return value;
            if (seen.has(value)) return '[Circular]';
            if (depth > maxDepth) return '[MaxDepth]';
            seen.add(value);
            depth++;
            if (Array.isArray(value)) {
                const arr = value.map(clean);
                depth--;
                return arr;
            }
            const result = {};
            for (const key in value) {
                if (value.hasOwnProperty(key)) {
                    try { result[key] = clean(value[key]); } catch (_) { result[key] = '[Error]'; }
                }
            }
            depth--;
            return result;
        }
        try { return clean(obj); } catch (_) { return { error: 'Não foi possível limpar os dados' }; }
    }

    function safeStringify(obj, maxDepth = 15) {
        const cleaned = cleanObject(obj, maxDepth);
        try { return JSON.stringify(cleaned); } catch (_) { return '{"error":"Serialization failed"}'; }
    }

    // ========== CRIPTOGRAFIA ==========
    async function deriveKey(password, salt) {
        const encoder = new TextEncoder();
        const keyMaterial = await crypto.subtle.importKey(
            'raw',
            encoder.encode(password),
            'PBKDF2',
            false,
            ['deriveKey']
        );
        return crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: encoder.encode(salt),
                iterations: 100000,
                hash: 'SHA-256'
            },
            keyMaterial,
            { name: 'AES-GCM', length: 256 },
            false,
            ['encrypt', 'decrypt']
        );
    }

    async function encryptData(data, password) {
        try {
            const encoder = new TextEncoder();
            const salt = crypto.getRandomValues(new Uint8Array(16));
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const key = await deriveKey(password, salt);
            const jsonString = safeStringify(data, 15);
            const encrypted = await crypto.subtle.encrypt(
                { name: 'AES-GCM', iv: iv },
                key,
                encoder.encode(jsonString)
            );
            const result = new Uint8Array(salt.length + iv.length + encrypted.byteLength);
            result.set(salt, 0);
            result.set(iv, salt.length);
            result.set(new Uint8Array(encrypted), salt.length + iv.length);
            return btoa(String.fromCharCode.apply(null, result));
        } catch (error) {
            console.error('Erro na criptografia:', error);
            throw new Error('Falha ao criptografar dados: ' + error.message);
        }
    }

    async function decryptData(encryptedBase64, password) {
        try {
            const encrypted = Uint8Array.from(atob(encryptedBase64), c => c.charCodeAt(0));
            const salt = encrypted.slice(0, 16);
            const iv = encrypted.slice(16, 28);
            const data = encrypted.slice(28);
            const key = await deriveKey(password, salt);
            const decrypted = await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv: iv },
                key,
                data
            );
            const decoder = new TextDecoder();
            return JSON.parse(decoder.decode(decrypted));
        } catch (error) {
            console.error('Erro na descriptografia:', error);
            throw new Error('Falha ao descriptografar dados: ' + error.message);
        }
    }

    async function verifyPassword(inputPassword, storedHash) {
        if (!storedHash) return false;
        try {
            const encoder = new TextEncoder();
            const data = encoder.encode(inputPassword);
            const hash = await crypto.subtle.digest('SHA-256', data);
            const hashBase64 = btoa(String.fromCharCode.apply(null, new Uint8Array(hash)));
            return hashBase64 === storedHash;
        } catch (e) {
            console.error('[Profile] Erro ao verificar senha:', e);
            return false;
        }
    }

    async function hashPassword(password) {
        try {
            const encoder = new TextEncoder();
            const data = encoder.encode(password);
            const hash = await crypto.subtle.digest('SHA-256', data);
            return btoa(String.fromCharCode.apply(null, new Uint8Array(hash)));
        } catch (e) {
            console.error('[Profile] Erro ao gerar hash:', e);
            return null;
        }
    }

    // ========== VALIDAÇÃO DE SENHA ==========
    function checkPasswordStrength(password) {
        const checks = {
            minLength: password.length >= PASSWORD_MIN_LENGTH,
            hasUpper: PASSWORD_REQUIREMENTS.hasUpper.test(password),
            hasLower: PASSWORD_REQUIREMENTS.hasLower.test(password),
            hasNumber: PASSWORD_REQUIREMENTS.hasNumber.test(password),
            hasSpecial: PASSWORD_REQUIREMENTS.hasSpecial.test(password)
        };
        let passed = 0;
        for (const key in checks) {
            if (checks.hasOwnProperty(key) && checks[key]) passed++;
        }
        let strength = 'Fraca';
        let color = '#ef4444';
        if (passed === 5) { strength = 'Forte'; color = '#22c55e'; }
        else if (passed >= 4) { strength = 'Boa'; color = '#eab308'; }
        else if (passed >= 3) { strength = 'Média'; color = '#f59e0b'; }
        else if (passed >= 2) { strength = 'Fraca'; color = '#ef4444'; }
        else { strength = 'Muito fraca'; color = '#dc2626'; }
        return { checks, passed, strength, color, total: 5 };
    }

    function getPasswordFeedback(checks) {
        const messages = [];
        if (!checks.minLength) messages.push('Mínimo de ' + PASSWORD_MIN_LENGTH + ' caracteres');
        if (!checks.hasUpper) messages.push('Pelo menos uma letra maiúscula');
        if (!checks.hasLower) messages.push('Pelo menos uma letra minúscula');
        if (!checks.hasNumber) messages.push('Pelo menos um número');
        if (!checks.hasSpecial) messages.push('Pelo menos um caractere especial (!@#$% etc.)');
        return messages;
    }

    // ========== FUNÇÕES DE PERFIL ==========
    function loadProfileName() { return localStorage.getItem(STORAGE_KEYS.NAME) || ''; }

    function saveProfileName(name) {
        localStorage.setItem(STORAGE_KEYS.NAME, name.trim());
        updateProfileModal();
        updateProfileButton();
        showToast(t('profile_name_saved'), 'success');
    }

    function getProfileGender() { return localStorage.getItem(STORAGE_KEYS.GENDER) || ''; }
    function getProfileCountry() { return localStorage.getItem(STORAGE_KEYS.COUNTRY) || ''; }
    function getProfileBirthDate() { return localStorage.getItem(STORAGE_KEYS.BIRTH_DATE) || ''; }
    function getProfileRegion() { return localStorage.getItem(STORAGE_KEYS.REGION) || ''; }

    function isValidProfileBirthDate(value) {
        if (!value) return true;
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (!match) return false;
        const [, year, month, day] = match;
        const date = new Date(0);
        date.setFullYear(Number(year), Number(month) - 1, Number(day));
        date.setHours(0, 0, 0, 0);
        if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return false;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return date <= today;
    }

    function getProfileDateLocale() {
        const selectedLanguage = window.getCurrentLanguage?.() || localStorage.getItem('selectedLanguage') || 'pt-br';
        const language = selectedLanguage === 'en' ? 'en' : selectedLanguage === 'es' ? 'es' : 'pt';
        const countrySelect = document.getElementById('profileCountry');
        const country = countrySelect ? countrySelect.value : getProfileCountry();
        const fallbackCountry = language === 'en' ? 'US' : language === 'es' ? 'ES' : 'BR';
        return `${language}-${country || fallbackCountry}`;
    }

    function getProfileDateFormat(locale) {
        const countrySelect = document.getElementById('profileCountry');
        const country = countrySelect ? countrySelect.value : getProfileCountry();
        const countryFormats = {
            US: 'MM/DD/YYYY',
            CA: 'YYYY-MM-DD',
            CN: 'YYYY/MM/DD',
            JP: 'YYYY/MM/DD',
            KR: 'YYYY/MM/DD'
        };
        if (countryFormats[country]) return countryFormats[country];
        try {
            return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })
                .formatToParts(new Date(2006, 0, 2))
                .filter(part => ['day', 'month', 'year'].includes(part.type))
                .map(part => ({ day: 'DD', month: 'MM', year: 'YYYY' })[part.type])
                .join('/');
        } catch (_) {
            return 'DD/MM/YYYY';
        }
    }

    function updateProfileDemographicFields({ resetRegion = false, preferredRegion } = {}) {
        const regionLabel = document.querySelector('label[for="profileRegionSelect"] span');
        const countrySelect = document.getElementById('profileCountry');
        const selectedCountry = countrySelect ? countrySelect.value : getProfileCountry();
        const regionKey = ['CA', 'AR'].includes(selectedCountry) ? 'profile_province'
            : selectedCountry === 'AU' ? 'profile_state_territory'
                : ['BR', 'US', 'MX'].includes(selectedCountry) ? 'profile_state'
                : 'profile_region';
        if (regionLabel) regionLabel.textContent = t(regionKey);

        const regionSelect = document.getElementById('profileRegionSelect');
        const customRegionInput = document.getElementById('profileRegionCustomInput');
        if (regionSelect && customRegionInput) {
            const currentRegion = regionSelect.value === '__other__' ? customRegionInput.value.trim() : regionSelect.value;
            const regionToSelect = preferredRegion !== undefined
                ? preferredRegion
                : resetRegion ? '' : currentRegion || getProfileRegion();
            const subdivisions = COUNTRY_SUBDIVISIONS[selectedCountry] || [];
            regionSelect.replaceChildren(new Option(t('profile_region_select'), ''));
            subdivisions.forEach(region => regionSelect.add(new Option(region, region)));
            if (selectedCountry) regionSelect.add(new Option(t('profile_region_other'), '__other__'));
            regionSelect.disabled = !selectedCountry;

            if (regionToSelect && subdivisions.includes(regionToSelect)) {
                regionSelect.value = regionToSelect;
                customRegionInput.value = '';
                customRegionInput.hidden = true;
            } else if (regionToSelect || (selectedCountry && subdivisions.length === 0)) {
                regionSelect.value = '__other__';
                customRegionInput.value = regionToSelect || '';
                customRegionInput.hidden = false;
            } else {
                regionSelect.value = '';
                customRegionInput.value = '';
                customRegionInput.hidden = true;
            }
        }

        const dateInput = document.getElementById('profileBirthDateInput');
        if (!dateInput) return;
        const locale = getProfileDateLocale();
        dateInput.lang = locale;
        const formatHint = document.getElementById('profileBirthDateFormat');
        if (formatHint) formatHint.textContent = `${t('profile_birth_date_format')}: ${getProfileDateFormat(locale)}`;
        const today = new Date();
        dateInput.max = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    }

    function ensureProfileDemographicFields() {
        const countrySection = document.getElementById('profileCountry')?.closest('.profile-user-section');
        if (!countrySection) return;
        if (document.getElementById('profileDemographicFields')) {
            updateProfileDemographicFields();
            return;
        }

        const fields = document.createElement('div');
        fields.id = 'profileDemographicFields';
        fields.className = 'profile-demographic-fields';
        fields.innerHTML = `
            <div class="profile-location-fields" id="profileLocationFields">
                <div class="profile-user-section profile-region-section">
                    <label for="profileRegionSelect"><i class="fas fa-map-marker-alt" aria-hidden="true"></i> <span>${t('profile_region')}</span></label>
                    <select id="profileRegionSelect" autocomplete="address-level1"></select>
                    <input type="text" id="profileRegionCustomInput" maxlength="100" autocomplete="address-level1" placeholder="${t('profile_region_placeholder')}" hidden>
                </div>
                <div class="profile-user-section profile-birth-date-field">
                    <label for="profileBirthDateInput"><i class="fas fa-calendar-alt" aria-hidden="true"></i> ${t('profile_birth_date')}</label>
                    <div class="profile-birth-date-controls">
                        <input type="date" id="profileBirthDateInput" autocomplete="bday">
                        <button type="button" id="profileSaveDemographicBtn" class="btn-secondary profile-field-save"><i class="fas fa-save" aria-hidden="true"></i> ${t('profile_save')}</button>
                    </div>
                    <small id="profileBirthDateFormat" class="profile-date-format-hint"></small>
                </div>
            </div>
        `;
        countrySection.parentElement.insertBefore(fields, countrySection);
        countrySection.querySelector('#profileSaveCountryBtn')?.remove();
        const countrySelect = countrySection.querySelector('#profileCountry');
        const countryInputGroup = countrySection.querySelector('.profile-input-group');
        if (countrySelect && countryInputGroup) countryInputGroup.replaceWith(countrySelect);
        countrySection.style.marginTop = '0';
        document.getElementById('profileLocationFields').prepend(countrySection);
        document.getElementById('profileBirthDateInput').value = getProfileBirthDate();
        document.getElementById('profileCountry')?.addEventListener('change', () => updateProfileDemographicFields({ resetRegion: true }));
        document.getElementById('profileRegionSelect')?.addEventListener('change', () => {
            const customRegionInput = document.getElementById('profileRegionCustomInput');
            customRegionInput.hidden = document.getElementById('profileRegionSelect').value !== '__other__';
            if (!customRegionInput.hidden) customRegionInput.focus();
            else customRegionInput.value = '';
        });
        document.getElementById('profileSaveDemographicBtn')?.addEventListener('click', () => {
            const countrySelect = document.getElementById('profileCountry');
            const regionSelect = document.getElementById('profileRegionSelect');
            const customRegionInput = document.getElementById('profileRegionCustomInput');
            const birthDateInput = document.getElementById('profileBirthDateInput');
            const birthDate = birthDateInput?.value || '';
            if (!isValidProfileBirthDate(birthDate)) {
                showToast(t('profile_birth_date_invalid'), 'error');
                return;
            }
            const region = regionSelect?.value === '__other__' ? customRegionInput?.value.trim() || '' : regionSelect?.value || '';
            localStorage.setItem(STORAGE_KEYS.COUNTRY, countrySelect?.value || '');
            localStorage.setItem(STORAGE_KEYS.REGION, region);
            localStorage.setItem(STORAGE_KEYS.BIRTH_DATE, birthDate);
            updateProfileModal();
            showToast(t('profile_demographics_saved'), 'success');
        });
        updateProfileDemographicFields();
    }

    function saveProfileCountry(country) {
        localStorage.setItem(STORAGE_KEYS.COUNTRY, country || '');
        updateProfileModal();
        showToast(t('profile_country_saved'), 'success');
    }

    function saveProfileBirthDate(birthDate) {
        if (!birthDate || !isValidProfileBirthDate(birthDate)) return false;
        localStorage.setItem(STORAGE_KEYS.BIRTH_DATE, birthDate);
        const birthDateInput = document.getElementById('profileBirthDateInput');
        if (birthDateInput) birthDateInput.value = birthDate;
        updateProfileDemographicFields();
        return true;
    }

    function saveProfileGender(gender) {
        localStorage.setItem(STORAGE_KEYS.GENDER, gender);
        updateProfileModal();
        showToast(t('profile_gender_saved'), 'success');
    }

    async function saveProfilePassword(password) {
        if (!password || password.length < PASSWORD_MIN_LENGTH) {
            showToast(t('profile_password_min'), 'error');
            return false;
        }
        const strength = checkPasswordStrength(password);
        if (strength.passed < 3) {
            const feedback = getPasswordFeedback(strength.checks);
            showToast(t('profile_password_weak') + feedback.join(', '), 'error');
            return false;
        }
        const hash = await hashPassword(password);
        if (!hash) {
            showToast('Erro ao salvar senha. Tente novamente.', 'error');
            return false;
        }
        localStorage.setItem(STORAGE_KEYS.PASSWORD, hash);
        updateProfileModal();
        showPasswordSavedIndicator(true);
        showToast(t('profile_password_saved'), 'success');
        return true;
    }

    function hasStoredPassword() { return !!localStorage.getItem(STORAGE_KEYS.PASSWORD); }

    // ========== REDIMENSIONAR IMAGEM ==========
    function resizeImage(file, maxWidth = 150, maxHeight = 150, quality = 0.7) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    let width = img.width;
                    let height = img.height;
                    if (width > height) {
                        if (width > maxWidth) {
                            height = Math.round((height * maxWidth) / width);
                            width = maxWidth;
                        }
                    } else {
                        if (height > maxHeight) {
                            width = Math.round((width * maxHeight) / height);
                            height = maxHeight;
                        }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(img, 0, 0, width, height);
                    const dataUrl = canvas.toDataURL('image/jpeg', quality);
                    resolve(dataUrl);
                };
                img.onerror = reject;
                img.src = e.target.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // ========== FUNÇÕES DE AVATAR ==========
    function getUserAvatar() { return localStorage.getItem(STORAGE_KEYS.AVATAR) || null; }

    function saveUserAvatar(base64) {
        const sizeInBytes = base64.length * 0.75;
        if (sizeInBytes > 500 * 1024) {
            showToast(t('profile_avatar_too_big'), 'error');
            return false;
        }
        try {
            localStorage.setItem(STORAGE_KEYS.AVATAR, base64);
            updateProfileButton();
            loadAvatarToModal();
            showToast(t('profile_avatar_updated'), 'success');
            return true;
        } catch (e) {
            if (e.name === 'QuotaExceededError' || e.code === 22) {
                showToast(t('profile_avatar_storage_error'), 'error');
            } else {
                showToast(t('profile_avatar_save_error'), 'error');
            }
            return false;
        }
    }

    function loadAvatarToModal() {
        const img = document.getElementById('profileAvatar');
        if (!img) {
            console.warn('[Profile] #profileAvatar não encontrado');
            return;
        }
        const avatar = getUserAvatar();
        if (avatar) {
            img.src = avatar;
            console.log('[Profile] Avatar carregado do localStorage');
        } else {
            const name = loadProfileName() || 'Usuario';
            img.src = 'https://ui-avatars.com/api/?name=' + encodeURIComponent(name) + '&background=6C8CFF&color=fff&size=80';
            console.log('[Profile] Avatar gerado via API');
        }
    }

    function getProfileCover() {
        const savedFile = localStorage.getItem(STORAGE_KEYS.COVER);
        if (savedFile?.startsWith('data:image/')) {
            return { file: savedFile, labelKey: 'profile_cover_uploaded' };
        }
        const cover = PROFILE_COVERS.find(option => option.file === savedFile || option.file === savedFile?.replace(/\.png$/i, '.webp'));
        if (cover && cover.file !== savedFile) localStorage.setItem(STORAGE_KEYS.COVER, cover.file);
        return cover || DEFAULT_PROFILE_COVER;
    }

    function updateProfileCover() {
        const image = document.getElementById('profileCoverPreviewImage');
        if (!image) return;
        const cover = getProfileCover();
        if (cover.file.startsWith('data:image/')) {
            image.src = cover.file;
        } else {
            image.src = new URL(cover.file, PROFILE_COVER_BASE_URL).href;
        }
        image.alt = t(cover.labelKey);
        const chooseButton = document.getElementById('profileCoverChooseBtn');
        if (chooseButton) chooseButton.setAttribute('aria-label', `${t('profile_choose_cover')}: ${t(cover.labelKey)}`);
    }

    function handleCoverUpload(file, callback) {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            showToast(t('profile_select_image'), 'error');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            showToast(t('profile_image_too_big'), 'error');
            return;
        }
        showToast(t('profile_processing'), 'info');
        resizeImage(file, 1600, 1000, 0.82)
            .then((dataUrl) => {
                try {
                    localStorage.setItem(STORAGE_KEYS.COVER, dataUrl);
                } catch (error) {
                    console.error('[Profile] Erro ao salvar a capa:', error);
                    const isQuotaError = error.name === 'QuotaExceededError' || error.code === 22;
                    showToast(t(isQuotaError ? 'profile_avatar_storage_error' : 'profile_avatar_save_error'), 'error');
                    return;
                }
                updateProfileCover();
                if (typeof callback === 'function') callback();
                showToast(t('profile_cover_updated'), 'success');
            })
            .catch((err) => {
                console.error('[Profile] Erro ao processar imagem da capa:', err);
                showToast(t('profile_avatar_upload_error'), 'error');
            });
    }

    function showCoverSelector() {
        document.getElementById('profileCoverSelectorModal')?.remove();

        const overlay = document.createElement('div');
        overlay.id = 'profileCoverSelectorModal';
        overlay.className = 'profile-cover-selector-overlay';
        const modal = document.createElement('section');
        modal.className = 'profile-cover-selector';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'profileCoverSelectorTitle');
        modal.innerHTML = `
            <div class="profile-cover-selector__header">
                <h3 id="profileCoverSelectorTitle">${t('profile_choose_cover')}</h3>
                <button type="button" class="profile-cover-selector__close" aria-label="${t('close')}">
                    <i class="fas fa-xmark" aria-hidden="true"></i>
                </button>
            </div>
            <label class="profile-cover-search-label" for="profileCoverSearch">${t('profile_cover_search_label')}</label>
            <input id="profileCoverSearch" class="profile-cover-search" type="search" placeholder="${t('profile_cover_search_placeholder')}" autocomplete="off">
            <div class="profile-cover-actions profile-cover-actions--split">
                <button type="button" id="profileCoverLocalBtn" class="profile-cover-upload">
                    <iconify-icon icon="fluent:border-inside-24-regular" aria-hidden="true"></iconify-icon>
                    <span>${t('profile_cover_upload_local')}</span>
                </button>
                <button type="button" id="profileCoverConsorteBtn" class="profile-cover-upload profile-cover-consorte">
                    <iconify-icon icon="fluent:arrow-shuffle-48-regular" aria-hidden="true"></iconify-icon>
                    <span>${t('profile_cover_consorte')}</span>
                </button>
            </div>
            <div class="profile-cover-options" role="list"></div>
            <div class="profile-cover-license-wrap">
                <button type="button" id="profileCoverLicenseBtn" class="profile-cover-license">
                    <i class="fas fa-balance-scale" aria-hidden="true"></i>
                    <span>${t('profile_license')}</span>
                </button>
            </div>
            <p class="profile-cover-no-results" hidden>${t('profile_cover_no_results')}</p>
        `;
        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        const previousFocus = document.activeElement;
        const searchInput = modal.querySelector('#profileCoverSearch');
        const optionsContainer = modal.querySelector('.profile-cover-options');
        const noResults = modal.querySelector('.profile-cover-no-results');
        const close = () => {
            overlay.remove();
            previousFocus?.focus?.();
        };
        const renderOptions = () => {
            const query = searchInput.value.trim().toLocaleLowerCase();
            const matches = PROFILE_COVERS.filter(cover =>
                `${t(cover.labelKey)} ${cover.file}`.toLocaleLowerCase().includes(query)
            );
            optionsContainer.replaceChildren(...matches.map(cover => {
                const option = document.createElement('button');
                option.type = 'button';
                option.className = 'profile-cover-option';
                option.setAttribute('role', 'listitem');
                option.setAttribute('aria-pressed', String(getProfileCover().file === cover.file));
                const image = document.createElement('img');
                image.src = new URL(cover.file, PROFILE_COVER_BASE_URL).href;
                image.alt = '';
                image.loading = 'lazy';
                const label = document.createElement('span');
                label.textContent = t(cover.labelKey);
                option.append(image, label);
                option.addEventListener('click', () => {
                    localStorage.setItem(STORAGE_KEYS.COVER, cover.file);
                    updateProfileCover();
                    close();
                    showToast(t('profile_cover_updated'), 'success');
                });
                return option;
            }));
            noResults.hidden = matches.length > 0;
        };

        const localBtn = modal.querySelector('#profileCoverLocalBtn');
        if (localBtn) {
            const localInput = document.createElement('input');
            localInput.type = 'file';
            localInput.accept = 'image/*';
            localInput.style.display = 'none';
            modal.appendChild(localInput);

            localBtn.addEventListener('click', event => {
                event.stopPropagation();
                localInput.click();
            });

            localInput.addEventListener('change', event => {
                const file = event.target.files?.[0];
                if (file) {
                    handleCoverUpload(file, () => close());
                }
                localInput.value = '';
            });
        }

        const consorteBtn = modal.querySelector('#profileCoverConsorteBtn');
        if (consorteBtn) {
            consorteBtn.addEventListener('click', event => {
                event.stopPropagation();
                const randomIndex = Math.floor(Math.random() * PROFILE_COVERS.length);
                const selected = PROFILE_COVERS[randomIndex];
                if (!selected) return;
                localStorage.setItem(STORAGE_KEYS.COVER, selected.file);
                updateProfileCover();
                close();
                showToast(t('profile_cover_updated'), 'success');
            });
        }

        const licenseBtn = modal.querySelector('#profileCoverLicenseBtn');
        if (licenseBtn) {
            licenseBtn.addEventListener('click', event => {
                event.stopPropagation();
                window.open('https://pixabay.com/service/license-summary/', '_blank', 'noopener,noreferrer');
            });
        }

        searchInput.addEventListener('input', renderOptions);
        modal.querySelector('.profile-cover-selector__close').addEventListener('click', close);
        overlay.addEventListener('click', event => {
            if (event.target === overlay) close();
        });
        overlay.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                close();
            }
        });
        renderOptions();
        searchInput.focus();
    }

    // ========== DETECÇÃO AUTOMÁTICA DO CAMINHO DAS IMAGENS ==========
    let imageBasePath = null;

    async function detectImageBasePath() {
        if (imageBasePath) return imageBasePath;

        // Resolve avatares tanto na página inicial quanto em páginas internas.
        const paths = [
            '../base/perfil/img/perfil/',
            './base/perfil/img/perfil/',
            '/base/perfil/img/perfil/',
            'base/perfil/img/perfil/',
            window.location.origin + '/base/perfil/img/perfil/',
            window.location.origin + '/universidade/base/perfil/img/perfil/'
        ];

        for (const path of paths) {
            const testUrl = path + 'Aguia.png';
            try {
                const response = await fetch(testUrl, { method: 'HEAD' });
                if (response.ok) {
                    imageBasePath = path;
                    console.log('[Profile] Caminho das imagens detectado: ' + imageBasePath);
                    return imageBasePath;
                }
            } catch (_) { /* ignora */ }
        }

        imageBasePath = '../base/perfil/img/perfil/';
        console.warn('[Profile] Nenhum caminho válido encontrado, usando fallback: ' + imageBasePath);
        return imageBasePath;
    }

    async function setDefaultAvatar() {
        if (getUserAvatar()) return;
        try {
            const basePath = await detectImageBasePath();
            const firstAvatar = DEFAULT_AVATARS[0];
            const imgSrc = basePath + firstAvatar.file;
            const response = await fetch(imgSrc);
            if (!response.ok) throw new Error('Falha ao carregar imagem padrão');
            const blob = await response.blob();
            const fileObj = new File([blob], firstAvatar.file, { type: blob.type });
            const resizedBase64 = await resizeImage(fileObj, 150, 150, 0.7);
            saveUserAvatar(resizedBase64);
        } catch (error) {
            console.warn('[Profile] Erro ao definir avatar padrão:', error);
        }
    }

    // ========== SELETOR DE AVATAR ==========
    async function showAvatarSelector() {
        console.log('[Profile] showAvatarSelector chamado');
        const existing = document.getElementById('avatarSelectorModal');
        if (existing) {
            existing.remove();
            console.log('[Profile] Modal de avatar já existia, removido');
        }

        const basePath = await detectImageBasePath();

        const overlay = document.createElement('div');
        overlay.id = 'avatarSelectorModal';
        overlay.style.cssText =
            'position:fixed;top:0;left:0;width:100%;height:100%;' +
            'background:rgba(0,0,0,0.8);backdrop-filter:blur(8px);' +
            'z-index:99999;display:flex;align-items:center;justify-content:center;padding:1rem;';

        const modal = document.createElement('div');
        modal.style.cssText =
            'background:var(--bg-secondary);border-radius:24px;padding:1.5rem;' +
            'max-width:780px;width:100%;max-height:90vh;overflow-y:auto;' +
            'border:1px solid var(--border);box-shadow:0 20px 40px rgba(0,0,0,0.7);' +
            'animation:scaleIn 0.3s cubic-bezier(0.34,1.56,0.64,1);';

        let avatarOptionsHtml = '';
        for (const av of DEFAULT_AVATARS) {
            const imgSrc = basePath + av.file;
            const avatarName = t(av.key);
            avatarOptionsHtml += `
                <div class="avatar-option" data-file="${av.file}" style="
                    cursor:pointer;border-radius:12px;overflow:hidden;
                    border:2px solid var(--border);aspect-ratio:1/1;
                    background:var(--bg-tertiary);display:flex;align-items:center;
                    justify-content:center;position:relative;
                    transition:border-color 0.3s, transform 0.2s;
                ">
                    <img src="${imgSrc}" alt="${avatarName}" style="
                        width:100%;height:100%;object-fit:cover;display:block;
                    " onerror="this.style.display='none';this.parentElement.innerHTML='<span style=\\'color:var(--text-secondary);font-size:1.1rem;font-weight:600;text-align:center;padding:0.5rem;\\'>${avatarName}</span>'">
                    <div style="
                        position:absolute;bottom:0;left:0;right:0;
                        background:linear-gradient(transparent,rgba(0,0,0,0.8));
                        padding:0.4rem 0.3rem;text-align:center;font-size:0.75rem;
                        color:white;opacity:0;transition:opacity 0.3s;
                        pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
                        font-weight:500;letter-spacing:0.3px;
                    ">${avatarName}</div>
                </div>
            `;
        }

        modal.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.2rem;">
                <h3 style="color:var(--text-primary);font-size:1.3rem;display:flex;align-items:center;gap:0.5rem;">
                    <i class="fas fa-camera" style="color:var(--accent-teal);"></i> ${t('profile_choose_avatar')}
                </h3>
                <button id="closeAvatarSelector" style="background:none;border:none;color:var(--text-secondary);font-size:1.5rem;cursor:pointer;">&times;</button>
            </div>
            <p style="color:var(--text-secondary);margin-bottom:1rem;">${t('profile_avatar_description')}</p>
            <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:0.5rem;margin-bottom:1.2rem;">
                ${avatarOptionsHtml}
            </div>
            <div style="display:flex;gap:0.8rem;flex-wrap:wrap;justify-content:center;align-items:center;">
                <button id="uploadAvatarBtn" style="padding:0.6rem 1.5rem;background:var(--gradient-primary);border:none;border-radius:2rem;color:white;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:0.5rem;">
                    <iconify-icon icon="fluent:border-inside-24-regular" aria-hidden="true"></iconify-icon> ${t('profile_upload')}
                </button>
                <button id="removeAvatarBtn" style="padding:0.6rem 1.5rem;background:var(--bg-tertiary);border:1px solid var(--border);border-radius:2rem;color:var(--text-secondary);font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:0.5rem;">
                    <iconify-icon icon="fluent:delete-48-regular" aria-hidden="true"></iconify-icon> ${t('profile_remove_photo')}
                </button>
                <button id="licenseAvatarBtn" style="padding:0.4rem 1rem;background:transparent;border:1px solid var(--border);border-radius:2rem;color:var(--text-tertiary);font-size:0.7rem;cursor:pointer;display:inline-flex;align-items:center;gap:0.4rem;text-decoration:none;">
                    <i class="fas fa-balance-scale"></i> ${t('profile_license')}
                </button>
            </div>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        console.log('[Profile] Modal de avatar adicionado ao DOM');

        const closeBtn = document.getElementById('closeAvatarSelector');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => overlay.remove());
        }

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.remove();
        });

        const licenseBtn = document.getElementById('licenseAvatarBtn');
        if (licenseBtn) {
            licenseBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                window.open('https://pixabay.com/service/license-summary/', '_blank');
            });
        }

        const options = document.querySelectorAll('.avatar-option');
        console.log('[Profile] Encontradas ' + options.length + ' opções de avatar');
        for (const opt of options) {
            const label = opt.querySelector('div:last-child');
            opt.addEventListener('mouseenter', () => {
                if (label) label.style.opacity = '1';
                opt.style.borderColor = 'var(--accent-blue)';
                opt.style.transform = 'scale(1.04)';
            });
            opt.addEventListener('mouseleave', () => {
                if (label) label.style.opacity = '0';
                opt.style.borderColor = 'var(--border)';
                opt.style.transform = 'scale(1)';
            });
            opt.addEventListener('click', () => {
                const file = opt.dataset.file;
                console.log('[Profile] Avatar selecionado: ' + file);
                const imgSrc = basePath + file;
                fetch(imgSrc)
                    .then(res => res.blob())
                    .then(blob => {
                        const fileObj = new File([blob], file, { type: blob.type });
                        return resizeImage(fileObj, 150, 150, 0.7);
                    })
                    .then(resizedBase64 => {
                        saveUserAvatar(resizedBase64);
                        overlay.remove();
                        console.log('[Profile] Avatar salvo com sucesso');
                    })
                    .catch(err => {
                        console.error('Erro ao carregar imagem padrão:', err);
                        showToast(t('profile_avatar_upload_error'), 'error');
                    });
            });
        }

        const uploadBtn = document.getElementById('uploadAvatarBtn');
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.id = 'profileAvatarFileInput';
        fileInput.style.display = 'none';
        overlay.appendChild(fileInput);

        if (uploadBtn) {
            uploadBtn.type = 'button';
            uploadBtn.addEventListener('click', (event) => {
                event.preventDefault();
                fileInput.click();
            });
        }

        fileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0]) {
                const file = e.target.files[0];
                console.log('[Profile] Arquivo selecionado: ' + file.name);
                handleAvatarUpload(file, () => overlay.remove());
            }
            fileInput.value = '';
        });

        const removeBtn = document.getElementById('removeAvatarBtn');
        if (removeBtn) {
            removeBtn.addEventListener('click', () => {
                if (confirm(t('profile_remove_confirm'))) {
                    localStorage.removeItem(STORAGE_KEYS.AVATAR);
                    updateProfileButton();
                    loadAvatarToModal();
                    showToast(t('profile_avatar_removed'), 'info');
                    overlay.remove();
                    console.log('[Profile] Avatar removido');
                }
            });
        }

        const escHandler = (e) => {
            if (e.key === 'Escape') {
                overlay.remove();
                document.removeEventListener('keydown', escHandler);
                console.log('[Profile] Modal de avatar fechado com ESC');
            }
        };
        document.addEventListener('keydown', escHandler);

        const observer = new MutationObserver(() => {
            if (!document.getElementById('avatarSelectorModal')) {
                document.removeEventListener('keydown', escHandler);
                if (fileInput.parentNode) fileInput.remove();
                observer.disconnect();
                console.log('[Profile] Observer desconectado');
            }
        });
        observer.observe(document.body, { childList: true });
    }

    function handleAvatarUpload(file, callback) {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            showToast(t('profile_select_image'), 'error');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            showToast(t('profile_image_too_big'), 'error');
            return;
        }
        showToast(t('profile_processing'), 'info');
        resizeImage(file, 150, 150, 0.7)
            .then(resizedBase64 => {
                saveUserAvatar(resizedBase64);
                if (typeof callback === 'function') callback();
            })
            .catch(err => {
                console.error('Erro ao redimensionar imagem:', err);
                showToast(t('profile_avatar_upload_error'), 'error');
            });
    }

    // ========== ATUALIZAR BOTÃO DE PERFIL ==========
    function updateProfileButton() {
        window.dispatchEvent(new CustomEvent('profileUpdated'));
        const btn = document.getElementById('profileBtn');
        if (!btn) {
            console.warn('[Profile] Botão #profileBtn não encontrado');
            return;
        }
        const isLoggedIn = Boolean(loadProfileName());
        if (!isLoggedIn) {
            btn.setAttribute('data-profile-custom', 'true');
            btn.innerHTML = `<iconify-icon class="profile-login-icon" icon="fluent:arrow-enter-20-regular" aria-hidden="true"></iconify-icon> <span>${t('onboarding_login_button')}</span>`;
            btn.removeAttribute('aria-haspopup');
            btn.setAttribute('aria-expanded', 'false');
            const menu = document.getElementById('profileHeaderMenu');
            if (menu) menu.hidden = true;
            btn.closest('.profile-header-dropdown')?.classList.remove('profile-menu-open');
            btn.style.cssText =
                'display: inline-flex; align-items: center; gap: 0.4rem;' +
                'padding: 6px 16px; background: var(--accent-purple, var(--com-accent-purple));' +
                'color: #fff !important; border-radius: 8px; font-weight: 600;' +
                'font-size: 0.85rem; cursor: pointer; border: none;' +
                'transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);' +
                'text-decoration: none; white-space: nowrap; box-shadow: none; min-height: 44px;';
            return;
        }
        const avatar = getUserAvatar();
        const name = loadProfileName();
        const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

        btn.setAttribute('data-profile-custom', 'true');
        btn.setAttribute('aria-haspopup', 'menu');
        btn.innerHTML = '';

        if (avatar) {
            const img = document.createElement('img');
            img.src = avatar;
            img.alt = t('profile');
            img.className = 'profile-button-avatar';
            btn.appendChild(img);
        } else {
            const span = document.createElement('span');
            span.textContent = initials;
            span.className = 'profile-initials profile-button-initials';
            btn.appendChild(span);
        }

        const textNode = document.createTextNode(' ' + t('profile'));
        btn.appendChild(textNode);
        const chevron = document.createElement('i');
        chevron.className = 'fas fa-chevron-down header-dropdown-chevron';
        chevron.setAttribute('aria-hidden', 'true');
        btn.appendChild(chevron);
        btn.style.cssText =
            'display: inline-flex; align-items: center; gap: 0.4rem;' +
            'padding: 6px 16px 6px 10px; background: var(--accent-purple, var(--com-accent-purple));' +
            'color: #fff !important; border-radius: 8px; font-weight: 600;' +
            'font-size: 0.85rem; cursor: pointer; border: none;' +
            'transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);' +
            'text-decoration: none; white-space: nowrap; box-shadow: none; min-height: 44px;';

        console.log('[Profile] Botão de perfil atualizado');
    }

    // ========== INDICADOR DE SENHA ==========
    function showPasswordSavedIndicator(saved) {
        const container = document.getElementById('profilePassword');
        if (!container) return;
        const parent = container.closest('.profile-user-section');
        if (!parent) return;
        let indicator = parent.querySelector('.password-saved-indicator');
        if (!indicator) {
            indicator = document.createElement('div');
            indicator.className = 'password-saved-indicator';
            indicator.style.cssText = 'margin-top:0.3rem;font-size:0.8rem;display:flex;align-items:center;gap:0.4rem;';
            parent.appendChild(indicator);
        }
        if (saved) {
            indicator.innerHTML = '<i class="fas fa-check-circle" style="color:#22c55e;"></i> <span style="color:var(--text-secondary);">' + t('profile_password_saved_indicator') + '</span>';
            indicator.style.display = 'flex';
        } else {
            indicator.innerHTML = '<i class="fas fa-exclamation-circle" style="color:#f59e0b;"></i> <span style="color:var(--text-secondary);">' + t('profile_no_password_saved') + '</span>';
            indicator.style.display = 'flex';
        }
    }

    // ========== ESTATÍSTICAS DOS CURSOS ==========
    function getCourseExamStats(courseId) {
        let points = 0;
        let attempts = 0;
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (!key || !key.startsWith(`ulivre_discipline_exam_${courseId}_`)) continue;
            try {
                const state = JSON.parse(localStorage.getItem(key));
                if (!state || !state.attempted) continue;
                points += Number(state.score) || 0;
                attempts += 1;
            } catch (_) {}
        }
        try {
            const finalExam = JSON.parse(localStorage.getItem(`ulivre_final_exam_${courseId}`) || 'null');
            if (finalExam?.attempted) {
                points += Number(finalExam.score) || 0;
                attempts += 1;
            }
        } catch (_) {}
        return { points, attempts };
    }

    function getFinalCertificates() {
        const certificates = [];
        const matricula = getMatricula();
        const isTestAdmin = matricula === TEST_ADMIN_MATRICULA;
        if ((!isTestAdmin && localStorage.getItem('ulivre_authenticated_session') !== 'true') || !loadProfileName() || !matricula) return certificates;
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (!key?.startsWith('ulivre_final_exam_')) continue;
            const courseId = key.slice('ulivre_final_exam_'.length);
            try {
                const result = JSON.parse(localStorage.getItem(key) || 'null');
                if (result?.passed) certificates.push({ courseId, ...result });
            } catch (_) {}
        }
        if (getMatricula() === TEST_ADMIN_MATRICULA) {
            const existingCourses = new Set(certificates.map(certificate => certificate.courseId));
            getAllCoursesProgress().forEach(course => {
                if (existingCourses.has(course.id)) return;
                certificates.push({
                    courseId: course.id,
                    courseName: course.name,
                    courseLevel: getCertificateCourseLevel(course.id),
                    score: '-',
                    total: '-',
                    percent: 100,
                    passed: true,
                    attempted: true,
                    adminTest: true,
                    finishedAt: new Date().toISOString()
                });
            });
        }
        return certificates.sort((first, second) => String(second.finishedAt || '').localeCompare(String(first.finishedAt || '')));
    }

    function getCertificateCourseLevel(courseId) {
        const languageCourses = new Set(['espanhol', 'espanhol-ingles', 'ingles', 'japones', 'japones-ingles', 'portugues-brasileiro']);
        const postCourses = new Set(['ciencia_de_dados', 'computacao_grafica', 'cybersecurity', 'desenvolvimento_web', 'devops', 'embarcados']);
        if (courseId === 'enem' || courseId === 'espcex') return 'ensino-medio';
        if (languageCourses.has(courseId)) return 'idiomas';
        if (postCourses.has(courseId)) return 'pos-graduacao';
        return 'graduacao';
    }

    function getCertificateCourseType(certificate) {
        return certificate.courseType || COURSE_TYPES[certificate.courseId] || '';
    }

    async function getCertificateCompletion(certificate) {
        if (typeof window.getCourseCertificateSummary !== 'function') return t('profile_not_available');
        try {
            const summary = await window.getCourseCertificateSummary(certificate.courseId);
            if (!summary.totalMinutes && !summary.disciplineCount) return t('profile_not_available');
            const hours = Math.floor(summary.totalMinutes / 60);
            const minutes = summary.totalMinutes % 60;
            const duration = hours ? `${hours}h${minutes ? ` ${minutes}min` : ''}` : `${minutes}min`;
            return `${duration} · ${summary.disciplineCount} ${t('profile_certificate_disciplines')}`;
        } catch (_) {
            return t('profile_not_available');
        }
    }

    function getCertificateLevelLabel(certificate) {
        const courseLevel = certificate.courseLevel || getCertificateCourseLevel(certificate.courseId);
        const levelLabel = ({
            graduacao: t('graduacao'),
            'pos-graduacao': t('pos_graduacao'),
            'ensino-medio': t('ensino_medio'),
            idiomas: t('idiomas')
        }[courseLevel] || courseLevel);
        if (courseLevel !== 'graduacao') return levelLabel;
        const typeLabel = ({
            bacharelado: t('profile_bacharelado'),
            licenciatura: t('profile_licenciatura'),
            tecnologo: t('profile_tecnologo')
        }[getCertificateCourseType(certificate)]);
        return typeLabel ? `${levelLabel} - ${typeLabel}` : levelLabel;
    }

    function escapeCertificateText(value) {
        return escapeHtml(String(value || ''));
    }

    function getCertificateLogoUrl() {
        return PROFILE_LOGO_URL;
    }

    async function buildCertificateMarkup(certificate) {
        const name = loadProfileName() || t('profile_not_available');
        const matricula = getMatricula();
        if (localStorage.getItem('ulivre_onboarding_complete') === 'true' && loadProfileName() && matricula) {
            localStorage.setItem('ulivre_authenticated_session', 'true');
        }
        const userNumber = getUserNumber();
        const courseName = getCertificateCourseName(certificate);
        const level = certificate.courseLevel || certificate.courseId ? getCertificateLevelLabel(certificate) : t('profile_not_available');
        const currentLanguage = window.getCurrentLanguage?.();
        const date = certificate.finishedAt ? new Date(certificate.finishedAt).toLocaleDateString(currentLanguage === 'en' ? 'en-US' : currentLanguage === 'es' ? 'es-ES' : 'pt-BR') : t('profile_not_available');
        const result = certificate.adminTest ? t('profile_test_certificate') : `${certificate.score}/${certificate.total} (${certificate.percent}%)`;
        const completion = await getCertificateCompletion(certificate);
        return `<div class="certificate-seal"><i class="fas fa-award"></i></div><p class="certificate-kicker">${escapeCertificateText(t('profile_certificate'))}</p><img class="certificate-logo" src="${escapeCertificateText(getCertificateLogoUrl())}" alt="Universidade Livre"><p>${escapeCertificateText(t('profile_certificate_text'))}</p><h3>${escapeCertificateText(courseName)}</h3><p>${escapeCertificateText(level)}</p><p class="certificate-certificate-note">${escapeCertificateText(t('profile_certificate_completed'))}</p><div class="certificate-details"><div class="certificate-holder"><p><strong>${escapeCertificateText(t('profile_name'))}</strong><span>${escapeCertificateText(name)}</span></p><p><strong>${escapeCertificateText(t('profile_matricula'))}</strong><span>${escapeCertificateText(matricula)}</span></p><p><strong>${escapeCertificateText(t('profile_certificate_date'))}</strong><span>${escapeCertificateText(date)}</span></p></div><div class="certificate-result"><p><strong>${escapeCertificateText(t('profile_certificate_result'))}</strong><span>${escapeCertificateText(result)}</span></p><p><strong>${escapeCertificateText(t('profile_certificate_completion'))}</strong><span>${escapeCertificateText(completion)}</span></p><p><strong>${escapeCertificateText(t('profile_user_number'))}</strong><span>${escapeCertificateText(userNumber)}</span></p></div></div><p class="certificate-disclaimer">${escapeCertificateText(t('profile_certificate_disclaimer'))}</p>`;
    }

    async function openCertificate(certificate) {
        if (localStorage.getItem('userMatricula') !== TEST_ADMIN_MATRICULA && localStorage.getItem('ulivre_authenticated_session') !== 'true') {
            showToast(t('profile_login_required'), 'error');
            return;
        }
        const modal = document.getElementById('certificateModal');
        const preview = document.getElementById('certificatePreview');
        const download = document.getElementById('downloadCertificateBtn');
        if (!modal || !preview) return;
        preview.innerHTML = await buildCertificateMarkup(certificate);
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        download?.replaceWith(download.cloneNode(true));
        document.getElementById('downloadCertificateBtn')?.addEventListener('click', () => downloadCertificate(certificate, 'png'));
        document.getElementById('downloadCertificatePdfBtn')?.addEventListener('click', () => downloadCertificate(certificate, 'pdf'));
    }

    function closeCertificate() {
        const modal = document.getElementById('certificateModal');
        if (modal) {
            modal.hidden = true;
            modal.setAttribute('aria-hidden', 'true');
        }
    }

    async function downloadCertificate(certificate, format = 'png') {
        const width = 1600;
        const height = 1131;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        try {
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Canvas 2D indisponível');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, width, height);
            context.strokeStyle = '#10b981';
            context.lineWidth = 16;
            context.strokeRect(8, 8, width - 16, height - 16);
            context.strokeStyle = '#d1fae5';
            context.lineWidth = 6;
            context.strokeRect(28, 28, width - 56, height - 56);

            const centerText = (text, y, font, color = '#172033') => {
                context.font = font;
                context.fillStyle = color;
                context.textAlign = 'center';
                context.fillText(String(text), width / 2, y);
            };
            const wrapText = (text, x, y, maxWidth, lineHeight) => {
                const words = String(text).split(' ');
                let line = '';
                words.forEach(word => {
                    const candidate = line ? `${line} ${word}` : word;
                    if (context.measureText(candidate).width > maxWidth && line) {
                        context.fillText(line, x, y);
                        line = word;
                        y += lineHeight;
                    } else line = candidate;
                });
                if (line) context.fillText(line, x, y);
                return y;
            };

            context.beginPath();
            context.arc(width / 2, 125, 39, 0, Math.PI * 2);
            context.fillStyle = '#10b981';
            context.fill();
            context.strokeStyle = '#d1fae5';
            context.lineWidth = 7;
            context.stroke();
            centerText('*', 137, 'bold 42px Georgia', '#ffffff');

            const logoUrl = getCertificateLogoUrl();
            try {
                const response = await fetch(logoUrl);
                if (!response.ok) throw new Error(`Logo request failed with status ${response.status}`);
                const logoBlob = await response.blob();
                const logoUrlObject = URL.createObjectURL(logoBlob);
                const logo = await new Promise((resolve, reject) => {
                    const image = new Image();
                    image.onload = () => resolve(image);
                    image.onerror = reject;
                    image.src = logoUrlObject;
                });
                context.drawImage(logo, width / 2 - 150, 175, 300, 120);
                URL.revokeObjectURL(logoUrlObject);
            } catch (_) {}

            const name = loadProfileName() || t('profile_not_available');
            const courseName = getCertificateCourseName(certificate);
            const level = certificate.courseLevel || certificate.courseId ? getCertificateLevelLabel(certificate) : t('profile_not_available');
            const currentLanguage = window.getCurrentLanguage?.();
            const date = certificate.finishedAt ? new Date(certificate.finishedAt).toLocaleDateString(currentLanguage === 'en' ? 'en-US' : currentLanguage === 'es' ? 'es-ES' : 'pt-BR') : t('profile_not_available');
            const result = certificate.adminTest ? t('profile_test_certificate') : `${certificate.score}/${certificate.total} (${certificate.percent}%)`;
            const completion = await getCertificateCompletion(certificate);
            centerText(t('profile_certificate'), 345, 'bold 20px Georgia', '#047857');
            centerText(t('profile_certificate_text'), 405, '22px Georgia');
            centerText(courseName, 465, 'bold 38px Georgia', '#047857');
            centerText(level, 510, '22px Georgia');
            centerText(t('profile_certificate_completed'), 550, '22px Georgia', '#374151');
            context.strokeStyle = '#a7f3d0';
            context.lineWidth = 2;
            context.beginPath();
            context.moveTo(200, 590);
            context.lineTo(1400, 590);
            context.stroke();
            context.textAlign = 'left';
            context.font = 'bold 16px Georgia';
            context.fillStyle = '#047857';
            context.fillText(t('profile_name').toUpperCase(), 240, 645);
            context.fillText(t('profile_matricula').toUpperCase(), 240, 725);
            context.fillText(t('profile_certificate_date').toUpperCase(), 240, 805);
            context.fillText(t('profile_certificate_result').toUpperCase(), 900, 645);
            context.fillText(t('profile_certificate_completion').toUpperCase(), 900, 725);
            context.fillText(t('profile_user_number').toUpperCase(), 900, 805);
            context.font = '23px Georgia';
            context.fillStyle = '#172033';
            context.fillText(name, 240, 675);
            context.fillText(getMatricula(), 240, 755);
            context.fillText(date, 240, 835);
            context.fillText(result, 900, 675);
            context.fillText(completion, 900, 755);
            context.fillText(getUserNumber(), 900, 835);
            context.fillStyle = '#f0fdf4';
            context.fillRect(0, 1050, width, 81);
            context.fillStyle = '#6b7280';
            context.font = '15px Georgia';
            context.textAlign = 'center';
            wrapText(t('profile_certificate_disclaimer'), width / 2, 1085, 1450, 20);

            const imageDataUrl = canvas.toDataURL('image/jpeg', 0.92);
            const fileData = format === 'pdf' ? createCertificatePdf(imageDataUrl, width, height) : await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG vazio')), 'image/png'));
            const link = document.createElement('a');
            link.href = URL.createObjectURL(fileData);
            const courseFileName = String(certificate.courseName || certificate.courseId)
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '') || 'curso';
            const certificateFileLabel = String(t('profile_certificate') || 'Certificate')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '') || 'certificate';
            link.download = `${certificateFileLabel}-${courseFileName}-(Universidade Livre).${format}`;
            link.click();
            URL.revokeObjectURL(link.href);
        } catch (error) {
            console.error(`[Profile] Não foi possível gerar o ${format.toUpperCase()} do certificado:`, error);
            showToast(t('profile_certificate_download_error'), 'error');
        }
    }

    function createCertificatePdf(imageDataUrl, width, height) {
        const jpegData = atob(imageDataUrl.split(',')[1]);
        const imageBytes = new Uint8Array(jpegData.length);
        for (let index = 0; index < jpegData.length; index++) imageBytes[index] = jpegData.charCodeAt(index);
        const encoder = new TextEncoder();
        const chunks = [];
        const offsets = [0];
        let byteLength = 0;
        const addText = text => {
            const bytes = encoder.encode(text);
            chunks.push(bytes);
            byteLength += bytes.length;
        };
        addText('%PDF-1.4\n');
        const addObject = (number, body) => {
            offsets[number] = byteLength;
            addText(`${number} 0 obj\n${body}\nendobj\n`);
        };
        addObject(1, '<< /Type /Catalog /Pages 2 0 R >>');
        addObject(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
        addObject(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Image 5 0 R >> >> /Contents 4 0 R >>');
        const pageStream = 'q\n842 0 0 595 0 0 cm\n/Image Do\nQ\n';
        addObject(4, `<< /Length ${pageStream.length} >>\nstream\n${pageStream}endstream`);
        offsets[5] = byteLength;
        addText(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`);
        chunks.push(imageBytes);
        byteLength += imageBytes.length;
        addText('\nendstream\nendobj\n');
        const xrefOffset = byteLength;
        addText(`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
        return new Blob(chunks, { type: 'application/pdf' });
    }

    function renderCertificates() {
        const container = document.getElementById('profileCertificatesList');
        if (!container) return;
        const certificates = getFinalCertificates();
        container.innerHTML = certificates.length ? certificates.map((certificate, index) => `<article class="profile-certificate-item"><div><strong>${escapeCertificateText(getCertificateCourseName(certificate))}</strong><small>${escapeCertificateText(certificate.courseLevel || '')} · ${certificate.adminTest ? escapeCertificateText(t('profile_test_certificate')) : `${certificate.percent}%`}</small></div><button type="button" class="btn-secondary profile-open-certificate" data-certificate-index="${index}"><i class="fas fa-eye"></i> ${escapeCertificateText(t('profile_certificate_view'))}</button></article>`).join('') : `<p>${escapeCertificateText(t('profile_no_certificates'))}</p>`;
        container.querySelectorAll('.profile-open-certificate').forEach(button => button.addEventListener('click', () => openCertificate(certificates[Number(button.dataset.certificateIndex)])));
    }

    function calculateCourseStats(watchedMap, courseId) {
        const totalVideos = watchedMap.length;
        const watchedVideos = watchedMap.filter(v => v === true).length;
        const completedLessons = Math.floor(watchedVideos / 5);
        const completedDisciplines = Math.floor(watchedVideos / 25);
        const lessonPoints = (watchedVideos * 10) + (completedLessons * 50) + (completedDisciplines * 200);
        const examStats = getCourseExamStats(courseId);
        return {
            totalVideos,
            watchedVideos,
            completedLessons,
            completedDisciplines,
            lessonPoints,
            examPoints: examStats.points,
            examAttempts: examStats.attempts,
            points: lessonPoints + examStats.points,
            progressPercent: totalVideos ? Math.round((watchedVideos / totalVideos) * 100) : 0
        };
    }

    function getAllCoursesProgress() {
        const courses = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('ulivre_course_')) {
                const courseId = key.replace('ulivre_course_', '');
                try {
                    const data = JSON.parse(localStorage.getItem(key));
                    if (data && data.watchedMap) {
                        const stats = calculateCourseStats(data.watchedMap, courseId);
                        const name = getCourseName(courseId);
                        courses.push({ id: courseId, name, stats, data });
                    }
                } catch (_) {}
            }
        }
        return courses;
    }

    function formatExamDuration(milliseconds) {
        const seconds = Math.max(0, Math.round(Number(milliseconds) / 1000));
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return `${minutes}min ${String(remainingSeconds).padStart(2, '0')}s`;
    }

    function formatStudyHours(seconds) {
        const minutes = Math.max(0, Math.round(Number(seconds || 0) / 60));
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = minutes % 60;
        return hours ? `${hours}h${remainingMinutes ? ` ${remainingMinutes}min` : ''}` : `${remainingMinutes}min`;
    }

    function normalizeTranscriptKey(value) {
        return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    }

    function isTranscriptAdmin() {
        return getMatricula() === TEST_ADMIN_MATRICULA;
    }

    function getTranscriptExam(courseId, disciplineName) {
        try {
            return JSON.parse(localStorage.getItem(`ulivre_discipline_exam_${courseId}_${normalizeTranscriptKey(disciplineName)}`) || 'null') || {};
        } catch (_) {
            return {};
        }
    }

    function getTranscriptDisciplineTime(times, courseId, disciplineName) {
        const sources = [times.discipline, times.practice, times.bibliography];
        return sources.reduce((total, source) => total + Number(source?.[courseId]?.[disciplineName]?.totalTime || 0), 0);
    }

    async function getCourseTranscript(course) {
        const source = await window.getCourseTranscriptData?.(course.id);
        if (!source) return null;
        const watchedMap = course.data?.watchedMap || [];
        const times = window.CursorTimeset?.getCourseSpecificData(course.id) || {};
        let videoIndex = 0;
        const stages = source.stages.map((stage, stageIndex) => {
            const disciplines = stage.disciplines.map(discipline => {
                const watchedCount = watchedMap.slice(videoIndex, videoIndex + discipline.lessonCount).filter(Boolean).length;
                videoIndex += discipline.lessonCount;
                const storedExam = getTranscriptExam(course.id, discipline.name);
                const exam = storedExam.attempted || !isTranscriptAdmin() ? storedExam : (() => {
                    const score = Math.floor(7 + Math.random() * 4);
                    return { score, total: 10, percent: score * 10, passed: true, attempted: true };
                })();
                return {
                    ...discipline,
                    watchedCount,
                    watched: discipline.lessonCount > 0 && watchedCount === discipline.lessonCount,
                    exam,
                    passed: Boolean(exam.passed) || isTranscriptAdmin(),
                    studySeconds: getTranscriptDisciplineTime(times, course.id, discipline.name)
                };
            });
            return {
                ...stage,
                stageIndex,
                disciplines,
                completed: disciplines.length > 0 && disciplines.every(discipline => discipline.watched && discipline.passed),
                totalMinutes: disciplines.reduce((total, discipline) => total + discipline.totalMinutes, 0),
                studySeconds: disciplines.reduce((total, discipline) => total + discipline.studySeconds, 0)
            };
        });
        return {
            ...course,
            stages,
            totalMinutes: stages.reduce((total, stage) => total + stage.totalMinutes, 0),
            studySeconds: stages.reduce((total, stage) => total + stage.studySeconds, 0)
        };
    }

    function isFullTranscriptAvailable(transcript) {
        if (isTranscriptAdmin()) return true;
        try {
            const finalExam = JSON.parse(localStorage.getItem(`ulivre_final_exam_${transcript.id}`) || 'null');
            return transcript.stages.length > 0 && transcript.stages.every(stage => stage.completed) && Boolean(finalExam?.passed);
        } catch (_) {
            return false;
        }
    }

    function formatTranscriptDuration(minutes) {
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = minutes % 60;
        return hours ? `${hours}h${remainingMinutes ? ` ${remainingMinutes}min` : ''}` : `${remainingMinutes}min`;
    }

    function getTranscriptAverage(stages) {
        const results = stages.flatMap(stage => stage.disciplines.map(discipline => Number(discipline.exam.percent)).filter(Number.isFinite));
        return results.length ? (results.reduce((total, value) => total + value, 0) / results.length).toFixed(1) : '0.0';
    }

    function getTranscriptPoints(stages) {
        return stages.reduce((result, stage) => stage.disciplines.reduce((stageResult, discipline) => {
            stageResult.score += Number(discipline.exam.score) || 0;
            stageResult.total += Number(discipline.exam.total) || 0;
            return stageResult;
        }, result), { score: 0, total: 0 });
    }

    function getTranscriptStageLabel(stage) {
        const name = String(stage.name || '').replace(/^\s*\d+\s*[ªº]?\s*etapa\s*[·:-]?\s*/i, '');
        return `${t('profile_transcript_stage')} ${stage.stageIndex} · ${name || stage.name}`;
    }

    function getProfileCountryLabel() {
        const country = getProfileCountry();
        if (!country) return '';
        try {
            const currentLanguage = window.getCurrentLanguage?.();
            const locale = currentLanguage === 'en' ? 'en' : currentLanguage === 'es' ? 'es' : 'pt-BR';
            return new Intl.DisplayNames([locale], { type: 'region' }).of(country) || country;
        } catch (_) {
            return country;
        }
    }

    function renderTranscriptStages(transcript) {
        const container = document.getElementById('profileTranscriptStages');
        if (!container || !transcript) return;
        const releasedStages = transcript.stages.filter(stage => stage.completed || isTranscriptAdmin());
        if (!releasedStages.length) {
            container.innerHTML = `<p class="profile-transcript-empty">${escapeHtml(t('profile_transcript_locked'))}</p>`;
            return;
        }
        const fullButton = isFullTranscriptAvailable(transcript) ? `<button type="button" class="btn-secondary profile-view-transcript"><i class="fas fa-eye"></i> ${escapeHtml(t('profile_transcript_view_full'))}</button>` : '';
        container.innerHTML = `<div class="profile-transcript-heading"><div><strong>${escapeHtml(transcript.name)}</strong><small>${escapeHtml(t('profile_transcript_course_total'))}: ${formatTranscriptDuration(transcript.totalMinutes)} · ${escapeHtml(t('profile_transcript_studied'))}: ${formatStudyHours(transcript.studySeconds)} · ${escapeHtml(t('profile_transcript_points'))}: ${getTranscriptPoints(releasedStages).score}/${getTranscriptPoints(releasedStages).total} · ${escapeHtml(t('profile_transcript_exam_average'))}: ${getTranscriptAverage(releasedStages)}%</small></div><span>${releasedStages.length}/${transcript.stages.length} ${escapeHtml(t('profile_transcript_stages'))}</span></div><div class="profile-transcript-stage-grid">${releasedStages.map((stage, index) => { const points = getTranscriptPoints([stage]); return `<article class="profile-transcript-stage"><header><div><strong>${escapeHtml(getTranscriptStageLabel(stage))}</strong><small>${escapeHtml(t('profile_transcript_stage_total'))}: ${formatTranscriptDuration(stage.totalMinutes)} · ${escapeHtml(t('profile_transcript_average'))}: ${getTranscriptAverage([stage])}% · ${escapeHtml(t('profile_transcript_points'))}: ${points.score}/${points.total} · ${escapeHtml(t('profile_transcript_studied'))}: ${formatStudyHours(stage.studySeconds)}</small></div><span class="profile-transcript-approved"><i class="fas fa-check-circle"></i> ${escapeHtml(t('profile_transcript_released'))}</span></header><div class="profile-transcript-disciplines">${stage.disciplines.map(discipline => `<div class="profile-transcript-discipline"><strong>${escapeHtml(discipline.name)}</strong><span>${escapeHtml(t('profile_transcript_discipline_total'))}: ${formatTranscriptDuration(discipline.totalMinutes)} · ${escapeHtml(t('profile_transcript_studied'))}: ${formatStudyHours(discipline.studySeconds)}</span><small>${escapeHtml(t('profile_transcript_points'))}: ${discipline.exam.score ?? '-'} / ${discipline.exam.total ?? '-'} · ${escapeHtml(t('profile_transcript_exam_average'))}: ${discipline.exam.percent ?? 0}%</small></div>`).join('')}</div><button type="button" class="btn-secondary profile-view-stage" data-transcript-stage="${index}"><i class="fas fa-eye"></i> ${escapeHtml(t('profile_transcript_view_stage'))}</button></article>`; }).join('')}</div>${fullButton}`;
        container.querySelector('.profile-view-transcript')?.addEventListener('click', () => openTranscript(transcript, releasedStages));
        container.querySelectorAll('.profile-view-stage').forEach(button => button.addEventListener('click', () => openTranscript(transcript, [releasedStages[Number(button.dataset.transcriptStage)]])));
    }

    async function renderTranscript() {
        const coursesContainer = document.getElementById('profileTranscriptCourses');
        if (!coursesContainer) return;
        const courses = await Promise.all(getAllCoursesProgress().map(getCourseTranscript));
        const validCourses = courses.filter(Boolean);
        coursesContainer.innerHTML = validCourses.length ? validCourses.map((course, index) => {
            const released = course.stages.filter(stage => stage.completed || isTranscriptAdmin()).length;
            return `<button type="button" class="profile-transcript-course${released ? '' : ' locked'}" data-transcript-course="${index}"><i class="fas fa-graduation-cap"></i><strong>${escapeHtml(course.name)}</strong><span>${released}/${course.stages.length} ${escapeHtml(t('profile_transcript_stages'))}</span><small>${released ? t('profile_transcript_click') : t('profile_transcript_locked_short')}</small></button>`;
        }).join('') : `<p class="profile-transcript-empty">${escapeHtml(t('profile_transcript_no_courses'))}</p>`;
        coursesContainer.querySelectorAll('[data-transcript-course]').forEach(button => button.addEventListener('click', () => {
            const transcript = validCourses[Number(button.dataset.transcriptCourse)];
            if (!transcript?.stages.some(stage => stage.completed || isTranscriptAdmin())) return;
            const transcriptPanel = button.closest('.profile-transcript');
            if (transcriptPanel?.dataset.selectedCourse === button.dataset.transcriptCourse) {
                document.getElementById('profileTranscriptStages').innerHTML = '';
                transcriptPanel.dataset.selectedCourse = '';
                button.classList.remove('selected');
                return;
            }
            renderTranscriptStages(transcript);
            document.querySelectorAll('.profile-transcript-course').forEach(item => item.classList.remove('selected'));
            button.classList.add('selected');
            button.closest('.profile-transcript')?.classList.add('has-selection');
            button.closest('.profile-transcript').dataset.selectedCourse = button.dataset.transcriptCourse;
            button.closest('.profile-transcript')._transcript = transcript;
        }));
        document.getElementById('profileTranscriptStages').innerHTML = '';
        coursesContainer.closest('.profile-transcript')?.setAttribute('data-selected-course', '');
    }

    let activeTranscript = null;

    function buildTranscriptMarkup(transcript, selectedStages) {
        const stages = selectedStages || transcript.stages.filter(stage => stage.completed || isTranscriptAdmin());
        const isStageTranscript = stages.length === 1;
        const title = isStageTranscript ? t('profile_transcript_stage') : t('profile_transcript_full_course');
        const averageLabel = isStageTranscript ? t('profile_transcript_average') : t('profile_transcript_total_average');
        const totalMinutes = isStageTranscript ? stages[0].totalMinutes : transcript.totalMinutes;
        const studySeconds = isStageTranscript ? stages[0].studySeconds : transcript.studySeconds;
        const points = getTranscriptPoints(stages);
        const gender = getProfileGender();
        const country = getProfileCountryLabel();
        return `<div class="transcript-sheet"><div class="transcript-sheet-header"><span>${escapeHtml(t('profile_transcript'))}</span></div><img class="transcript-sheet-logo" src="${escapeCertificateText(getCertificateLogoUrl())}" alt="Universidade Livre"><small class="transcript-sheet-user-meta">${escapeHtml(loadProfileName() || t('profile_not_available'))} · ${escapeHtml(t('profile_matricula'))} ${escapeHtml(getMatricula())}${gender ? ` · ${escapeHtml(t('profile_gender'))} ${escapeHtml(gender)}` : ''}${country ? ` · ${escapeHtml(t('profile_country'))} ${escapeHtml(country)}` : ''}</small><div class="transcript-sheet-summary"><strong>${escapeHtml(transcript.name)}</strong><span>${escapeHtml(title)}</span><span>${escapeHtml(t('profile_transcript_total'))}: ${formatTranscriptDuration(totalMinutes)}</span><span>${escapeHtml(averageLabel)}: ${getTranscriptAverage(stages)}%</span><span>${escapeHtml(t('profile_transcript_points'))}: ${points.score}/${points.total}</span><span>${escapeHtml(t('profile_transcript_studied'))}: ${formatStudyHours(studySeconds)}</span></div>${stages.map(stage => { const stagePoints = getTranscriptPoints([stage]); return `<section><h4>${escapeHtml(getTranscriptStageLabel(stage))} <small>${formatTranscriptDuration(stage.totalMinutes)}${isStageTranscript ? ` · ${escapeHtml(t('profile_transcript_average'))}: ${getTranscriptAverage([stage])}% · ${escapeHtml(t('profile_transcript_points'))}: ${stagePoints.score}/${stagePoints.total}` : ''}</small></h4>${stage.disciplines.map(discipline => `<div class="transcript-sheet-row"><strong>${escapeHtml(discipline.name)}</strong><span>${escapeHtml(t('profile_transcript_points'))}: ${discipline.exam.score ?? '-'} / ${discipline.exam.total ?? '-'}</span><span>${escapeHtml(t('profile_transcript_exam_average'))}: ${discipline.exam.percent ?? 0}%</span><span>${formatTranscriptDuration(discipline.totalMinutes)}</span></div>`).join('')}</section>`; }).join('')}</div>`;
    }

    async function openTranscript(transcript, selectedStages) {
        if (!transcript) return;
        activeTranscript = transcript;
        activeTranscript.selectedStages = selectedStages;
        activeTranscript.isStageTranscript = selectedStages?.length === 1;
        activeTranscript.stageNumber = activeTranscript.isStageTranscript ? transcript.stages.indexOf(selectedStages[0]) + 1 : null;
        const preview = document.getElementById('transcriptPreview');
        const modal = document.getElementById('transcriptModal');
        if (!preview || !modal) return;
        preview.innerHTML = buildTranscriptMarkup(transcript, selectedStages);
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
    }

    function closeTranscript() {
        const modal = document.getElementById('transcriptModal');
        if (modal) {
            modal.hidden = true;
            modal.setAttribute('aria-hidden', 'true');
        }
    }

    async function downloadTranscript(format = 'png') {
        if (!activeTranscript) return;
        const width = 1600;
        const releasedStages = activeTranscript.selectedStages || activeTranscript.stages.filter(stage => stage.completed || isTranscriptAdmin());
        const height = Math.max(1131, 520 + releasedStages.reduce((total, stage) => total + 130 + stage.disciplines.length * 58, 0));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) return;
        context.fillStyle = '#f8fafc';
        context.fillRect(0, 0, width, height);
        context.fillStyle = '#047857';
        context.textAlign = 'left';
        context.font = 'bold 44px Georgia';
        try {
            const response = await fetch(getCertificateLogoUrl());
            const logoBlob = await response.blob();
            const logoUrl = URL.createObjectURL(logoBlob);
            const logo = await new Promise((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve(image);
                image.onerror = reject;
                image.src = logoUrl;
            });
            context.drawImage(logo, 100, 82, 300, 125);
            URL.revokeObjectURL(logoUrl);
        } catch (_) {}
        context.fillText(t('profile_transcript'), 100, 78);
        context.font = '24px Georgia';
        context.fillStyle = '#172033';
        context.fillText(`${loadProfileName() || t('profile_not_available')} · ${t('profile_matricula')} ${getMatricula()}${getProfileGender() ? ` · ${t('profile_gender')} ${getProfileGender()}` : ''}${getProfileCountryLabel() ? ` · ${t('profile_country')} ${getProfileCountryLabel()}` : ''}`, 100, 245);
        let y = 320;
        context.fillStyle = '#172033';
        context.font = 'bold 32px Georgia';
        context.fillText(activeTranscript.name, 100, y);
        context.font = '22px Georgia';
        const isStageTranscript = activeTranscript.selectedStages?.length === 1;
        const selectedStages = activeTranscript.selectedStages || activeTranscript.stages.filter(stage => stage.completed || isTranscriptAdmin());
        const transcriptTotalMinutes = isStageTranscript ? selectedStages[0].totalMinutes : activeTranscript.totalMinutes;
        const transcriptStudySeconds = isStageTranscript ? selectedStages[0].studySeconds : activeTranscript.studySeconds;
        const transcriptPoints = getTranscriptPoints(selectedStages);
        context.fillText(`${t('profile_transcript_total')}: ${formatTranscriptDuration(transcriptTotalMinutes)} · ${isStageTranscript ? t('profile_transcript_average') : t('profile_transcript_total_average')}: ${getTranscriptAverage(selectedStages)}% · ${t('profile_transcript_points')}: ${transcriptPoints.score}/${transcriptPoints.total} · ${t('profile_transcript_studied')}: ${formatStudyHours(transcriptStudySeconds)}`, 100, y + 42);
        y += 115;
        releasedStages.forEach(stage => {
            context.fillStyle = '#d1fae5';
            context.fillRect(80, y - 34, 1440, 58);
            context.fillStyle = '#047857';
            context.font = 'bold 24px Georgia';
            const stagePoints = getTranscriptPoints([stage]);
            context.fillText(`${getTranscriptStageLabel(stage)} · ${formatTranscriptDuration(stage.totalMinutes)}${isStageTranscript ? ` · ${t('profile_transcript_average')}: ${getTranscriptAverage([stage])}% · ${t('profile_transcript_points')}: ${stagePoints.score}/${stagePoints.total}` : ''}`, 105, y + 3);
            y += 72;
            context.font = 'bold 19px Georgia';
            context.fillStyle = '#374151';
            stage.disciplines.forEach(discipline => {
                context.fillText(discipline.name, 120, y);
                context.font = '19px Georgia';
                context.fillText(`${t('profile_transcript_points')}: ${discipline.exam.score ?? '-'} / ${discipline.exam.total ?? '-'} · ${discipline.exam.percent ?? 0}% · ${formatTranscriptDuration(discipline.totalMinutes)}`, 900, y);
                context.font = 'bold 19px Georgia';
                y += 52;
            });
            y += 35;
        });
        const imageDataUrl = canvas.toDataURL('image/jpeg', 0.92);
        const fileData = format === 'pdf' ? createCertificatePdf(imageDataUrl, width, height) : await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Boletim vazio')), 'image/png'));
        const link = document.createElement('a');
        const objectUrl = URL.createObjectURL(fileData);
        link.href = objectUrl;
        const stageLabel = activeTranscript.isStageTranscript ? `-etapa-${activeTranscript.stageNumber}` : '-completo';
        link.download = `boletim-${normalizeTranscriptKey(activeTranscript.name)}${stageLabel}.${format === 'pdf' ? 'pdf' : 'png'}`;
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
            URL.revokeObjectURL(objectUrl);
            link.remove();
        }, 1000);
    }

    function renderExamHistory() {
        const container = document.getElementById('profileExamDetails');
        if (!container) return;
        const courses = getAllCoursesProgress();
        const history = getExamHistory(courses.map(course => course.id));
        if (!history.length) {
            container.innerHTML = `<p>${t('profile_no_exam_details')}</p>`;
            return;
        }
        container.innerHTML = history.map(exam => {
            const currentLanguage = window.getCurrentLanguage?.();
            const locale = currentLanguage === 'en' ? 'en-US' : currentLanguage === 'es' ? 'es-ES' : 'pt-BR';
            const finishedAt = exam.finishedAt ? new Date(exam.finishedAt).toLocaleString(locale) : t('profile_not_available');
            const title = exam.examType === 'final' ? `${exam.courseName} · ${t('profile_final_exam')}` : `${exam.courseName} · ${exam.disciplineName}`;
            return `<article class="profile-exam-item"><strong>${escapeHtml(title)}</strong><span>${exam.score}/${exam.total} ${t('profile_exam_correct')} · ${Math.max(0, exam.total - exam.score)} ${t('profile_exam_wrong')} · ${exam.percent}%</span><small>${t('profile_exam_time')}: ${exam.duration} · ${finishedAt}</small></article>`;
        }).join('');
    }

    function renderGameStatus() {
        const container = document.getElementById('profileGameStatus');
        if (!container) return;
        const user = loadProfileName() || 'Jogador';
        const readScore = (key) => {
            try {
                const scores = JSON.parse(localStorage.getItem(key) || '{}');
                return scores[user] || {};
            } catch (_) {
                return {};
            }
        };
        const rawScore = (key) => readScore(key);
        const bitcoinScore = (() => {
            try {
                const score = JSON.parse(localStorage.getItem('ulivre_bitcoin_stats') || '{}');
                return {
                    points: 0,
                    wins: Number(score.wins) || 0,
                    draws: 0,
                    losses: Number(score.losses) || 0
                };
            } catch (_) {
                return { points: 0, wins: 0, draws: 0, losses: 0 };
            }
        })();
        const language = window.getCurrentLanguage?.();
        const locale = language === 'en' ? 'en-US' : language === 'es' ? 'es-ES' : 'pt-BR';
        const formatPlaytimeHours = key => {
            const milliseconds = Math.max(0, Number(localStorage.getItem(key)) || 0);
            return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(milliseconds / 3600000);
        };
        const normalizeScore = (score, key) => ({
            points: Number(score.points) || 0,
            wins: Number(score.wins) || 0,
            draws: Number(score.draws) || 0,
            losses: Number(score.losses) || ((key === 'ulivre_hangman_scores' || key === 'ulivre_roulette_wallets' || key === 'ulivre_bicho_wallets' || key === 'ulivre_poker_wallets' || key === 'ulivre_blackjack_wallets' || key === 'ulivre_bacara_wallets' || key === 'ulivre_bingo_wallets') ? Math.max(0, (Number(score.games || score.spins || score.bets || score.hands || score.rounds) || 0) - (Number(score.wins) || 0)) : 0)
        });
        const games = [
            { name: t('games_score_chess'), gameId: 'chess', iconHtml: '<iconify-icon icon="fluent:chess-24-regular" aria-hidden="true"></iconify-icon>', score: normalizeScore(rawScore('ulivre_chess_scores'), 'ulivre_chess_scores') },
            { name: t('games_score_ttt'), gameId: 'tictactoe', iconHtml: '<iconify-icon icon="fluent:table-edit-28-filled" aria-hidden="true"></iconify-icon>', score: normalizeScore(rawScore('ulivre_ttt_scores'), 'ulivre_ttt_scores') },
            { name: t('games_score_impostor'), gameId: 'impostor', iconHtml: '<iconify-icon icon="fluent:incognito-48-filled" aria-hidden="true"></iconify-icon>', score: normalizeScore(rawScore('ulivre_impostor_scores'), 'ulivre_impostor_scores') },
            { name: t('games_score_hangman'), gameId: 'hangman', iconHtml: '<i class="fas fa-font" aria-hidden="true"></i>', score: normalizeScore(rawScore('ulivre_hangman_scores'), 'ulivre_hangman_scores') },
            { name: t('games_score_checkers'), gameId: 'checkers', iconHtml: '⛀', iconClass: 'profile-game-status-glyph', score: normalizeScore(rawScore('ulivre_checkers_scores'), 'ulivre_checkers_scores') },
            { name: t('games_score_roulette'), gameId: 'roulette', iconHtml: '<i class="fas fa-dharmachakra" aria-hidden="true"></i>', score: normalizeScore(rawScore('ulivre_roulette_wallets'), 'ulivre_roulette_wallets') },
            { name: t('games_score_uno'), gameId: 'uno', iconHtml: '<iconify-icon icon="fluent:playing-cards-20-regular" aria-hidden="true"></iconify-icon>', score: normalizeScore(rawScore('ulivre_uno_scores'), 'ulivre_uno_scores') },
            { name: t('games_score_bicho'), gameId: 'bicho', iconHtml: '<i class="fas fa-paw" aria-hidden="true"></i>', score: normalizeScore(rawScore('ulivre_bicho_wallets'), 'ulivre_bicho_wallets') },
            { name: t('games_score_poker'), gameId: 'poker', iconHtml: '♠', iconClass: 'profile-game-status-suit', score: normalizeScore(rawScore('ulivre_poker_wallets'), 'ulivre_poker_wallets') },
            { name: t('games_score_blackjack'), gameId: 'blackjack', iconHtml: '♣', iconClass: 'profile-game-status-suit', score: normalizeScore(rawScore('ulivre_blackjack_wallets'), 'ulivre_blackjack_wallets') },
            { name: t('games_score_bacara'), gameId: 'bacara', iconHtml: '♦', iconClass: 'profile-game-status-suit', score: normalizeScore(rawScore('ulivre_bacara_wallets'), 'ulivre_bacara_wallets') },
            { name: t('games_score_bingo'), gameId: 'bingo', iconHtml: '<iconify-icon icon="fluent:table-add-28-filled" aria-hidden="true"></iconify-icon>', score: normalizeScore(rawScore('ulivre_bingo_wallets'), 'ulivre_bingo_wallets') },
            { name: t('games_score_bitcoin'), gameId: 'bitcoin', iconHtml: '₿', iconClass: 'profile-game-status-bitcoin', score: bitcoinScore },
            { name: t('game_country_life_title'), gameId: 'country-life-meadows', logo: 'country-life-meadows/logo.png', iconClass: 'profile-game-status-image', playtimeHours: formatPlaytimeHours(COUNTRY_LIFE_PLAYTIME_KEY) },
            { name: t('game_buteco_fighting_title'), gameId: 'buteco-fighting', logo: 'buteco-fighting/logo.png', iconClass: 'profile-game-status-logo profile-game-status-buteco', playtimeHours: formatPlaytimeHours(BUTECO_FIGHTING_PLAYTIME_KEY), playtimeKey: BUTECO_FIGHTING_PLAYTIME_KEY },
            { name: t('game_pes6_title'), gameId: 'pes6-web', logo: 'PES6/logo.png', iconClass: 'profile-game-status-logo profile-game-status-pes6', playtimeHours: formatPlaytimeHours(PES6_PLAYTIME_KEY), playtimeKey: PES6_PLAYTIME_KEY }
        ];
        container.innerHTML = games.map(game => {
            const score = game.score;
            const iconContents = game.logo
                ? `<img src="${new URL(game.logo, PROFILE_GAME_ASSETS_URL).href}" alt="" aria-hidden="true">`
                : game.iconHtml;
            const icon = `<span class="profile-game-status-icon ${game.iconClass || ''}" aria-hidden="true">${iconContents}</span>`;
            if (game.playtimeHours !== undefined) {
                const playtimeLabel = game.playtimeKey === BUTECO_FIGHTING_PLAYTIME_KEY
                    ? 'profile_buteco_fighting_playtime'
                    : game.playtimeKey === PES6_PLAYTIME_KEY
                        ? 'profile_pes6_playtime'
                        : 'profile_country_life_playtime';
                return `<article class="profile-game-status-item" data-game="${game.gameId}"><strong>${icon} ${game.name}</strong><span>${t(playtimeLabel, { hours: game.playtimeHours })}</span></article>`;
            }
            const played = (Number(score.wins) || 0) + (Number(score.draws) || 0) + (Number(score.losses) || 0);
            return `<article class="profile-game-status-item" data-game="${game.gameId}"><strong>${icon} ${game.name}</strong><span>${played} ${t('profile_games_played')} · ${Number(score.points) || 0} ${t('games_score_points')}</span><small>${Number(score.wins) || 0} ${t('games_score_wins')} · ${Number(score.draws) || 0} ${t('games_score_draws')} · ${Number(score.losses) || 0} ${t('games_score_losses')}</small></article>`;
        }).join('');
    }

    function getExamHistory(courseIds) {
        const history = [];
        const knownCourseIds = [...new Set([...(courseIds || []), ...Object.keys(COURSE_NAMES)])].sort((first, second) => second.length - first.length);
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            const courseId = knownCourseIds.find(id => key?.startsWith(`ulivre_discipline_exam_${id}_`));
            if (!courseId) continue;
            try {
                const state = JSON.parse(localStorage.getItem(key));
                if (!state || !state.attempted) continue;
                const disciplineKey = key.slice(`ulivre_discipline_exam_${courseId}_`.length);
                const limit = Number(state.timeLimitMs) || 5 * 60 * 60 * 1000;
                const remaining = Number(state.timeRemainingMs) || 0;
                history.push({
                    storageKey: key,
                    courseId,
                    courseName: getCourseName(courseId),
                    disciplineName: getDisciplineName(disciplineKey),
                    score: Number(state.score) || 0,
                    total: Number(state.total) || 0,
                    percent: Number(state.percent) || 0,
                    passed: Boolean(state.passed),
                    finishedAt: state.finishedAt || null,
                    duration: formatExamDuration(limit - remaining),
                    timeLimitMs: limit,
                    timeRemainingMs: remaining
                });
            } catch (_) {}
        }
        (courseIds || []).forEach(courseId => {
            const key = `ulivre_final_exam_${courseId}`;
            try {
                const state = JSON.parse(localStorage.getItem(key) || 'null');
                if (!state?.attempted) return;
                const limit = Number(state.timeLimitMs) || 3 * 60 * 60 * 1000;
                const remaining = Number(state.timeRemainingMs) || 0;
                history.push({
                    storageKey: key,
                    courseId,
                    courseName: getCourseName(courseId),
                    disciplineName: t('profile_final_exam'),
                    examType: 'final',
                    score: Number(state.score) || 0,
                    total: Number(state.total) || 0,
                    percent: Number(state.percent) || 0,
                    passed: Boolean(state.passed),
                    finishedAt: state.finishedAt || null,
                    duration: formatExamDuration(limit - remaining),
                    timeLimitMs: limit,
                    timeRemainingMs: remaining
                });
            } catch (_) {}
        });
        return history.sort((first, second) => (second.finishedAt || 0) - (first.finishedAt || 0));
    }

    // ========== EXPORTAÇÃO/IMPORTAÇÃO ==========
    function getVideosProgress() {
        const progress = localStorage.getItem('yt_video_progress');
        try { return progress ? JSON.parse(progress) : {}; } catch (_) { return {}; }
    }

    function getBooksRead() {
        const books = localStorage.getItem('ulivre_livros_lidos');
        try { return books ? JSON.parse(books) : []; } catch (_) { return []; }
    }

    function getNotes() {
        const notes = localStorage.getItem('ulivre_notas_estudo');
        try { return notes ? JSON.parse(notes) : []; } catch (_) { return []; }
    }

    function getTags() {
        const tags = localStorage.getItem('ulivre_notas_tags');
        try { return tags ? JSON.parse(tags) : []; } catch (_) { return []; }
    }

    function getProgressStorageEntries(prefixes) {
        const entries = {};
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (!key || !prefixes.some(prefix => key.startsWith(prefix))) continue;
            const value = localStorage.getItem(key);
            if (value === null) continue;
            try {
                entries[key] = JSON.parse(value);
            } catch (_) {
                entries[key] = value;
            }
        }
        return entries;
    }

    function getCommunityProgress() {
        return getProgressStorageEntries(['comunidade_posts_', 'comunidade_chat_']);
    }

    function getApiSettingsForExport() {
        const settings = {};
        const fixedKeys = new Set([
            YOUTUBE_API_KEY_STORAGE_KEY,
            getApiEnabledStorageKey(YOUTUBE_API_KEY_STORAGE_KEY),
            GOOGLE_BOOKS_API_KEY_STORAGE_KEY,
            getApiEnabledStorageKey(GOOGLE_BOOKS_API_KEY_STORAGE_KEY)
        ]);
        for (let index = 0; index < localStorage.length; index++) {
            const key = localStorage.key(index);
            if (!key) continue;
            const isProviderKey = key.startsWith(LIBRARY_PROVIDER_KEY_PREFIX);
            const isSourceSetting = key.startsWith(LIBRARY_API_SOURCE_STORAGE_PREFIX);
            if (!fixedKeys.has(key) && !isProviderKey && !isSourceSetting) continue;
            const value = localStorage.getItem(key);
            if (value !== null) settings[key] = value;
        }
        return settings;
    }

    function restoreApiSettings(settings) {
        if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return;

        const allowedKeys = new Set([
            YOUTUBE_API_KEY_STORAGE_KEY,
            getApiEnabledStorageKey(YOUTUBE_API_KEY_STORAGE_KEY),
            GOOGLE_BOOKS_API_KEY_STORAGE_KEY,
            getApiEnabledStorageKey(GOOGLE_BOOKS_API_KEY_STORAGE_KEY)
        ]);
        Object.entries(settings).forEach(([key, value]) => {
            const isProviderKey = /^ulivre_library_provider_key_[a-z0-9-]+$/.test(key);
            const isSourceSetting = /^ulivre_library_api_source_[a-z0-9-]+$/.test(key);
            if (!allowedKeys.has(key) && !isProviderKey && !isSourceSetting) return;
            if (typeof value !== 'string') return;
            localStorage.setItem(key, value);
        });
    }

    function calculateExportChecksum(data) {
        const payload = { ...data };
        delete payload.checksum;
        const serialized = JSON.stringify(payload);
        let hash = 0;
        for (let index = 0; index < serialized.length; index++) {
            hash = ((hash << 5) - hash) + serialized.charCodeAt(index);
            hash |= 0;
        }
        return hash.toString(16);
    }

    function generateExportData(includeCourses, includeStudyCalendar, includeVideos, includeBooks, includeNotes, includeApiSettings, selectedNoteIds) {
        const exportData = {
            user: loadProfileName() || 'Anônimo',
            gender: getProfileGender() || '',
            country: getProfileCountry() || '',
            birthDate: getProfileBirthDate() || '',
            region: getProfileRegion() || '',
            timestamp: new Date().toISOString(),
            avatar: getUserAvatar() || null,
            cover: getProfileCover().file,
            matricula: getMatricula(),
            auditorioTime: localStorage.getItem(AUDITORIO_TIME_KEY) || '0',
            version: '2.4',
            data: {}
        };

        const passwordHash = localStorage.getItem(STORAGE_KEYS.PASSWORD) || null;
        exportData.password = passwordHash;

        if (includeCourses) {
            const courses = getAllCoursesProgress();
            exportData.data.courses = courses.map(c => ({
                id: c.id,
                name: c.name,
                stats: c.stats,
                progressPercent: c.stats.progressPercent,
                rawData: cleanObject(c.data, 15)
            }));
            exportData.data.examHistory = getExamHistory(courses.map(course => course.id));
            exportData.data.totalStats = courses.reduce((acc, c) => {
                acc.watchedVideos += c.stats.watchedVideos;
                acc.totalVideos += c.stats.totalVideos;
                acc.points += c.stats.points;
                return acc;
            }, { watchedVideos: 0, totalVideos: 0, points: 0 });
        }
        if (includeStudyCalendar) {
            exportData.data.studyCalendar = getProgressStorageEntries([STUDY_CALENDAR_STORAGE_PREFIX]);
        }
        if (includeVideos) exportData.data.videos = getVideosProgress();
        if (includeBooks) exportData.data.booksRead = getBooksRead();
        if (includeNotes) {
            const allNotes = getNotes();
            exportData.data.notes = Array.isArray(selectedNoteIds) ?
                allNotes.filter(n => selectedNoteIds.indexOf(n.id) !== -1) : allNotes;
            exportData.data.tags = getTags();
        }
        exportData.data.community = getCommunityProgress();
        exportData.data.gameProgress = {};
        GAME_PROGRESS_KEYS.forEach(key => {
            const value = localStorage.getItem(key);
            if (value === null) return;
            try {
                exportData.data.gameProgress[key] = JSON.parse(value);
            } catch (_) {
                console.warn(`[Profile] Dados do jogo inválidos para exportação: ${key}`);
            }
        });
        const currentUser = loadProfileName() || 'Anônimo';
        const livreWallet = exportData.data.gameProgress['ulivre_livre_coins_wallet'];
        if (livreWallet && typeof livreWallet === 'object' && !Array.isArray(livreWallet)) {
            exportData.data.livreWallet = livreWallet[currentUser] || null;
        }
        exportData.data.cursorTimeset = getProgressStorageEntries(['cursor_timeset']);
        if (includeApiSettings) exportData.data.apiSettings = getApiSettingsForExport();
        exportData.checksum = calculateExportChecksum(exportData);
        return exportData;
    }

    // ========== VALIDAÇÃO DE ESTRUTURA DE DADOS ==========
    function validateImportedData(data) {
        console.log('[Profile] Validando estrutura dos dados importados...');
        
        if (!data || typeof data !== 'object') {
            console.error('[Profile] Dados inválidos: objeto vazio ou malformado.');
            throw new Error('Dados inválidos: objeto vazio ou malformado.');
        }

        const hasUser = !!data.user;
        const hasData = !!data.data && typeof data.data === 'object';
        const hasCourses = data.data && Array.isArray(data.data.courses);
        
        if (!hasUser && !hasData) {
            console.error('[Profile] Estrutura de dados não reconhecida.');
            throw new Error('Arquivo inválido: estrutura de dados não reconhecida.');
        }

        if (!hasData) {
            console.warn('[Profile] Propriedade "data" ausente. Tentando adaptar estrutura antiga...');
            if (Array.isArray(data.courses)) {
                data.data = { courses: data.courses };
                console.log('[Profile] Estrutura adaptada: data.courses criado a partir de courses raiz.');
            } else {
                console.error('[Profile] Não foi possível adaptar: courses não encontrado na raiz.');
                throw new Error('Estrutura de dados não suportada.');
            }
        }

        if (data.checksum && calculateExportChecksum(data) !== data.checksum) {
            throw new Error('Arquivo inválido: a verificação de integridade falhou.');
        }

        console.log('[Profile] Validação concluída com sucesso.');
        return true;
    }

    // ========== MODAL DE SENHA ==========
    function createPasswordModal(title, message, callback, options = {}) {
        const {
            verifyStoredPassword = true,
            allowCreatePassword = false
        } = options;
        const existing = document.getElementById('customPasswordModal');
        if (existing) existing.remove();
        const profileModal = document.getElementById('profileModal');
        const previousBodyOverflow = document.body.style.overflow;
        if (profileModal) profileModal.inert = true;
        document.body.style.overflow = 'hidden';
        const overlay = document.createElement('div');
        overlay.id = 'customPasswordModal';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', title);
        overlay.tabIndex = -1;
        overlay.style.cssText =
            'position:fixed;inset:0;width:100vw;height:100vh;' +
            'background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;' +
            'z-index:2147483647;backdrop-filter:blur(8px);' +
            'pointer-events:auto;isolation:isolate;';
        const modal = document.createElement('div');
        modal.style.cssText =
            'background:var(--bg-secondary);border-radius:24px;padding:2rem;' +
            'max-width:420px;width:90%;border:1px solid var(--border);' +
            'box-shadow:var(--modal-shadow);position:relative;z-index:2147483647;' +
            'pointer-events:auto;transform:translateZ(0);';
        modal.innerHTML = `
            <h3 style="color:var(--text-primary);margin-bottom:0.5rem;font-size:1.3rem;display:flex;align-items:center;gap:0.6rem;">
                <i class="fas fa-lock" style="color:var(--accent-teal);"></i> ${title}
            </h3>
            <p style="color:var(--text-secondary);margin-bottom:1rem;">${message}</p>
            <div style="position:relative;">
                <input type="password" id="passwordModalInput" placeholder="${t('profile_password')}..." style="
                    width:100%;padding:0.8rem 2.5rem 0.8rem 1rem;
                    background:var(--bg-tertiary);border:1px solid var(--border);
                    border-radius:12px;color:var(--text-primary);font-size:1rem;margin-bottom:1rem;
                ">
                <button type="button" id="togglePasswordVisibility" data-i18n-aria="password_visibility_show" data-i18n-title="password_visibility_show" aria-label="${t('password_visibility_show')}" title="${t('password_visibility_show')}" style="
                    position:absolute;right:12px;top:50%;transform:translateY(-50%);
                    background:none;border:none;color:var(--text-secondary);
                    cursor:pointer;font-size:1.1rem;padding:4px;
                ">
                    <iconify-icon icon="fluent:eye-48-regular" aria-hidden="true"></iconify-icon>
                </button>
            </div>
            <div id="passwordModalError" style="color:#ef4444;font-size:0.85rem;margin-bottom:0.5rem;display:none;"></div>
            <div style="display:flex;gap:0.8rem;justify-content:flex-end;">
                <button id="passwordModalCancel" style="padding:0.6rem 1.2rem;background:var(--bg-tertiary);border:1px solid var(--border);border-radius:12px;color:var(--text-primary);cursor:pointer;">
                    ${t('notas_cancel') || 'Cancelar'}
                </button>
                <button id="passwordModalConfirm" style="padding:0.6rem 1.2rem;background:var(--gradient-primary);border:none;border-radius:12px;color:white;cursor:pointer;font-weight:600;">
                    ${t('profile_save')}
                </button>
            </div>
        `;
        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        const input = document.getElementById('passwordModalInput');
        const errorDiv = document.getElementById('passwordModalError');
        const confirmBtn = document.getElementById('passwordModalConfirm');
        const cancelBtn = document.getElementById('passwordModalCancel');
        const toggleBtn = document.getElementById('togglePasswordVisibility');
        const closeModal = () => {
            overlay.remove();
            if (profileModal) profileModal.inert = false;
            document.body.style.overflow = previousBodyOverflow;
        };

        toggleBtn.addEventListener('click', () => {
            const type = input.type === 'password' ? 'text' : 'password';
            const labelKey = type === 'password' ? 'password_visibility_show' : 'password_visibility_hide';
            input.type = type;
            toggleBtn.innerHTML = type === 'password'
                ? '<iconify-icon icon="fluent:eye-48-regular" aria-hidden="true"></iconify-icon>'
                : '<iconify-icon icon="fluent:eye-off-32-regular" aria-hidden="true"></iconify-icon>';
            toggleBtn.dataset.i18nAria = labelKey;
            toggleBtn.dataset.i18nTitle = labelKey;
            toggleBtn.setAttribute('aria-label', t(labelKey));
            toggleBtn.title = t(labelKey);
            input.focus();
        });

        confirmBtn.addEventListener('click', async () => {
            const password = input.value;
            if (!password) {
                errorDiv.textContent = t('profile_password_required');
                errorDiv.style.display = 'block';
                return;
            }
            try {
                if (allowCreatePassword) {
                    const saved = await saveProfilePassword(password);
                    if (!saved) {
                        errorDiv.textContent = t('profile_password_weak');
                        errorDiv.style.display = 'block';
                        input.value = '';
                        input.focus();
                        return;
                    }
                } else if (verifyStoredPassword) {
                    const storedHash = localStorage.getItem(STORAGE_KEYS.PASSWORD);
                    if (!storedHash) {
                        errorDiv.textContent = t('profile_password_required');
                        errorDiv.style.display = 'block';
                        return;
                    }
                    const isValid = await verifyPassword(password, storedHash);
                    if (!isValid) {
                        errorDiv.textContent = t('profile_password_incorrect');
                        errorDiv.style.display = 'block';
                        input.value = '';
                        input.focus();
                        return;
                    }
                }
                closeModal();
                callback(password);
            } catch (e) {
                errorDiv.textContent = t('profile_password_incorrect');
                errorDiv.style.display = 'block';
            }
        });
        cancelBtn.addEventListener('click', closeModal);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') confirmBtn.click();
            if (e.key === 'Escape') closeModal();
        });
        input.focus();
        return overlay;
    }

    // ========== EXPORTAÇÃO ==========
    async function handleExport() {
        const includeCourses = document.getElementById('exportCourses');
        const includeStudyCalendar = ensureStudyCalendarExportOption();
        const includeVideos = document.getElementById('exportVideos');
        const includeBooks = document.getElementById('exportBooks');
        const includeNotes = document.getElementById('exportNotes');
        const includeApiSettings = ensureApiSettingsExportOption();

        if (!includeCourses || !includeStudyCalendar || !includeVideos || !includeBooks || !includeNotes || !includeApiSettings) {
            showToast('Erro ao carregar opções de exportação.', 'error');
            return;
        }

        const includeCoursesChecked = includeCourses.checked;
        const includeStudyCalendarChecked = includeStudyCalendar.checked;
        const includeVideosChecked = includeVideos.checked;
        const includeBooksChecked = includeBooks.checked;
        const includeNotesChecked = includeNotes.checked;
        const includeApiSettingsChecked = includeApiSettings.checked;

        const selectedNoteIds = [];
        if (includeNotesChecked) {
            const checkboxes = document.querySelectorAll('#notesCheckboxes input[type="checkbox"]:checked');
            checkboxes.forEach(cb => selectedNoteIds.push(cb.value));
        }
        const hasPassword = hasStoredPassword();

        const exportAction = async password => {
            try {
                if (includeApiSettingsChecked && !password) {
                    showToast(t('profile_api_export_encryption_required'), 'error');
                    return;
                }
                const data = generateExportData(includeCoursesChecked, includeStudyCalendarChecked, includeVideosChecked, includeBooksChecked, includeNotesChecked, includeApiSettingsChecked, selectedNoteIds);
                let finalData = data;
                let isEncrypted = false;
                if (password && password.length > 0) {
                    try {
                        const encrypted = await encryptData(data, password);
                        finalData = {
                            encrypted: true,
                            data: encrypted,
                            version: '2.1-encrypted',
                            user: data.user,
                            timestamp: data.timestamp,
                            checksum: data.checksum
                        };
                        isEncrypted = true;
                    } catch (e) {
                        showToast(t('profile_encrypt_error'), 'error');
                        return;
                    }
                }
                const json = JSON.stringify(finalData, null, 2);
                const suffix = isEncrypted ? '_criptografado' : '';
                const fileName = 'dados_completos_' + data.user + '_' + new Date().toISOString().slice(0,10) + suffix + '.json';
                const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                showToast(t('profile_export_success'), 'success');
            } catch (error) {
                console.error('[Profile] Erro na exportação:', error);
                showToast(t('profile_export_error'), 'error');
            }
        };

        const message = includeApiSettingsChecked
            ? t('profile_api_export_password_notice')
            : t('profile_password');
        createPasswordModal(
            t('profile_export_import'),
            hasPassword ? message : t('profile_password_required'),
            async password => {
                await exportAction(password);
            },
            {
                verifyStoredPassword: hasPassword,
                allowCreatePassword: !hasPassword
            }
        );
    }

    // ========== IMPORTAÇÃO ==========
    async function handleImport(file) {
        if (!file) {
            showToast('Nenhum arquivo selecionado.', 'error');
            return;
        }
        console.log('[Import] Arquivo selecionado:', file.name, file.size, file.type);

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                console.log('[Import] Leitura do arquivo concluída. Tamanho:', e.target.result.length);
                const importedData = JSON.parse(e.target.result);
                console.log('[Import] JSON parseado com sucesso. Chaves:', Object.keys(importedData));

                if (!importedData || typeof importedData !== 'object') {
                    throw new Error('Arquivo inválido: dados não encontrados.');
                }

                if (importedData.encrypted === true) {
                    console.log('[Import] Arquivo criptografado detectado.');
                    createPasswordModal(t('profile_export_import'), t('profile_password'), async (password) => {
                        try {
                            console.log('[Import] Iniciando descriptografia...');
                            const decrypted = await decryptData(importedData.data, password);
                            console.log('[Import] Descriptografia bem-sucedida. Chaves:', Object.keys(decrypted));
                            validateImportedData(decrypted);
                            await applyImportedData(decrypted);
                        } catch (err) {
                            console.error('[Import] Erro na descriptografia:', err);
                            showToast(t('profile_password_incorrect') || 'Senha incorreta ou arquivo corrompido.', 'error');
                        }
                    }, { verifyStoredPassword: false });
                    return;
                }

                console.log('[Import] Arquivo não criptografado.');

                if (importedData.password) {
                    console.log('[Import] Arquivo com hash de senha detectado.');
                    createPasswordModal(t('profile_export_import'), t('profile_password'), async (password) => {
                        try {
                            console.log('[Import] Verificando senha...');
                            const match = await verifyPassword(password, importedData.password);
                            if (match) {
                                console.log('[Import] Senha correta.');
                                validateImportedData(importedData);
                                await applyImportedData(importedData);
                            } else {
                                console.warn('[Import] Senha incorreta.');
                                showToast(t('profile_password_incorrect'), 'error');
                            }
                        } catch (err) {
                            console.error('[Import] Erro na verificação de senha:', err);
                            showToast(t('profile_password_incorrect'), 'error');
                        }
                    }, { verifyStoredPassword: false });
                } else {
                    console.log('[Import] Arquivo sem senha. Aplicando diretamente.');
                    validateImportedData(importedData);
                    await applyImportedData(importedData);
                }

            } catch (error) {
                console.error('[Import] Erro crítico:', error);
                showToast(t('profile_import_error') || 'Erro ao processar o arquivo. Verifique se é um arquivo válido.', 'error');
            }
        };

        reader.onerror = () => {
            console.error('[Import] Erro ao ler o arquivo.');
            showToast('Erro ao ler o arquivo. Tente novamente.', 'error');
        };

        reader.readAsText(file);
    }

    // ========== APLICAR DADOS IMPORTADOS ==========
    async function applyImportedData(importedData) {
        console.log('[Import] Aplicando dados importados...');

        if (!importedData) {
            showToast('Dados importados inválidos.', 'error');
            return;
        }

        if (!importedData.data) {
            console.warn('[Import] Propriedade "data" ausente. Tentando adaptar...');
            if (Array.isArray(importedData.courses)) {
                importedData.data = { courses: importedData.courses };
            } else {
                showToast(t('profile_invalid_file'), 'error');
                return;
            }
        }

        const data = importedData.data;
        let importedCount = 0;
        let coverImportFailed = false;

        if (!confirm(t('profile_import_confirm'))) return;

        try {
            if (importedData.user) localStorage.setItem(STORAGE_KEYS.NAME, importedData.user);
            if (importedData.gender) localStorage.setItem(STORAGE_KEYS.GENDER, importedData.gender);
            if (importedData.country) localStorage.setItem(STORAGE_KEYS.COUNTRY, importedData.country);
            const importedCountrySelect = document.getElementById('profileCountry');
            if (importedData.country && importedCountrySelect) importedCountrySelect.value = importedData.country;
            if (typeof importedData.birthDate === 'string') {
                if (isValidProfileBirthDate(importedData.birthDate)) {
                    localStorage.setItem(STORAGE_KEYS.BIRTH_DATE, importedData.birthDate);
                    const birthDateInput = document.getElementById('profileBirthDateInput');
                    if (birthDateInput) birthDateInput.value = importedData.birthDate;
                }
            }
            if (typeof importedData.region === 'string') {
                localStorage.setItem(STORAGE_KEYS.REGION, importedData.region);
                updateProfileDemographicFields({ preferredRegion: importedData.region });
            }
            if (importedData.avatar) {
                try {
                    localStorage.setItem(STORAGE_KEYS.AVATAR, importedData.avatar);
                } catch (e) {
                    console.warn('[Import] Erro ao salvar avatar:', e);
                }
            }
            const importedCover = importedData.cover;
            const isUploadedCover = typeof importedCover === 'string'
                && /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(importedCover);
            if (PROFILE_COVERS.some(cover => cover.file === importedCover) || isUploadedCover) {
                try {
                    localStorage.setItem(STORAGE_KEYS.COVER, importedCover);
                } catch (error) {
                    coverImportFailed = true;
                    console.warn('[Import] Não foi possível restaurar a capa:', error);
                }
            }
            if (importedData.matricula) localStorage.setItem(STORAGE_KEYS.MATRICULA, importedData.matricula);
            if (importedData.auditorioTime) localStorage.setItem(AUDITORIO_TIME_KEY, importedData.auditorioTime);

            if (data.courses && Array.isArray(data.courses)) {
                for (const course of data.courses) {
                    if (course.id && course.rawData) {
                        try {
                            localStorage.setItem('ulivre_course_' + course.id, JSON.stringify(course.rawData));
                            importedCount++;
                        } catch (e) {
                            console.warn('[Import] Erro ao salvar curso ' + course.id + ':', e);
                        }
                    }
                }
            }
            if (data.studyCalendar && typeof data.studyCalendar === 'object' && !Array.isArray(data.studyCalendar)) {
                Object.entries(data.studyCalendar).forEach(([key, events]) => {
                    if (key.startsWith(STUDY_CALENDAR_STORAGE_PREFIX) && Array.isArray(events)) {
                        localStorage.setItem(key, JSON.stringify(events));
                    }
                });
            }

            if (data.videos) localStorage.setItem('yt_video_progress', JSON.stringify(data.videos));
            if (data.booksRead) localStorage.setItem('ulivre_livros_lidos', JSON.stringify(data.booksRead));
            if (data.notes) localStorage.setItem('ulivre_notas_estudo', JSON.stringify(data.notes));
            if (data.tags) localStorage.setItem('ulivre_notas_tags', JSON.stringify(data.tags));
            if (data.gameProgress && typeof data.gameProgress === 'object') {
                GAME_PROGRESS_KEYS.forEach(key => {
                    const value = data.gameProgress[key];
                    if (value !== undefined) localStorage.setItem(key, JSON.stringify(value));
                });
            }
            if (!data.gameProgress) {
                if (data.tttScores && typeof data.tttScores === 'object') {
                    localStorage.setItem('ulivre_ttt_scores', JSON.stringify(data.tttScores));
                }
                if (data.chessScores && typeof data.chessScores === 'object') {
                    localStorage.setItem('ulivre_chess_scores', JSON.stringify(data.chessScores));
                }
            }
            if (data.livreWallet && typeof data.livreWallet === 'object' && !Array.isArray(data.livreWallet)) {
                let wallets = {};
                try {
                    wallets = JSON.parse(localStorage.getItem('ulivre_livre_coins_wallet') || '{}');
                } catch (_) {
                    wallets = {};
                }
                wallets[importedData.user || loadProfileName() || 'Anônimo'] = data.livreWallet;
                localStorage.setItem('ulivre_livre_coins_wallet', JSON.stringify(wallets));
            }
            if (Array.isArray(data.examHistory)) {
                data.examHistory.forEach((exam) => {
                    if (exam.storageKey && exam.courseId) {
                        localStorage.setItem(exam.storageKey, JSON.stringify({
                            passed: Boolean(exam.passed),
                            score: Number(exam.score) || 0,
                            total: Number(exam.total) || 0,
                            percent: Number(exam.percent) || 0,
                            attempted: true,
                            finishedAt: exam.finishedAt || null,
                            timeLimitMs: Number(exam.timeLimitMs) || 3 * 60 * 60 * 1000,
                            timeRemainingMs: Number(exam.timeRemainingMs) || 0
                        }));
                    }
                });
            }
            if (data.community && typeof data.community === 'object') {
                Object.entries(data.community).forEach(([key, value]) => {
                    if (key.startsWith('comunidade_posts_') || key.startsWith('comunidade_chat_')) {
                        localStorage.setItem(key, JSON.stringify(value));
                    }
                });
            }
            if (data.cursorTimeset && typeof data.cursorTimeset === 'object') {
                Object.entries(data.cursorTimeset).forEach(([key, value]) => {
                    if (key.startsWith('cursor_timeset')) {
                        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
                    }
                });
            }
            if (data.apiSettings) {
                restoreApiSettings(data.apiSettings);
                window.dispatchEvent(new Event('youtubeApiKeyChanged'));
                window.dispatchEvent(new Event('googleBooksApiKeyChanged'));
            }

            if (coverImportFailed) {
                showToast(t('profile_avatar_storage_error'), 'error');
            } else {
                showToast(t('profile_import_success', { count: importedCount }), 'success');
            }
            if (window.updateProfileModal) window.updateProfileModal();
            if (window.updateProfileButton) window.updateProfileButton();
            if (window.loadAvatarToModal) window.loadAvatarToModal();
            updateProfileCover();

            if (window.location.pathname === '/' || window.location.pathname === '/index.html') {
                setTimeout(() => location.reload(), 1000);
            } else {
                if (window.renderCourseCards) window.renderCourseCards();
            }

            console.log('[Import] Importação concluída. ' + importedCount + ' cursos importados.');
        } catch (error) {
            console.error('[Import] Erro ao aplicar dados:', error);
            showToast('Erro ao aplicar os dados importados. Tente novamente.', 'error');
        }
    }

    // ========== ATUALIZAR TRADUÇÕES DO MODAL ==========
    function ensureStudyCalendarExportOption() {
        let checkbox = document.getElementById('exportStudyCalendar');
        if (checkbox) return checkbox;

        const coursesLabel = document.getElementById('exportCourses')?.closest('label');
        const optionsContainer = coursesLabel?.parentElement;
        if (!optionsContainer) return null;

        const label = document.createElement('label');
        checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = 'exportStudyCalendar';
        checkbox.checked = true;
        const icon = document.createElement('i');
        icon.className = 'fas fa-calendar-alt';
        label.append(checkbox, document.createTextNode(' '), icon, document.createTextNode(` ${t('study_calendar_title')}`));
        optionsContainer.appendChild(label);
        return checkbox;
    }

    function ensureApiSettingsExportOption() {
        let checkbox = document.getElementById('exportApiSettings');
        if (checkbox) return checkbox;

        const coursesLabel = document.getElementById('exportCourses')?.closest('label');
        const optionsContainer = coursesLabel?.parentElement;
        if (!optionsContainer) return null;

        const label = document.createElement('label');
        checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = 'exportApiSettings';
        checkbox.checked = false;
        const icon = document.createElement('i');
        icon.className = 'fas fa-key';
        label.append(checkbox, document.createTextNode(' '), icon, document.createTextNode(` ${t('profile_export_api_settings')}`));
        optionsContainer.appendChild(label);
        return checkbox;
    }

    function updateProfileTranslations() {
        ensureProfileDemographicFields();
        ensureStudyCalendarExportOption();
        ensureApiSettingsExportOption();
        const modalHeader = document.querySelector('.profile-modal-header h2');
        if (modalHeader) modalHeader.innerHTML = '<i class="fas fa-user-circle"></i> ' + t('profile_title');

        const profileTabLabels = {
            profileTabPersonal: 'profile_tab_personal',
            profileTabStatus: 'profile_tab_status',
            profileTabSecretary: 'profile_tab_secretary',
            profileTabCourses: 'profile_tab_courses',
            profileTabLivreCoin: 'profile_tab_livrecoin',
            profileTabTheme: 'profile_tab_theme',
            profileTabApi: 'profile_tab_api',
            profileTabExport: 'profile_tab_export'
        };
        const profileTabs = document.querySelector('.profile-tabs');
        if (profileTabs) profileTabs.setAttribute('aria-label', t('profile_sections_label'));
        document.querySelectorAll('.profile-tab[data-profile-tab]').forEach(tab => {
            const label = tab.querySelector('span');
            const key = profileTabLabels[tab.dataset.profileTab];
            if (label && key) label.textContent = t(key);
        });
        document.querySelectorAll('.profile-header-menu-item[data-profile-section]').forEach(item => {
            const label = item.querySelector('span');
            const key = profileTabLabels[item.dataset.profileSection];
            if (label && key) label.textContent = t(key);
        });
        const themeDescription = document.querySelector('.profile-theme-description');
        if (themeDescription) themeDescription.textContent = t('profile_theme_description');
        const themeHeading = document.querySelector('.profile-theme-settings h3');
        if (themeHeading) themeHeading.innerHTML = `<i class="fas fa-palette" aria-hidden="true"></i> ${t('profile_tab_theme')}`;
        const themeOptions = document.querySelector('.profile-theme-options');
        if (themeOptions) themeOptions.setAttribute('aria-label', t('profile_tab_theme'));
        document.querySelectorAll('input[data-theme-option]').forEach(option => {
            const label = option.closest('.profile-theme-option')?.querySelector('span');
            const key = option.dataset.themeOption === 'light' ? 'theme_light' : 'theme_dark';
            if (label) label.textContent = t(key);
        });
        updateProfileThemeOptions();

        document.querySelectorAll('[data-profile-api-category]').forEach(button => {
            const key = button.dataset.profileApiCategory === 'library' ? 'profile_api_category_library' : 'profile_api_category_auditorio';
            const label = button.querySelector('span');
            if (label) label.textContent = t(key);
        });
        const apiCategories = document.querySelector('.profile-api-categories');
        if (apiCategories) apiCategories.setAttribute('aria-label', t('profile_api_categories_label'));
        document.querySelectorAll('#profileTabApi [data-i18n]').forEach(element => {
            element.textContent = t(element.dataset.i18n);
        });
        document.querySelectorAll('#profileTabApi [data-i18n-placeholder]').forEach(element => {
            element.placeholder = t(element.dataset.i18nPlaceholder);
        });
        updateProfileApiControl('youtubeApiKeyStatus', 'toggleYouTubeApiBtn', YOUTUBE_API_KEY_STORAGE_KEY, 'profile_youtube_api_key_saved', 'profile_youtube_api_key_missing');
        updateProfileApiControl('googleBooksApiKeyStatus', 'toggleGoogleBooksApiBtn', GOOGLE_BOOKS_API_KEY_STORAGE_KEY, 'library_api_key_saved', 'library_api_key_missing');
        renderLibraryApiProviderCatalog();
        renderLibraryApiSourceToggles();

        const avatarOverlay = document.querySelector('.avatar-overlay span');
        if (avatarOverlay) avatarOverlay.textContent = t('profile_change_photo');

        const nameLabel = document.querySelector('label[for="profileNameInput"]');
        if (nameLabel) nameLabel.innerHTML = '<i class="fas fa-user"></i> ' + t('profile_name');

        const nameInput = document.getElementById('profileNameInput');
        if (nameInput) nameInput.placeholder = t('profile_name_placeholder');

        const genderLabel = document.querySelector('label[for="profileGender"]');
        if (genderLabel) genderLabel.innerHTML = '<i class="fas fa-venus-mars"></i> ' + t('profile_gender');

        const passwordLabel = document.querySelector('label[for="profilePassword"]');
        if (passwordLabel) passwordLabel.innerHTML = '<i class="fas fa-lock"></i> ' + t('profile_password');

        const passwordInput = document.getElementById('profilePassword');
        if (passwordInput) passwordInput.placeholder = t('profile_password_placeholder');

        const saveNameBtn = document.getElementById('profileSaveNameBtn');
        if (saveNameBtn) saveNameBtn.innerHTML = '<i class="fas fa-save"></i> ' + t('profile_save_name');

        const saveGenderBtn = document.getElementById('profileSaveGenderBtn');
        if (saveGenderBtn) saveGenderBtn.innerHTML = '<i class="fas fa-save"></i> ' + t('profile_save');

        const savePasswordBtn = document.getElementById('profileSavePasswordBtn');
        if (savePasswordBtn) savePasswordBtn.innerHTML = '<i class="fas fa-save"></i> ' + t('profile_save');

        const genderSelect = document.getElementById('profileGender');
        if (genderSelect) {
            const options = genderSelect.querySelectorAll('option');
            const genderMap = {
                '': t('profile_gender_not_informed'),
                'masculino': t('profile_gender_masculine'),
                'feminino': t('profile_gender_feminine'),
                'outro': t('profile_gender_other')
            };
            options.forEach(opt => {
                if (genderMap[opt.value] !== undefined) opt.textContent = genderMap[opt.value];
            });
        }
        const countryLabel = document.querySelector('label[for="profileCountry"]');
        if (countryLabel) countryLabel.innerHTML = '<i class="fas fa-globe"></i> ' + t('profile_country');
        const countrySelect = document.getElementById('profileCountry');
        if (countrySelect) {
            const selectedCountry = countrySelect.value || getProfileCountry();
            countrySelect.innerHTML = `<option value="">${t('profile_country_not_informed')}</option>` + getCountryOptions(window.getCurrentLanguage?.() || 'pt-br', selectedCountry);
            countrySelect.value = selectedCountry;
        }
        const regionSelect = document.getElementById('profileRegionSelect');
        const customRegionInput = document.getElementById('profileRegionCustomInput');
        if (customRegionInput) customRegionInput.placeholder = t('profile_region_placeholder');
        const birthDateLabel = document.querySelector('label[for="profileBirthDateInput"]');
        if (birthDateLabel) birthDateLabel.innerHTML = '<i class="fas fa-calendar-alt" aria-hidden="true"></i> ' + t('profile_birth_date');
        const saveDemographicBtn = document.getElementById('profileSaveDemographicBtn');
        if (saveDemographicBtn) saveDemographicBtn.innerHTML = '<i class="fas fa-save" aria-hidden="true"></i> ' + t('profile_save');
        if (regionSelect) updateProfileDemographicFields();

        const statItems = document.querySelectorAll('.profile-stats .stat-item');
        if (statItems.length >= 6) {
            const texts = [
                t('profile_watched_videos'),
                t('profile_total_videos'),
                t('profile_completed_lessons'),
                t('profile_completed_disciplines'),
                t('profile_game_points'),
                t('profile_auditorio_hours')
            ];
            statItems.forEach((item, idx) => {
                if (idx < texts.length) {
                    const labelSpan = item.querySelector('span:first-child');
                    if (labelSpan) labelSpan.textContent = texts[idx];
                }
            });
        }

        const coursePointsLabel = document.querySelector('.profile-total-score-card span[data-i18n="profile_course_points"]');
        if (coursePointsLabel) coursePointsLabel.textContent = t('profile_course_points');
        const grandTotalLabel = document.querySelector('.profile-total-score-card span[data-i18n="profile_grand_total"]');
        if (grandTotalLabel) grandTotalLabel.textContent = t('profile_grand_total');
        const examDetailsLabel = document.querySelector('#profileExamDetailsBtn span[data-i18n="profile_exam_details"]');
        if (examDetailsLabel) examDetailsLabel.textContent = t('profile_exam_details');
        const gameStatusLabel = document.querySelector('#profileGameStatusBtn span[data-i18n="profile_game_status"]');
        if (gameStatusLabel) gameStatusLabel.textContent = t('profile_game_status');
        const activityLabel = document.querySelector('#profileActivityBtn span[data-i18n="profile_activity_summary"]');
        if (activityLabel) activityLabel.textContent = t('profile_activity_summary');

        const exportItems = [
            { id: 'exportCourses', key: 'profile_export_courses' },
            { id: 'exportStudyCalendar', key: 'study_calendar_title' },
            { id: 'exportVideos', key: 'profile_export_videos' },
            { id: 'exportBooks', key: 'profile_export_books' },
            { id: 'exportNotes', key: 'profile_export_notes' },
            { id: 'exportApiSettings', key: 'profile_export_api_settings' }
        ];
        for (const item of exportItems) {
            const input = document.getElementById(item.id);
            if (input) {
                const label = input.closest('label');
                if (label) {
                    const icon = label.querySelector('i');
                    if (icon) {
                        const inputClone = input.cloneNode(true);
                        label.innerHTML = '';
                        label.appendChild(inputClone);
                        label.appendChild(document.createTextNode(' '));
                        const iconClone = icon.cloneNode(true);
                        label.appendChild(iconClone);
                        label.appendChild(document.createTextNode(' ' + t(item.key)));
                    } else {
                        label.textContent = t(item.key);
                    }
                }
            }
        }

        const coursesTitle = document.querySelector('#profileCoursesList h4');
        if (coursesTitle) coursesTitle.innerHTML = '<i class="fas fa-graduation-cap"></i> ' + t('profile_saved_courses');

        const exportTitle = document.querySelector('.profile-modal-body hr + h4');
        if (exportTitle) exportTitle.innerHTML = '<i class="fas fa-file-export"></i> ' + t('profile_export_import');

        const selectNotesLabel = document.querySelector('#notesSelectionContainer p');
        if (selectNotesLabel) selectNotesLabel.textContent = t('profile_select_notes');

        const exportBtn = document.getElementById('generateExportBtn');
        if (exportBtn) exportBtn.innerHTML = '<i class="fas fa-file-export"></i> ' + t('profile_save_progress');
        const importBtn = document.getElementById('importProgressBtn');
        if (importBtn) importBtn.innerHTML = '<i class="fas fa-file-import"></i> ' + t('profile_import_progress');

        const profileNote = document.querySelector('.profile-note');
        if (profileNote) profileNote.innerHTML = '<i class="fas fa-database"></i> ' + t('profile_data_note');

        const matriculaLabel = document.querySelector('.profile-matricula span:first-child');
        if (matriculaLabel) matriculaLabel.textContent = t('profile_matricula');

        const ongoingBadges = document.querySelectorAll('.profile-course-item .progress-badge.ongoing');
        ongoingBadges.forEach(badge => badge.textContent = t('profile_in_progress'));
        const completedBadges = document.querySelectorAll('.profile-course-item .progress-badge.completed');
        completedBadges.forEach(badge => badge.textContent = t('profile_completed'));

        const ongoingText = document.querySelector('.ongoing-courses-summary span');
        if (ongoingText) {
            const ongoingCount = document.querySelectorAll('.profile-course-item .progress-badge.ongoing').length;
            if (ongoingCount > 0) {
                ongoingText.innerHTML = '<strong>' + ongoingCount + '</strong> ' + t('profile_in_progress').toLowerCase();
            }
        }
    }

    function renderLibraryApiProviderCatalog() {
        const container = document.getElementById('libraryApiProviderCatalog');
        if (!container) return;
        const unsavedValues = new Map([...container.querySelectorAll('[data-provider-key]')].map(input => [input.dataset.providerKey, input.value]));
        container.replaceChildren();

        LIBRARY_API_PROVIDERS.forEach(provider => {
            const item = document.createElement('article');
            item.className = 'profile-api-provider';
            const heading = document.createElement('div');
            heading.className = 'profile-api-provider-heading';
            const name = document.createElement('h4');
            name.textContent = provider.name;
            const status = document.createElement('span');
            status.className = 'profile-api-provider-status';
            status.textContent = t(provider.statusKey);
            heading.append(name, status);

            const description = document.createElement('p');
            description.textContent = t(provider.descriptionKey);
            item.append(heading, description);
            if (provider.statusOnly) {
                container.appendChild(item);
                return;
            }
            if (provider.serverOnly) {
                const serverNote = document.createElement('p');
                serverNote.className = 'profile-api-provider-key-status';
                serverNote.textContent = t(provider.serverNoteKey);
                item.appendChild(serverNote);
                appendLibraryProviderAccessLink(item, provider);
                container.appendChild(item);
                return;
            }
            const label = document.createElement('label');
            label.htmlFor = `libraryProviderKey-${provider.id}`;
            label.textContent = t('library_provider_key_label');
            const input = document.createElement('input');
            input.id = label.htmlFor;
            input.type = 'password';
            input.autocomplete = 'off';
            input.spellcheck = false;
            input.placeholder = t('library_provider_key_placeholder');
            input.dataset.providerKey = provider.id;
            input.value = unsavedValues.get(provider.id) || '';
            const actions = document.createElement('div');
            actions.className = 'profile-api-actions';
            const storageKey = `${LIBRARY_PROVIDER_KEY_PREFIX}${provider.id}`;
            const hasKey = Boolean(localStorage.getItem(storageKey));
            const isEnabled = isStoredApiEnabled(storageKey);
            const toggleButton = document.createElement('button');
            toggleButton.className = `btn-secondary profile-api-toggle${isEnabled ? ' active' : ''}`;
            toggleButton.type = 'button';
            toggleButton.dataset.providerAction = 'toggle';
            toggleButton.dataset.providerId = provider.id;
            toggleButton.disabled = !hasKey;
            toggleButton.setAttribute('aria-pressed', String(isEnabled));
            toggleButton.textContent = t(isEnabled ? 'profile_api_disable' : 'profile_api_enable');
            const saveButton = document.createElement('button');
            saveButton.className = 'btn-secondary';
            saveButton.type = 'button';
            saveButton.dataset.providerAction = 'save';
            saveButton.dataset.providerId = provider.id;
            saveButton.textContent = t('library_provider_key_save');
            const removeButton = document.createElement('button');
            removeButton.className = 'btn-secondary';
            removeButton.type = 'button';
            removeButton.dataset.providerAction = 'remove';
            removeButton.dataset.providerId = provider.id;
            removeButton.textContent = t('library_provider_key_remove');
            actions.append(toggleButton, saveButton, removeButton);
            const keyStatus = document.createElement('p');
            keyStatus.className = 'profile-api-provider-key-status';
            keyStatus.dataset.providerKeyStatus = provider.id;
            keyStatus.textContent = t(!hasKey ? 'library_provider_key_not_saved' : isEnabled ? 'library_provider_key_enabled' : 'library_provider_key_disabled');
            item.append(label, input, actions, keyStatus);
            appendLibraryProviderAccessLink(item, provider);
            container.appendChild(item);
        });

        if (container.dataset.providerActionsBound === 'true') return;
        container.dataset.providerActionsBound = 'true';
        container.addEventListener('click', event => {
            const button = event.target.closest('[data-provider-action]');
            if (!button || !container.contains(button)) return;
            const providerId = button.dataset.providerId;
            const input = container.querySelector(`[data-provider-key="${providerId}"]`);
            const status = container.querySelector(`[data-provider-key-status="${providerId}"]`);
            const storageKey = `${LIBRARY_PROVIDER_KEY_PREFIX}${providerId}`;
            try {
                if (button.dataset.providerAction === 'toggle') {
                    if (!localStorage.getItem(storageKey)) return;
                    const enabled = !isStoredApiEnabled(storageKey);
                    localStorage.setItem(getApiEnabledStorageKey(storageKey), String(enabled));
                    button.classList.toggle('active', enabled);
                    button.setAttribute('aria-pressed', String(enabled));
                    button.textContent = t(enabled ? 'profile_api_disable' : 'profile_api_enable');
                    if (status) status.textContent = t(enabled ? 'library_provider_key_enabled' : 'library_provider_key_disabled');
                } else if (button.dataset.providerAction === 'save') {
                    const value = input?.value.trim();
                    if (!value) {
                        if (status) status.textContent = t('library_provider_key_empty');
                        return;
                    }
                    localStorage.setItem(storageKey, value);
                    localStorage.setItem(getApiEnabledStorageKey(storageKey), 'true');
                    input.value = '';
                    const toggle = container.querySelector(`[data-provider-action="toggle"][data-provider-id="${providerId}"]`);
                    if (toggle) {
                        toggle.disabled = false;
                        toggle.classList.add('active');
                        toggle.setAttribute('aria-pressed', 'true');
                        toggle.textContent = t('profile_api_disable');
                    }
                    if (status) status.textContent = t('library_provider_key_enabled');
                } else {
                    localStorage.removeItem(storageKey);
                    localStorage.removeItem(getApiEnabledStorageKey(storageKey));
                    const toggle = container.querySelector(`[data-provider-action="toggle"][data-provider-id="${providerId}"]`);
                    if (toggle) {
                        toggle.disabled = true;
                        toggle.classList.remove('active');
                        toggle.setAttribute('aria-pressed', 'false');
                        toggle.textContent = t('profile_api_enable');
                    }
                    if (status) status.textContent = t('library_provider_key_not_saved');
                }
            } catch (_) {
                if (status) status.textContent = t('library_provider_key_save_error');
            }
        });
    }

    function renderLibraryApiSourceToggles() {
        const container = document.getElementById('libraryApiSourceToggles');
        if (!container) return;
        container.replaceChildren();

        LIBRARY_KEYLESS_API_SOURCES.forEach(source => {
            const storageKey = `${LIBRARY_API_SOURCE_STORAGE_PREFIX}${source.id}`;
            const enabled = localStorage.getItem(storageKey) !== 'false';
            const card = document.createElement('article');
            card.className = 'profile-api-provider profile-api-source';
            const heading = document.createElement('div');
            heading.className = 'profile-api-provider-heading';
            const name = document.createElement('h4');
            name.textContent = t(source.nameKey);
            const status = document.createElement('span');
            status.className = 'profile-api-provider-status';
            status.dataset.apiSourceStatus = source.id;
            status.textContent = t(enabled ? 'library_api_source_enabled' : 'library_api_source_disabled');
            heading.append(name, status);
            const description = document.createElement('p');
            description.textContent = t(source.descriptionKey);
            const toggle = document.createElement('button');
            toggle.className = `btn-secondary profile-api-toggle${enabled ? ' active' : ''}`;
            toggle.type = 'button';
            toggle.dataset.apiSourceToggle = source.id;
            toggle.setAttribute('aria-pressed', String(enabled));
            toggle.textContent = t(enabled ? 'profile_api_disable' : 'profile_api_enable');
            card.append(heading, description, toggle);
            container.appendChild(card);
        });

        if (container.dataset.apiSourceTogglesBound === 'true') return;
        container.dataset.apiSourceTogglesBound = 'true';
        container.addEventListener('click', event => {
            const button = event.target.closest('[data-api-source-toggle]');
            if (!button || !container.contains(button)) return;
            const sourceId = button.dataset.apiSourceToggle;
            const storageKey = `${LIBRARY_API_SOURCE_STORAGE_PREFIX}${sourceId}`;
            const enabled = localStorage.getItem(storageKey) === 'false';
            if (enabled) localStorage.removeItem(storageKey);
            else localStorage.setItem(storageKey, 'false');
            button.classList.toggle('active', enabled);
            button.setAttribute('aria-pressed', String(enabled));
            button.textContent = t(enabled ? 'profile_api_disable' : 'profile_api_enable');
            const status = container.querySelector(`[data-api-source-status="${sourceId}"]`);
            if (status) status.textContent = t(enabled ? 'library_api_source_enabled' : 'library_api_source_disabled');
            window.dispatchEvent(new CustomEvent('libraryApiSourceChanged', { detail: { sourceId, enabled } }));
        });
    }

    function appendLibraryProviderAccessLink(container, provider) {
        const explanation = document.createElement('p');
        explanation.className = 'profile-api-provider-access-help';
        explanation.textContent = t(provider.accessKey);
        const link = document.createElement('a');
        link.href = provider.accessUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = t('library_provider_access_link');
        container.append(explanation, link);
    }

    function updateProfileApiControl(statusId, toggleId, apiKeyStorageKey, savedKey, missingKey) {
        const hasKey = Boolean(localStorage.getItem(apiKeyStorageKey));
        const enabled = isStoredApiEnabled(apiKeyStorageKey);
        const status = document.getElementById(statusId);
        if (status) {
            const messageKey = !hasKey ? missingKey : enabled ? savedKey : 'profile_api_key_saved_inactive';
            status.textContent = t(messageKey);
        }
        const toggle = document.getElementById(toggleId);
        if (!toggle) return;
        toggle.disabled = !hasKey;
        toggle.classList.toggle('active', enabled);
        toggle.setAttribute('aria-pressed', String(enabled));
        toggle.textContent = t(enabled ? 'profile_api_disable' : 'profile_api_enable');
    }

    function syncAcademicPointsToWallet(totalPoints, walletApi = window.UniversidadeLivreWallet) {
        if (walletApi?.syncAcademicPoints) {
            walletApi.syncAcademicPoints(totalPoints);
            return;
        }
        const walletKey = 'ulivre_livre_coins_wallet';
        const userName = loadProfileName() || 'Anônimo';
        let wallets = {};
        try {
            wallets = JSON.parse(localStorage.getItem(walletKey) || '{}');
        } catch (error) {
            console.warn('[Profile] Carteira de LivreCoins inválida; sincronização ignorada.', error);
            return;
        }
        const wallet = wallets[userName] || { coins: 0, points: 0, bonuses: {}, wins: 0, games: 0 };
        const previous = Math.max(0, Number(wallet.syncedAcademicPoints) || 0);
        const current = Math.max(0, Math.floor(Number(totalPoints) || 0));
        const delta = Math.max(0, current - previous);
        wallets[userName] = {
            ...wallet,
            points: Math.max(0, Math.floor(Number(wallet.points) || 0)) + delta,
            syncedAcademicPoints: Math.max(previous, current)
        };
        localStorage.setItem(walletKey, JSON.stringify(wallets));
    }

    function syncAllCoursePointsToWallet() {
        const totalCoursePoints = getAllCoursesProgress().reduce((total, course) =>
            total + Math.max(0, Number(course.stats?.points) || 0), 0);
        syncAcademicPointsToWallet(totalCoursePoints);
        return totalCoursePoints;
    }

    // ========== UI DO MODAL ==========
    function updateProfileModal() {
        const allCourses = getAllCoursesProgress();
        const totalStats = { watchedVideos: 0, totalVideos: 0, completedLessons: 0, completedDisciplines: 0, coursePoints: 0, points: 0 };
        const currentUser = loadProfileName() || 'Jogador';
        let tttScore = {};
        let chessScore = {};
        let extraGameScores = {};
        try {
            const gameScores = JSON.parse(localStorage.getItem('ulivre_ttt_scores') || '{}');
            tttScore = gameScores[currentUser] || {};
            const chessScores = JSON.parse(localStorage.getItem('ulivre_chess_scores') || '{}');
            chessScore = chessScores[currentUser] || {};
            const extraKeys = ['ulivre_impostor_scores', 'ulivre_hangman_scores', 'ulivre_checkers_scores', 'ulivre_roulette_wallets'];
            extraGameScores = extraKeys.reduce((total, key) => {
                const scores = JSON.parse(localStorage.getItem(key) || '{}');
                return total + (Number(scores[currentUser]?.points) || 0);
            }, 0);
            totalStats.points += Number(tttScore.points) || 0;
            totalStats.points += Number(chessScore.points) || 0;
            totalStats.points += extraGameScores;
        } catch (_) {
            console.warn('[Profile] Pontuação dos jogos indisponível.');
        }
        let ongoingCount = 0;

        const nameInput = document.getElementById('profileNameInput');
        if (nameInput) {
            nameInput.value = loadProfileName();
            nameInput.placeholder = t('profile_name_placeholder');
        }

        const genderSelect = document.getElementById('profileGender');
        if (genderSelect) genderSelect.value = getProfileGender();
        const countrySelect = document.getElementById('profileCountry');
        if (countrySelect) {
            countrySelect.innerHTML = `<option value="">${t('profile_country_not_informed')}</option>` + getCountryOptions(window.getCurrentLanguage?.() || 'pt-br', getProfileCountry());
            countrySelect.value = getProfileCountry();
        }
        ensureProfileDemographicFields();

        const passwordInput = document.getElementById('profilePassword');
        if (passwordInput) {
            passwordInput.value = '';
            passwordInput.placeholder = t('profile_password_placeholder');
            showPasswordSavedIndicator(hasStoredPassword());
            passwordInput.removeEventListener('input', updatePasswordStrengthIndicator);
            passwordInput.addEventListener('input', updatePasswordStrengthIndicator);
            if (passwordInput.value.length > 0) updatePasswordStrengthIndicator.call(passwordInput);
        }

        const matricula = getMatricula();
        const matriculaDisplay = document.getElementById('profileMatriculaDisplay');
        if (matriculaDisplay) matriculaDisplay.textContent = matricula;
        updateProfileCover();

        const listContainer = document.getElementById('profileCoursesList');
        if (listContainer) {
            let listHtml = '<h4 style="margin:0.5rem 0;color:var(--text-secondary);"><i class="fas fa-graduation-cap"></i> ' + t('profile_saved_courses') + '</h4>';
            if (allCourses.length === 0) {
                listHtml += '<p style="color:var(--text-tertiary);font-size:0.9rem;">' + t('profile_no_courses') + '</p>';
            } else {
                for (const course of allCourses) {
                    const stats = course.stats;
                    const isOngoing = stats.progressPercent > 0 && stats.progressPercent < 100;
                    const isCompleted = stats.progressPercent >= 100;
                    let badge = '';
                    if (isOngoing) { badge = '<span class="progress-badge ongoing">' + t('profile_in_progress') + '</span>'; ongoingCount++; }
                    else if (isCompleted) badge = '<span class="progress-badge completed">' + t('profile_completed') + '</span>';
                    totalStats.watchedVideos += stats.watchedVideos;
                    totalStats.totalVideos += stats.totalVideos;
                    totalStats.completedLessons += stats.completedLessons;
                    totalStats.completedDisciplines += stats.completedDisciplines;
                    totalStats.coursePoints += stats.points;
                    const iconClass = ['analista-dados', 'analista-datos', 'data-analyst'].includes(course.id)
                        ? 'chart-line'
                        : ['ciencia-da-computacao', 'ciencias-de-la-computacion'].includes(course.id)
                            ? 'laptop-code'
                            : ['matematica', 'matematica-em-espanhol', 'matematicas', 'math'].includes(course.id)
                                ? 'square-root-alt'
                                : course.id === 'accounting'
                                    ? 'calculator'
                                    : 'book';
                    listHtml +=
                        '<div class="profile-course-item">' +
                        '<div class="profile-course-name">' +
                        '<i class="fas fa-' + iconClass + '"></i> ' + escapeHtml(course.name) + ' ' + badge +
                        '</div>' +
                        '<div class="profile-course-progress">' +
                        '<span>' + stats.progressPercent + '%</span>' +
                        '<span class="points">' + t('profile_lesson_points') + ': ' + stats.lessonPoints + ' · ' + t('profile_exam_points') + ': ' + stats.examPoints + '</span>' +
                        '</div>' +
                        '</div>';
                }
            }
            listContainer.innerHTML = listHtml;
        }

        const ongoingContainer = document.getElementById('ongoingCoursesContainer');
        if (ongoingContainer) {
            if (ongoingCount > 0) {
                ongoingContainer.innerHTML = '<div class="ongoing-courses-summary"><i class="fas fa-play-circle"></i> <span><strong>' + ongoingCount + '</strong> ' + t('profile_in_progress').toLowerCase() + '</span></div>';
            } else {
                ongoingContainer.innerHTML = '';
            }
        }

        const watchedEl = document.getElementById('profileWatchedVideos');
        if (watchedEl) watchedEl.textContent = totalStats.watchedVideos;
        const totalEl = document.getElementById('profileTotalVideos');
        if (totalEl) totalEl.textContent = totalStats.totalVideos;
        const lessonsEl = document.getElementById('profileCompletedLessons');
        if (lessonsEl) lessonsEl.textContent = totalStats.completedLessons;
        const disciplinesEl = document.getElementById('profileCompletedDisciplines');
        if (disciplinesEl) disciplinesEl.textContent = totalStats.completedDisciplines;
        const pointsEl = document.getElementById('profileTotalPoints');
        const gamePoints = (Number(chessScore.points) || 0) + (Number(tttScore.points) || 0) + extraGameScores;
        const grandTotal = totalStats.coursePoints + gamePoints;
        const walletApi = window.UniversidadeLivreWallet;
        syncAcademicPointsToWallet(totalStats.coursePoints, walletApi);
        const livreWallet = walletApi?.get?.() || { coins: 0, points: 0 };
        const livreCoinsEl = document.getElementById('profileLivreCoins');
        const livrePointsEl = document.getElementById('profileLivrePoints');
        if (livreCoinsEl) livreCoinsEl.textContent = String(livreWallet.coins || 0);
        if (livrePointsEl) livrePointsEl.textContent = String(livreWallet.points || 0);
        const convertLivreBtn = document.getElementById('profileConvertLivrePoints');
        if (convertLivreBtn && convertLivreBtn.dataset.bound !== 'true') {
            convertLivreBtn.dataset.bound = 'true';
            convertLivreBtn.addEventListener('click', () => {
                const current = window.UniversidadeLivreWallet?.get?.();
                if (!current?.points) return;
                window.UniversidadeLivreWallet.convertPoints(current.points);
                updateProfileModal();
            });
        }
        if (pointsEl) pointsEl.textContent = gamePoints;
        const coursePointsLabel = document.querySelector('.profile-total-score-card span[data-i18n="profile_course_points"]');
        if (coursePointsLabel) coursePointsLabel.textContent = t('profile_course_points');
        const examDetailsLabel = document.querySelector('#profileExamDetailsBtn span[data-i18n="profile_exam_details"]');
        if (examDetailsLabel) examDetailsLabel.textContent = t('profile_exam_details');
        const gameStatusLabel = document.querySelector('#profileGameStatusBtn span[data-i18n="profile_game_status"]');
        if (gameStatusLabel) gameStatusLabel.textContent = t('profile_game_status');
        const coursePointsEl = document.getElementById('profileCoursePoints');
        if (coursePointsEl) coursePointsEl.textContent = totalStats.coursePoints;
        const grandTotalEl = document.getElementById('profileGrandTotalPoints');
        if (grandTotalEl) grandTotalEl.textContent = grandTotal;
        const activityButton = document.getElementById('profileActivityBtn');
        if (activityButton && activityButton.dataset.bound !== 'true') {
            activityButton.dataset.bound = 'true';
            activityButton.addEventListener('click', () => {
                const details = document.getElementById('profileActivityDetails');
                if (!details) return;
                details.hidden = !details.hidden;
                activityButton.setAttribute('aria-expanded', String(!details.hidden));
                if (!details.hidden) {
                    const gameDetails = document.getElementById('profileGameStatus');
                    const gameButton = document.getElementById('profileGameStatusBtn');
                    if (gameDetails) gameDetails.hidden = true;
                    gameButton?.setAttribute('aria-expanded', 'false');
                    renderActivityDetails();
                }
            });
        }
        const activityLabel = document.querySelector('#profileActivityBtn span[data-i18n="profile_activity_summary"]');
        if (activityLabel) activityLabel.textContent = t('profile_activity_summary');
        const examButton = document.getElementById('profileExamDetailsBtn');
        if (examButton && examButton.dataset.bound !== 'true') {
            examButton.dataset.bound = 'true';
            examButton.addEventListener('click', () => {
                const details = document.getElementById('profileExamDetails');
                if (!details) return;
                details.hidden = !details.hidden;
                examButton.setAttribute('aria-expanded', String(!details.hidden));
                if (!details.hidden) document.getElementById('profileGameStatus').hidden = true;
                if (!details.hidden) renderExamHistory();
            });
        }
        const transcriptButton = document.getElementById('profileTranscriptBtn');
        if (transcriptButton && transcriptButton.dataset.bound !== 'true') {
            transcriptButton.dataset.bound = 'true';
            transcriptButton.addEventListener('click', () => {
                const transcript = document.getElementById('profileTranscript');
                if (!transcript) return;
                transcript.hidden = !transcript.hidden;
                transcriptButton.setAttribute('aria-expanded', String(!transcript.hidden));
                if (!transcript.hidden) renderTranscript();
            });
        }
        const certificatesButton = document.getElementById('profileCertificatesBtn');
        if (certificatesButton && certificatesButton.dataset.bound !== 'true') {
            certificatesButton.dataset.bound = 'true';
            certificatesButton.addEventListener('click', () => {
                const list = document.getElementById('profileCertificatesList');
                if (!list) return;
                list.hidden = !list.hidden;
                certificatesButton.setAttribute('aria-expanded', String(!list.hidden));
                if (!list.hidden) renderCertificates();
            });
        }
        renderCertificates();
        document.getElementById('closeCertificateModal')?.addEventListener('click', closeCertificate);
        document.getElementById('certificateModal')?.addEventListener('click', event => {
            if (event.target.id === 'certificateModal') closeCertificate();
        });
        document.getElementById('closeTranscriptModal')?.addEventListener('click', closeTranscript);
        document.getElementById('transcriptModal')?.addEventListener('click', event => {
            if (event.target.id === 'transcriptModal') closeTranscript();
        });
        document.getElementById('downloadTranscriptBtn')?.addEventListener('click', () => downloadTranscript('png'));
        document.getElementById('downloadTranscriptPdfBtn')?.addEventListener('click', () => downloadTranscript('pdf'));
        const gameStatusButton = document.getElementById('profileGameStatusBtn');
        if (gameStatusButton && gameStatusButton.dataset.bound !== 'true') {
            gameStatusButton.dataset.bound = 'true';
            gameStatusButton.addEventListener('click', () => {
                const details = document.getElementById('profileGameStatus');
                if (!details) return;
                details.hidden = !details.hidden;
                gameStatusButton.setAttribute('aria-expanded', String(!details.hidden));
                if (!details.hidden) {
                    const activityDetails = document.getElementById('profileActivityDetails');
                    const activityButton = document.getElementById('profileActivityBtn');
                    if (activityDetails) activityDetails.hidden = true;
                    activityButton?.setAttribute('aria-expanded', 'false');
                    document.getElementById('profileExamDetails').hidden = true;
                    renderGameStatus();
                }
            });
        }

        updateAuditorioTimeDisplay();
        loadAvatarToModal();
        updateNotesCheckboxes();
        updateProfileTranslations();
    }

    // ========== ESCAPE HTML ==========
    function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
    }

    // ========== INDICADOR DE FORÇA DA SENHA ==========
    function updatePasswordStrengthIndicator() {
        const input = document.getElementById('profilePassword');
        if (!input) return;
        const password = input.value;
        const container = input.closest('.profile-user-section');
        if (!container) return;
        const oldIndicator = container.querySelector('.password-strength-indicator');
        if (oldIndicator) oldIndicator.remove();
        if (password.length === 0) return;
        const strength = checkPasswordStrength(password);
        const feedback = getPasswordFeedback(strength.checks);
        const indicator = document.createElement('div');
        indicator.className = 'password-strength-indicator';
        indicator.style.cssText = 'margin-top:0.5rem;width:100%;background:var(--bg-tertiary);border-radius:8px;padding:0.6rem 1rem;border:1px solid var(--border);';
        const barContainer = document.createElement('div');
        barContainer.style.cssText = 'width:100%;height:6px;background:var(--bg-secondary);border-radius:4px;overflow:hidden;margin-bottom:0.3rem;';
        const bar = document.createElement('div');
        const percent = (strength.passed / strength.total) * 100;
        bar.style.cssText = 'width:' + percent + '%;height:100%;background:' + strength.color + ';transition:width 0.3s;border-radius:4px;';
        barContainer.appendChild(bar);
        indicator.appendChild(barContainer);
        const textRow = document.createElement('div');
        textRow.style.cssText = 'display:flex;justify-content:space-between;color:var(--text-secondary);font-size:0.8rem;';
        const strengthText = document.createElement('span');
        strengthText.textContent = 'Força: ' + strength.strength;
        strengthText.style.color = strength.color;
        strengthText.style.fontWeight = '600';
        textRow.appendChild(strengthText);
        const reqsText = document.createElement('span');
        reqsText.textContent = strength.passed + '/' + strength.total + ' requisitos';
        textRow.appendChild(reqsText);
        indicator.appendChild(textRow);
        if (feedback.length > 0) {
            const feedbackDiv = document.createElement('div');
            feedbackDiv.style.cssText = 'margin-top:0.3rem;font-size:0.75rem;color:var(--text-tertiary);';
            feedbackDiv.textContent = 'Falta: ' + feedback.join(', ');
            indicator.appendChild(feedbackDiv);
        }
        container.appendChild(indicator);
    }

    function updateNotesCheckboxes() {
        const container = document.getElementById('notesCheckboxes');
        if (!container) return;
        const notes = getNotes();
        if (notes.length === 0) {
            container.innerHTML = '<p style="color:var(--text-tertiary);">' + t('profile_no_notes') + '</p>';
            return;
        }
        let html = '';
        for (const note of notes) {
            html += '<label style="display:block;margin:0.2rem 0;"><input type="checkbox" class="note-select" value="' + note.id + '" checked> ' + escapeHtml(note.titulo || 'Sem título') + '</label>';
        }
        container.innerHTML = html;
    }

    // ========== ABRIR/FECHAR MODAL ==========
    function openProfileModal() {
        console.log('[Profile] openProfileModal chamado');
        if (!loadProfileName()) {
            if (typeof window.startOnboarding === 'function') {
                window.startOnboarding();
            } else {
                console.warn('[Profile] Janela de login ainda não está disponível.');
            }
            return;
        }
        const modal = document.getElementById('profileModal');
        if (!modal) {
            console.warn('[Profile] Modal #profileModal não encontrado no DOM');
            return;
        }
        if (!modal.contains(document.activeElement)) {
            profileOpener = document.activeElement instanceof HTMLElement ? document.activeElement : document.getElementById('profileBtn');
        }
        try {
            updateProfileModal();
        } catch (e) {
            console.warn('[Profile] Erro ao atualizar modal, mas abrindo mesmo assim:', e);
        }
        modal.classList.add('show');
        modal.style.display = 'flex';
        modal.removeAttribute('inert');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        console.log('[Profile] Modal aberto com sucesso');
    }

    function selectProfileSection(sectionId) {
        const modalBody = document.querySelector('#profileModal .profile-modal-body');
        if (!modalBody) return;
        modalBody.querySelectorAll('[data-profile-tab]').forEach(tab => {
            const active = tab.dataset.profileTab === sectionId;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        document.querySelectorAll('.profile-header-menu-item[data-profile-section]').forEach(item => {
            const isGamesItem = item.dataset.profileAction === 'games';
            const gamesOpen = document.getElementById('profileGameStatusBtn')?.getAttribute('aria-expanded') === 'true';
            const active = item.dataset.profileSection === sectionId && (isGamesItem ? gamesOpen : !gamesOpen);
            item.classList.toggle('active', active);
            item.setAttribute('aria-checked', active ? 'true' : 'false');
        });
        modalBody.querySelectorAll('.profile-tab-panel').forEach(panel => {
            panel.hidden = panel.id !== sectionId;
            panel.classList.toggle('active', panel.id === sectionId);
        });
    }

    function initHeaderProfileMenu(profileBtn) {
        if (!profileBtn || profileBtn.dataset.profileMenuBound === 'true') return;
        profileBtn.dataset.profileMenuBound = 'true';
        const wrapper = document.createElement('div');
        wrapper.className = 'profile-header-dropdown';
        profileBtn.parentNode.insertBefore(wrapper, profileBtn);
        wrapper.appendChild(profileBtn);

        const menu = document.createElement('div');
        menu.id = 'profileHeaderMenu';
        menu.className = 'profile-header-menu';
        menu.hidden = true;
        menu.setAttribute('role', 'menu');
        profileBtn.setAttribute('aria-controls', menu.id);
        const profileSections = [
            ['profileTabPersonal', 'fa-user', 'profile_tab_personal'],
            ['profileTabStatus', 'fa-chart-line', 'profile_tab_status'],
            ['profileTabSecretary', 'fa-landmark', 'profile_tab_secretary'],
            ['profileTabCourses', 'fa-graduation-cap', 'profile_tab_courses'],
            ['profileTabLivreCoin', 'fa-coins', 'profile_tab_livrecoin'],
            ['profileTabApi', 'fa-key', 'profile_tab_api'],
            ['profileTabTheme', 'fa-palette', 'profile_tab_theme'],
            ['profileTabExport', 'fa-file-export', 'profile_tab_export']
        ];
        profileSections.forEach(([section, icon, label, action]) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'profile-header-menu-item';
            item.setAttribute('role', 'menuitem');
            item.dataset.profileSection = section;
            if (action) item.dataset.profileAction = action;
            item.setAttribute('aria-checked', 'false');
            item.innerHTML = `<i class="fas ${icon}"></i><span data-i18n="${label}">${t(label)}</span>`;
            item.addEventListener('click', () => {
                menu.hidden = true;
                wrapper.classList.remove('profile-menu-open');
                profileBtn.setAttribute('aria-expanded', 'false');
                openProfileModal();
                requestAnimationFrame(() => {
                    selectProfileSection(section);
                    if (action === 'games') {
                        const gameStatusButton = document.getElementById('profileGameStatusBtn');
                        if (gameStatusButton?.getAttribute('aria-expanded') !== 'true') gameStatusButton?.click();
                        selectProfileSection(section);
                    }
                });
            });
            menu.appendChild(item);
        });
        wrapper.appendChild(menu);

        const close = () => {
            menu.hidden = true;
            wrapper.classList.remove('profile-menu-open');
            profileBtn.setAttribute('aria-expanded', 'false');
        };
        const positionMenu = () => {
            const rect = profileBtn.getBoundingClientRect();
            const menuHeight = menu.offsetHeight;
            const gap = 8;
            const viewportPadding = 12;
            const belowTop = rect.bottom + gap;
            const aboveTop = rect.top - menuHeight - gap;
            const top = belowTop + menuHeight <= window.innerHeight - viewportPadding
                ? belowTop
                : Math.max(viewportPadding, aboveTop);
            menu.style.left = `${Math.max(12, Math.min(
                rect.right - menu.offsetWidth,
                window.innerWidth - menu.offsetWidth - 12
            ))}px`;
            menu.style.top = `${top}px`;
        };

        document.body.appendChild(menu);
        profileBtn.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!loadProfileName()) {
                openProfileModal();
                return;
            }
            if (!menu.hidden) {
                close();
                return;
            }
            document.dispatchEvent(new CustomEvent('dropdown:open', { detail: { source: 'profile' } }));
            menu.hidden = false;
            positionMenu();
            wrapper.classList.add('profile-menu-open');
            profileBtn.setAttribute('aria-expanded', 'true');
        });
        document.addEventListener('click', (event) => {
            if (!wrapper.contains(event.target) && !menu.contains(event.target)) close();
        });
        document.addEventListener('dropdown:open', event => {
            if (event.detail?.source !== 'profile') close();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') close();
        });
        window.addEventListener('resize', () => {
            if (!menu.hidden) positionMenu();
        });
        window.addEventListener('scroll', () => {
            if (!menu.hidden) positionMenu();
        }, { passive: true });
    }

    function closeProfileModal() {
        const modal = document.getElementById('profileModal');
        if (!modal) return;
        const returnFocusTarget = profileOpener || document.getElementById('profileBtn');
        if (modal.contains(document.activeElement)) {
            if (returnFocusTarget && typeof returnFocusTarget.focus === 'function') {
                returnFocusTarget.focus({ preventScroll: true });
            } else if (typeof document.activeElement?.blur === 'function') {
                document.activeElement.blur();
            }
        }
        modal.classList.remove('show');
        modal.style.display = 'none';
        modal.setAttribute('inert', '');
        modal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        profileOpener = null;
        console.log('[Profile] Modal fechado');
    }

    // ========== INICIALIZAÇÃO ==========
    let _initialized = false;
    let profileOpener = null;

    function createProfileActionButton(id, icon, translationKey) {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = id;
        button.className = 'profile-details-button';
        button.setAttribute('aria-expanded', 'false');
        const iconElement = document.createElement('i');
        iconElement.className = `fas ${icon}`;
        iconElement.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.dataset.i18n = translationKey;
        label.textContent = t(translationKey);
        button.append(iconElement, label);
        return button;
    }

    function ensureProfileComponents() {
        const modalBody = document.querySelector('#profileModal .profile-modal-body');
        if (!modalBody) return;

        const avatarSection = modalBody.querySelector('.profile-avatar-section');
        if (avatarSection && !modalBody.querySelector('#avatarInput')) {
            const avatarInput = document.createElement('input');
            avatarInput.type = 'file';
            avatarInput.id = 'avatarInput';
            avatarInput.accept = 'image/*';
            avatarInput.hidden = true;
            avatarSection.appendChild(avatarInput);
        }
        if (avatarSection && !modalBody.querySelector('#profileMatriculaDisplay')) {
            const matricula = document.createElement('div');
            matricula.className = 'profile-matricula';
            const label = document.createElement('span');
            label.dataset.i18n = 'profile_matricula';
            label.textContent = t('profile_matricula');
            const value = document.createElement('strong');
            value.id = 'profileMatriculaDisplay';
            matricula.append(label, value);
            avatarSection.appendChild(matricula);
        }
        if (avatarSection && !modalBody.querySelector('#profileCoverPreviewImage')) {
            const coverPreview = document.createElement('div');
            coverPreview.className = 'profile-cover-preview';
            const image = document.createElement('img');
            image.id = 'profileCoverPreviewImage';
            image.alt = '';
            const identity = document.createElement('div');
            identity.className = 'profile-cover-identity';
            const avatarWrapper = modalBody.querySelector('#avatarWrapper');
            const matricula = modalBody.querySelector('.profile-matricula');
            const avatarElement = avatarWrapper === avatarSection
                ? avatarSection.querySelector('.avatar-wrapper, .avatar-container')
                : avatarWrapper;
            if (avatarElement) {
                if (avatarWrapper === avatarSection) avatarElement.id = 'avatarWrapper';
                identity.appendChild(avatarElement);
            }
            if (matricula) identity.appendChild(matricula);
            const chooseButton = document.createElement('button');
            chooseButton.type = 'button';
            chooseButton.id = 'profileCoverChooseBtn';
            chooseButton.className = 'profile-cover-change';
            chooseButton.setAttribute('aria-label', t('profile_choose_cover'));
            chooseButton.innerHTML = `<iconify-icon icon="fluent:board-heart-24-regular" aria-hidden="true"></iconify-icon><span data-i18n="profile_choose_cover">${t('profile_choose_cover')}</span>`;
            coverPreview.append(image, identity, chooseButton);
            const avatarInput = avatarSection.querySelector('#avatarInput');
            if (avatarInput) modalBody.appendChild(avatarInput);
            modalBody.parentElement?.insertBefore(coverPreview, modalBody);
            avatarSection.remove();
        }

        let statusActions = modalBody.querySelector('.profile-status-actions');
        if (!statusActions) {
            statusActions = document.createElement('div');
            statusActions.className = 'profile-status-actions';
            const insertionPoint = modalBody.querySelector('#profileExamDetailsBtn') || modalBody.querySelector('#profileCoursesList');
            if (insertionPoint) modalBody.insertBefore(statusActions, insertionPoint);
            else modalBody.appendChild(statusActions);
        }
        let activityButton = modalBody.querySelector('#profileActivityBtn');
        if (!activityButton) activityButton = createProfileActionButton('profileActivityBtn', 'fa-clock', 'profile_activity_summary');
        let gameStatusButton = modalBody.querySelector('#profileGameStatusBtn');
        if (!gameStatusButton) gameStatusButton = createProfileActionButton('profileGameStatusBtn', 'fa-chart-line', 'profile_game_status');
        if (activityButton.parentElement !== statusActions) statusActions.appendChild(activityButton);
        if (gameStatusButton.parentElement !== statusActions) statusActions.appendChild(gameStatusButton);

        if (!modalBody.querySelector('#profileActivityDetails')) {
            const activityDetails = document.createElement('div');
            activityDetails.id = 'profileActivityDetails';
            activityDetails.className = 'profile-activity-details';
            activityDetails.hidden = true;
            statusActions.after(activityDetails);
        }
        if (!modalBody.querySelector('#profileGameStatus')) {
            const gameStatus = document.createElement('div');
            gameStatus.id = 'profileGameStatus';
            gameStatus.className = 'profile-game-status';
            gameStatus.hidden = true;
            modalBody.querySelector('#profileActivityDetails').after(gameStatus);
        }

        const insertBeforeCourses = element => {
            const courses = modalBody.querySelector('#profileCoursesList');
            if (courses) modalBody.insertBefore(element, courses);
            else modalBody.appendChild(element);
        };
        if (!modalBody.querySelector('#profileTranscriptBtn')) {
            insertBeforeCourses(createProfileActionButton('profileTranscriptBtn', 'fa-file-alt', 'profile_transcript'));
        }
        if (!modalBody.querySelector('#profileTranscript')) {
            const transcript = document.createElement('div');
            transcript.id = 'profileTranscript';
            transcript.className = 'profile-transcript';
            transcript.hidden = true;
            transcript.innerHTML = '<div id="profileTranscriptCourses" class="profile-transcript-courses"></div><div id="profileTranscriptStages" class="profile-transcript-stages"></div>';
            insertBeforeCourses(transcript);
        }
        if (!modalBody.querySelector('#profileCertificatesBtn')) {
            insertBeforeCourses(createProfileActionButton('profileCertificatesBtn', 'fa-certificate', 'profile_certificates'));
        }
        if (!modalBody.querySelector('#profileCertificatesList')) {
            const certificates = document.createElement('div');
            certificates.id = 'profileCertificatesList';
            certificates.className = 'profile-certificates-list';
            certificates.hidden = true;
            insertBeforeCourses(certificates);
        }

        const createCoinStat = (id, labelKey) => {
            const stat = document.createElement('div');
            stat.className = 'stat-item livre-coins-profile-stat';
            const label = document.createElement('span');
            const logo = document.createElement('img');
            logo.className = 'livre-coin-logo';
            logo.src = LIVRE_COIN_LOGO_URL;
            logo.alt = '';
            logo.setAttribute('aria-hidden', 'true');
            const text = document.createElement('span');
            text.dataset.i18n = labelKey;
            text.textContent = t(labelKey);
            label.append(logo, text);
            const value = document.createElement('span');
            value.id = id;
            value.textContent = '0';
            stat.append(label, value);
            insertBeforeCourses(stat);
        };
        if (!modalBody.querySelector('#profileLivreCoins')) createCoinStat('profileLivreCoins', 'profile_total_livre_coins');
        if (!modalBody.querySelector('#profileLivrePoints')) createCoinStat('profileLivrePoints', 'profile_exchange_points');
        if (!modalBody.querySelector('#profileConvertLivrePoints')) {
            const conversion = document.createElement('div');
            conversion.className = 'livre-coins-profile-convert';
            const ratio = document.createElement('span');
            ratio.dataset.i18n = 'profile_livre_coin_ratio';
            ratio.textContent = t('profile_livre_coin_ratio');
            const coinName = document.createElement('span');
            coinName.className = 'livre-coin-name';
            const coinLogo = document.createElement('img');
            coinLogo.className = 'livre-coin-logo';
            coinLogo.src = LIVRE_COIN_LOGO_URL;
            coinLogo.alt = '';
            coinLogo.setAttribute('aria-hidden', 'true');
            const coinNameLabel = document.createElement('span');
            coinNameLabel.dataset.i18n = 'profile_livre_coin';
            coinNameLabel.textContent = t('profile_livre_coin');
            coinName.append(coinLogo, coinNameLabel);
            const summary = document.createElement('span');
            summary.append(ratio, document.createElement('br'), coinName);
            const button = document.createElement('button');
            button.type = 'button';
            button.id = 'profileConvertLivrePoints';
            button.className = 'profile-details-button';
            const actionLabel = document.createElement('span');
            actionLabel.dataset.i18n = 'profile_convert_livre_points';
            actionLabel.textContent = t('profile_convert_livre_points');
            const actionLogo = coinLogo.cloneNode();
            const actionCoinLabel = document.createElement('span');
            actionCoinLabel.dataset.i18n = 'profile_livre_coins';
            actionCoinLabel.textContent = t('profile_livre_coins');
            button.append(actionLabel, actionLogo, actionCoinLabel);
            conversion.append(summary, button);
            insertBeforeCourses(conversion);
        }

        const exportTitle = Array.from(modalBody.querySelectorAll('h4')).find(heading =>
            heading.matches('h4[data-i18n="profile_export_import"]')
            || heading.querySelector('[data-i18n="profile_export_import"]')
        );
        exportTitle?.classList.add('profile-export-title');

        const exportOptions = modalBody.querySelector('.profile-export-options')
            || modalBody.querySelector('#exportCourses')?.closest('label')?.parentElement;
        exportOptions?.classList.add('profile-export-options');
        modalBody.querySelector('#notesSelectionContainer')?.classList.add('profile-export-notes');
        modalBody.querySelector('.profile-actions')?.classList.add('profile-export-actions');
        modalBody.querySelector('.profile-note')?.classList.add('profile-export-disclaimer');
    }

    function initProfileTabs() {
        const modalBody = document.querySelector('#profileModal .profile-modal-body');
        if (!modalBody) return;
        const includeExportTab = true;

        let tabs = modalBody.querySelector('.profile-tabs');
        if (!tabs) {
            const anchor = modalBody.querySelector('.profile-account-fields');
            if (!anchor) return;
            const definitions = [
                ['profileTabPersonal', 'fa-user', 'profile_tab_personal'],
                ['profileTabStatus', 'fa-chart-line', 'profile_tab_status'],
                ['profileTabSecretary', 'fa-landmark', 'profile_tab_secretary'],
                ['profileTabCourses', 'fa-graduation-cap', 'profile_tab_courses'],
                ['profileTabLivreCoin', 'fa-coins', 'profile_tab_livrecoin']
            ];
            definitions.push(['profileTabApi', 'fa-key', 'profile_tab_api']);
            if (includeExportTab) definitions.push(['profileTabExport', 'fa-file-export', 'profile_tab_export']);
            tabs = document.createElement('nav');
            tabs.className = 'profile-tabs';
            tabs.setAttribute('role', 'tablist');
            tabs.setAttribute('aria-label', t('profile_sections_label'));
            definitions.forEach(([id, icon, text], index) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = `profile-tab${index === 0 ? ' active' : ''}`;
                button.setAttribute('role', 'tab');
                button.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
                button.setAttribute('aria-controls', id);
                button.dataset.profileTab = id;
                button.innerHTML = `<i class="fas ${icon}"></i><span data-i18n="${text}">${t(text)}</span>`;
                tabs.appendChild(button);
            });
            anchor.parentNode.insertBefore(tabs, anchor);

        if (!modalBody.querySelector('.profile-tab-panel')) {
            const panels = new Map(definitions.map(([id]) => {
                const panel = document.createElement('section');
                panel.id = id;
                panel.className = `profile-tab-panel${id === 'profileTabPersonal' ? ' active' : ''}`;
                panel.setAttribute('role', 'tabpanel');
                if (id !== 'profileTabPersonal') panel.hidden = true;
                return [id, panel];
            }));
            let panelInsertPoint = anchor;
            panels.forEach(panel => {
                modalBody.insertBefore(panel, panelInsertPoint);
            });

            const move = (selector, panelId) => {
                const element = modalBody.querySelector(selector);
                if (element) panels.get(panelId).appendChild(element);
            };
            const moveAll = (selector, panelId) => {
                modalBody.querySelectorAll(selector).forEach(element => panels.get(panelId).appendChild(element));
            };
            move('.profile-account-fields', 'profileTabPersonal');
            ['#ongoingCoursesContainer', '.profile-stats', '.profile-total-score-card', '.profile-status-actions',
                '#profileActivityDetails', '#profileGameStatus'].forEach(selector => moveAll(selector, 'profileTabStatus'));
            ['#profileExamDetailsBtn', '#profileExamDetails', '#profileTranscriptBtn', '#profileTranscript',
                '#profileCertificatesBtn', '#profileCertificatesList'].forEach(selector => move(selector, 'profileTabSecretary'));
            move('#profileCoursesList', 'profileTabCourses');
            const exportTitle = modalBody.querySelector('.profile-export-title');
            if (exportTitle) panels.get('profileTabExport').appendChild(exportTitle);
            const exportOptions = modalBody.querySelector('.profile-export-options');
            if (exportOptions) {
                panels.get('profileTabExport').appendChild(exportOptions);
            } else {
                ['#exportCourses', '#exportVideos', '#exportBooks', '#exportNotes'].forEach(selector => {
                    const element = modalBody.querySelector(selector)?.closest('label');
                    if (element) panels.get('profileTabExport').appendChild(element);
                });
            }
            ['#notesSelectionContainer', '.profile-actions', '.profile-note'].forEach(selector => {
                const element = modalBody.querySelector(selector);
                if (element) panels.get('profileTabExport').appendChild(element);
            });
        }
        }

        if (!tabs.querySelector('[data-profile-tab="profileTabLivreCoin"]')) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'profile-tab';
            button.setAttribute('role', 'tab');
            button.setAttribute('aria-selected', 'false');
            button.setAttribute('aria-controls', 'profileTabLivreCoin');
            button.dataset.profileTab = 'profileTabLivreCoin';
            button.innerHTML = `<i class="fas fa-coins"></i><span data-i18n="profile_tab_livrecoin">${t('profile_tab_livrecoin')}</span>`;
            tabs.insertBefore(button, tabs.querySelector('[data-profile-tab="profileTabTheme"]') || tabs.querySelector('[data-profile-tab="profileTabExport"]'));
        }

        let livreCoinPanel = modalBody.querySelector('#profileTabLivreCoin');
        if (!livreCoinPanel) {
            livreCoinPanel = document.createElement('section');
            livreCoinPanel.id = 'profileTabLivreCoin';
            livreCoinPanel.className = 'profile-tab-panel';
            livreCoinPanel.hidden = true;
            livreCoinPanel.setAttribute('role', 'tabpanel');
            modalBody.appendChild(livreCoinPanel);
        }
        const coinStats = document.createElement('div');
        coinStats.className = 'profile-stats';
        modalBody.querySelectorAll('.livre-coins-profile-stat').forEach(element => coinStats.appendChild(element));
        if (coinStats.children.length) livreCoinPanel.prepend(coinStats);
        modalBody.querySelectorAll('.livre-coins-profile-convert').forEach(element => livreCoinPanel.appendChild(element));

        if (!tabs.querySelector('[data-profile-tab="profileTabTheme"]')) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'profile-tab';
            button.setAttribute('role', 'tab');
            button.setAttribute('aria-selected', 'false');
            button.setAttribute('aria-controls', 'profileTabTheme');
            button.dataset.profileTab = 'profileTabTheme';
            button.innerHTML = `<i class="fas fa-palette"></i><span data-i18n="profile_tab_theme">${t('profile_tab_theme')}</span>`;
            tabs.insertBefore(button, tabs.querySelector('[data-profile-tab="profileTabTheme"]') || tabs.querySelector('[data-profile-tab="profileTabExport"]'));
        }

        let themePanel = modalBody.querySelector('#profileTabTheme');
        if (!themePanel) {
            themePanel = document.createElement('section');
            themePanel.id = 'profileTabTheme';
            themePanel.className = 'profile-tab-panel';
            themePanel.hidden = true;
            themePanel.setAttribute('role', 'tabpanel');
            modalBody.appendChild(themePanel);
        }
        if (!themePanel.querySelector('.profile-theme-settings')) {
            themePanel.innerHTML = `
                <div class="profile-theme-settings">
                    <h3><i class="fas fa-palette" aria-hidden="true"></i> ${t('profile_tab_theme')}</h3>
                    <p class="profile-theme-description">${t('profile_theme_description')}</p>
                    <div class="profile-theme-options" role="radiogroup" aria-label="${t('profile_tab_theme')}">
                        <label class="profile-theme-option">
                            <input type="radio" name="profileTheme" data-theme-option="light">
                            <i class="fas fa-sun" aria-hidden="true"></i><span>${t('theme_light')}</span>
                        </label>
                        <label class="profile-theme-option">
                            <input type="radio" name="profileTheme" data-theme-option="dark">
                            <i class="fas fa-moon" aria-hidden="true"></i><span>${t('theme_dark')}</span>
                        </label>
                    </div>
                </div>`;
        }
        updateProfileThemeOptions();

        if (!tabs.querySelector('[data-profile-tab="profileTabApi"]')) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'profile-tab';
            button.setAttribute('role', 'tab');
            button.setAttribute('aria-selected', 'false');
            button.setAttribute('aria-controls', 'profileTabApi');
            button.dataset.profileTab = 'profileTabApi';
            button.innerHTML = `<i class="fas fa-key" aria-hidden="true"></i><span data-i18n="profile_tab_api">${t('profile_tab_api')}</span>`;
            tabs.insertBefore(button, tabs.querySelector('[data-profile-tab="profileTabTheme"]') || tabs.querySelector('[data-profile-tab="profileTabExport"]'));
        }

        let apiPanel = modalBody.querySelector('#profileTabApi');
        if (!apiPanel) {
            apiPanel = document.createElement('section');
            apiPanel.id = 'profileTabApi';
            apiPanel.className = 'profile-tab-panel';
            apiPanel.hidden = true;
            apiPanel.setAttribute('role', 'tabpanel');
            modalBody.appendChild(apiPanel);
        }
        if (!apiPanel.querySelector('.profile-api-settings')) {
            apiPanel.innerHTML = `
                <div class="profile-api-settings">
                    <nav class="profile-api-categories" role="tablist" aria-label="${t('profile_api_categories_label')}">
                        <button class="profile-api-category active" type="button" role="tab" aria-selected="true" aria-controls="profileApiAuditorio" data-profile-api-category="auditorio"><i class="fas fa-video" aria-hidden="true"></i><span>${t('profile_api_category_auditorio')}</span></button>
                        <button class="profile-api-category" type="button" role="tab" aria-selected="false" aria-controls="profileApiLibrary" data-profile-api-category="library"><i class="fas fa-book" aria-hidden="true"></i><span>${t('profile_api_category_library')}</span></button>
                    </nav>
                    <section id="profileApiAuditorio" class="profile-api-category-panel" role="tabpanel">
                        <h3 data-i18n="profile_api_youtube_title">${t('profile_api_youtube_title')}</h3>
                        <p data-i18n="auditorio_api_intro">${t('auditorio_api_intro')}</p>
                        <label for="youtubeDataApiKey" data-i18n="profile_youtube_api_key_label">${t('profile_youtube_api_key_label')}</label>
                        <input id="youtubeDataApiKey" type="password" autocomplete="off" spellcheck="false" data-i18n-placeholder="profile_youtube_api_key_placeholder" placeholder="${t('profile_youtube_api_key_placeholder')}">
                        <div class="profile-api-actions">
                            <button id="saveYouTubeApiKeyBtn" class="btn-primary" type="button"><i class="fas fa-save" aria-hidden="true"></i> <span data-i18n="profile_youtube_api_key_save">${t('profile_youtube_api_key_save')}</span></button>
                            <button id="removeYouTubeApiKeyBtn" class="btn-secondary" type="button"><i class="fas fa-trash-alt" aria-hidden="true"></i> <span data-i18n="profile_youtube_api_key_remove">${t('profile_youtube_api_key_remove')}</span></button>
                            <button id="toggleYouTubeApiBtn" class="btn-secondary profile-api-toggle" type="button" aria-pressed="false" disabled>${t('profile_api_enable')}</button>
                        </div>
                        <p id="youtubeApiKeyStatus" class="profile-api-status" role="status" aria-live="polite"></p>
                        <p data-i18n="profile_youtube_api_security_notice">${t('profile_youtube_api_security_notice')}</p>
                        <div class="profile-api-links">
                            <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener noreferrer" data-i18n="profile_youtube_api_enable_link">${t('profile_youtube_api_enable_link')}</a>
                            <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" data-i18n="profile_youtube_api_free_link">${t('profile_youtube_api_free_link')}</a>
                            <a href="https://support.google.com/youtube/contact/yt_api_form" target="_blank" rel="noopener noreferrer" data-i18n="profile_youtube_api_quota_link">${t('profile_youtube_api_quota_link')}</a>
                        </div>
                        <p data-i18n="profile_youtube_api_quota_note">${t('profile_youtube_api_quota_note')}</p>
                    </section>
                    <section id="profileApiLibrary" class="profile-api-category-panel" role="tabpanel" hidden>
                        <h3 data-i18n="profile_api_library_title">${t('profile_api_library_title')}</h3>
                        <p data-i18n="library_api_intro">${t('library_api_intro')}</p>
                        <h4>Google Books</h4>
                        <p data-i18n="library_google_books_description">${t('library_google_books_description')}</p>
                        <label for="googleBooksApiKey" data-i18n="library_api_key_label">${t('library_api_key_label')}</label>
                        <input id="googleBooksApiKey" type="password" autocomplete="off" spellcheck="false" data-i18n-placeholder="library_api_key_placeholder" placeholder="${t('library_api_key_placeholder')}">
                        <div class="profile-api-actions">
                            <button id="saveGoogleBooksApiKeyBtn" class="btn-primary" type="button"><i class="fas fa-save" aria-hidden="true"></i> <span data-i18n="library_api_key_save">${t('library_api_key_save')}</span></button>
                            <button id="removeGoogleBooksApiKeyBtn" class="btn-secondary" type="button"><i class="fas fa-trash-alt" aria-hidden="true"></i> <span data-i18n="library_api_key_remove">${t('library_api_key_remove')}</span></button>
                            <button id="toggleGoogleBooksApiBtn" class="btn-secondary profile-api-toggle" type="button" aria-pressed="false" disabled>${t('profile_api_enable')}</button>
                        </div>
                        <p id="googleBooksApiKeyStatus" class="profile-api-status" role="status" aria-live="polite"></p>
                        <div class="profile-api-links">
                            <a href="https://developers.google.com/books/docs/v1/using#APIKey" target="_blank" rel="noopener noreferrer" data-i18n="library_api_docs_link">${t('library_api_docs_link')}</a>
                            <a href="https://console.cloud.google.com/apis/library/books.googleapis.com" target="_blank" rel="noopener noreferrer" data-i18n="library_api_enable_link">${t('library_api_enable_link')}</a>
                            <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener noreferrer" data-i18n="library_api_create_key_link">${t('library_api_create_key_link')}</a>
                        </div>
                        <h4 data-i18n="library_api_catalog_title">${t('library_api_catalog_title')}</h4>
                        <p data-i18n="library_api_catalog_intro">${t('library_api_catalog_intro')}</p>
                        <div id="libraryApiProviderCatalog" class="profile-api-provider-catalog"></div>
                        <h4 data-i18n="library_api_keyless_title">${t('library_api_keyless_title')}</h4>
                        <p data-i18n="library_api_keyless_sources">${t('library_api_keyless_sources')}</p>
                        <div id="libraryApiSourceToggles" class="profile-api-source-toggles"></div>
                        <p data-i18n="library_api_security_notice">${t('library_api_security_notice')}</p>
                    </section>
                </div>`;
        }
        const setApiCategory = category => {
            apiPanel.querySelectorAll('[data-profile-api-category]').forEach(button => {
                const active = button.dataset.profileApiCategory === category;
                button.classList.toggle('active', active);
                button.setAttribute('aria-selected', String(active));
            });
            apiPanel.querySelectorAll('.profile-api-category-panel').forEach(panel => {
                panel.hidden = panel.id !== (category === 'library' ? 'profileApiLibrary' : 'profileApiAuditorio');
            });
        };
        apiPanel.querySelectorAll('[data-profile-api-category]').forEach(button => {
            if (button.dataset.bound === 'true') return;
            button.dataset.bound = 'true';
            button.addEventListener('click', () => setApiCategory(button.dataset.profileApiCategory));
        });
        setApiCategory('auditorio');

        updateProfileApiControl('youtubeApiKeyStatus', 'toggleYouTubeApiBtn', YOUTUBE_API_KEY_STORAGE_KEY, 'profile_youtube_api_key_saved', 'profile_youtube_api_key_missing');
        updateProfileApiControl('googleBooksApiKeyStatus', 'toggleGoogleBooksApiBtn', GOOGLE_BOOKS_API_KEY_STORAGE_KEY, 'library_api_key_saved', 'library_api_key_missing');

        const bindApiKeyControls = (saveId, removeId, toggleId, inputId, statusId, storageKey, changedEvent, savedKey, missingKey, removedKey, emptyKey) => {
            const saveButton = document.getElementById(saveId);
            if (saveButton && saveButton.dataset.bound !== 'true') {
                saveButton.dataset.bound = 'true';
                saveButton.addEventListener('click', () => {
                    const input = document.getElementById(inputId);
                    const value = input?.value.trim();
                    if (!value) {
                        showToast(t(emptyKey), 'error');
                        return;
                    }
                    try {
                        localStorage.setItem(storageKey, value);
                        localStorage.setItem(getApiEnabledStorageKey(storageKey), 'true');
                        if (input) input.value = '';
                        updateProfileApiControl(statusId, toggleId, storageKey, savedKey, missingKey);
                        window.dispatchEvent(new CustomEvent(changedEvent));
                        showToast(t(savedKey), 'success');
                    } catch (_) {
                        showToast(t('library_api_key_save_error'), 'error');
                    }
                });
            }
            const removeButton = document.getElementById(removeId);
            if (removeButton && removeButton.dataset.bound !== 'true') {
                removeButton.dataset.bound = 'true';
                removeButton.addEventListener('click', () => {
                    try {
                        localStorage.removeItem(storageKey);
                        localStorage.removeItem(getApiEnabledStorageKey(storageKey));
                        updateProfileApiControl(statusId, toggleId, storageKey, savedKey, missingKey);
                        window.dispatchEvent(new CustomEvent(changedEvent));
                        showToast(t(removedKey), 'success');
                    } catch (_) {
                        showToast(t('library_api_key_save_error'), 'error');
                    }
                });
            }
            const toggleButton = document.getElementById(toggleId);
            if (toggleButton && toggleButton.dataset.bound !== 'true') {
                toggleButton.dataset.bound = 'true';
                toggleButton.addEventListener('click', () => {
                    if (!localStorage.getItem(storageKey)) return;
                    try {
                        localStorage.setItem(getApiEnabledStorageKey(storageKey), String(!isStoredApiEnabled(storageKey)));
                        updateProfileApiControl(statusId, toggleId, storageKey, savedKey, missingKey);
                        window.dispatchEvent(new CustomEvent(changedEvent));
                    } catch (_) {
                        showToast(t('library_api_key_save_error'), 'error');
                    }
                });
            }
        };
        bindApiKeyControls('saveYouTubeApiKeyBtn', 'removeYouTubeApiKeyBtn', 'toggleYouTubeApiBtn', 'youtubeDataApiKey', 'youtubeApiKeyStatus', YOUTUBE_API_KEY_STORAGE_KEY, 'youtubeApiKeyChanged', 'profile_youtube_api_key_saved', 'profile_youtube_api_key_missing', 'profile_youtube_api_key_removed', 'profile_youtube_api_key_empty');
        bindApiKeyControls('saveGoogleBooksApiKeyBtn', 'removeGoogleBooksApiKeyBtn', 'toggleGoogleBooksApiBtn', 'googleBooksApiKey', 'googleBooksApiKeyStatus', GOOGLE_BOOKS_API_KEY_STORAGE_KEY, 'googleBooksApiKeyChanged', 'library_api_key_saved', 'library_api_key_missing', 'library_api_key_removed', 'library_api_key_empty');

        tabs.querySelectorAll('[data-profile-tab]').forEach(button => {
            if (button.dataset.bound === 'true') return;
            button.dataset.bound = 'true';
            button.addEventListener('click', () => selectProfileSection(button.dataset.profileTab));
        });
    }

    function updateProfileThemeOptions() {
        const currentTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
        document.querySelectorAll('input[data-theme-option]').forEach(option => {
            const selected = option.dataset.themeOption === currentTheme;
            option.checked = selected;
            option.closest('.profile-theme-option')?.classList.toggle('active', selected);
        });
    }

    function formatReleaseDate(value) {
        if (!value) return '';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return value;
        return new Intl.DateTimeFormat(document.documentElement.lang === 'pt-br'
            ? 'pt-BR'
            : document.documentElement.lang || undefined, {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }).format(date);
    }

    function initAboutModal() {
        const button = document.getElementById('aboutBtn');
        const modal = document.getElementById('aboutModal');
        const closeButton = document.getElementById('closeAboutModal');
        const versionElement = document.getElementById('aboutVersion');
        const headerVersionElement = document.getElementById('headerVersion');
        const updateSection = document.getElementById('aboutUpdateSection');
        const updateStatus = document.getElementById('aboutUpdateStatus');
        const updateButton = document.getElementById('aboutUpdateButton');
        const updatePackages = document.getElementById('aboutUpdatePackages');
        if (!button || !modal || !closeButton || modal.dataset.aboutBound === 'true') return;

        const profileScript = [...document.scripts].find(script => /\/base\/perfil\/profile\.js(?:\?|$)/.test(script.src));
        const appRoot = profileScript ? new URL('../../', profileScript.src) : new URL('./', document.baseURI);
        const projectInfoUrl = new URL('base/project-info.json', appRoot);
        modal.dataset.aboutBound = 'true';
        let previousFocus = null;
        const translate = (key, fallback) => typeof window.t === 'function'
            ? window.t(key)
            : fallback;

        const getInstalledAppInfo = async projectInfo => {
            const fallback = {
                version: projectInfo.launcherVersion || projectInfo.desktopVersion || projectInfo.version || '',
                platform: window.universidadeLivreMobile?.getAppInfo ? 'android' : '',
                arch: '',
                supportedAbis: '',
                supportsAutomaticUpdates: false
            };
            try {
                if (window.universidadeLivreDesktop) {
                    const [version, capabilities] = await Promise.all([
                        window.universidadeLivreDesktop.getVersion?.(),
                        window.universidadeLivreDesktop.getUpdateCapabilities?.()
                    ]);
                    return {
                        ...fallback,
                        version: version || fallback.version,
                        platform: capabilities?.platform || '',
                        arch: capabilities?.arch || '',
                        supportsAutomaticUpdates: Boolean(capabilities?.supportsAutomaticUpdates),
                        installedPackageType: capabilities?.installedPackageType || '',
                        nativePackageType: capabilities?.nativePackageType || ''
                    };
                }
                if (window.universidadeLivreMobile?.getAppInfo) {
                    const info = await window.universidadeLivreMobile.getAppInfo();
                    return {
                        ...fallback,
                        version: info?.version || fallback.version,
                        platform: 'android',
                        supportedAbis: info?.supportedAbis || ''
                    };
                }
            } catch (error) {
                console.warn('[About] Não foi possível consultar a versão instalada do aplicativo.', error);
            }
            return fallback;
        };

        const loadLocalizedAbout = async () => {
            try {
                const response = await fetch(projectInfoUrl);
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const projectInfo = await response.json();
                const installedAppInfo = await getInstalledAppInfo(projectInfo);
                const language = window.getCurrentLanguage?.() || 'pt-br';
                const localizedAbout = projectInfo.aboutByLanguage?.[language] || projectInfo.about || [];
                const localizedLicense = projectInfo.licenseByLanguage?.[language] || projectInfo.license;
                const versionPrefix = translate('about_version_prefix', language === 'en'
                    ? 'Version'
                    : language === 'es'
                        ? 'Versión'
                        : 'Versão');

                const desktopVersionPrefix = translate(
                    'about_desktop_version_prefix',
                    language === 'en'
                        ? 'Launcher version'
                        : language === 'es'
                            ? 'Versión del Launcher'
                            : 'Versão do Launcher'
                );
                const projectVersion = typeof projectInfo.version === 'string' && projectInfo.version
                    ? projectInfo.version
                    : installedAppInfo.version;
                const versionDisplay = window.universidadeLivreDesktop && installedAppInfo.version
                    ? `${versionPrefix} ${projectVersion} · ${desktopVersionPrefix} ${installedAppInfo.version}`
                    : `${versionPrefix} ${projectVersion}`;
                if (typeof projectVersion === 'string') {
                    if (versionElement) versionElement.textContent = versionDisplay;
                    if (headerVersionElement) headerVersionElement.textContent = versionDisplay;
                }

                const aboutText = document.getElementById('aboutText');
                if (aboutText && Array.isArray(localizedAbout)) {
                    aboutText.replaceChildren(...localizedAbout.map(text => {
                        const paragraph = document.createElement('p');
                        paragraph.textContent = text;
                        return paragraph;
                    }));
                }

                const licenseName = document.getElementById('aboutLicenseName');
                const licenseDescription = document.getElementById('aboutLicenseDescription');
                const licenseLink = document.getElementById('aboutLicenseLink');
                if (licenseName) licenseName.textContent = localizedLicense?.name || localizedLicense?.shortName || '';
                if (licenseDescription) licenseDescription.textContent = localizedLicense?.description || '';
                if (licenseLink) {
                    if (localizedLicense?.url) licenseLink.href = localizedLicense.url;
                    licenseLink.textContent = translate('about_license_full_link', 'Read the complete license text');
                }

                const licenseText = document.getElementById('aboutLicenseText');
                if (licenseText) {
                    licenseText.textContent = translate('about_license_loading', 'Loading the complete license text...');
                    const licenseResponse = await fetch(new URL(localizedLicense?.file || 'LICENSE', appRoot));
                    if (!licenseResponse.ok) throw new Error(`HTTP ${licenseResponse.status}`);
                    licenseText.textContent = await licenseResponse.text();
                }
            } catch (error) {
                const licenseText = document.getElementById('aboutLicenseText');
                if (licenseText) licenseText.textContent = translate('about_license_error', 'The complete license file could not be loaded.');
                console.warn('[About] Falha ao carregar conteúdo localizado', error);
            }
        };

        loadLocalizedAbout();
        window.addEventListener('languageChanged', loadLocalizedAbout);

        const hasDesktopUpdater = Boolean(window.universidadeLivreDesktop);
        const hasAndroidUpdater = Boolean(window.universidadeLivreMobile?.getAppInfo);
        if ((hasDesktopUpdater || hasAndroidUpdater) && updateSection && updateStatus) {
            updateSection.hidden = false;
            const controls = document.createElement('div');
            controls.className = 'about-update-controls';
            const checkButton = document.createElement('button');
            checkButton.type = 'button';
            checkButton.className = 'about-update-button';
            checkButton.textContent = translate('about_update_verify', 'Check for updates');
            controls.append(checkButton);
            const nativeInstallButton = hasDesktopUpdater
                ? document.createElement('button')
                : null;
            if (nativeInstallButton) {
                nativeInstallButton.type = 'button';
                nativeInstallButton.className = 'about-update-button';
                nativeInstallButton.hidden = true;
                controls.append(nativeInstallButton);
            }
            updateSection.insertBefore(controls, updateStatus);

            const updateProgress = document.createElement('progress');
            updateProgress.className = 'about-update-progress';
            updateProgress.max = 100;
            updateProgress.value = 0;
            updateProgress.hidden = true;
            updateProgress.setAttribute('aria-label', translate('about_update_progress', 'Update download progress'));
            updateSection.insertBefore(updateProgress, updateButton || updatePackages);

            const releaseNotes = document.createElement('section');
            releaseNotes.className = 'about-update-release-notes';
            releaseNotes.hidden = true;
            const releaseNotesHeading = document.createElement('h3');
            releaseNotesHeading.className = 'about-update-release-heading';
            const releaseNotesBody = document.createElement('div');
            releaseNotesBody.className = 'about-update-release-body';
            releaseNotes.append(releaseNotesHeading, releaseNotesBody);
            if (updatePackages) updatePackages.insertAdjacentElement('afterend', releaseNotes);
            else updateSection.appendChild(releaseNotes);

            let nativeUpdaterActive = false;
            let cancelledUpdateCheck = false;
            let updateCheckController = null;
            let updateCheckSequence = 0;
            let latestCheckedUpdate = null;
            let installedAppInfo = {
                platform: hasAndroidUpdater ? 'android' : 'linux',
                arch: '',
                supportedAbis: '',
                supportsAutomaticUpdates: false,
                installedPackageType: '',
                nativePackageType: ''
            };

            const setDownloadProgress = percent => {
                updateProgress.hidden = false;
                if (Number.isFinite(percent)) {
                    const normalized = Math.max(0, Math.min(100, percent));
                    updateProgress.value = normalized;
                    updateProgress.setAttribute('aria-valuetext', `${Math.round(normalized)}%`);
                } else {
                    updateProgress.removeAttribute('value');
                    updateProgress.removeAttribute('aria-valuetext');
                }
            };
            const clearDownloadProgress = () => {
                updateProgress.hidden = true;
                updateProgress.value = 0;
                updateProgress.removeAttribute('aria-valuetext');
            };
            const showReleaseNotes = update => {
                latestCheckedUpdate = update;
                const version = update.releaseName || update.latestVersion || '';
                releaseNotesHeading.textContent = version
                    ? `${translate('about_update_release_notes', "What's new")} — ${version}`
                    : translate('about_update_release_notes', "What's new");
                releaseNotesBody.textContent = String(update.releaseNotes || '').trim()
                    || translate('about_update_no_release_notes', 'This release has no notes.');
                releaseNotes.hidden = false;
            };
            const isTrustedUpdateUrl = value => {
                try {
                    const url = new URL(value);
                    return url.protocol === 'https:'
                        && ['github.com', 'objects.githubusercontent.com'].includes(url.hostname);
                } catch {
                    return false;
                }
            };
            const makeDownloadButton = (label, handler) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'about-update-button';
                button.textContent = label;
                button.addEventListener('click', handler);
                return button;
            };
            const linuxPackageTypes = [
                { type: 'flatpak', extension: '.flatpak', label: 'Flatpak' },
                { type: 'deb', extension: '.deb', label: 'DEB/APT' },
                { type: 'rpm', extension: '.rpm', label: 'RPM/DNF' },
                { type: 'pacman', extension: '.pacman', label: 'Pacman' }
            ];
            const getLinuxArchitecturePattern = () => {
                const architecture = String(installedAppInfo.arch || '').toLowerCase();
                if (/^(arm64|aarch64)$/.test(architecture)) return /arm64|aarch64/i;
                if (/^(x64|x86_64|amd64)$/.test(architecture)) return /x86_64|x64|amd64/i;
                return null;
            };
            const getCompatibleLinuxAsset = (update, packageType) => {
                const format = linuxPackageTypes.find(candidate => candidate.type === packageType);
                const architecture = getLinuxArchitecturePattern();
                if (!format || !architecture) return null;
                return (update.assets || []).find(asset =>
                    String(asset.name || '').toLowerCase().endsWith(format.extension)
                    && architecture.test(asset.name || '')
                    && isTrustedUpdateUrl(asset.downloadUrl)
                ) || null;
            };
            const updateNativeInstallButton = () => {
                if (!nativeInstallButton) return;
                const packageType = linuxPackageTypes.find(
                    candidate => candidate.type === installedAppInfo.nativePackageType
                );
                nativeInstallButton.hidden = installedAppInfo.platform !== 'linux'
                    || !packageType
                    || !getLinuxArchitecturePattern();
                if (packageType) {
                    nativeInstallButton.textContent = `${translate(
                        'about_update_install_native',
                        'Install natively'
                    )} · ${packageType.label}`;
                }
            };
            const showReleasePageButton = update => {
                if (!updateButton || !update.releaseUrl || !isTrustedUpdateUrl(update.releaseUrl)) return;
                updateButton.hidden = false;
                updateButton.textContent = translate('about_update_release_page', 'Open release page');
                updateButton.onclick = () => window.open(update.releaseUrl, '_blank', 'noopener,noreferrer');
            };
            const compareVersions = (left, right) => {
                const parse = value => {
                    const match = String(value || '').trim().match(
                        /^[vV]?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/
                    );
                    return match ? {
                        numbers: match[1].split('.').map(Number),
                        prerelease: match[2] ? match[2].split('.') : null
                    } : null;
                };
                const a = parse(left);
                const b = parse(right);
                if (!a || !b) return null;
                const count = Math.max(a.numbers.length, b.numbers.length);
                for (let index = 0; index < count; index += 1) {
                    const difference = (a.numbers[index] || 0) - (b.numbers[index] || 0);
                    if (difference) return Math.sign(difference);
                }
                if (!a.prerelease && !b.prerelease) return 0;
                if (!a.prerelease) return 1;
                if (!b.prerelease) return -1;
                const prereleaseCount = Math.max(a.prerelease.length, b.prerelease.length);
                for (let index = 0; index < prereleaseCount; index += 1) {
                    if (a.prerelease[index] === undefined) return -1;
                    if (b.prerelease[index] === undefined) return 1;
                    if (a.prerelease[index] === b.prerelease[index]) continue;
                    const leftNumeric = /^\d+$/.test(a.prerelease[index]);
                    const rightNumeric = /^\d+$/.test(b.prerelease[index]);
                    if (leftNumeric && rightNumeric) {
                        return Math.sign(Number(a.prerelease[index]) - Number(b.prerelease[index]));
                    }
                    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
                    return a.prerelease[index] < b.prerelease[index] ? -1 : 1;
                }
                return 0;
            };
            const isNewerRelease = update => {
                const comparison = compareVersions(update.latestVersion, update.currentVersion);
                if (comparison !== null && comparison !== 0) return comparison > 0;
                const latestDate = Date.parse(update.latestPublishedAt || '');
                const currentDate = Date.parse(update.currentReleaseDate || '');
                return Number.isFinite(latestDate) && Number.isFinite(currentDate) && latestDate > currentDate;
            };
            const isDateBasedUpdate = update => Boolean(update?.hasUpdate)
                && compareVersions(update.latestVersion, update.currentVersion) !== 1;
            const fetchLatestRelease = async (currentVersion, currentReleaseDate, signal) => {
                const response = await fetch(
                    'https://api.github.com/repos/LeandroStanger/UniversidadeLivre/releases/latest',
                    {
                        cache: 'no-store',
                        headers: { Accept: 'application/vnd.github+json' },
                        signal
                    }
                );
                if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
                const release = await response.json();
                const latestVersion = String(release.tag_name || release.name || '');
                if (!latestVersion) throw new Error('A publicação mais recente não informou sua versão.');
                const latestPublishedAt = String(release.published_at || release.created_at || '');
                const update = {
                    currentVersion,
                    currentReleaseDate,
                    latestVersion,
                    releaseName: String(release.name || latestVersion),
                    releaseNotes: String(release.body || ''),
                    latestPublishedAt,
                    releaseUrl: String(release.html_url || ''),
                    assets: Array.isArray(release.assets) ? release.assets.map(asset => ({
                        name: String(asset.name || ''),
                        downloadUrl: String(asset.browser_download_url || '')
                    })) : []
                };
                update.hasUpdate = isNewerRelease(update);
                return update;
            };
            const renderUpdateAssets = update => {
                if (!updatePackages) return;
                updatePackages.replaceChildren();
                updatePackages.hidden = false;

                if (installedAppInfo.platform === 'android') {
                    const apkAssets = (update.assets || []).filter(asset =>
                        /\.apk$/i.test(asset.name || '') && isTrustedUpdateUrl(asset.downloadUrl)
                    );
                    const supportedAbis = String(installedAppInfo.supportedAbis || '')
                        .split(',')
                        .map(abi => abi.trim().toLowerCase())
                        .filter(Boolean);
                    const getApkArchitecture = name => {
                        const assetName = String(name || '').toLowerCase();
                        if (/(?:^|[-_.])(?:arm64-v8a|arm64|aarch64)(?=[-_.]|$)/.test(assetName)) return 'arm64';
                        if (/(?:^|[-_.])(?:x86_64|x64|amd64)(?=[-_.]|$)/.test(assetName)) return 'x86_64';
                        return null;
                    };
                    const normalizedAbis = new Set(supportedAbis.map(abi => {
                        if (/^(arm64-v8a|arm64|aarch64)$/.test(abi)) return 'arm64';
                        if (/^(x86_64|x64|amd64)$/.test(abi)) return 'x86_64';
                        return abi;
                    }));
                    const compatibleAsset = apkAssets.find(asset =>
                        normalizedAbis.has(getApkArchitecture(asset.name))
                    ) || apkAssets.find(asset => /universal|all-arch/i.test(asset.name));
                    if (!compatibleAsset) {
                        updateStatus.textContent = translate(
                            'about_update_package_missing',
                            'No compatible installer was found for this device.'
                        );
                        updatePackages.hidden = true;
                        showReleasePageButton(update);
                        return;
                    }
                    let downloadedPlatformId = null;
                    const installDownloadedApk = async downloadButton => {
                        if (!Number.isSafeInteger(downloadedPlatformId) || downloadedPlatformId <= 0) {
                            throw new Error(translate(
                                'about_update_apk_install_error',
                                'The downloaded APK could not be located for installation.'
                            ));
                        }
                        const result = await window.universidadeLivreMobile.installApk({
                            platformDownloadId: downloadedPlatformId
                        });
                        downloadButton.textContent = translate(
                            'about_update_install_apk',
                            'Install downloaded APK'
                        );
                        updateStatus.textContent = result?.status === 'permission-required'
                            ? translate(
                                'about_update_install_permission_required',
                                'Allow installs from Universidade Livre in Android settings, then tap Install APK again.'
                            )
                            : translate(
                                'about_update_install_prompt',
                                'Confirm the installation in the Android installer.'
                            );
                    };
                    const button = makeDownloadButton(
                        translate('about_update_download_apk', 'Download APK'),
                        async event => {
                            const downloadButton = event.currentTarget;
                            if (downloadedPlatformId !== null) {
                                downloadButton.disabled = true;
                                try {
                                    await installDownloadedApk(downloadButton);
                                } catch (error) {
                                    updateStatus.textContent = error?.message
                                        || translate('about_update_apk_install_error', 'The APK could not be opened for installation.');
                                    console.error('[About] Falha ao abrir o instalador de APK.', error);
                                } finally {
                                    downloadButton.disabled = false;
                                }
                                return;
                            }
                            if (!isTrustedUpdateUrl(compatibleAsset.downloadUrl)) {
                                updateStatus.textContent = translate(
                                    'about_update_error',
                                    'Updates could not be checked right now.'
                                );
                                return;
                            }
                            const downloadId = window.crypto?.randomUUID?.()
                                || `update-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                            const removeProgressListener = window.universidadeLivreMobile.onDownloadProgress?.(
                                progress => {
                                    if (progress.downloadId !== downloadId) return;
                                    setDownloadProgress(progress.videoPercent);
                                    if (progress.status === 'downloading') {
                                        const percent = Number.isFinite(progress.videoPercent)
                                            ? ` ${Math.round(progress.videoPercent)}%`
                                            : '';
                                        updateStatus.textContent = `${translate('about_update_downloading', 'Downloading update...')}${percent}`;
                                    }
                                }
                            );
                            downloadButton.disabled = true;
                            clearDownloadProgress();
                            setDownloadProgress(0);
                            updateStatus.textContent = translate('about_update_downloading', 'Downloading update...');
                            try {
                                const downloadResult = await window.universidadeLivreMobile.downloadFile({
                                    url: compatibleAsset.downloadUrl,
                                    filename: compatibleAsset.name,
                                    directory: 'Atualizacoes',
                                    downloadId
                                });
                                const platformDownloadId = Number(downloadResult?.platformDownloadId);
                                if (!Number.isSafeInteger(platformDownloadId) || platformDownloadId <= 0) {
                                    throw new Error(translate(
                                        'about_update_apk_install_error',
                                        'The downloaded APK could not be located for installation.'
                                    ));
                                }
                                downloadedPlatformId = platformDownloadId;
                                setDownloadProgress(100);
                                await installDownloadedApk(downloadButton);
                            } catch (error) {
                                if (downloadedPlatformId === null) clearDownloadProgress();
                                updateStatus.textContent = error?.message
                                    || translate('about_update_error', 'Updates could not be checked right now.');
                                console.error('[About] Falha ao baixar ou instalar o APK.', error);
                            } finally {
                                removeProgressListener?.();
                                downloadButton.disabled = false;
                                if (downloadedPlatformId !== null) {
                                    downloadButton.textContent = translate(
                                        'about_update_install_apk',
                                        'Install downloaded APK'
                                    );
                                }
                            }
                        }
                    );
                    updatePackages.appendChild(button);
                    return;
                }

                if (installedAppInfo.platform !== 'linux' || installedAppInfo.supportsAutomaticUpdates) return;
                const installedType = linuxPackageTypes.some(
                    candidate => candidate.type === installedAppInfo.installedPackageType
                )
                    ? installedAppInfo.installedPackageType
                    : installedAppInfo.nativePackageType;
                const packageTypes = linuxPackageTypes.filter(
                    candidate => candidate.type === installedType
                );
                for (const packageType of packageTypes) {
                    const asset = getCompatibleLinuxAsset(update, packageType.type);
                    if (!asset) continue;
                    updatePackages.appendChild(makeDownloadButton(
                        `${packageType.label}: ${asset.name}`,
                        async event => {
                            const downloadButton = event.currentTarget;
                            downloadButton.disabled = true;
                            clearDownloadProgress();
                            setDownloadProgress(0);
                            updateStatus.textContent = translate('about_update_downloading', 'Downloading update...');
                            try {
                                await window.universidadeLivreDesktop.downloadPackage(
                                    asset.downloadUrl,
                                    asset.name
                                );
                            } catch (error) {
                                clearDownloadProgress();
                                updateStatus.textContent = error?.message
                                    || translate('about_update_error', 'Updates could not be checked right now.');
                                downloadButton.disabled = false;
                            }
                        }
                    ));
                }
                if (updatePackages.childElementCount === 0) {
                    updatePackages.hidden = true;
                    showReleasePageButton(update);
                }
            };

            if (nativeInstallButton) {
                nativeInstallButton.addEventListener('click', async () => {
                    if (nativeInstallButton.disabled) return;
                    nativeInstallButton.disabled = true;
                    clearDownloadProgress();
                    setDownloadProgress(0);
                    updateStatus.textContent = translate(
                        'about_update_downloading',
                        'Downloading update...'
                    );
                    try {
                        let release = latestCheckedUpdate;
                        if (!release?.assets) {
                            release = await fetchLatestRelease(
                                installedAppInfo.version,
                                '',
                                undefined
                            );
                        }
                        const asset = getCompatibleLinuxAsset(
                            release,
                            installedAppInfo.nativePackageType
                        );
                        if (!asset) {
                            throw new Error(translate(
                                'about_update_native_package_missing',
                                'No compatible native installer was found for this system.'
                            ));
                        }
                        await window.universidadeLivreDesktop.downloadPackage(
                            asset.downloadUrl,
                            asset.name
                        );
                    } catch (error) {
                        clearDownloadProgress();
                        updateStatus.textContent = error?.message
                            || translate('about_update_error', 'Updates could not be checked right now.');
                        console.error('[About] Falha ao baixar o instalador nativo.', error);
                    } finally {
                        nativeInstallButton.disabled = false;
                    }
                });
            }

            if (hasDesktopUpdater && typeof window.universidadeLivreDesktop.onUpdateStatus === 'function') {
                const handleDesktopUpdateStatus = status => {
                    if (status.state === 'development') return;
                    if (status.state === 'manual-package') {
                        installedAppInfo.platform = status.platform || 'linux';
                        installedAppInfo.arch = status.arch || '';
                        installedAppInfo.installedPackageType = status.installedPackageType || '';
                        installedAppInfo.nativePackageType = status.nativePackageType || '';
                        updateNativeInstallButton();
                        return;
                    }
                    if (status.state === 'package-downloading') {
                        const percent = Number.isFinite(status.percent) ? ` ${Math.round(status.percent)}%` : '';
                        updateStatus.textContent = `${translate('about_update_downloading', 'Downloading update...')}${percent}`;
                        setDownloadProgress(status.percent);
                        return;
                    }
                    if (status.state === 'package-downloaded') {
                        updateStatus.textContent = translate('about_update_downloaded', 'Update downloaded and ready to install.');
                        setDownloadProgress(100);
                        if (updatePackages) updatePackages.hidden = true;
                        if (updateButton) {
                            updateButton.hidden = false;
                            updateButton.textContent = translate('about_update_install_package', 'Install downloaded package');
                            updateButton.onclick = async () => {
                                try {
                                    await window.universidadeLivreDesktop.installPackage();
                                } catch (error) {
                                    updateStatus.textContent = error?.message
                                        || translate('about_update_error', 'Updates could not be checked right now.');
                                }
                            };
                        }
                        return;
                    }
                    if (status.state === 'package-installing') {
                        updateStatus.textContent = translate(
                            'about_update_installing_package',
                            'Installing with the system package manager...'
                        );
                        if (updateButton) updateButton.disabled = true;
                        return;
                    }
                    if (status.state === 'package-install-complete') {
                        updateStatus.textContent = translate(
                            'about_update_install_complete',
                            'Native installation completed. Restart the launcher to use the updated version.'
                        );
                        if (updateButton) {
                            updateButton.disabled = false;
                            updateButton.hidden = true;
                        }
                        return;
                    }
                    if (status.state === 'package-error') {
                        updateStatus.textContent = status.message
                            || translate('about_update_error', 'Updates could not be checked right now.');
                        if (updateButton) updateButton.disabled = false;
                        return;
                    }
                    if (
                        (status.state === 'checking' || status.state === 'latest')
                        && isDateBasedUpdate(latestCheckedUpdate)
                    ) {
                        return;
                    }
                    nativeUpdaterActive = true;
                    if (status.state === 'checking') {
                        if (!cancelledUpdateCheck) {
                            updateStatus.textContent = translate('about_update_checking', 'Checking for updates...');
                        }
                    } else if (status.state === 'available') {
                        updateStatus.textContent = `${translate('about_update_available', 'New version available:')} ${status.version}`;
                        clearDownloadProgress();
                    } else if (status.state === 'downloading') {
                        const percent = Number.isFinite(status.percent) ? ` ${Math.round(status.percent)}%` : '';
                        updateStatus.textContent = `${translate('about_update_downloading', 'Downloading update...')}${percent}`;
                        setDownloadProgress(status.percent);
                    } else if (status.state === 'downloaded') {
                        updateStatus.textContent = translate('about_update_downloaded', 'Update downloaded. Installation will finish when the app closes.');
                        setDownloadProgress(100);
                        if (updateButton) {
                            updateButton.hidden = false;
                            updateButton.textContent = translate('about_update_download', 'Download and install new version');
                            updateButton.onclick = () => window.universidadeLivreDesktop.installUpdate()
                                .catch(error => {
                                    updateStatus.textContent = error?.message
                                        || translate('about_update_error', 'Updates could not be checked right now.');
                                });
                        }
                    } else if (status.state === 'latest') {
                        updateStatus.textContent = `${translate('about_update_latest', 'You are using the latest version')}.`;
                        clearDownloadProgress();
                    } else if (status.state === 'error') {
                        updateStatus.textContent = translate('about_update_error', 'Updates could not be checked right now.');
                        clearDownloadProgress();
                    }
                };
                window.universidadeLivreDesktop.onUpdateStatus(handleDesktopUpdateStatus);
                if (typeof window.universidadeLivreDesktop.getUpdateStatus === 'function') {
                    window.universidadeLivreDesktop.getUpdateStatus()
                        .then(status => {
                            if (status) handleDesktopUpdateStatus(status);
                        })
                        .catch(error => {
                            console.warn('[About] Não foi possível consultar o estado do atualizador.', error);
                        });
                }
            }

            const runUpdateCheck = async (manual = false) => {
                updateCheckController?.abort();
                const controller = new AbortController();
                updateCheckController = controller;
                const requestSequence = ++updateCheckSequence;
                let timedOut = false;
                cancelledUpdateCheck = false;
                const timeoutId = window.setTimeout(() => {
                    timedOut = true;
                    controller.abort();
                }, 30000);

                checkButton.textContent = translate('about_update_cancel_check', 'Cancel update');
                updateStatus.textContent = translate('about_update_checking', 'Checking for updates...');
                clearDownloadProgress();
                if (updateButton) {
                    updateButton.hidden = true;
                    updateButton.onclick = null;
                }
                if (updatePackages) {
                    updatePackages.replaceChildren();
                    updatePackages.hidden = true;
                }
                releaseNotes.hidden = true;
                latestCheckedUpdate = null;

                try {
                    const projectResponse = await fetch(projectInfoUrl, {
                        cache: 'no-store',
                        signal: controller.signal
                    });
                    if (!projectResponse.ok) throw new Error(`HTTP ${projectResponse.status}`);
                    const projectInfo = await projectResponse.json();
                    installedAppInfo = await getInstalledAppInfo(projectInfo);
                    let update;
                    if (hasAndroidUpdater) {
                        update = await fetchLatestRelease(
                            installedAppInfo.version,
                            projectInfo.launcherReleaseDate || projectInfo.desktopReleaseDate || '',
                            controller.signal
                        );
                    } else {
                        const params = new URLSearchParams({
                            current: installedAppInfo.version,
                            date: projectInfo.launcherReleaseDate || projectInfo.desktopReleaseDate || ''
                        });
                        const response = await fetch(`/api/check-update.php?${params.toString()}`, {
                            cache: 'no-store',
                            signal: controller.signal
                        });
                        if (!response.ok) throw new Error(`HTTP ${response.status}`);
                        update = await response.json();
                    }
                    if (requestSequence !== updateCheckSequence) return;
                    updateNativeInstallButton();

                    showReleaseNotes(update);
                    if (
                        !hasAndroidUpdater
                        && installedAppInfo.supportsAutomaticUpdates
                        && isDateBasedUpdate(update)
                    ) {
                        updateStatus.textContent = `${translate('about_update_available', 'New version available:')} ${update.latestVersion}`;
                        showReleasePageButton(update);
                        return;
                    }
                    if (!nativeUpdaterActive) {
                        updateStatus.textContent = update.hasUpdate
                            ? `${translate('about_update_available', 'New version available:')} ${update.latestVersion}`
                            : update.latestPublishedAt
                                ? `${translate('about_update_latest', 'You are using the latest version')} (${formatReleaseDate(update.latestPublishedAt)}).`
                                : `${translate('about_update_latest', 'You are using the latest version')}.`;
                    }
                    if (!update.hasUpdate) return;

                    if (hasAndroidUpdater || (
                        installedAppInfo.platform === 'linux'
                        && !installedAppInfo.supportsAutomaticUpdates
                    )) {
                        renderUpdateAssets(update);
                    } else if (
                        manual
                        && installedAppInfo.supportsAutomaticUpdates
                        && typeof window.universidadeLivreDesktop.checkForUpdates === 'function'
                    ) {
                        window.universidadeLivreDesktop.checkForUpdates().catch(error => {
                            updateStatus.textContent = error?.message
                                || translate('about_update_error', 'Updates could not be checked right now.');
                            console.warn('[About] Falha ao iniciar a atualização nativa.', error);
                        });
                    }
                } catch (error) {
                    if (requestSequence !== updateCheckSequence) return;
                    if (controller.signal.aborted) {
                        cancelledUpdateCheck = !timedOut;
                        updateStatus.textContent = timedOut
                            ? translate('about_update_error', 'Updates could not be checked right now.')
                            : translate('about_update_cancelled', 'Update check cancelled.');
                        if (timedOut) console.warn('[About] A verificação de atualização excedeu o tempo limite.');
                    } else {
                        updateStatus.textContent = translate('about_update_error', 'Updates could not be checked right now.');
                        console.warn('[About] Falha ao verificar atualização', error);
                    }
                } finally {
                    window.clearTimeout(timeoutId);
                    if (requestSequence === updateCheckSequence) {
                        updateCheckController = null;
                        checkButton.textContent = translate('about_update_verify', 'Check for updates');
                    }
                }
            };

            checkButton.addEventListener('click', () => {
                if (updateCheckController) updateCheckController.abort();
                else runUpdateCheck(true);
            });
            window.addEventListener('languageChanged', () => {
                checkButton.textContent = translate(
                    updateCheckController ? 'about_update_cancel_check' : 'about_update_verify',
                    updateCheckController ? 'Cancel update' : 'Check for updates'
                );
                updateProgress.setAttribute(
                    'aria-label',
                    translate('about_update_progress', 'Update download progress')
                );
                updateNativeInstallButton();
                if (latestCheckedUpdate) showReleaseNotes(latestCheckedUpdate);
            });
            runUpdateCheck();
        }

        modal.querySelectorAll('.about-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                const panelId = tab.dataset.aboutTab;
                modal.querySelectorAll('.about-tab').forEach(candidate => {
                    const active = candidate === tab;
                    candidate.classList.toggle('active', active);
                    candidate.setAttribute('aria-selected', String(active));
                });
                modal.querySelectorAll('.about-tab-panel').forEach(panel => {
                    const active = panel.id === panelId;
                    panel.hidden = !active;
                    panel.classList.toggle('active', active);
                });
            });
        });

        const openModal = trigger => {
            previousFocus = trigger instanceof HTMLElement
                ? trigger
                : document.activeElement instanceof HTMLElement
                    ? document.activeElement
                    : button;
            modal.hidden = false;
            modal.classList.add('show');
            modal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
            closeButton.focus();
        };

        const closeModal = () => {
            modal.classList.remove('show');
            modal.setAttribute('aria-hidden', 'true');
            modal.hidden = true;
            document.body.style.overflow = '';
            (previousFocus || button).focus();
        };

        document.addEventListener('click', event => {
            const trigger = event.target instanceof Element ? event.target.closest('#aboutBtn') : null;
            if (!trigger) return;
            event.preventDefault();
            openModal(trigger);
        }, true);
        closeButton.addEventListener('click', closeModal);
        modal.addEventListener('click', event => {
            if (event.target === modal) closeModal();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && modal.classList.contains('show')) closeModal();
        });
    }

    async function initProfileSystem() {
        if (_initialized) {
            console.log('[Profile] Sistema já inicializado.');
            return;
        }
        _initialized = true;
        initAboutModal();

        console.log('[Profile] initProfileSystem iniciado');
        const profileBtn = document.getElementById('profileBtn');
        if (profileBtn) {
            profileBtn.setAttribute('aria-haspopup', 'menu');
            profileBtn.setAttribute('aria-expanded', 'false');
            initHeaderProfileMenu(profileBtn);
        }

        // O modal é montado dinamicamente; aguarde o JSON antes de chamar t().
        if (window.i18nReady && typeof window.i18nReady.then === 'function') {
            await window.i18nReady;
        }
        await detectImageBasePath();
        ensureProfileComponents();
        initProfileTabs();

        // ===== ATUALIZAR BOTÃO DE PERFIL =====
        console.log('[Profile] Botão #profileBtn encontrado?', !!profileBtn);

        if (profileBtn) {
            console.log('[Profile] Listener de clique adicionado ao botão #profileBtn');
            setTimeout(updateProfileButton, 50);
            setTimeout(updateProfileButton, 300);
        } else {
            console.warn('[Profile] Botão #profileBtn NÃO encontrado. Verifique o HTML.');
        }

        // ===== AVATAR WRAPPER =====
        const avatarContainer = document.getElementById('avatarWrapper');
        console.log('[Profile] Área do avatar encontrada?', !!avatarContainer);
        if (avatarContainer) {
            avatarContainer.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                console.log('[Profile] Clique no avatarWrapper – abrindo seletor');
                showAvatarSelector();
            });
            console.log('[Profile] Listener de clique adicionado à imagem do perfil');
        } else {
            console.warn('[Profile] Área do avatar não encontrada. O seletor de avatar não funcionará.');
        }
        const coverButton = document.getElementById('profileCoverChooseBtn');
        if (coverButton) coverButton.addEventListener('click', showCoverSelector);

        // ===== FECHAR MODAL DE PERFIL =====
        const closeBtn = document.getElementById('closeProfileModal');
        if (closeBtn) {
            closeBtn.removeEventListener('click', closeProfileModal);
            closeBtn.addEventListener('click', closeProfileModal);
        }

        // ===== MODAL DE PERFIL =====
        const modal = document.getElementById('profileModal');
        if (modal) {
            const overlay = modal.querySelector('.modal-overlay');
            if (overlay) {
                overlay.addEventListener('click', (e) => {
                    if (e.target === overlay) {
                        closeProfileModal();
                    }
                });
            }
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && modal.style.display === 'flex') {
                    closeProfileModal();
                }
            });
        }

        // ===== BOTÕES DE SALVAR =====
        const saveNameBtn = document.getElementById('profileSaveNameBtn');
        if (saveNameBtn) {
            saveNameBtn.innerHTML = '<i class="fas fa-save"></i> ' + t('profile_save_name');
            saveNameBtn.removeEventListener('click', handleSaveName);
            saveNameBtn.addEventListener('click', handleSaveName);
        }

        const saveGenderBtn = document.getElementById('profileSaveGenderBtn');
        if (saveGenderBtn) {
            saveGenderBtn.innerHTML = '<i class="fas fa-save"></i> ' + t('profile_save');
            saveGenderBtn.removeEventListener('click', handleSaveGender);
            saveGenderBtn.addEventListener('click', handleSaveGender);
        }

        const saveCountryBtn = document.getElementById('profileSaveCountryBtn');
        if (saveCountryBtn) {
            saveCountryBtn.innerHTML = '<i class="fas fa-save"></i> ' + t('profile_save');
            saveCountryBtn.removeEventListener('click', handleSaveCountry);
            saveCountryBtn.addEventListener('click', handleSaveCountry);
        }

        ensureProfileDemographicFields();

        document.querySelectorAll('[data-password-visibility]').forEach(toggleBtn => {
            const passwordInput = document.getElementById(toggleBtn.dataset.passwordVisibility);
            if (!passwordInput || toggleBtn.dataset.passwordVisibilityBound === 'true') return;
            toggleBtn.dataset.passwordVisibilityBound = 'true';
            toggleBtn.addEventListener('click', () => {
                const isVisible = passwordInput.type === 'password';
                const labelKey = isVisible ? 'password_visibility_hide' : 'password_visibility_show';
                passwordInput.type = isVisible ? 'text' : 'password';
                toggleBtn.innerHTML = isVisible
                    ? '<iconify-icon icon="fluent:eye-off-32-regular" aria-hidden="true"></iconify-icon>'
                    : '<iconify-icon icon="fluent:eye-48-regular" aria-hidden="true"></iconify-icon>';
                toggleBtn.dataset.i18nAria = labelKey;
                toggleBtn.dataset.i18nTitle = labelKey;
                toggleBtn.setAttribute('aria-label', t(labelKey));
                toggleBtn.title = t(labelKey);
                passwordInput.focus();
            });
        });

        const savePasswordBtn = document.getElementById('profileSavePasswordBtn');
        if (savePasswordBtn) {
            savePasswordBtn.innerHTML = '<i class="fas fa-save"></i> ' + t('profile_save');
            savePasswordBtn.removeEventListener('click', handleSavePassword);
            savePasswordBtn.addEventListener('click', handleSavePassword);
        }

        // Handlers separados
        function handleSaveName() {
            const nameInput = document.getElementById('profileNameInput');
            if (!nameInput) return;
            const name = nameInput.value.trim();
            if (!name) { showToast(t('profile_name_required'), 'error'); return; }
            saveProfileName(name);
        }


        function handleSaveGender() {
            const genderSelect = document.getElementById('profileGender');
            if (!genderSelect) return;
            const gender = genderSelect.value || '';
            saveProfileGender(gender);
        }

        function handleSaveCountry() {
            const countrySelect = document.getElementById('profileCountry');
            if (countrySelect) saveProfileCountry(countrySelect.value);
        }

        async function handleSavePassword() {
            const passwordInput = document.getElementById('profilePassword');
            if (!passwordInput) return;
            const password = passwordInput.value;
            const saved = await saveProfilePassword(password);
            if (saved) {
                passwordInput.value = '';
                passwordInput.type = 'password';
                const visibilityToggle = document.querySelector('[data-password-visibility="profilePassword"]');
                if (visibilityToggle) {
                    visibilityToggle.innerHTML = '<i class="fas fa-eye" aria-hidden="true"></i>';
                    visibilityToggle.dataset.i18nAria = 'password_visibility_show';
                    visibilityToggle.dataset.i18nTitle = 'password_visibility_show';
                    visibilityToggle.setAttribute('aria-label', t('password_visibility_show'));
                    visibilityToggle.title = t('password_visibility_show');
                }
                showPasswordSavedIndicator(true);
            }
        }

        // ===== EXPORTAÇÃO E IMPORTAÇÃO =====
        const exportBtn = document.getElementById('generateExportBtn');
        if (exportBtn) {
            exportBtn.innerHTML = '<i class="fas fa-file-export"></i> ' + t('profile_save_progress');
            exportBtn.removeEventListener('click', handleExport);
            exportBtn.addEventListener('click', handleExport);
        }

        const importBtn = document.getElementById('importProgressBtn');
        if (importBtn) {
            importBtn.innerHTML = '<i class="fas fa-file-import"></i> ' + t('profile_import_progress');
            importBtn.removeEventListener('click', handleImportClick);
            importBtn.addEventListener('click', handleImportClick);
        }

        function handleImportClick() {
            const importInput = document.getElementById('importFileInput');
            if (importInput) importInput.click();
        }

        const importInput = document.getElementById('importFileInput');
        if (importInput) {
            importInput.removeEventListener('change', handleImportChange);
            importInput.addEventListener('change', handleImportChange);
        }

        function handleImportChange(e) {
            if (e.target.files && e.target.files[0]) {
                handleImport(e.target.files[0]);
            }
            e.target.value = '';
        }

        // ===== AVATAR INICIAL =====
        if (!getUserAvatar()) {
            setDefaultAvatar();
        }

        // ===== CARREGAR DADOS NO MODAL =====
        loadAvatarToModal();
        const nameInputField = document.getElementById('profileNameInput');
        if (nameInputField) {
            nameInputField.value = loadProfileName();
            nameInputField.placeholder = t('profile_name_placeholder');
        }
        const genderSelectField = document.getElementById('profileGender');
        if (genderSelectField) {
            genderSelectField.value = getProfileGender();
        }
        const countrySelectField = document.getElementById('profileCountry');
        if (countrySelectField) {
            countrySelectField.innerHTML = `<option value="">${t('profile_country_not_informed')}</option>` + getCountryOptions(window.getCurrentLanguage?.() || 'pt-br', getProfileCountry());
            countrySelectField.value = getProfileCountry();
        }
        const passwordInputField = document.getElementById('profilePassword');
        if (passwordInputField) {
            passwordInputField.placeholder = t('profile_password_placeholder');
            showPasswordSavedIndicator(hasStoredPassword());
        }

        updateProfileButton();
        updateProfileTranslations();

        console.log('[Profile] Sistema de perfil inicializado com sucesso');
    }

    // ========== EXPOSIÇÃO GLOBAL ==========
    window.initProfileSystem = initProfileSystem;
    window.openProfileModal = openProfileModal;
    window.closeProfileModal = closeProfileModal;
    window.updateProfileModal = updateProfileModal;
    window.syncAllCoursePointsToWallet = syncAllCoursePointsToWallet;
    window.updateProfileTranslations = updateProfileTranslations;
    window.handleExport = handleExport;
    window.handleImport = handleImport;
    window.getUserAvatar = getUserAvatar;
    window.loadAvatarToModal = loadAvatarToModal;
    window.updateProfileButton = updateProfileButton;
    window.showAvatarSelector = showAvatarSelector;
    window.saveProfileName = saveProfileName;
    window.saveProfileGender = saveProfileGender;
    window.getProfileCountry = getProfileCountry;
    window.saveProfileCountry = saveProfileCountry;
    window.saveProfileBirthDate = saveProfileBirthDate;
    window.getCountryOptions = getCountryOptions;
    window.getCountrySubdivisionOptions = country => [...(COUNTRY_SUBDIVISIONS[country] || [])];
    window.saveProfilePassword = saveProfilePassword;
    window.saveUserAvatar = saveUserAvatar;
    window.setDefaultAvatar = setDefaultAvatar;
    window.verifyPassword = verifyPassword;
    window.hashPassword = hashPassword;
    window.resizeImage = resizeImage;
    window.checkPasswordStrength = checkPasswordStrength;
    window.getPasswordFeedback = getPasswordFeedback;
    window.getCourseName = getCourseName;
    window.getDisciplineName = getDisciplineName;
    window.validateImportedData = validateImportedData;

    // ========== INICIALIZAÇÃO AUTOMÁTICA ==========
    function autoInit() {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                console.log('[Profile] DOMContentLoaded – iniciando profile');
                if (!window._profileInitialized) {
                    window._profileInitialized = true;
                    initProfileSystem();
                    syncAllCoursePointsToWallet();
                }
            });
        } else {
            console.log('[Profile] DOM já carregado – iniciando profile imediatamente');
            if (!window._profileInitialized) {
                window._profileInitialized = true;
                initProfileSystem();
                syncAllCoursePointsToWallet();
            }
        }
    }

    autoInit();

    // ========== EVENTOS DE HORAS DO AUDITÓRIO ==========
    window.addEventListener('auditorioTimeUpdated', (e) => {
        const seconds = e.detail.seconds;
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const formatted = hours > 0 ? hours + 'h ' + minutes + 'min' : minutes + 'min';
        const el = document.getElementById('profileAuditorioTime');
        if (el) el.textContent = formatted;
    });

    window.addEventListener('chessScoreUpdated', () => {
        const modal = document.getElementById('profileModal');
        if (modal?.style?.display === 'flex') {
            updateProfileModal();
            if (!document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
        }
    });

    window.addEventListener('countryLifePlaytimeUpdated', () => {
        const modal = document.getElementById('profileModal');
        if (modal?.style?.display === 'flex' && !document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
    });

    window.addEventListener('butecoFightingPlaytimeUpdated', () => {
        const modal = document.getElementById('profileModal');
        if (modal?.style?.display === 'flex' && !document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
    });

    window.addEventListener('pes6PlaytimeUpdated', () => {
        const modal = document.getElementById('profileModal');
        if (modal?.style?.display === 'flex' && !document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
    });

    window.addEventListener('tttScoreUpdated', () => {
        const modal = document.getElementById('profileModal');
        if (modal?.style?.display === 'flex') {
            updateProfileModal();
            if (!document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
        }
    });

    ['impostorScoreUpdated', 'hangmanScoreUpdated', 'checkersScoreUpdated', 'rouletteScoreUpdated', 'unoScoreUpdated', 'bichoScoreUpdated'].forEach(eventName => {
        window.addEventListener(eventName, () => {
            const modal = document.getElementById('profileModal');
            if (modal?.style?.display === 'flex') {
                updateProfileModal();
                if (!document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
            }
        });
    });

    window.addEventListener('livreWalletUpdated', () => {
        const modal = document.getElementById('profileModal');
        if (modal?.style?.display === 'flex') {
            updateProfileModal();
            if (!document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
        }
    });

    window.addEventListener('storage', (e) => {
        if (e.key?.startsWith('ulivre_course_') || e.key?.startsWith('ulivre_discipline_exam_') || e.key?.startsWith('ulivre_final_exam_')) {
            syncAllCoursePointsToWallet();
        }
        if (e.key === AUDITORIO_TIME_KEY) {
            const el = document.getElementById('profileAuditorioTime');
            if (el && document.getElementById('profileModal')?.style?.display === 'flex') {
                const seconds = parseInt(e.newValue || '0', 10);
                const hours = Math.floor(seconds / 3600);
                const minutes = Math.floor((seconds % 3600) / 60);
                el.textContent = hours > 0 ? hours + 'h ' + minutes + 'min' : minutes + 'min';
            }
        }
        if ((e.key === 'ulivre_ttt_scores' || e.key === 'ulivre_chess_scores' || e.key === COUNTRY_LIFE_PLAYTIME_KEY || e.key === BUTECO_FIGHTING_PLAYTIME_KEY || e.key === PES6_PLAYTIME_KEY) && document.getElementById('profileModal')?.style?.display === 'flex') {
            updateProfileModal();
            if (!document.getElementById('profileGameStatus')?.hidden) renderGameStatus();
        }
    });

    // ========== REAGIR A MUDANÇAS DE IDIOMA ==========
    window.addEventListener('languageChanged', async (e) => {
        const lang = e.detail.lang || 'pt-br';
        console.log('[Profile] Idioma alterado para:', lang);
        updateProfileButton();
            document.querySelectorAll('#closeCertificateModal').forEach(button => button.setAttribute('aria-label', t('close')));
        const modal = document.getElementById('profileModal');
        if (modal && modal.style.display === 'flex') {
            updateProfileTranslations();
            updateProfileModal();
            updateNotesCheckboxes();
            const examDetails = document.getElementById('profileExamDetails');
            if (examDetails && !examDetails.hidden) renderExamHistory();
            const gameStatus = document.getElementById('profileGameStatus');
            if (gameStatus && !gameStatus.hidden) renderGameStatus();
        }
    });

})();
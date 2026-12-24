// notas.js – Gerenciador de notas modular com Quill 2.0.3
// v2.6.0 - CORREÇÃO: Preservação de ícones nas traduções
// v2.6.0 - CORREÇÃO: Logs para depuração de chaves não encontradas
// v2.6.0 - CORREÇÃO: Fallback inline completo para pt-br e en
// v2.6.1 - MELHORIA: Usa window.t() se disponível, senão fallback interno

(function() {
    'use strict';

    // ========== CONFIGURAÇÕES ==========
    const STORAGE_KEY = 'ulivre_notas_estudo';
    const TAGS_STORAGE_KEY = 'ulivre_notas_tags';
    const MIGRATION_KEY = 'ulivre_notas_v2_migration';
    const VERSIONS_STORAGE_KEY = 'ulivre_notas_versions';
    const PAGE_SETUP_STORAGE_KEY = 'ulivre_notas_page_setup';
    const query = new URLSearchParams(window.location.search);
    const embeddedContext = query.get('embed') === 'discipline'
        && query.get('courseId')?.trim()
        && query.get('discipline')?.trim()
        ? {
            courseId: query.get('courseId').trim(),
            disciplineName: query.get('discipline').trim(),
            lessonNumber: query.get('lesson') || ''
        }
        : null;
    const NOTE_FONT_FAMILIES = ['inter', 'dm-sans', 'manrope', 'plus-jakarta', 'source-sans', 'ibm-plex-serif', 'merriweather', 'fira-code'];
    const PAGE_SIZES = ['A4', 'A3', 'Letter', 'Legal'];
    const DEFAULT_PAGE_SETUP = { paper: 'A4', orientation: 'portrait', margin: 15 };
    
    // Estado da aplicação
    let state = {
        notas: [],
        tags: [],          // { id: string, name: string, color: string }
        editingId: null,
        currentLang: 'pt-br',
        translations: {},
        embedContext: embeddedContext,
        tagFilter: null,   // ID da tag ativa no filtro (null = todas)
        courses: [],
        courseDataCache: new Map(),
        sectionFilter: null,
        showFavorites: false,
        activeView: 'editor',
        attachments: [],
        sourceVisible: false,
        format: 'html',
        autosaveTimer: null,
        versions: []
    };

    if (state.embedContext) document.body.classList.add('notes-embedded');

    function getVisibleNotes() {
        if (!state.embedContext) return state.notas;
        const normalize = value => String(value || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        return state.notas.filter(nota =>
            nota.courseId === state.embedContext.courseId
            && normalize(nota.disciplineName) === normalize(state.embedContext.disciplineName)
        );
    }

    // Elementos do DOM
    let elements = {};
    
    // Quill editor
    let quill = null;
    let lastQuillRange = null;
    let notePageSetup = { ...DEFAULT_PAGE_SETUP };
    const NOTE_FONT_SIZES = ['8px', '9px', '10px', '11px', '12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px', '36px', '48px', '72px'];

    const COURSE_DATA_PATHS = {
        administracao: 'portugues/graduacao/administracao/administracao-data.json',
        accounting: 'ingles/graduacao/accounting/accounting-data.json',
        biologia: 'portugues/graduacao/biologia/biologia-data.json',
        'ciencia-da-computacao': 'portugues/graduacao/ciencia-computacao/ciencia-computacao-data.json',
        'ciencia-de-dados-bacharelado': 'portugues/graduacao/ciencia-de-dados/ciencia-de-dados-bacharelado-data.json',
        ciencia_de_dados: 'portugues/pos-graduacao/ciencia-de-dados/ciencia-de-dados-data.json',
        computacao_grafica: 'portugues/pos-graduacao/computacao-grafica/computacao-grafica-data.json',
        'computer-science': 'ingles/graduacao/computer-science/computer-science-data.json',
        'ciencias-de-la-computacion': 'espanhol/graduacao/ciencias-de-la-computacion/ciencias-de-la-computacion-data.json',
        cybersecurity: 'portugues/pos-graduacao/cybersecurity/cybersecurity-data.json',
        desenvolvimento_web: 'portugues/pos-graduacao/desenvolvimento-web/desenvolvimento-web-data.json',
        devops: 'portugues/pos-graduacao/devops/devops-data.json',
        embarcados: 'portugues/pos-graduacao/embarcados/embarcados-data.json',
        enem: 'portugues/ensino-medio/enem/enem-data.json',
        'engenharia-producao': 'portugues/graduacao/engenharia-producao/engenharia-producao-data.json',
        engenharia_computacao: 'portugues/graduacao/engenharia-computacao/engenharia-computacao-data.json',
        espcex: 'portugues/ensino-medio/espcex/espcex-data.json',
        espanhol: 'portugues/idiomas/espanhol/espanhol-data.json',
        'espanhol-ingles': 'ingles/idiomas/espanhol-ingles/espanhol-ingles-data.json',
        fisica: 'portugues/graduacao/fisica/fisica-data.json',
        'gestao-publica': 'portugues/graduacao/gestao-publica/gestao-publica-data.json',
        ingles: 'portugues/idiomas/ingles/ingles-data.json',
        japones: 'portugues/idiomas/japones/japones-data.json',
        'japones-ingles': 'ingles/idiomas/japones-ingles/japones-ingles-data.json',
        letras: 'portugues/graduacao/letras/letras-data.json',
        'letras-portugues': 'portugues/graduacao/letras-portugues/letras-portugues-data.json',
        'matematica-em-espanhol': 'espanhol/graduacao/matematicas/matematicas-data.json',
        matematica: 'portugues/graduacao/matematica/matematica-data.json',
        'matematica-licenciatura': 'portugues/graduacao/matematica-licenciatura/matematica-licenciatura-data.json',
        math: 'ingles/graduacao/math/math-data.json',
        pedagogia: 'portugues/graduacao/pedagogia/pedagogia-data.json',
        'portugues-brasileiro': 'ingles/idiomas/portugues-brasileiro/portugues-brasileiro-data.json',
        'processos-gerenciais': 'portugues/graduacao/processos-gerenciais/processos-gerenciais-data.json',
        quimica: 'portugues/graduacao/quimica/quimica-data.json',
        'tecnologia-informacao': 'portugues/graduacao/tecnologia-informacao/tecnologia-informacao-data.json'
    };

    // ========== FALLBACKS INLINE (usados apenas se window.t não estiver disponível) ==========
    const FALLBACK_PT = {
        "notas_title": "Notas de Estudo · Universidade Livre",
        "notas_subtitle": "Caderno de Estudos",
        "notas_heading": "Minhas Notas",
        "notas_description": "Crie e organize suas anotações com formatação rica, imagens e muito mais.",
        "notas_editor_title": "Nova Nota",
        "notas_clear_editor": "Limpar editor",
        "notas_title_placeholder": "Título da nota...",
        "notas_title_required": "Esqueceu o título da nota?",
        "notas_course_type_label": "Tipo de curso",
        "notas_course_type_all": "Todos os tipos",
        "notas_course_label": "Curso",
        "notas_course_placeholder": "Selecione um curso",
        "notas_discipline_label": "Disciplina",
        "notas_discipline_placeholder": "Selecione uma disciplina",
        "notas_no_disciplines": "Nenhuma disciplina disponível para este curso.",
        "notas_lesson_label": "Aula",
        "notas_lesson_placeholder": "Selecione uma aula",
        "notas_general_lesson": "Geral (toda a disciplina)",
        "notas_lesson_format": "Aula {{number}}",
        "notas_content_placeholder": "Escreva sua anotação aqui...",
        "notas_save": "Salvar",
        "notas_cancel": "Cancelar",
        "notas_saved": "Notas Salvas",
        "notas_search_placeholder": "Buscar notas...",
        "notas_empty": "Nenhuma nota criada ainda.",
        "notas_edit": "Editar",
        "notas_delete": "Excluir",
        "notas_confirm_delete": "Tem certeza que deseja excluir esta nota?",
        "notas_updated": "Atualizado",
        "notas_created": "Criado",
        "donate_button": "Doar",
        "donate_text": "Doar",
        "back_to_courses": "Voltar para cursos",
        "notas_manage_tags": "Gerenciar tags",
        "notas_filter_by_tag": "Filtrar por tag:",
        "notas_all_tags": "Todas",
        "notas_favorite": "Favoritar",
        "notas_tag_name_placeholder": "Nome da tag",
        "notas_tag_color": "Cor:",
        "notas_add_tag": "Adicionar Tag",
        "notas_manage_tags_title": "Gerenciar Tags",
        "notas_edit_tag": "Editar tag",
        "notas_delete_tag": "Excluir tag",
        "notas_tags": "Tags:",
        "notas_add_tag_to_note": "Adicionar tag à nota",
        "notas_notebook_name": "Universidade Livre",
        "notas_notebook_label": "Meu caderno",
        "notas_new_page": "Nova nota",
        "notas_all_pages": "Minhas Notas",
        "notas_favorites": "Favoritas",
        "notas_general_section": "Geral",
        "profile": "Perfil",
        "auditorio_title": "Auditório",
        "library_button": "Biblioteca"
    };

    const FALLBACK_EN = {
        "notas_title": "Study Notes · Open University",
        "notas_subtitle": "Study Notebook",
        "notas_heading": "My Notes",
        "notas_description": "Create and organize your notes with rich formatting, images, and more.",
        "notas_editor_title": "New Note",
        "notas_clear_editor": "Clear editor",
        "notas_title_placeholder": "Note title...",
        "notas_title_required": "Did you forget the note title?",
        "notas_course_type_label": "Course type",
        "notas_course_type_all": "All types",
        "notas_course_label": "Course",
        "notas_course_placeholder": "Select a course",
        "notas_discipline_label": "Discipline",
        "notas_discipline_placeholder": "Select a discipline",
        "notas_no_disciplines": "No disciplines available for this course.",
        "notas_lesson_label": "Lesson",
        "notas_lesson_placeholder": "Select a lesson",
        "notas_general_lesson": "General (entire discipline)",
        "notas_lesson_format": "Lesson {{number}}",
        "notas_content_placeholder": "Write your note here...",
        "notas_save": "Save",
        "notas_cancel": "Cancel",
        "notas_saved": "Saved Notes",
        "notas_search_placeholder": "Search notes...",
        "notas_empty": "No notes created yet.",
        "notas_edit": "Edit",
        "notas_delete": "Delete",
        "notas_confirm_delete": "Are you sure you want to delete this note?",
        "notas_updated": "Updated",
        "notas_created": "Created",
        "donate_button": "Donate",
        "donate_text": "Donate",
        "back_to_courses": "Back to Courses",
        "notas_manage_tags": "Manage tags",
        "notas_filter_by_tag": "Filter by tag:",
        "notas_all_tags": "All",
        "notas_favorite": "Favorite",
        "notas_tag_name_placeholder": "Tag name",
        "notas_tag_color": "Color:",
        "notas_add_tag": "Add Tag",
        "notas_manage_tags_title": "Manage Tags",
        "notas_edit_tag": "Edit tag",
        "notas_delete_tag": "Delete tag",
        "notas_tags": "Tags:",
        "notas_add_tag_to_note": "Add tag to note",
        "notas_notebook_name": "Open University",
        "notas_notebook_label": "My notebook",
        "notas_new_page": "New note",
        "notas_all_pages": "My Notes",
        "notas_favorites": "Favorites",
        "notas_general_section": "General",
        "profile": "Profile",
        "auditorio_title": "Auditorium",
        "library_button": "Library"
    };

    // ========== MÓDULO I18N ==========
    const I18n = {
        async loadTranslations(lang) {
            // Tenta usar o módulo central i18n se disponível
            if (window.i18n && typeof window.i18n.loadTranslations === 'function') {
                try {
                    await window.i18n.loadTranslations(lang);
                    state.translations = window.i18n.getTranslations ? window.i18n.getTranslations() : {};
                    if (Object.keys(state.translations).length > 0) {
                        console.log('[Notas] Traduções carregadas do módulo central i18n');
                        return true;
                    }
                } catch (e) {
                    console.warn('[Notas] Falha ao carregar do módulo central:', e);
                }
            }

            // Fallback: tenta carregar o arquivo JSON diretamente
            const paths = [
                `../base/lang/${lang}.json`,
                `./base/lang/${lang}.json`,
                `base/lang/${lang}.json`,
                `/base/lang/${lang}.json`
            ];
            for (const path of paths) {
                try {
                    console.log(`[Notas] Tentando carregar traduções de: ${path}`);
                    const response = await fetch(path);
                    if (response.ok) {
                        state.translations = await response.json();
                        console.log(`[Notas] Traduções carregadas com sucesso de ${path}`);
                        return true;
                    } else {
                        console.warn(`[Notas] Falha ao carregar ${path}: HTTP ${response.status}`);
                    }
                } catch (e) {
                    console.warn(`[Notas] Erro ao tentar ${path}:`, e.message);
                }
            }
            // Fallback inline
            console.warn('[Notas] Nenhum arquivo de tradução encontrado. Usando fallback inline.');
            state.translations = (lang === 'en') ? { ...FALLBACK_EN } : { ...FALLBACK_PT };
            return false;
        },

        t(key, fallback = '') {
            if (state.translations && state.translations[key]) {
                return state.translations[key];
            }

            if (window.t && typeof window.t === 'function') {
                try {
                    const globalValue = window.t(key);
                    if (globalValue && globalValue !== key) {
                        return globalValue;
                    }
                } catch (e) {
                    // fallback
                }
            }
            return fallback || key;
        },

        applyTranslations() {
            if (!state.translations || Object.keys(state.translations).length === 0) {
                console.warn('[Notas] applyTranslations ignorado: traduções vazias.');
                return;
            }

            // Se window.applyTranslations estiver disponível, usa-o para evitar duplicação
            if (window.applyTranslations && typeof window.applyTranslations === 'function') {
                try {
                    window.applyTranslations();
                    console.log('[Notas] applyTranslations delegado ao módulo central.');
                    // Ainda assim, aplica as específicas do módulo
                } catch (e) {
                    console.warn('[Notas] Erro ao chamar applyTranslations central:', e);
                }
            }

            // Aplica traduções específicas do módulo notas
            document.querySelectorAll('[data-i18n]').forEach(el => {
                const key = el.getAttribute('data-i18n');
                if (state.translations[key]) {
                    // Verifica se o elemento tem ícone para preservá-lo
                    const icon = el.querySelector('i');
                    if (icon) {
                        // Preserva o ícone e atualiza o texto
                        const iconClone = icon.cloneNode(true);
                        el.innerHTML = '';
                        el.appendChild(iconClone);
                        el.appendChild(document.createTextNode(' ' + state.translations[key]));
                    } else if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                        el.placeholder = state.translations[key];
                    } else {
                        el.innerText = state.translations[key];
                    }
                } else {
                    console.warn(`[Notas] Chave não encontrada: ${key}`);
                }
            });
            // Placeholders
            document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
                const key = el.getAttribute('data-i18n-placeholder');
                if (state.translations[key]) el.placeholder = state.translations[key];
            });
            // Títulos (tooltips)
            document.querySelectorAll('[data-i18n-title]').forEach(el => {
                const key = el.getAttribute('data-i18n-title');
                if (state.translations[key]) el.title = state.translations[key];
            });
            // Título da página
            document.title = this.t('notas_title');
            // Placeholder do Quill
            this.updateQuillPlaceholder();
            // Botão de perfil (se não tiver imagem ou iniciais personalizadas)
            const profileBtn = document.getElementById('profileBtn');
            if (profileBtn && profileBtn.getAttribute('data-profile-custom') !== 'true' &&
                !profileBtn.querySelector('img') && !profileBtn.querySelector('.profile-initials')) {
                const icon = profileBtn.querySelector('i');
                if (icon) {
                    const iconClone = icon.cloneNode(true);
                    profileBtn.innerHTML = '';
                    profileBtn.appendChild(iconClone);
                    profileBtn.appendChild(document.createTextNode(' ' + this.t('profile')));
                } else {
                    profileBtn.innerText = this.t('profile');
                }
            }
            console.log('[Notas] Traduções aplicadas.');
        },

        updateQuillPlaceholder() {
            if (quill) {
                const placeholder = this.t('notas_content_placeholder') || 'Escreva sua anotação aqui...';
                quill.root.setAttribute('data-placeholder', placeholder);
            }
        },

        async setLanguage(lang) {
            if (lang === state.currentLang && Object.keys(state.translations).length > 0) {
                // Já está no idioma, apenas reaplica para garantir
                this.applyTranslations();
                UIRenderer.renderNotasList();
                UIRenderer.renderNotesSectionTree();
                UIRenderer.updateEditorTitle();
                return;
            }
            state.currentLang = lang;
            await this.loadTranslations(lang);
            this.applyTranslations();
            UIRenderer.renderNotasList();
            UIRenderer.updateEditorTitle();
            UIRenderer.renderTagFilterChips();
            // Atualiza o seletor de idioma
            const langPtBtn = document.getElementById('langPtBtn');
            const langEnBtn = document.getElementById('langEnBtn');
            const langEsBtn = document.getElementById('langEsBtn');
            langPtBtn?.classList.toggle('active', lang === 'pt-br');
            langEnBtn?.classList.toggle('active', lang === 'en');
            langEsBtn?.classList.toggle('active', lang === 'es');
            window.updateLanguageSelector?.(lang);
            localStorage.setItem('selectedLanguage', lang);
            // Dispara evento global para sincronizar outros módulos
            window.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang } }));
        }
    };

    const CourseCatalog = {
        getLanguageCode(course) {
            if (!course) return '';

            const raw = (course.language || course.id || course.name || '').toLowerCase();
            const map = {
                pt: 'pt-br',
                'pt-br': 'pt-br',
                portuguese: 'pt-br',
                portugues: 'pt-br',
                br: 'pt-br',
                en: 'en',
                english: 'en',
                ingles: 'en',
                'inglês': 'en',
                es: 'es',
                spanish: 'es',
                espanhol: 'es',
                'espanhol': 'es',
                fr: 'fr',
                french: 'fr',
                frances: 'fr',
                'francês': 'fr',
                de: 'de',
                german: 'de',
                alemao: 'de',
                'alemão': 'de',
                ja: 'ja',
                japanese: 'ja',
                japones: 'ja',
                'japonês': 'ja',
                it: 'it',
                italian: 'it',
                italiano: 'it',
                'italiano': 'it'
            };

            if (course.language) {
                return map[course.language.toLowerCase()] || map[raw] || 'pt-br';
            }

            if (course.courseLevel === 'idiomas') {
                const translatedName = (course.name || '').toLowerCase();
                const normalized = Object.keys(map).find(key => translatedName.includes(key));
                if (normalized) return map[normalized];
            }

            if (map[raw]) return map[raw];

            const id = (course.id || '').toLowerCase();
            const name = (course.name || '').toLowerCase();

            const portugueseCourseIds = [
                'administracao','biologia','ciencia-da-computacao','ciencia-de-dados-bacharelado','ciencia_de_dados',
                'computacao_grafica','desenvolvimento_web','cybersecurity','devops','embarcados','enem','espcex',
                'engenharia_computacao','engenharia-producao','gestao-publica','letras','letras-portugues',
                'matematica','matematica-licenciatura','pedagogia','processos-gerenciais','tecnologia-informacao',
                'fisica','quimica','engenharia-de-producao'
            ];

            if (portugueseCourseIds.includes(id) || /[áàâãéêíóôõúç]/.test(name) || /[áàâãéêíóôõúç]/.test(id)) {
                return 'pt-br';
            }

            if (/(accounting|computer science|math|english|english speakers|for english speakers|science)/i.test(name) || /(accounting|computer science|math|english|science)/i.test(id)) {
                return 'en';
            }

            if (/(matemáticas|ciencias|español|spanish|japonés|japones|portuguese|brasileiro)/i.test(name) || /(espanhol|japones|portugues-brasileiro)/i.test(id)) {
                return 'es';
            }

            return 'pt-br';
        },

        getLanguageName(course) {
            const code = this.getLanguageCode(course);
            if (!code) return '';

            const languageKeys = {
                'pt-br': 'course_language_portuguese',
                en: 'course_language_english',
                es: 'course_language_spanish',
                fr: 'course_language_french',
                de: 'course_language_german',
                ja: 'course_language_japanese',
                it: 'course_language_italian'
            };

            const key = languageKeys[code];
            if (!key) return '';

            const fallback = {
                'pt-br': 'Português',
                en: 'Inglês',
                es: 'Espanhol',
                fr: 'Francês',
                de: 'Alemão',
                ja: 'Japonês',
                it: 'Italiano'
            }[code] || '';

            return I18n.t(key, fallback);
        },

        getLanguageBadge(course) {
            const code = this.getLanguageCode(course);
            if (!code) return '';

            const labels = {
                'pt-br': 'PT',
                en: 'EN',
                es: 'ES',
                fr: 'FR',
                de: 'DE',
                ja: 'JA',
                it: 'IT'
            };

            const label = labels[code] || code.toUpperCase();
            return `<span class="course-language-badge ${code === 'pt-br' ? 'pt' : code}"><i class="fas fa-language" aria-hidden="true"></i><span>${label}</span></span>`;
        },

        renderSelectedCourseBadge() {
            const badge = document.getElementById('selectedCourseLanguageBadge');
            if (!badge) return;

            const courseId = document.getElementById('notaCursoSelect')?.value || '';
            const course = state.courses.find(item => item.id === courseId);
            const html = this.getLanguageBadge(course);
            badge.innerHTML = html;
            badge.hidden = !html;
        },

        async load() {
            try {
                const response = await fetch('../cursos/courses.json');
                if (!response.ok) throw new Error('Falha ao carregar cursos');
                const courses = await response.json();
                state.courses = courses.filter(course => course && course.id && course.name);
            } catch (error) {
                console.error('[Notas] Erro ao carregar catálogo de cursos:', error);
                state.courses = [];
            }
            this.renderCourseOptions();
        },

        renderCourseOptions(selectedId = '') {
            const select = document.getElementById('notaCursoSelect');
            if (!select) return;
            const typeFilter = document.getElementById('notaTipoCursoSelect')?.value || 'all';
            const visibleCourses = state.courses.filter(course => typeFilter === 'all' || course.courseLevel === typeFilter);
            select.innerHTML = `<option value="">${I18n.t('notas_course_placeholder')}</option>` +
                visibleCourses.map(course => {
                    const levelKeys = {
                        graduacao: 'graduacao',
                        'ensino-medio': 'ensino_medio',
                        'pos-graduacao': 'pos_graduacao',
                        idiomas: 'idiomas'
                    };
                    const level = I18n.t(levelKeys[course.courseLevel] || course.courseLevel);
                    const type = course.courseType ? ` - ${I18n.t(course.courseType)}` : '';
                    const languageName = this.getLanguageName(course);
                    const languageLabel = I18n.t('filter_language', 'Idioma');
                    const languageSuffix = languageName ? ` • ${languageLabel}: ${languageName}` : '';
                    return `<option value="${Utils.escapeHtml(course.id)}">${Utils.escapeHtml(course.name)} (${Utils.escapeHtml(level)}${Utils.escapeHtml(type)})${languageSuffix}</option>`;
                }).join('');
            select.disabled = visibleCourses.length === 0;
            select.value = visibleCourses.some(course => course.id === selectedId) ? selectedId : '';
            this.renderSelectedCourseBadge();
        },

        async loadDisciplines(courseId) {
            const select = document.getElementById('notaDisciplinaSelect');
            if (!select) return;
            select.innerHTML = `<option value="">${I18n.t('loading')}</option>`;
            select.disabled = true;
            if (!courseId) {
                this.renderDisciplineOptions([]);
                return;
            }

            let data = state.courseDataCache.get(courseId);
            if (!data) {
                const path = COURSE_DATA_PATHS[courseId];
                if (!path) {
                    this.renderDisciplineOptions([]);
                    return;
                }
                try {
                    const response = await fetch(`../cursos/${path}`);
                    if (!response.ok) throw new Error('Falha ao carregar disciplinas');
                    data = await response.json();
                    state.courseDataCache.set(courseId, data);
                } catch (error) {
                    console.error('[Notas] Erro ao carregar disciplinas:', error);
                    this.renderDisciplineOptions([]);
                    return;
                }
            }

            const disciplines = (data.stages || []).flatMap(stage => stage.disciplines || [])
                .map(discipline => discipline.name)
                .filter(Boolean)
                .filter((name, index, names) => names.indexOf(name) === index);
            this.renderDisciplineOptions(disciplines);
        },

        renderDisciplineOptions(disciplines, selectedName = '') {
            const select = document.getElementById('notaDisciplinaSelect');
            if (!select) return;
            const placeholder = disciplines.length ? I18n.t('notas_discipline_placeholder') : I18n.t('notas_no_disciplines');
            select.innerHTML = `<option value="">${placeholder}</option>` +
                disciplines.map(name => `<option value="${Utils.escapeHtml(name)}">${Utils.escapeHtml(name)}</option>`).join('');
            select.disabled = disciplines.length === 0;
            select.value = selectedName;
        },

        async loadLessons(courseId, disciplineName, selectedLesson = '') {
            const select = document.getElementById('notaAulaSelect');
            if (!select) return;
            select.innerHTML = `<option value="">${I18n.t('loading')}</option>`;
            select.disabled = true;
            if (!courseId || !disciplineName) {
                this.renderLessonOptions(0);
                return;
            }

            let data = state.courseDataCache.get(courseId);
            if (!data) {
                await this.loadDisciplines(courseId);
                data = state.courseDataCache.get(courseId);
            }
            const discipline = (data?.stages || [])
                .flatMap(stage => stage.disciplines || [])
                .find(item => item.name === disciplineName);
            const lessonCount = discipline?.videoIds?.length || discipline?.lessons?.length ||
                (discipline?.type === 'external' || discipline?.type === 'exercise' ? 1 : 0);
            this.renderLessonOptions(lessonCount, selectedLesson);
        },

        renderLessonOptions(lessonCount, selectedLesson = '') {
            const select = document.getElementById('notaAulaSelect');
            if (!select) return;
            const options = lessonCount > 0
                ? `<option value="">${I18n.t('notas_lesson_placeholder')}</option><option value="all">${I18n.t('notas_general_lesson')}</option>` +
                    Array.from({ length: lessonCount }, (_, index) => `<option value="${index + 1}">${I18n.t('notas_lesson_format').replace('{{number}}', index + 1)}</option>`).join('')
                : `<option value="">${I18n.t('notas_lesson_placeholder')}</option>`;
            select.innerHTML = options;
            select.disabled = lessonCount === 0;
            select.value = selectedLesson ? String(selectedLesson) : '';
        },

        getSelected() {
            const courseSelect = document.getElementById('notaCursoSelect');
            const disciplineSelect = document.getElementById('notaDisciplinaSelect');
            const lessonSelect = document.getElementById('notaAulaSelect');
            const course = state.courses.find(item => item.id === courseSelect?.value);
            return {
                courseId: course?.id || '',
                courseName: course?.name || '',
                disciplineName: disciplineSelect?.value || '',
                lessonNumber: lessonSelect?.value && lessonSelect.value !== 'all' ? Number(lessonSelect.value) : '',
                lessonName: lessonSelect?.value && lessonSelect.value !== 'all'
                    ? I18n.t('notas_lesson_format').replace('{{number}}', lessonSelect.value)
                    : ''
            };
        },

        async setSelected(courseId = '', disciplineName = '', lessonNumber = '') {
            this.renderCourseOptions(courseId);
            await this.loadDisciplines(courseId);
            const disciplines = [...(document.getElementById('notaDisciplinaSelect')?.options || [])]
                .slice(1).map(option => option.value);
            this.renderDisciplineOptions(disciplines, disciplineName);
            await this.loadLessons(courseId, disciplineName, lessonNumber);
            if (state.embedContext) {
                ['notaTipoCursoSelect', 'notaCursoSelect', 'notaDisciplinaSelect'].forEach(id => {
                    const select = document.getElementById(id);
                    if (select) select.disabled = true;
                });
            }
        },

        clearSelection() {
            this.renderCourseOptions('');
            this.renderDisciplineOptions([]);
            this.renderLessonOptions(0);
        }
    };

    // ========== MÓDULO DE ARMAZENAMENTO ==========
    const Storage = {
        loadNotas() {
            try {
                const stored = localStorage.getItem(STORAGE_KEY);
                const legacyNotas = stored ? JSON.parse(stored) : [];
                state.notas = Array.isArray(legacyNotas) ? legacyNotas : [];
                this.migrateLegacyNotas();
            } catch (e) {
                console.error('Erro ao carregar notas:', e);
                state.notas = [];
            }
        },

        migrateLegacyNotas() {
            let migratedCount = 0;
            state.notas = state.notas.map(nota => {
                if (nota.schemaVersion === 2) return nota;
                migratedCount++;
                const sectionName = String(nota.disciplineName || nota.courseName || I18n.t('notas_general_section')).trim();
                const sectionId = String(nota.disciplineName || nota.courseId || 'general')
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '') || 'general';
                const now = new Date().toISOString();
                return {
                    ...nota,
                    schemaVersion: 2,
                    format: 'html',
                    notebookId: 'universidade-livre',
                    notebookName: I18n.t('notas_notebook_name'),
                    sectionId,
                    sectionName,
                    pageTitle: String(nota.titulo || '').trim(),
                    createdAt: nota.createdAt || now,
                    updatedAt: nota.updatedAt || nota.createdAt || now,
                    tags: Array.isArray(nota.tags) ? nota.tags : [],
                    attachments: Array.isArray(nota.attachments) ? nota.attachments : []
                };
            });
            this.saveNotas();
            if (migratedCount > 0) {
                localStorage.setItem(MIGRATION_KEY, JSON.stringify({
                    version: 2,
                    migratedAt: new Date().toISOString(),
                    notes: migratedCount
                }));
            }
        },

        saveNotas() {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.notas));
            try {
                const event = new StorageEvent('storage', {
                    key: STORAGE_KEY,
                    newValue: JSON.stringify(state.notas)
                });
                window.dispatchEvent(event);
            } catch (e) {}
        },

        addNota(titulo, conteudoHtml, tags = [], courseId = '', courseName = '', disciplineName = '', lessonNumber = '', lessonName = '') {
            const now = new Date();
            const nota = {
                id: Date.now().toString(),
                schemaVersion: 2,
                format: 'html',
                notebookId: 'universidade-livre',
                notebookName: I18n.t('notas_notebook_name'),
                sectionId: disciplineName
                    ? disciplineName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'general'
                    : (courseId || 'general'),
                sectionName: disciplineName || courseName || I18n.t('notas_general_section'),
                titulo: titulo.trim(),
                pageTitle: titulo.trim(),
                conteudo: conteudoHtml,
                createdAt: now.toISOString(),
                updatedAt: now.toISOString(),
                favorite: false,
                tags: tags,
                attachments: [],
                courseId,
                courseName,
                disciplineName,
                lessonNumber,
                lessonName
            };
            state.notas.unshift(nota);
            this.saveNotas();
            return nota;
        },

        updateNota(id, titulo, conteudoHtml, tags = null, courseId = '', courseName = '', disciplineName = '', lessonNumber = '', lessonName = '') {
            const index = state.notas.findIndex(n => n.id === id);
            if (index !== -1) {
                const updated = {
                    ...state.notas[index],
                    titulo: titulo.trim(),
                    pageTitle: titulo.trim(),
                    conteudo: conteudoHtml,
                    updatedAt: new Date().toISOString()
                };
                if (tags !== null) {
                    updated.tags = tags;
                }
                updated.courseId = courseId;
                updated.courseName = courseName;
                updated.disciplineName = disciplineName;
                updated.lessonNumber = lessonNumber;
                updated.lessonName = lessonName;
                updated.schemaVersion = 2;
                updated.format = 'html';
                updated.notebookId = 'universidade-livre';
                updated.notebookName = I18n.t('notas_notebook_name');
                updated.sectionName = disciplineName || courseName || I18n.t('notas_general_section');
                updated.sectionId = disciplineName
                    ? disciplineName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'general'
                    : (courseId || 'general');
                state.notas[index] = updated;
                this.saveNotas();
                return updated;
            }
            return null;
        },

        deleteNota(id) {
            state.notas = state.notas.filter(n => n.id !== id);
            this.saveNotas();
        }
    };

    // ========== MÓDULO DE TAGS ==========
    const TagManager = {
        loadTags() {
            try {
                const stored = localStorage.getItem(TAGS_STORAGE_KEY);
                state.tags = stored ? JSON.parse(stored) : [];
            } catch (e) {
                state.tags = [];
            }
        },

        saveTags() {
            localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(state.tags));
        },

        createTag(name, color) {
            const tag = { id: Date.now().toString(), name: name.trim(), color };
            state.tags.push(tag);
            this.saveTags();
            return tag;
        },

        updateTag(id, name, color) {
            const tag = state.tags.find(t => t.id === id);
            if (tag) {
                tag.name = name.trim();
                tag.color = color;
                this.saveTags();
            }
        },

        deleteTag(id) {
            state.notas.forEach(nota => {
                nota.tags = (nota.tags || []).filter(tagId => tagId !== id);
            });
            Storage.saveNotas();
            state.tags = state.tags.filter(t => t.id !== id);
            this.saveTags();
        },

        getTagById(id) {
            return state.tags.find(t => t.id === id);
        },

        renderExistingTags() {
            const container = document.getElementById('existingTagsList');
            if (!container) return;

            if (state.tags.length === 0) {
                container.innerHTML = `<p style="color: var(--text-secondary);">${I18n.t('notas_empty')}</p>`;
                return;
            }

            let html = '';
            state.tags.forEach(tag => {
                html += `
                    <div class="tag-item" data-tag-id="${tag.id}">
                        <div class="tag-info">
                            <span class="tag-color-dot" style="background: ${tag.color};"></span>
                            <span>${Utils.escapeHtml(tag.name)}</span>
                        </div>
                        <div class="tag-actions">
                            <button class="edit-tag-btn" data-id="${tag.id}" title="${I18n.t('notas_edit_tag')}"><i class="fas fa-pencil-alt"></i></button>
                            <button class="delete-tag-btn" data-id="${tag.id}" title="${I18n.t('notas_delete_tag')}"><i class="fas fa-trash-alt"></i></button>
                        </div>
                    </div>
                `;
            });
            container.innerHTML = html;
            I18n.applyTranslations();

            container.querySelectorAll('.edit-tag-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const id = btn.dataset.id;
                    const tag = state.tags.find(t => t.id === id);
                    if (tag) {
                        document.getElementById('newTagNameInput').value = tag.name;
                        document.getElementById('newTagColorInput').value = tag.color;
                        document.getElementById('addTagBtn').setAttribute('data-editing-id', id);
                        document.getElementById('addTagBtn').innerHTML = '<i class="fas fa-save"></i> ' + I18n.t('notas_save');
                    }
                });
            });

            container.querySelectorAll('.delete-tag-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const id = btn.dataset.id;
                    UIRenderer.showIntegratedConfirm(
                        I18n.t('notas_delete'),
                        I18n.t('notas_confirm_delete'),
                        I18n.t('notas_delete'),
                        () => {
                            TagManager.deleteTag(id);
                            TagManager.renderExistingTags();
                            UIRenderer.renderNotasList();
                            UIRenderer.renderTagFilterChips();
                        }
                    );
                });
            });
        }
    };

    // ========== MÓDULO DE UTILITÁRIOS ==========
    const Utils = {
        stripHtml(html) {
            const tmp = document.createElement('div');
            tmp.innerHTML = html;
            return tmp.textContent || tmp.innerText || '';
        },

        formatDate(dateString) {
            const date = new Date(dateString);
            return date.toLocaleDateString(state.currentLang === 'pt-br' ? 'pt-BR' : 'en-US', {
                day: '2-digit', month: '2-digit', year: 'numeric'
            });
        },

        escapeHtml(text) {
            const map = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#039;'
            };
            return text.replace(/[&<>"']/g, m => map[m]);
        }
    };

    // ========== MÓDULO DE RENDERIZAÇÃO ==========
    const UIRenderer = {
        setNotesView(view) {
            const showingSavedNotes = view === 'saved';
            const workspace = document.querySelector('.notes-workspace');
            state.activeView = view;
            document.getElementById('noteEditorCard').hidden = showingSavedNotes;
            document.getElementById('savedNotesCard').hidden = !showingSavedNotes;
            workspace?.classList.toggle('showing-editor', !showingSavedNotes);
            workspace?.classList.toggle('showing-saved-notes', showingSavedNotes);
            document.getElementById('newNotePageBtn')?.setAttribute('aria-pressed', String(!showingSavedNotes));
            document.getElementById('showSavedNotesBtn')?.setAttribute('aria-pressed', String(showingSavedNotes));
        },

        updateEditorTitle() {
            const editorTitle = document.querySelector('.editor-title');
            if (editorTitle) {
                editorTitle.innerText = state.editingId ? I18n.t('notas_edit') : I18n.t('notas_editor_title');
            }
        },

        renderTagFilterChips() {
            const container = document.getElementById('tagChips');
            const filterContainer = document.getElementById('tagFilterContainer');
            if (!container || !filterContainer) return;

            if (state.tags.length === 0) {
                filterContainer.style.display = 'none';
                return;
            }
            filterContainer.style.display = 'flex';

            let html = `<div class="chip ${state.tagFilter === null ? 'active' : ''}" data-tag-id="">${I18n.t('notas_all_tags')}</div>`;
            state.tags.forEach(tag => {
                html += `<div class="chip ${state.tagFilter === tag.id ? 'active' : ''}" style="border-color: ${tag.color};" data-tag-id="${tag.id}">
                    <span class="tag-color-dot" style="background: ${tag.color};"></span> ${Utils.escapeHtml(tag.name)}
                </div>`;
            });
            container.innerHTML = html;
            I18n.applyTranslations();

            container.querySelectorAll('.chip').forEach(chip => {
                chip.addEventListener('click', () => {
                    const tagId = chip.dataset.tagId || null;
                    state.tagFilter = tagId;
                    this.renderTagFilterChips();
                    this.renderNotasList();
                });
            });
        },

        renderNoteTagsSelector(selectedTagIds = []) {
            const container = document.getElementById('availableTagsContainer');
            const selectorDiv = document.getElementById('noteTagsSelector');
            if (!container || !selectorDiv) return;

            if (state.tags.length === 0) {
                selectorDiv.style.display = 'none';
                return;
            }
            selectorDiv.style.display = 'flex';

            let html = '';
            state.tags.forEach(tag => {
                const isSelected = selectedTagIds.includes(tag.id);
                html += `<span class="selectable-tag ${isSelected ? 'selected' : ''}" style="background: ${tag.color}20; border-color: ${tag.color};" data-tag-id="${tag.id}">
                    ${Utils.escapeHtml(tag.name)}
                </span>`;
            });
            container.innerHTML = html;
            I18n.applyTranslations();

            container.querySelectorAll('.selectable-tag').forEach(el => {
                el.addEventListener('click', () => {
                    const tagId = el.dataset.tagId;
                    const currentTags = this.getSelectedTagsFromSelector();
                    const index = currentTags.indexOf(tagId);
                    if (index > -1) {
                        currentTags.splice(index, 1);
                    } else {
                        currentTags.push(tagId);
                    }
                    this.renderNoteTagsSelector(currentTags);
                });
            });
        },

        getSelectedTagsFromSelector() {
            const container = document.getElementById('availableTagsContainer');
            if (!container) return [];
            const selected = [];
            container.querySelectorAll('.selectable-tag.selected').forEach(el => {
                selected.push(el.dataset.tagId);
            });
            return selected;
        },

        readFileAsDataUrl(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(file);
            });
        },

        openNoteDialog(title, bodyHtml, confirmLabel = 'Inserir') {
            const dialog = document.getElementById('noteDialog');
            const titleElement = document.getElementById('noteDialogTitle');
            const body = document.getElementById('noteDialogBody');
            const confirmButton = document.getElementById('confirmNoteDialog');
            if (!dialog || !titleElement || !body || !confirmButton) return null;
            titleElement.textContent = title;
            body.innerHTML = bodyHtml;
            dialog.classList.toggle('note-dialog-color-open', Boolean(body.querySelector('.note-color-picker')));
            confirmButton.textContent = confirmLabel;
            confirmButton.disabled = false;
            dialog.style.display = 'flex';
            dialog.setAttribute('aria-hidden', 'false');
            const firstInput = body.querySelector('input, textarea, select');
            window.setTimeout(() => firstInput?.focus(), 0);
            return dialog;
        },

        closeNoteDialog() {
            const dialog = document.getElementById('noteDialog');
            if (!dialog) return;
            dialog.style.display = 'none';
            dialog.setAttribute('aria-hidden', 'true');
            dialog.classList.remove('note-dialog-color-open');
            document.getElementById('noteDialogBody').innerHTML = '';
        },

        showIntegratedNotice(title, message, confirmLabel = 'OK') {
            this.openNoteDialog(title, `<p>${Utils.escapeHtml(message)}</p>`, confirmLabel);
            const confirmButton = document.getElementById('confirmNoteDialog');
            const oldConfirm = confirmButton.cloneNode(true);
            confirmButton.replaceWith(oldConfirm);
            oldConfirm.addEventListener('click', () => this.closeNoteDialog(), { once: true });
        },

        showIntegratedConfirm(title, message, confirmLabel, onConfirm) {
            this.openNoteDialog(title, `<p>${Utils.escapeHtml(message)}</p>`, confirmLabel);
            const confirmButton = document.getElementById('confirmNoteDialog');
            const oldConfirm = confirmButton.cloneNode(true);
            confirmButton.replaceWith(oldConfirm);
            oldConfirm.addEventListener('click', () => {
                this.closeNoteDialog();
                onConfirm();
            }, { once: true });
        },

        renderAttachments() {
            const container = document.getElementById('noteAttachmentsList');
            if (!container) return;
            if (!state.attachments.length) {
                container.innerHTML = '';
                container.hidden = true;
                return;
            }
            container.hidden = false;
            container.innerHTML = state.attachments.map((attachment, index) => `
                <div class="note-attachment-item">
                    <i class="fas fa-file" aria-hidden="true"></i>
                    <a href="${attachment.dataUrl}" download="${Utils.escapeHtml(attachment.name)}">${Utils.escapeHtml(attachment.name)}</a>
                    <small>${Math.max(1, Math.round(attachment.size / 1024))} KB</small>
                    <button type="button" class="remove-note-attachment" data-attachment-index="${index}" title="Remover anexo" aria-label="Remover anexo">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            `).join('');
            container.querySelectorAll('.remove-note-attachment').forEach(button => {
                button.addEventListener('click', () => {
                    state.attachments.splice(Number(button.dataset.attachmentIndex), 1);
                    this.renderAttachments();
                });
            });
        },

        insertTextAtCursor(text, formats = null) {
            if (!quill || !text) return;
            const range = quill.getSelection(true);
            const index = range?.index ?? quill.getLength() - 1;
            if (range?.length) quill.deleteText(index, range.length, 'user');
            if (formats) quill.insertText(index, text, formats, 'user');
            else quill.insertText(index, text, 'user');
            quill.setSelection(index + text.length, 0, 'silent');
        },

        insertSpace() {
            this.insertTextAtCursor('\n\n');
        },

        insertDateTime(kind) {
            const locale = state.currentLang === 'pt-br' ? 'pt-BR' : state.currentLang === 'es' ? 'es-ES' : 'en-US';
            const now = new Date();
            const date = new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(now);
            const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(now);
            this.insertTextAtCursor(kind === 'date' ? date : kind === 'time' ? time : `${date} ${time}`);
        },

        insertNoteTag(kind) {
            const tags = {
                todo: { text: '☐ Para fazer: ', color: '#16a34a' },
                important: { text: '★ Importante: ', color: '#eab308' },
                question: { text: '❓ Pergunta: ', color: '#8b5cf6' }
            };
            const tag = tags[kind];
            if (tag) this.insertTextAtCursor(tag.text, { bold: true, color: tag.color });
        },

        applyPageSetup(settings, persist = true) {
            const paper = PAGE_SIZES.includes(settings.paper) ? settings.paper : DEFAULT_PAGE_SETUP.paper;
            const orientation = settings.orientation === 'landscape' ? 'landscape' : 'portrait';
            const margin = Math.min(30, Math.max(5, Number(settings.margin) || DEFAULT_PAGE_SETUP.margin));
            notePageSetup = { paper, orientation, margin };

            let printStyle = document.getElementById('notePrintPageSetup');
            if (!printStyle) {
                printStyle = document.createElement('style');
                printStyle.id = 'notePrintPageSetup';
                document.head.appendChild(printStyle);
            }
            printStyle.textContent = `@media print { @page { size: ${paper} ${orientation}; margin: ${margin}mm; } }`;
            if (persist) localStorage.setItem(PAGE_SETUP_STORAGE_KEY, JSON.stringify(notePageSetup));
        },

        restorePageSetup() {
            try {
                const stored = JSON.parse(localStorage.getItem(PAGE_SETUP_STORAGE_KEY) || 'null');
                if (stored && typeof stored === 'object') this.applyPageSetup(stored, false);
                else this.applyPageSetup(DEFAULT_PAGE_SETUP, false);
            } catch (error) {
                console.warn('[Notas] Configuração de página inválida:', error);
                this.applyPageSetup(DEFAULT_PAGE_SETUP, false);
            }
        },

        openPageSetupDialog() {
            const sizeOptions = PAGE_SIZES.map(size => `<option value="${size}" ${notePageSetup.paper === size ? 'selected' : ''}>${size}</option>`).join('');
            this.openNoteDialog('Configuração da página', `
                <div class="note-dialog-field"><label for="notePagePaper">Tamanho do papel</label><select id="notePagePaper">${sizeOptions}</select></div>
                <div class="note-dialog-field"><label for="notePageOrientation">Orientação</label><select id="notePageOrientation">
                    <option value="portrait" ${notePageSetup.orientation === 'portrait' ? 'selected' : ''}>Retrato</option>
                    <option value="landscape" ${notePageSetup.orientation === 'landscape' ? 'selected' : ''}>Paisagem</option>
                </select></div>
                <div class="note-dialog-field"><label for="notePageMargin">Margens (mm)</label><input id="notePageMargin" type="number" min="5" max="30" step="1" value="${notePageSetup.margin}"></div>
                <p>As opções serão aplicadas ao imprimir a página.</p>
            `, 'Aplicar');
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.addEventListener('click', () => {
                const settings = {
                    paper: document.getElementById('notePagePaper')?.value,
                    orientation: document.getElementById('notePageOrientation')?.value,
                    margin: document.getElementById('notePageMargin')?.value
                };
                this.closeNoteDialog();
                try {
                    this.applyPageSetup(settings);
                } catch (error) {
                    console.error('[Notas] Não foi possível salvar a configuração da página:', error);
                    this.showIntegratedNotice('Configuração da página', 'As opções foram aplicadas, mas não puderam ser salvas neste navegador.');
                }
            });
        },

        openFindTagsDialog() {
            this.openNoteDialog('Localizar tags', `
                <div class="note-dialog-field"><label for="noteFindTag">Tag para localizar</label><select id="noteFindTag">
                    <option value="Para fazer:">Para fazer</option>
                    <option value="Importante:">Importante</option>
                    <option value="Pergunta:">Pergunta</option>
                </select></div>
            `, 'Localizar');
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.addEventListener('click', () => {
                const query = document.getElementById('noteFindTag')?.value;
                if (elements.searchInput && query) {
                    elements.searchInput.value = query;
                    elements.searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                }
                this.closeNoteDialog();
            });
        },

        openFollowUpDialog() {
            this.openNoteDialog('Criar tarefa de acompanhamento', `
                <div class="note-dialog-field"><label for="noteFollowUpTitle">Tarefa</label><input id="noteFollowUpTitle" type="text" maxlength="160" placeholder="O que precisa acompanhar?"></div>
                <div class="note-dialog-field"><label for="noteFollowUpDate">Data de acompanhamento</label><input id="noteFollowUpDate" type="date"></div>
            `, 'Inserir tarefa');
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.addEventListener('click', () => {
                const title = document.getElementById('noteFollowUpTitle')?.value.trim();
                const dueDate = document.getElementById('noteFollowUpDate')?.value;
                if (!title) {
                    this.showIntegratedNotice('Tarefa de acompanhamento', 'Informe o nome da tarefa.');
                    return;
                }
                const due = dueDate ? ` (até ${new Intl.DateTimeFormat('pt-BR').format(new Date(`${dueDate}T12:00:00`))})` : '';
                this.closeNoteDialog();
                this.insertTextAtCursor(`☐ Acompanhar${due}: ${title}\n`, { bold: true, color: '#f97316' });
            });
        },

        loadVersions() {
            try {
                const stored = JSON.parse(localStorage.getItem(VERSIONS_STORAGE_KEY) || '[]');
                state.versions = Array.isArray(stored) ? stored : [];
            } catch {
                state.versions = [];
            }
        },

        saveVersion(title, content) {
            if (!title.trim()) return null;
            const version = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                noteId: state.editingId || '',
                title: title.trim(),
                content,
                format: state.format,
                attachments: state.attachments.map(item => ({ ...item })),
                createdAt: new Date().toISOString()
            };
            state.versions.unshift(version);
            state.versions = state.versions.slice(0, 50);
            localStorage.setItem(VERSIONS_STORAGE_KEY, JSON.stringify(state.versions));
            this.renderVersionHistory();
            return version;
        },

        renderVersionHistory() {
            const container = document.getElementById('noteVersionHistory');
            if (!container) return;
            if (!state.versions.length) {
                container.innerHTML = '<p class="ribbon-empty-state"><i class="fas fa-clock-rotate-left"></i> Nenhuma versão salva.</p>';
                return;
            }
            container.innerHTML = state.versions.map(version => `
                <button type="button" class="note-version-item" data-version-id="${Utils.escapeHtml(version.id)}">
                    <i class="fas fa-clock-rotate-left" aria-hidden="true"></i>
                    <span><strong>${Utils.escapeHtml(version.title)}</strong><small>${Utils.formatDate(version.createdAt)}</small></span>
                    <i class="fas fa-rotate-left" aria-hidden="true"></i>
                </button>
            `).join('');
            container.querySelectorAll('[data-version-id]').forEach(button => {
                button.addEventListener('click', () => {
                    const version = state.versions.find(item => item.id === button.dataset.versionId);
                    if (!version) return;
                    UIRenderer.showIntegratedConfirm(
                        'Restaurar versão',
                        `Restaurar "${version.title}" como conteúdo da página?`,
                        'Restaurar',
                        () => {
                            elements.tituloInput.value = version.title;
                            state.format = version.format === 'markdown' ? 'markdown' : 'html';
                            state.attachments = Array.isArray(version.attachments) ? version.attachments.map(item => ({ ...item })) : [];
                            if (quill) quill.root.innerHTML = state.format === 'html' ? version.content : Utils.escapeHtml(version.content);
                            this.renderAttachments();
                        }
                    );
                });
            });
        },

        async saveToDesktopFiles(title, content) {
            try {
                const selectedCourse = CourseCatalog.getSelected();
                const payload = {
                    operation: 'save',
                    id: state.editingId || '',
                    title,
                    content,
                    format: state.format,
                    notebook: 'Universidade Livre',
                    section: selectedCourse.disciplineName || selectedCourse.courseName || 'Geral',
                    tags: this.getSelectedTagsFromSelector(),
                    attachments: state.attachments,
                    createdAt: state.notas.find(nota => nota.id === state.editingId)?.createdAt
                };
                const response = await fetch('/api/notes.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!response.ok) return null;
                return await response.json();
            } catch (error) {
                return null;
            }
        },

        scheduleAutosave(title, content) {
            window.clearTimeout(state.autosaveTimer);
            state.autosaveTimer = window.setTimeout(async () => {
                if (!title.trim()) return;
                await this.saveToDesktopFiles(title, content);
            }, 1500);
        },

        toggleMarkdownFormat() {
            state.format = state.format === 'markdown' ? 'html' : 'markdown';
            const source = document.getElementById('noteSourceEditor');
            const editor = document.getElementById('quillEditor');
            if (state.format === 'markdown') {
                if (source && quill) {
                    source.value = quill.root.innerText || quill.root.innerHTML;
                    source.hidden = false;
                    if (editor) editor.hidden = true;
                    state.sourceVisible = true;
                }
            } else {
                if (source && quill) {
                    quill.root.innerHTML = source.hidden ? quill.root.innerHTML : source.value;
                }
                if (source) source.hidden = true;
                if (editor) editor.hidden = false;
                state.sourceVisible = false;
            }
        },

        exportCurrentNote(title, content) {
            const blob = new Blob([JSON.stringify({
                schemaVersion: 2,
                title,
                content,
                format: state.format,
                attachments: state.attachments,
                tags: this.getSelectedTagsFromSelector(),
                exportedAt: new Date().toISOString()
            }, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${(title || 'nota').replace(/[^a-z0-9_-]+/gi, '-')}.${state.format === 'markdown' ? 'md' : 'html'}.json`;
            link.click();
            URL.revokeObjectURL(url);
        },

        async importNoteFile(file) {
            if (!file) return;
            const text = await file.text();
            if (file.name.toLowerCase().endsWith('.json')) {
                try {
                    const imported = JSON.parse(text);
                    elements.tituloInput.value = imported.title || file.name.replace(/\.json$/i, '');
                    state.attachments = Array.isArray(imported.attachments) ? imported.attachments : [];
                    state.format = imported.format === 'markdown' ? 'markdown' : 'html';
                    if (quill) quill.root.innerHTML = state.format === 'html' ? imported.content || '' : Utils.escapeHtml(imported.content || '');
                    this.renderAttachments();
                    return;
                } catch (error) {
                    UIRenderer.showIntegratedNotice('Importar nota', 'Arquivo JSON inválido.');
                    return;
                }
            }
            elements.tituloInput.value = file.name.replace(/\.(html|htm|md)$/i, '');
            state.format = /\.md$/i.test(file.name) ? 'markdown' : 'html';
            if (quill) quill.root.innerHTML = state.format === 'html' ? text : Utils.escapeHtml(text);
        },

        openPageTemplateDialog() {
            const templates = {
                class: '<h2>Anotações de aula</h2><p><strong>Data:</strong> </p><p><strong>Disciplina:</strong> </p><h3>Conteúdo</h3><p><br></p><h3>Dúvidas e próximos passos</h3><ul><li><br></li></ul>',
                meeting: '<h2>Reunião</h2><p><strong>Data e horário:</strong> </p><p><strong>Participantes:</strong> </p><h3>Pauta</h3><ul><li><br></li></ul><h3>Decisões e tarefas</h3><ul><li><br></li></ul>',
                project: '<h2>Projeto</h2><p><strong>Objetivo:</strong> </p><p><strong>Prazo:</strong> </p><h3>Tarefas</h3><ul><li><br></li></ul><h3>Notas</h3><p><br></p>'
            };
            this.openNoteDialog('Modelos de página', `
                <div class="note-dialog-field"><label for="notePageTemplate">Modelo</label><select id="notePageTemplate">
                    <option value="class">Anotações de aula</option>
                    <option value="meeting">Reunião</option>
                    <option value="project">Projeto</option>
                </select></div>
                <p>O modelo será inserido no ponto atual do editor.</p>
            `, 'Inserir modelo');
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.addEventListener('click', () => {
                if (!quill) return;
                const template = templates[document.getElementById('notePageTemplate')?.value] || templates.class;
                const range = quill.getSelection(true);
                quill.clipboard.dangerouslyPasteHTML(range?.index ?? quill.getLength() - 1, template, 'user');
                this.closeNoteDialog();
            });
        },

        openSymbolDialog() {
            const symbols = ['©', '®', '™', '§', '¶', '°', '±', '×', '÷', '≈', '≠', '≤', '≥', '∞', '√', '∑', '∫', 'π', 'Ω', 'α', 'β', '→', '←', '↔', '✓', '☐', '★', '•', '…', '—', '€', '£', '¥'];
            const symbolButtons = symbols.map(symbol => `<button type="button" class="note-symbol-button" data-note-symbol="${symbol}" aria-label="Inserir ${symbol}">${symbol}</button>`).join('');
            this.openNoteDialog('Inserir símbolo', `<div class="note-symbol-grid">${symbolButtons}</div>`, 'Fechar');
            const body = document.getElementById('noteDialogBody');
            body?.querySelectorAll('[data-note-symbol]').forEach(button => {
                button.addEventListener('click', () => {
                    this.insertTextAtCursor(button.dataset.noteSymbol);
                    this.closeNoteDialog();
                });
            });
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.addEventListener('click', () => this.closeNoteDialog(), { once: true });
        },

        openOnlineVideoDialog() {
            this.openNoteDialog('Inserir vídeo online', `
                <div class="note-dialog-field"><label for="noteOnlineVideoUrl">Link do YouTube ou Vimeo</label><input id="noteOnlineVideoUrl" type="url" placeholder="https://www.youtube.com/watch?v=..."></div>
                <p>O vídeo será carregado pelo serviço de origem depois de inserido.</p>
            `);
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.addEventListener('click', () => {
                if (!quill) return;
                const rawUrl = document.getElementById('noteOnlineVideoUrl')?.value.trim();
                let embedUrl;
                try {
                    const url = new URL(rawUrl);
                    if (url.protocol !== 'https:') throw new Error('Use um link HTTPS.');
                    const host = url.hostname.toLowerCase();
                    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
                        const videoId = host === 'youtu.be'
                            ? url.pathname.slice(1).split('/')[0]
                            : url.searchParams.get('v') || url.pathname.match(/\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
                        if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error('O link do YouTube não contém um ID de vídeo válido.');
                        embedUrl = `https://www.youtube.com/embed/${videoId}`;
                    } else if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) {
                        const videoId = url.pathname.split('/').filter(Boolean).pop();
                        if (!videoId || !/^\d{5,12}$/.test(videoId)) throw new Error('O link do Vimeo não contém um ID de vídeo válido.');
                        embedUrl = `https://player.vimeo.com/video/${videoId}`;
                    } else {
                        throw new Error('Use um link do YouTube ou Vimeo.');
                    }
                } catch (error) {
                    this.showIntegratedNotice('Inserir vídeo online', error.message || 'Informe um link válido do YouTube ou Vimeo.');
                    return;
                }

                const range = quill.getSelection(true);
                const index = range?.index ?? quill.getLength() - 1;
                if (range?.length) quill.deleteText(index, range.length, 'user');
                quill.insertEmbed(index, 'video', embedUrl, 'user');
                quill.insertText(index + 1, '\n', 'user');
                quill.setSelection(index + 2, 0, 'silent');
                this.closeNoteDialog();
            });
        },

        insertImageData(dataUrl) {
            if (!quill || !dataUrl) return;
            const range = quill.getSelection(true);
            const index = range?.index ?? quill.getLength() - 1;
            if (range?.length) quill.deleteText(index, range.length, 'user');
            quill.insertEmbed(index, 'image', dataUrl, 'user');
            quill.setSelection(index + 1, 0, 'silent');
        },

        async insertScreenClipping() {
            if (!quill || !navigator.mediaDevices?.getDisplayMedia) {
                this.showIntegratedNotice('Captura de tela', 'Este navegador não oferece captura de tela. Use um navegador compatível e permita a captura quando solicitado.');
                return;
            }
            const savedRange = quill.getSelection(true);
            let stream;
            try {
                stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
                const video = document.createElement('video');
                video.muted = true;
                await new Promise((resolve, reject) => {
                    video.onloadedmetadata = resolve;
                    video.onerror = () => reject(new Error('Não foi possível ler a tela compartilhada.'));
                    video.srcObject = stream;
                });
                await video.play();
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                const sourceWidth = video.videoWidth;
                const sourceHeight = video.videoHeight;
                if (!sourceWidth || !sourceHeight) throw new Error('A captura não retornou uma imagem válida.');
                const scale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(sourceWidth * scale);
                canvas.height = Math.round(sourceHeight * scale);
                const context = canvas.getContext('2d');
                if (!context) throw new Error('O navegador não conseguiu preparar a imagem da captura.');
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imageData = canvas.toDataURL('image/jpeg', 0.82);
                if (savedRange) quill.setSelection(savedRange, 'silent');
                this.insertImageData(imageData);
            } catch (error) {
                const message = error.name === 'NotAllowedError'
                    ? 'A captura foi cancelada ou não recebeu permissão.'
                    : `Não foi possível capturar a tela: ${error.message}`;
                this.showIntegratedNotice('Captura de tela', message);
            } finally {
                stream?.getTracks().forEach(track => track.stop());
            }
        },

        async recordNoteMedia(kind) {
            if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
                this.showIntegratedNotice('Gravação', 'Este navegador não oferece gravação de áudio e vídeo.');
                return;
            }

            const isVideo = kind === 'video';
            const dialog = this.openNoteDialog(
                isVideo ? 'Gravar vídeo' : 'Gravar áudio',
                '<p id="noteRecordingStatus" aria-live="polite">Aguardando permissão para usar o dispositivo...</p><p id="noteRecordingTimer" class="note-recording-timer">00:00</p>',
                'Parar e anexar'
            );
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.disabled = true;

            let stream;
            let recorder;
            let shouldAttach = false;
            let cancelled = false;
            let isTooLarge = false;
            let recordingError = '';
            let byteCount = 0;
            let timer;
            const chunks = [];
            const closeButton = document.getElementById('closeNoteDialog');
            const cancelButton = document.getElementById('cancelNoteDialog');
            const closeHandler = () => {
                cancelled = true;
                shouldAttach = false;
                if (recorder && recorder.state !== 'inactive') recorder.stop();
                else stream?.getTracks().forEach(track => track.stop());
            };
            closeButton?.addEventListener('click', closeHandler);
            cancelButton?.addEventListener('click', closeHandler);

            try {
                stream = await navigator.mediaDevices.getUserMedia(isVideo ? { audio: true, video: true } : { audio: true });
                if (cancelled || dialog?.style.display === 'none') {
                    stream.getTracks().forEach(track => track.stop());
                    closeButton?.removeEventListener('click', closeHandler);
                    cancelButton?.removeEventListener('click', closeHandler);
                    return;
                }
                const preferredType = isVideo ? 'video/webm;codecs=vp8,opus' : 'audio/webm;codecs=opus';
                const options = MediaRecorder.isTypeSupported(preferredType) ? { mimeType: preferredType } : undefined;
                recorder = options ? new MediaRecorder(stream, options) : new MediaRecorder(stream);
                const status = document.getElementById('noteRecordingStatus');
                const timerLabel = document.getElementById('noteRecordingTimer');
                const startedAt = Date.now();
                recorder.ondataavailable = event => {
                    if (!event.data.size) return;
                    byteCount += event.data.size;
                    if (byteCount > 5 * 1024 * 1024) {
                        isTooLarge = true;
                        if (recorder.state === 'recording') recorder.stop();
                        return;
                    }
                    chunks.push(event.data);
                };
                recorder.onerror = event => {
                    recordingError = event.error?.message || 'erro desconhecido';
                    status.textContent = `A gravação falhou: ${recordingError}`;
                    if (recorder.state === 'recording') recorder.stop();
                };
                recorder.onstop = async () => {
                    window.clearInterval(timer);
                    stream.getTracks().forEach(track => track.stop());
                    closeButton?.removeEventListener('click', closeHandler);
                    cancelButton?.removeEventListener('click', closeHandler);
                    if (cancelled) return;
                    if (isTooLarge || byteCount > 5 * 1024 * 1024 || recordingError) {
                        this.closeNoteDialog();
                        const message = recordingError
                            ? `A gravação falhou: ${recordingError}`
                            : 'O arquivo excedeu o limite de 5 MB e não foi anexado. Grave um trecho mais curto.';
                        this.showIntegratedNotice('Gravação', message);
                        return;
                    }
                    if (!shouldAttach) return;
                    this.closeNoteDialog();
                    const blob = new Blob(chunks, { type: recorder.mimeType || (isVideo ? 'video/webm' : 'audio/webm') });
                    if (!blob.size) {
                        this.showIntegratedNotice('Gravação', 'Nenhum conteúdo foi capturado.');
                        return;
                    }
                    const extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
                    const file = new File([blob], `gravacao-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`, { type: blob.type });
                    try {
                        await this.insertAttachment(file);
                    } catch (error) {
                        console.error('[Notas] Falha ao anexar gravação:', error);
                        this.showIntegratedNotice('Gravação', 'A gravação foi concluída, mas não pôde ser anexada à nota.');
                    }
                };
                replacement.disabled = false;
                status.textContent = isVideo ? 'Gravando áudio e vídeo. Use “Parar e anexar” para concluir.' : 'Gravando áudio. Use “Parar e anexar” para concluir.';
                timer = window.setInterval(() => {
                    const seconds = Math.floor((Date.now() - startedAt) / 1000);
                    timerLabel.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
                }, 1000);
                recorder.start(500);
                replacement.addEventListener('click', () => {
                    shouldAttach = true;
                    replacement.disabled = true;
                    if (recorder.state !== 'inactive') recorder.stop();
                }, { once: true });
            } catch (error) {
                window.clearInterval(timer);
                stream?.getTracks().forEach(track => track.stop());
                closeButton?.removeEventListener('click', closeHandler);
                cancelButton?.removeEventListener('click', closeHandler);
                if (cancelled) return;
                this.closeNoteDialog();
                this.showIntegratedNotice('Gravação', `Não foi possível iniciar: ${error.message || 'permissão recusada ou dispositivo indisponível.'}`);
            }
        },

        transcribeSpeech() {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!quill || !SpeechRecognition) {
                this.showIntegratedNotice('Transcrever', 'O reconhecimento de voz não está disponível neste navegador.');
                return;
            }
            const savedRange = quill.getSelection(true);
            const locale = state.currentLang === 'pt-br' ? 'pt-BR' : state.currentLang === 'es' ? 'es-ES' : 'en-US';
            const dialog = this.openNoteDialog('Transcrever voz', `
                <p class="note-privacy-notice">O reconhecimento de voz do navegador pode processar o áudio por um serviço externo. O áudio não é enviado para o servidor da Universidade Livre.</p>
                <div class="note-dialog-field"><label for="noteTranscriptText">Transcrição</label><textarea id="noteTranscriptText" readonly placeholder="A transcrição aparecerá aqui."></textarea></div>
                <p id="noteTranscriptionStatus" aria-live="polite">Inicie para conceder acesso ao microfone.</p>
                <div class="note-transcription-actions"><button type="button" class="btn-secondary" id="startNoteTranscription">Iniciar</button><button type="button" class="btn-secondary" id="stopNoteTranscription" disabled>Parar</button></div>
            `, 'Inserir transcrição');
            const recognition = new SpeechRecognition();
            recognition.lang = locale;
            recognition.continuous = true;
            recognition.interimResults = true;
            const transcriptInput = document.getElementById('noteTranscriptText');
            const status = document.getElementById('noteTranscriptionStatus');
            const startButton = document.getElementById('startNoteTranscription');
            const stopButton = document.getElementById('stopNoteTranscription');
            const closeButton = document.getElementById('closeNoteDialog');
            const cancelButton = document.getElementById('cancelNoteDialog');
            let isStarted = false;
            let insertAfterStop = false;
            let stopOnClose = () => {};
            const removeCloseListeners = () => {
                closeButton?.removeEventListener('click', stopOnClose);
                cancelButton?.removeEventListener('click', stopOnClose);
            };

            const insertTranscript = () => {
                const text = transcriptInput?.value.trim();
                insertAfterStop = false;
                removeCloseListeners();
                this.closeNoteDialog();
                if (text) {
                    if (savedRange) quill.setSelection(savedRange, 'silent');
                    this.insertTextAtCursor(text);
                }
            };
            recognition.onresult = event => {
                let transcript = '';
                for (let index = 0; index < event.results.length; index++) transcript += event.results[index][0].transcript;
                if (transcriptInput) transcriptInput.value = transcript;
            };
            recognition.onerror = event => {
                if (status) status.textContent = `Falha no reconhecimento: ${event.error}.`;
            };
            recognition.onend = () => {
                isStarted = false;
                if (startButton) startButton.disabled = false;
                if (stopButton) stopButton.disabled = true;
                if (status && dialog?.style.display !== 'none') status.textContent = 'Reconhecimento pausado.';
                if (insertAfterStop) insertTranscript();
            };
            startButton?.addEventListener('click', () => {
                try {
                    recognition.start();
                    isStarted = true;
                    startButton.disabled = true;
                    if (stopButton) stopButton.disabled = false;
                    if (status) status.textContent = 'Ouvindo…';
                } catch (error) {
                    if (status) status.textContent = `Não foi possível iniciar: ${error.message}`;
                }
            });
            stopButton?.addEventListener('click', () => {
                if (isStarted) recognition.stop();
            });
            const confirm = document.getElementById('confirmNoteDialog');
            const replacement = confirm.cloneNode(true);
            confirm.replaceWith(replacement);
            replacement.addEventListener('click', () => {
                insertAfterStop = true;
                if (isStarted) recognition.stop();
                else insertTranscript();
            }, { once: true });
            stopOnClose = () => {
                insertAfterStop = false;
                if (isStarted) recognition.abort();
                removeCloseListeners();
            };
            closeButton?.addEventListener('click', stopOnClose);
            cancelButton?.addEventListener('click', stopOnClose);
        },

        async insertImage(file) {
            if (!file || !quill) return;
            const dataUrl = await this.readFileAsDataUrl(file);
            const range = quill.getSelection(true);
            quill.insertEmbed(range?.index || quill.getLength(), 'image', dataUrl);
            quill.setSelection((range?.index || 0) + 1);
        },

        async insertAttachment(file) {
            if (!file) return;
            if (file.size > 5 * 1024 * 1024) {
                UIRenderer.showIntegratedNotice('Anexo', 'O anexo precisa ter até 5 MB.');
                return;
            }
            const dataUrl = await this.readFileAsDataUrl(file);
            state.attachments.push({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                name: file.name,
                type: file.type || 'application/octet-stream',
                size: file.size,
                dataUrl
            });
            this.renderAttachments();
            if (quill) {
                const range = quill.getSelection(true);
                const index = range?.index || quill.getLength();
                quill.insertText(index, file.name, 'link', dataUrl);
                quill.setSelection(index + file.name.length);
            }
        },

        async insertSpreadsheetFile(file) {
            if (!file) return;
            if (file.size > 5 * 1024 * 1024) {
                this.showIntegratedNotice('Planilha', 'O arquivo precisa ter até 5 MB.');
                return;
            }
            try {
                if (/\.csv$/i.test(file.name) && quill) {
                    const source = await file.text();
                    const rows = [];
                    let row = [];
                    let cell = '';
                    let quoted = false;
                    for (let index = 0; index < source.length; index++) {
                        const character = source[index];
                        if (character === '"' && quoted && source[index + 1] === '"') {
                            cell += '"';
                            index++;
                        } else if (character === '"') {
                            quoted = !quoted;
                        } else if (character === ',' && !quoted) {
                            row.push(cell);
                            cell = '';
                        } else if ((character === '\n' || character === '\r') && !quoted) {
                            if (character === '\r' && source[index + 1] === '\n') index++;
                            row.push(cell);
                            if (row.some(value => value.trim())) rows.push(row);
                            row = [];
                            cell = '';
                            if (rows.length >= 100) break;
                        } else {
                            cell += character;
                        }
                    }
                    if (cell || row.length) {
                        row.push(cell);
                        if (row.some(value => value.trim())) rows.push(row);
                    }
                    const columns = Math.min(20, Math.max(1, ...rows.map(values => values.length)));
                    const table = `<table><tbody>${rows.slice(0, 100).map(values => `<tr>${Array.from({ length: columns }, (_, column) => `<td>${Utils.escapeHtml(values[column] || '') || '<br>'}</td>`).join('')}</tr>`).join('')}</tbody></table><p><br></p>`;
                    const range = quill.getSelection(true);
                    quill.clipboard.dangerouslyPasteHTML(range?.index ?? quill.getLength() - 1, table, 'user');
                    quill.setSelection(quill.getLength() - 1, 0, 'silent');
                    if (rows.length >= 100 || rows.some(values => values.length > 20)) {
                        this.showIntegratedNotice('Planilha CSV', 'A visualização foi limitada a 100 linhas e 20 colunas. O arquivo original também será anexado.');
                    }
                }
                await this.insertAttachment(file);
            } catch (error) {
                console.error('[Notas] Falha ao inserir planilha:', error);
                this.showIntegratedNotice('Planilha', `Não foi possível inserir o arquivo: ${error.message || 'erro de leitura.'}`);
            }
        },

        insertTable() {
            if (!quill) return;
            this.openNoteDialog('Inserir tabela', `
                <div class="note-dialog-field"><label for="noteTableRows">Linhas</label><input id="noteTableRows" type="number" min="1" max="20" value="3"></div>
                <div class="note-dialog-field"><label for="noteTableColumns">Colunas</label><input id="noteTableColumns" type="number" min="1" max="10" value="3"></div>
            `);
            const confirmButton = document.getElementById('confirmNoteDialog');
            const newConfirm = confirmButton.cloneNode(true);
            confirmButton.replaceWith(newConfirm);
            newConfirm.addEventListener('click', () => {
                const rows = Math.max(1, Math.min(20, Number(document.getElementById('noteTableRows')?.value) || 3));
                const columns = Math.max(1, Math.min(10, Number(document.getElementById('noteTableColumns')?.value) || 3));
                let table = '<table><tbody>';
                for (let row = 0; row < rows; row++) {
                    table += '<tr>';
                    for (let column = 0; column < columns; column++) table += `<td>${row === 0 ? `<strong>Célula ${column + 1}</strong>` : 'Texto'}</td>`;
                    table += '</tr>';
                }
                table += '</tbody></table><p><br></p>';
                const range = quill.getSelection(true);
                quill.clipboard.dangerouslyPasteHTML(range?.index || quill.getLength(), table);
                const ribbon = document.querySelector('.notecraft-ribbon');
                ribbon?.querySelector('[data-ribbon-tab="table"]')?.removeAttribute('hidden');
                ribbon?.querySelector('[data-ribbon-tab="table"]')?.click();
                this.closeNoteDialog();
            });
        },

        insertEquation() {
            if (!quill) return;
            this.openNoteDialog('Inserir equação', `
                <div class="note-dialog-field"><label for="noteEquationInput">LaTeX</label><textarea id="noteEquationInput" spellcheck="false">x^2 + y^2 = z^2</textarea></div>
            `);
            const confirmButton = document.getElementById('confirmNoteDialog');
            const newConfirm = confirmButton.cloneNode(true);
            confirmButton.replaceWith(newConfirm);
            newConfirm.addEventListener('click', () => {
                const equation = document.getElementById('noteEquationInput')?.value.trim();
                if (!equation) return;
                const range = quill.getSelection(true);
                const index = range?.index || quill.getLength();
                quill.insertText(index, `\\[${equation}\\]`);
                quill.setSelection(index + equation.length + 4);
                window.renderLatex?.(elements.quillEditor || document.getElementById('quillEditor'));
                this.closeNoteDialog();
            });
        },

        insertDiagram() {
            if (!quill) return;
            this.openNoteDialog('Inserir diagrama', `
                <div class="note-dialog-field"><label for="noteDiagramInput">Código Mermaid</label><textarea id="noteDiagramInput" spellcheck="false">flowchart TD
  A[Início] --> B[Fim]</textarea></div>
            `);
            const confirmButton = document.getElementById('confirmNoteDialog');
            const newConfirm = confirmButton.cloneNode(true);
            confirmButton.replaceWith(newConfirm);
            newConfirm.addEventListener('click', () => {
                const diagram = document.getElementById('noteDiagramInput')?.value.trim();
                if (!diagram) return;
                const range = quill.getSelection(true);
                quill.clipboard.dangerouslyPasteHTML(
                    range?.index || quill.getLength(),
                    `<pre class="diagram">${Utils.escapeHtml(diagram)}</pre><p><br></p>`
                );
                this.renderMermaidDiagrams();
                this.closeNoteDialog();
            });
        },

        toggleSourceEditor() {
            const source = document.getElementById('noteSourceEditor');
            const editor = document.getElementById('quillEditor');
            if (!source || !editor || !quill) return;
            state.sourceVisible = !state.sourceVisible;
            if (state.sourceVisible) {
                source.value = quill.root.innerHTML;
                source.hidden = false;
                editor.hidden = true;
                const ribbon = document.querySelector('.notecraft-ribbon');
                ribbon?.querySelector('[data-ribbon-tab="source"]')?.removeAttribute('hidden');
                ribbon?.querySelector('[data-ribbon-tab="source"]')?.click();
            } else {
                quill.root.innerHTML = source.value;
                source.hidden = true;
                editor.hidden = false;
                this.renderMermaidDiagrams();
                window.renderLatex?.(editor);
            }
        },

        async renderMermaidDiagrams() {
            if (!window.mermaid || !quill) return;
            window.mermaid.initialize({ startOnLoad: false, theme: document.documentElement.dataset.theme === 'light' ? 'default' : 'dark' });
            const diagrams = quill.root.querySelectorAll('pre.diagram');
            for (let index = 0; index < diagrams.length; index++) {
                const diagram = diagrams[index];
                if (diagram.dataset.rendered === 'true') continue;
                try {
                    const { svg } = await window.mermaid.render(`note-diagram-${Date.now()}-${index}`, diagram.textContent);
                    diagram.innerHTML = svg;
                    diagram.dataset.rendered = 'true';
                } catch (error) {
                    console.warn('[Notas] Diagrama inválido:', error);
                }
            }
        },

        renderNotesSectionTree() {
            const container = document.getElementById('notesSectionTree');
            if (!container) return;

            const visibleNotes = getVisibleNotes();
            const sections = new Map();
            visibleNotes.forEach(nota => {
                const id = nota.sectionId || 'general';
                const name = nota.sectionName || I18n.t('notas_general_section');
                sections.set(id, {
                    id,
                    name,
                    count: (sections.get(id)?.count || 0) + 1
                });
            });

            const allCount = visibleNotes.length;
            const favoritesCount = visibleNotes.filter(nota => nota.favorite).length;
            let html = `
                <button class="notes-section-item ${(state.activeView === 'saved' && !state.sectionFilter && !state.showFavorites) ? 'active' : ''}" type="button" data-section="all">
                    <i class="fas fa-layer-group" aria-hidden="true"></i>
                    <span>${I18n.t('notas_all_pages')}</span>
                    <b>${allCount}</b>
                </button>
                <button class="notes-section-item ${(state.activeView === 'saved' && state.showFavorites) ? 'active' : ''}" type="button" data-section="favorites">
                    <i class="fas fa-star" aria-hidden="true"></i>
                    <span>${I18n.t('notas_favorites')}</span>
                    <b>${favoritesCount}</b>
                </button>
            `;
            for (const nota of visibleNotes) {
                html += `
                    <button class="notes-section-item notes-note-item" type="button" data-note-id="${Utils.escapeHtml(nota.id)}" title="${I18n.t('notas_edit_note')}: ${Utils.escapeHtml(nota.titulo)}" aria-label="${I18n.t('notas_edit_note')}: ${Utils.escapeHtml(nota.titulo)}">
                        <i class="fas fa-file-alt" aria-hidden="true"></i>
                        <span>${Utils.escapeHtml(nota.titulo)}</span>
                        <i class="fas fa-pencil-alt notes-note-edit-icon" aria-hidden="true"></i>
                    </button>
                `;
            }
            for (const section of sections.values()) {
                html += `
                    <button class="notes-section-item ${(state.activeView === 'saved' && state.sectionFilter === section.id) ? 'active' : ''}" type="button" data-section="${Utils.escapeHtml(section.id)}">
                        <i class="fas fa-folder" aria-hidden="true"></i>
                        <span>${Utils.escapeHtml(section.name)}</span>
                        <b>${section.count}</b>
                    </button>
                `;
            }
            container.innerHTML = html;
            container.querySelectorAll('[data-section]').forEach(button => {
                button.addEventListener('click', () => {
                    const filter = button.dataset.section;
                    state.showFavorites = filter === 'favorites';
                    state.sectionFilter = filter === 'all' || filter === 'favorites' ? null : filter;
                    if (filter === 'all') {
                        state.tagFilter = null;
                        if (elements.searchInput) elements.searchInput.value = '';
                    }
                    this.setNotesView('saved');
                    this.renderNotesSectionTree();
                    this.renderNotasList();
                });
            });
            container.querySelectorAll('[data-note-id]').forEach(button => {
                button.addEventListener('click', () => {
                    state.showFavorites = false;
                    state.sectionFilter = null;
                    state.tagFilter = null;
                    if (elements.searchInput) elements.searchInput.value = '';
                    this.setNotesView('editor');
                    this.renderNotasList();
                    this.editNotaById(button.dataset.noteId);
                });
            });
        },

        renderNotasList() {
            this.renderNotesSectionTree();
            const searchTerm = elements.searchInput ? elements.searchInput.value.trim().toLowerCase() : '';
            let filteredNotas = getVisibleNotes();
            
            if (searchTerm) {
                filteredNotas = filteredNotas.filter(nota =>
                    nota.titulo.toLowerCase().includes(searchTerm) || 
                    Utils.stripHtml(nota.conteudo).toLowerCase().includes(searchTerm) ||
                    (nota.courseName || '').toLowerCase().includes(searchTerm) ||
                    (nota.disciplineName || '').toLowerCase().includes(searchTerm) ||
                    (nota.lessonName || '').toLowerCase().includes(searchTerm)
                );
            }

            if (state.tagFilter) {
                filteredNotas = filteredNotas.filter(nota => (nota.tags || []).includes(state.tagFilter));
            }
            if (state.showFavorites) {
                filteredNotas = filteredNotas.filter(nota => nota.favorite);
            }
            if (state.sectionFilter) {
                filteredNotas = filteredNotas.filter(nota => (nota.sectionId || 'general') === state.sectionFilter);
            }

            elements.notasCount.textContent = filteredNotas.length;

            if (filteredNotas.length === 0) {
                elements.notasList.innerHTML = `
                    <div class="empty-state">
                        <i class="fas fa-book-open" aria-hidden="true"></i>
                        <p>${I18n.t('notas_empty')}</p>
                    </div>
                `;
                I18n.applyTranslations();
                this.renderTagFilterChips();
                return;
            }

            let html = '';
            filteredNotas.forEach(nota => {
                const plainText = Utils.stripHtml(nota.conteudo);
                const preview = plainText.length > 150 
                    ? plainText.substring(0, 150) + '…' 
                    : plainText;
                
                const statusText = nota.createdAt === nota.updatedAt 
                    ? I18n.t('notas_created') 
                    : I18n.t('notas_updated');
                
                let tagsHtml = '';
                if (nota.tags && nota.tags.length) {
                    tagsHtml = '<div class="note-tags">';
                    nota.tags.forEach(tagId => {
                        const tag = TagManager.getTagById(tagId);
                        if (tag) {
                            tagsHtml += `<span class="note-tag" style="background: ${tag.color}20; color: ${tag.color}; border-left: 3px solid ${tag.color};">${Utils.escapeHtml(tag.name)}</span>`;
                        }
                    });
                    tagsHtml += '</div>';
                }

                const course = state.courses.find(item => item.id === nota.courseId);
                const courseLanguageBadge = CourseCatalog.getLanguageBadge(course);
                const contextHtml = nota.courseName || nota.disciplineName
                    ? `<div class="note-context">
                        ${nota.courseName ? `<span class="note-course-name-wrap"><i class="fas fa-graduation-cap" aria-hidden="true"></i> ${Utils.escapeHtml(nota.courseName)}${courseLanguageBadge ? ` ${courseLanguageBadge}` : ''}</span>` : ''}
                        ${nota.disciplineName ? `<span><i class="fas fa-book-open" aria-hidden="true"></i> ${Utils.escapeHtml(nota.disciplineName)}</span>` : ''}
                        ${nota.lessonName ? `<span><i class="fas fa-play-circle" aria-hidden="true"></i> ${Utils.escapeHtml(nota.lessonName)}</span>` : ''}
                    </div>`
                    : '';
                
                html += `
                    <div class="note-card" data-id="${nota.id}" role="article">
                        <div class="note-card-header">
                            <div class="note-card-title">${Utils.escapeHtml(nota.titulo)}</div>
                            <div class="note-card-actions">
                                <button class="favorite-btn" data-id="${nota.id}" title="${I18n.t('notas_favorite')}" aria-label="${I18n.t('notas_favorite_note')}">
                                    <i class="fas fa-star${nota.favorite ? '' : '-o'}"></i>
                                </button>
                                <button class="edit-btn" data-id="${nota.id}" title="${I18n.t('notas_edit')}" aria-label="${I18n.t('notas_edit_note')}">
                                    <i class="fas fa-pencil-alt" aria-hidden="true"></i>
                                </button>
                                <button class="delete-btn" data-id="${nota.id}" title="${I18n.t('notas_delete')}" aria-label="${I18n.t('notas_delete_note')}">
                                    <i class="fas fa-trash-alt" aria-hidden="true"></i>
                                </button>
                            </div>
                        </div>
                        <div class="note-card-content">${Utils.escapeHtml(preview)}</div>
                        ${contextHtml}
                        ${tagsHtml}
                        <div class="note-card-footer">
                            <span class="note-date">
                                <i class="far fa-calendar-alt" aria-hidden="true"></i> 
                                ${Utils.formatDate(nota.updatedAt)}
                            </span>
                            <span>
                                <i class="far fa-clock" aria-hidden="true"></i> 
                                ${statusText}
                            </span>
                        </div>
                    </div>
                `;
            });
            elements.notasList.innerHTML = html;

            this.attachCardEventListeners();
            this.renderTagFilterChips();
            I18n.applyTranslations();
            window.renderLatex?.(elements.notasList);
        },

        attachCardEventListeners() {
            document.querySelectorAll('.note-card').forEach(card => {
                const id = card.dataset.id;
                card.addEventListener('click', (e) => {
                    if (!e.target.closest('button')) {
                        this.editNotaById(id);
                    }
                });
            });

            document.querySelectorAll('.edit-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.editNotaById(btn.dataset.id);
                });
            });

            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    UIRenderer.showIntegratedConfirm(
                        I18n.t('notas_delete'),
                        I18n.t('notas_confirm_delete'),
                        I18n.t('notas_delete'),
                        () => {
                            Storage.deleteNota(btn.dataset.id);
                            this.renderNotasList();
                        }
                    );
                });
            });

            document.querySelectorAll('.favorite-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const id = btn.dataset.id;
                    const nota = state.notas.find(n => n.id === id);
                    if (nota) {
                        nota.favorite = !nota.favorite;
                        Storage.saveNotas();
                        this.renderNotasList();
                    }
                });
            });
        },

        editNotaById(id) {
            const nota = state.notas.find(n => n.id === id);
            if (!nota) return;

            this.setNotesView('editor');
            state.editingId = id;
            elements.tituloInput.value = nota.titulo;
            CourseCatalog.setSelected(nota.courseId || '', nota.disciplineName || '', nota.lessonNumber || '');
            
            if (quill) {
                lastQuillRange = null;
                quill.root.innerHTML = nota.conteudo;
            }
            state.attachments = Array.isArray(nota.attachments) ? nota.attachments.map(item => ({ ...item })) : [];
            state.format = nota.format === 'markdown' ? 'markdown' : 'html';
            this.renderAttachments();
            this.renderMermaidDiagrams();
            window.renderLatex?.(elements.quillEditor || document.getElementById('quillEditor'));
            
            elements.cancelBtn.style.display = 'inline-flex';
            this.updateEditorTitle();

            this.renderNoteTagsSelector(nota.tags || []);

            document.querySelector('.note-editor-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
        },

        clearEditor() {
            elements.tituloInput.value = '';
            if (!state.embedContext) CourseCatalog.clearSelection();
            if (quill) {
                quill.root.innerHTML = '';
                quill.setContents([]);
            }
            lastQuillRange = null;
            state.editingId = null;
            state.attachments = [];
            state.sourceVisible = false;
            state.format = 'html';
            const source = document.getElementById('noteSourceEditor');
            const quillEditor = document.getElementById('quillEditor');
            if (source) source.hidden = true;
            if (quillEditor) quillEditor.hidden = false;
            this.renderAttachments();
            elements.cancelBtn.style.display = 'none';
            document.getElementById('noteTagsSelector').style.display = 'none';
            const addBtn = document.getElementById('addTagBtn');
            if (addBtn) {
                addBtn.removeAttribute('data-editing-id');
                addBtn.innerHTML = '<i class="fas fa-plus"></i> ' + I18n.t('notas_add_tag');
            }
            this.updateEditorTitle();
        },

        handleSaveNota() {
            const titulo = elements.tituloInput.value.trim();
            const conteudoHtml = quill ? quill.root.innerHTML : '';

            if (!titulo) {
                const notice = document.getElementById('notaTitleNotice');
                if (notice) {
                    notice.hidden = false;
                    window.clearTimeout(notice.hideTimeout);
                    notice.hideTimeout = window.setTimeout(() => { notice.hidden = true; }, 4000);
                }
                elements.tituloInput.focus();
                return;
            }

            const selectedTags = this.getSelectedTagsFromSelector();
            const selectedCourse = CourseCatalog.getSelected();

            if (state.editingId) {
                Storage.updateNota(state.editingId, titulo, conteudoHtml, selectedTags, selectedCourse.courseId, selectedCourse.courseName, selectedCourse.disciplineName, selectedCourse.lessonNumber, selectedCourse.lessonName);
                const current = state.notas.find(nota => nota.id === state.editingId);
                if (current) current.attachments = state.attachments.map(item => ({ ...item }));
                Storage.saveNotas();
                window.UniversidadeLivreAnalytics?.action('notas', 'editar', selectedCourse.courseId || 'sem-curso');
            } else {
                const added = Storage.addNota(titulo, conteudoHtml, selectedTags, selectedCourse.courseId, selectedCourse.courseName, selectedCourse.disciplineName, selectedCourse.lessonNumber, selectedCourse.lessonName);
                if (added) added.attachments = state.attachments.map(item => ({ ...item }));
                Storage.saveNotas();
                window.UniversidadeLivreAnalytics?.action('notas', 'criar', selectedCourse.courseId || 'sem-curso');
            }

            this.clearEditor();
            this.renderNotasList();
        }
    };

    // ========== INICIALIZAÇÃO DO QUILL ==========
    function initQuill() {
        const Font = Quill.import('formats/font');
        Font.whitelist = NOTE_FONT_FAMILIES;
        Quill.register(Font, true);

        const SizeStyle = Quill.import('attributors/style/size');
        SizeStyle.whitelist = NOTE_FONT_SIZES;
        Quill.register(SizeStyle, true);

        quill = new Quill('#quillEditor', {
            theme: 'snow',
            placeholder: 'Escreva sua anotação aqui...',
            modules: {
                toolbar: false,
                clipboard: { matchVisual: false }
            }
        });

        I18n.updateQuillPlaceholder();
    }

    function initUnifiedToolbar() {
        document.getElementById('closeNoteDialog')?.addEventListener('click', () => UIRenderer.closeNoteDialog());
        document.getElementById('cancelNoteDialog')?.addEventListener('click', () => UIRenderer.closeNoteDialog());
        document.getElementById('noteDialog')?.addEventListener('click', event => {
            if (event.target === event.currentTarget) UIRenderer.closeNoteDialog();
        });

        const ribbon = document.querySelector('.notecraft-ribbon');
        let formatPainter = null;
        const activateRibbonTab = tabName => {
            if (!ribbon) return;
            ribbon.querySelectorAll('[data-ribbon-tab]').forEach(button => {
                const active = button.dataset.ribbonTab === tabName;
                button.classList.toggle('active', active);
                button.setAttribute('aria-selected', active ? 'true' : 'false');
            });
            ribbon.querySelectorAll('[data-ribbon-panel]').forEach(panel => {
                const active = panel.dataset.ribbonPanel === tabName;
                panel.classList.toggle('active', active);
                if (active) panel.scrollLeft = 0;
            });
        };
        ribbon?.querySelectorAll('[data-ribbon-tab]').forEach(button => {
            button.addEventListener('click', () => activateRibbonTab(button.dataset.ribbonTab));
        });

        ribbon?.querySelectorAll('[data-ribbon-action="collapse"]').forEach(button => {
            button.addEventListener('click', () => {
                ribbon.classList.toggle('collapsed');
                button.innerHTML = ribbon.classList.contains('collapsed')
                    ? '<i class="fas fa-chevron-down"></i>'
                    : '<i class="fas fa-chevron-up"></i>';
            });
        });

        ribbon?.querySelectorAll('[data-ribbon-action]').forEach(button => {
            button.addEventListener('click', async () => {
                const action = button.dataset.ribbonAction;
                if (action === 'save') UIRenderer.handleSaveNota();
                if (action === 'save-version') UIRenderer.saveVersion(
                    elements.tituloInput.value,
                    quill ? (state.format === 'markdown' ? quill.root.innerText : quill.root.innerHTML) : ''
                );
                if (action === 'undo') quill?.history.undo();
                if (action === 'redo') quill?.history.redo();
                if (action === 'cut' || action === 'copy') {
                    const range = quill?.getSelection(true);
                    if (!quill || !range?.length) {
                        if (action === 'cut') UIRenderer.showIntegratedNotice('Recortar', 'Selecione um trecho de texto primeiro.');
                        return;
                    }
                    try {
                        if (!navigator.clipboard?.writeText) throw new Error('A área de transferência não está disponível.');
                        await navigator.clipboard.writeText(quill.getText(range.index, range.length));
                        if (action === 'cut') quill.deleteText(range.index, range.length, 'user');
                    } catch (error) {
                        UIRenderer.showIntegratedNotice('Área de transferência', `Não foi possível ${action === 'cut' ? 'recortar' : 'copiar'}: ${error.message}`);
                    }
                }
                if (action === 'paste') {
                    try {
                        if (!navigator.clipboard?.readText || !quill) throw new Error('A leitura da área de transferência não está disponível neste navegador.');
                        const text = await navigator.clipboard.readText();
                        if (!text) return;
                        const range = quill.getSelection(true);
                        const index = range?.index ?? quill.getLength() - 1;
                        if (range?.length) quill.deleteText(index, range.length, 'user');
                        quill.insertText(index, text, 'user');
                        quill.setSelection(index + text.length, 0, 'silent');
                    } catch (error) {
                        UIRenderer.showIntegratedNotice('Área de transferência', `Não foi possível colar: ${error.message}`);
                    }
                }
                if (action === 'tags') document.getElementById('manageTagsBtn')?.click();
                if (action === 'search') document.getElementById('searchNotasInput')?.focus();
                if (action === 'fullscreen') document.querySelector('.note-editor-section')?.requestFullscreen?.();
                if (action === 'print') window.print();
                if (action === 'timestamp') UIRenderer.insertDateTime('datetime');
                if (action === 'page-setup') UIRenderer.openPageSetupDialog();
                if (action === 'tag-todo') UIRenderer.insertNoteTag('todo');
                if (action === 'tag-important') UIRenderer.insertNoteTag('important');
                if (action === 'tag-question') UIRenderer.insertNoteTag('question');
                if (action === 'todo-tag') quill?.format('list', 'unchecked');
                if (action === 'find-tags') UIRenderer.openFindTagsDialog();
                if (action === 'follow-up') UIRenderer.openFollowUpDialog();
                if (action === 'format-painter') {
                    const range = quill?.getSelection(true) || lastQuillRange;
                    if (!quill || !range?.length) {
                        UIRenderer.showIntegratedNotice('Pincel de formatação', 'Selecione um trecho formatado antes de usar o pincel.');
                        return;
                    }
                    formatPainter = quill.getFormat(range);
                    button.classList.add('active');
                }
                if (action === 'text-color') {
                    UIRenderer.openNoteDialog('Cor do texto', `
                        <div class="note-color-picker">
                            <p class="note-color-description">Escolha uma cor para aplicar ao texto selecionado.</p>
                            <div class="note-color-swatches" role="group" aria-label="Cores sugeridas">
                                <button type="button" class="note-color-swatch" data-note-color="#0f766e" aria-label="Verde petróleo" title="Verde petróleo"><span style="background-color: #0f766e"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#35c3b3" aria-label="Turquesa" title="Turquesa"><span style="background-color: #35c3b3"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#2563eb" aria-label="Azul" title="Azul"><span style="background-color: #2563eb"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#7c3aed" aria-label="Violeta" title="Violeta"><span style="background-color: #7c3aed"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#db2777" aria-label="Rosa" title="Rosa"><span style="background-color: #db2777"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#dc2626" aria-label="Vermelho" title="Vermelho"><span style="background-color: #dc2626"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#ea580c" aria-label="Laranja" title="Laranja"><span style="background-color: #ea580c"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#d4a64a" aria-label="Dourado" title="Dourado"><span style="background-color: #d4a64a"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#334155" aria-label="Grafite" title="Grafite"><span style="background-color: #334155"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#111827" aria-label="Preto" title="Preto"><span style="background-color: #111827"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#64748b" aria-label="Cinza" title="Cinza"><span style="background-color: #64748b"></span></button>
                                <button type="button" class="note-color-swatch" data-note-color="#ffffff" aria-label="Branco" title="Branco"><span style="background-color: #ffffff"></span></button>
                            </div>
                            <label class="note-color-custom" for="noteTextColor">
                                <span>Cor personalizada</span>
                                <input id="noteTextColor" type="color" value="#3ea6ff">
                            </label>
                            <div class="note-color-preview" aria-live="polite">
                                <span id="noteTextColorSample">Aa</span>
                                <div><strong>Pré-visualização</strong><small>O texto ficará assim na sua nota.</small></div>
                            </div>
                        </div>
                    `, 'Aplicar');
                    const picker = document.querySelector('.note-color-picker');
                    const colorInput = document.getElementById('noteTextColor');
                    const colorSample = document.getElementById('noteTextColorSample');
                    const colorSwatches = picker?.querySelectorAll('[data-note-color]') || [];
                    const updateColorPreview = color => {
                        if (colorInput) colorInput.value = color;
                        if (colorSample) colorSample.style.color = color;
                        colorSwatches.forEach(swatch => {
                            const selected = swatch.dataset.noteColor === color;
                            swatch.classList.toggle('selected', selected);
                            swatch.setAttribute('aria-pressed', String(selected));
                        });
                    };
                    colorSwatches.forEach(swatch => {
                        swatch.addEventListener('click', () => updateColorPreview(swatch.dataset.noteColor));
                    });
                    colorInput?.addEventListener('input', () => updateColorPreview(colorInput.value));
                    if (colorInput) updateColorPreview(colorInput.value);
                    const confirm = document.getElementById('confirmNoteDialog');
                    const replacement = confirm.cloneNode(true);
                    confirm.replaceWith(replacement);
                    replacement.addEventListener('click', () => {
                        const color = document.getElementById('noteTextColor')?.value;
                        if (color) quill?.format('color', color);
                        UIRenderer.closeNoteDialog();
                    });
                }
                if (action === 'text-direction') {
                    const direction = quill?.getFormat()?.direction === 'rtl' ? '' : 'rtl';
                    quill?.format('direction', direction);
                    quill?.format('align', direction === 'rtl' ? 'right' : '');
                }
                if (action === 'draw') {
                    UIRenderer.openNoteDialog('Desenhar na página', `
                        <div class="note-dialog-field note-drawing-controls">
                            <label for="noteDrawingColor">Cor</label>
                            <input id="noteDrawingColor" type="color" value="#3ea6ff">
                            <label for="noteDrawingWidth">Espessura</label>
                            <input id="noteDrawingWidth" type="range" min="1" max="24" value="4">
                            <button type="button" id="clearNoteDrawing" class="btn-secondary"><i class="fas fa-eraser"></i> Limpar</button>
                        </div>
                        <canvas id="noteDrawingCanvas" class="note-drawing-canvas" width="720" height="360"></canvas>
                    `, 'Inserir desenho');
                    const canvas = document.getElementById('noteDrawingCanvas');
                    const context = canvas?.getContext('2d');
                    if (context) {
                        context.fillStyle = '#ffffff';
                        context.fillRect(0, 0, canvas.width, canvas.height);
                        context.lineCap = 'round';
                        context.lineJoin = 'round';
                        let drawing = false;
                        const point = event => {
                            const rect = canvas.getBoundingClientRect();
                            return {
                                x: (event.clientX - rect.left) * (canvas.width / rect.width),
                                y: (event.clientY - rect.top) * (canvas.height / rect.height)
                            };
                        };
                        canvas.addEventListener('pointerdown', event => {
                            drawing = true;
                            canvas.setPointerCapture(event.pointerId);
                            const position = point(event);
                            context.beginPath();
                            context.moveTo(position.x, position.y);
                        });
                        canvas.addEventListener('pointermove', event => {
                            if (!drawing) return;
                            const position = point(event);
                            context.strokeStyle = document.getElementById('noteDrawingColor').value;
                            context.lineWidth = Number(document.getElementById('noteDrawingWidth').value);
                            context.lineTo(position.x, position.y);
                            context.stroke();
                        });
                        canvas.addEventListener('pointerup', () => { drawing = false; });
                        canvas.addEventListener('pointercancel', () => { drawing = false; });
                        document.getElementById('clearNoteDrawing')?.addEventListener('click', () => {
                            context.clearRect(0, 0, canvas.width, canvas.height);
                            context.fillStyle = '#ffffff';
                            context.fillRect(0, 0, canvas.width, canvas.height);
                        });
                    }
                    const confirm = document.getElementById('confirmNoteDialog');
                    const replacement = confirm.cloneNode(true);
                    confirm.replaceWith(replacement);
                    replacement.addEventListener('click', () => {
                        if (!canvas || !quill) return;
                        const range = quill.getSelection(true);
                        quill.insertEmbed(range?.index || quill.getLength(), 'image', canvas.toDataURL('image/png'));
                        UIRenderer.closeNoteDialog();
                    });
                }
                if (action === 'link') {
                    UIRenderer.openNoteDialog('Inserir link', '<div class="note-dialog-field"><label for="noteLinkUrl">Endereço</label><input id="noteLinkUrl" type="url" value="https://"></div>');
                    const confirm = document.getElementById('confirmNoteDialog');
                    const replacement = confirm.cloneNode(true);
                    confirm.replaceWith(replacement);
                    replacement.addEventListener('click', () => {
                        const url = document.getElementById('noteLinkUrl')?.value.trim();
                        if (!url || !quill) return;
                        const range = quill.getSelection(true);
                        quill.insertText(range?.index || quill.getLength(), url, 'link', url);
                        UIRenderer.closeNoteDialog();
                    });
                }
            });
        });

        ribbon?.querySelectorAll('[data-ribbon-style]').forEach(button => {
            button.addEventListener('click', () => {
                const level = Number(button.dataset.ribbonStyle.slice(1));
                quill?.format('header', level);
            });
        });

        const bindFormatSelect = (select, formatter) => {
            if (!select) return;
            let savedRange = null;
            select.addEventListener('pointerdown', () => {
                savedRange = quill?.getSelection() || lastQuillRange;
            });
            select.addEventListener('change', () => {
                if (!quill) return;
                const range = savedRange || quill.getSelection(true) || lastQuillRange;
                if (range) quill.setSelection(range, 'silent');
                formatter(select.value);
                savedRange = null;
            });
        };
        const styleSelect = document.getElementById('noteStyleSelect');
        bindFormatSelect(styleSelect, value => {
            if (value === '') {
                quill.format('header', false);
                quill.format('blockquote', false);
                quill.format('code-block', false);
            } else if (value === 'blockquote' || value === 'code-block') {
                quill.format(value, true);
            } else {
                quill.format('header', Number(value.slice(1)) || false);
            }
        });
        const fontSizeSelect = document.getElementById('noteFontSizeSelect');
        bindFormatSelect(fontSizeSelect, value => quill.format('size', value || false));
        const fontFamilySelect = document.getElementById('noteFontFamilySelect');
        bindFormatSelect(fontFamilySelect, value => quill.format('font', value || false));
        quill?.on('selection-change', range => {
            if (!range) return;
            lastQuillRange = range;
            const formats = quill.getFormat(range);
            if (fontSizeSelect) fontSizeSelect.value = NOTE_FONT_SIZES.includes(formats.size) ? formats.size : '16px';
            if (fontFamilySelect) fontFamilySelect.value = NOTE_FONT_FAMILIES.includes(formats.font) ? formats.font : 'inter';
            if (styleSelect) {
                const styleValue = formats.header ? `h${formats.header}` : formats.blockquote ? 'blockquote' : formats['code-block'] ? 'code-block' : '';
                if ([...styleSelect.options].some(option => option.value === styleValue)) styleSelect.value = styleValue;
            }
            if (formatPainter && range.length) {
                quill.formatText(range.index, range.length, formatPainter, 'user');
                formatPainter = null;
                document.querySelectorAll('[data-ribbon-action="format-painter"]').forEach(button => button.classList.remove('active'));
            }
        });

        document.querySelectorAll('[data-quill-format]').forEach(button => {
            button.addEventListener('mousedown', event => event.preventDefault());
            button.addEventListener('click', () => {
                if (!quill) return;
                const format = button.dataset.quillFormat;
                if (format === 'clean') {
                    const range = quill.getSelection(true);
                    if (range) quill.removeFormat(range);
                } else if (format === 'align') {
                    quill.format(format, button.dataset.quillValue || false);
                } else if (format === 'list') {
                    const value = button.dataset.quillValue;
                    quill.format(format, quill.getFormat().list === value ? false : value);
                } else if (format === 'script') {
                    quill.format(format, button.dataset.quillValue);
                } else if (format === 'background') {
                    const value = button.dataset.quillValue;
                    quill.format(format, quill.getFormat()[format] === value ? false : value);
                } else if (format === 'indent') {
                    const current = Number(quill.getFormat().indent) || 0;
                    const next = button.dataset.quillValue === 'outdent' ? Math.max(0, current - 1) : current + 1;
                    quill.format(format, next || false);
                } else {
                    quill.format(format, !quill.getFormat()[format]);
                }
                document.querySelectorAll('.note-tool-menu[open]').forEach(menu => menu.open = false);
            });
        });

        document.addEventListener('click', event => {
            document.querySelectorAll('.note-tool-menu[open]').forEach(menu => {
                if (!menu.contains(event.target)) menu.open = false;
            });
        });
    }

    // ========== GERENCIAMENTO DO MODAL DE TAGS ==========
    function initTagManagerModal() {
        const modal = document.getElementById('tagManagerModal');
        const closeBtn = document.getElementById('closeTagManagerModal');
        const addBtn = document.getElementById('addTagBtn');
        const nameInput = document.getElementById('newTagNameInput');
        const colorInput = document.getElementById('newTagColorInput');

        document.getElementById('manageTagsBtn').addEventListener('click', () => {
            TagManager.renderExistingTags();
            modal.style.display = 'flex';
            I18n.applyTranslations();
            nameInput.value = '';
            colorInput.value = '#2563EB';
            addBtn.removeAttribute('data-editing-id');
            addBtn.innerHTML = '<i class="fas fa-plus"></i> ' + I18n.t('notas_add_tag');
        });

        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });

        window.addEventListener('click', (e) => {
            if (e.target === modal) modal.style.display = 'none';
        });

        addBtn.addEventListener('click', () => {
            const name = nameInput.value.trim();
            if (!name) {
                UIRenderer.showIntegratedNotice('Tag', I18n.t('notas_tag_name_required'));
                return;
            }
            const color = colorInput.value;
            const editingId = addBtn.getAttribute('data-editing-id');

            if (editingId) {
                TagManager.updateTag(editingId, name, color);
                addBtn.removeAttribute('data-editing-id');
                addBtn.innerHTML = '<i class="fas fa-plus"></i> ' + I18n.t('notas_add_tag');
            } else {
                TagManager.createTag(name, color);
            }

            nameInput.value = '';
            colorInput.value = '#2563EB';
            TagManager.renderExistingTags();
            UIRenderer.renderNotasList();
            UIRenderer.renderTagFilterChips();
        });
    }

    // ========== REAGIR A MUDANÇAS DE IDIOMA GLOBAIS ==========
    function initGlobalLanguageListener() {
        window.addEventListener('languageChanged', function(e) {
            const lang = e.detail.lang || 'pt-br';
            console.log('[Notas] Idioma global alterado para:', lang);
            I18n.setLanguage(lang).then(() => {
                const selectedCourse = document.getElementById('notaCursoSelect')?.value || '';
                CourseCatalog.renderCourseOptions(selectedCourse);
                CourseCatalog.loadDisciplines(selectedCourse);
            });
        });
    }

    // ========== INICIALIZAÇÃO ==========
    async function init() {
        // Capturar elementos do DOM
        elements = {
            tituloInput: document.getElementById('notaTituloInput'),
            saveBtn: document.getElementById('saveNotaBtn'),
            cancelBtn: document.getElementById('cancelEditBtn'),
            clearEditorBtn: document.getElementById('clearEditorBtn'),
            notasList: document.getElementById('notasList'),
            notasCount: document.getElementById('notasCount'),
            searchInput: document.getElementById('searchNotasInput'),
            tipoCursoSelect: document.getElementById('notaTipoCursoSelect'),
            cursoSelect: document.getElementById('notaCursoSelect'),
            disciplinaSelect: document.getElementById('notaDisciplinaSelect'),
            aulaSelect: document.getElementById('notaAulaSelect')
        };

        initQuill();
        UIRenderer.restorePageSetup();

        // Carregar idioma salvo ou do navegador
        const savedLang = localStorage.getItem('selectedLanguage') || 
            (navigator.language?.startsWith('pt') ? 'pt-br' : navigator.language?.startsWith('es') ? 'es' : 'en');
        state.currentLang = savedLang;
        await I18n.loadTranslations(savedLang);
        I18n.applyTranslations();
        await CourseCatalog.load();
        if (state.embedContext) {
            await CourseCatalog.setSelected(
                state.embedContext.courseId,
                state.embedContext.disciplineName,
                state.embedContext.lessonNumber
            );
            const embedActions = document.getElementById('notesEmbedActions');
            const newNoteButton = document.getElementById('newNotePageBtn');
            const savedNotesButton = document.getElementById('showSavedNotesBtn');
            if (embedActions && newNoteButton && savedNotesButton) {
                embedActions.append(newNoteButton, savedNotesButton);
                embedActions.hidden = false;
            }
        }

        TagManager.loadTags();
        Storage.loadNotas();
        UIRenderer.loadVersions();
        UIRenderer.renderVersionHistory();
        UIRenderer.renderNotasList();
        UIRenderer.renderNotesSectionTree();

        initUnifiedToolbar();
        initTagManagerModal();
        initGlobalLanguageListener();

        // Event listeners
        elements.saveBtn.addEventListener('click', () => UIRenderer.handleSaveNota());
        elements.cancelBtn.addEventListener('click', () => UIRenderer.clearEditor());
        elements.clearEditorBtn.addEventListener('click', () => UIRenderer.clearEditor());
        document.getElementById('newNotePageBtn')?.addEventListener('click', () => {
            UIRenderer.clearEditor();
            UIRenderer.setNotesView('editor');
            document.querySelector('.note-editor-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            elements.tituloInput?.focus();
        });
        document.getElementById('showSavedNotesBtn')?.addEventListener('click', () => {
            state.showFavorites = false;
            state.sectionFilter = null;
            state.tagFilter = null;
            if (elements.searchInput) elements.searchInput.value = '';
            const clearSearchButton = document.getElementById('clearNotesSearchBtn');
            if (clearSearchButton) clearSearchButton.hidden = true;
            UIRenderer.setNotesView('saved');
            UIRenderer.renderNotasList();
            document.querySelector('.notes-list-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        document.querySelectorAll('[data-note-insert]').forEach(button => {
            button.addEventListener('click', () => {
                const action = button.dataset.noteInsert;
                if (action === 'space') UIRenderer.insertSpace();
                if (action === 'table') UIRenderer.insertTable();
                if (action === 'spreadsheet') document.getElementById('noteSpreadsheetInput')?.click();
                if (action === 'printout') document.getElementById('notePrintoutInput')?.click();
                if (action === 'screen-clipping') UIRenderer.insertScreenClipping();
                if (action === 'equation') UIRenderer.insertEquation();
                if (action === 'diagram') UIRenderer.insertDiagram();
                if (action === 'source') UIRenderer.toggleSourceEditor();
                if (action === 'image') document.getElementById('noteImageInput')?.click();
                if (action === 'attachment') document.getElementById('noteAttachmentInput')?.click();
                if (action === 'online-video') UIRenderer.openOnlineVideoDialog();
                if (action === 'record-audio') UIRenderer.recordNoteMedia('audio');
                if (action === 'record-video') UIRenderer.recordNoteMedia('video');
                if (action === 'transcribe') UIRenderer.transcribeSpeech();
                if (action === 'date' || action === 'time' || action === 'datetime') UIRenderer.insertDateTime(action);
                if (action === 'template') UIRenderer.openPageTemplateDialog();
                if (action === 'symbol') UIRenderer.openSymbolDialog();
            });
        });
        document.getElementById('noteImageInput')?.addEventListener('change', async event => {
            try {
                await UIRenderer.insertImage(event.target.files?.[0]);
            } catch (error) {
                console.error('[Notas] Falha ao inserir imagem:', error);
                UIRenderer.showIntegratedNotice('Imagem', 'O arquivo não pôde ser lido.');
            } finally {
                event.target.value = '';
            }
        });
        document.getElementById('noteAttachmentInput')?.addEventListener('change', async event => {
            try {
                await UIRenderer.insertAttachment(event.target.files?.[0]);
            } catch (error) {
                console.error('[Notas] Falha ao inserir anexo:', error);
                UIRenderer.showIntegratedNotice('Anexo', 'O arquivo não pôde ser lido.');
            } finally {
                event.target.value = '';
            }
        });
        document.getElementById('notePrintoutInput')?.addEventListener('change', async event => {
            const file = event.target.files?.[0];
            try {
                if (file) await UIRenderer.insertAttachment(file);
            } catch (error) {
                console.error('[Notas] Falha ao inserir impressão de arquivo:', error);
                UIRenderer.showIntegratedNotice('Impressão de arquivo', 'O arquivo não pôde ser lido.');
            } finally {
                event.target.value = '';
            }
        });
        document.getElementById('noteSpreadsheetInput')?.addEventListener('change', async event => {
            try {
                await UIRenderer.insertSpreadsheetFile(event.target.files?.[0]);
            } finally {
                event.target.value = '';
            }
        });
        document.querySelector('[data-note-format="markdown"]')?.addEventListener('click', () => UIRenderer.toggleMarkdownFormat());
        document.querySelector('[data-note-action="export"]')?.addEventListener('click', () => {
            UIRenderer.exportCurrentNote(
                elements.tituloInput.value,
                quill ? (state.format === 'markdown' ? quill.root.innerText : quill.root.innerHTML) : ''
            );
        });
        document.querySelector('[data-note-action="import"]')?.addEventListener('click', () => {
            document.getElementById('noteImportInput')?.click();
        });
        document.getElementById('noteImportInput')?.addEventListener('change', async event => {
            try {
                await UIRenderer.importNoteFile(event.target.files?.[0]);
            } catch (error) {
                console.error('[Notas] Falha ao importar nota:', error);
                UIRenderer.showIntegratedNotice('Importar nota', 'O arquivo não pôde ser lido.');
            } finally {
                event.target.value = '';
            }
        });
        document.querySelector('[data-note-action="recycle"]')?.addEventListener('click', () => {
            UIRenderer.showIntegratedNotice(
                'Lixeira',
                'A exclusão move páginas para a Lixeira no disco. Restauração pode ser feita pela pasta "_Recycle Bin".'
            );
        });
        quill?.on('text-change', () => {
            const content = state.format === 'markdown' ? quill.root.innerText : quill.root.innerHTML;
            UIRenderer.scheduleAutosave(elements.tituloInput.value, content);
        });
        elements.tituloInput?.addEventListener('input', () => {
            const content = quill ? (state.format === 'markdown' ? quill.root.innerText : quill.root.innerHTML) : '';
            UIRenderer.scheduleAutosave(elements.tituloInput.value, content);
        });

        if (elements.cursoSelect) {
            elements.cursoSelect.addEventListener('change', async () => {
                CourseCatalog.renderSelectedCourseBadge();
                await CourseCatalog.loadDisciplines(elements.cursoSelect.value);
                CourseCatalog.loadLessons(elements.cursoSelect.value, '');
            });
        }
        if (elements.tipoCursoSelect) {
            elements.tipoCursoSelect.addEventListener('change', () => {
                CourseCatalog.renderCourseOptions('');
                CourseCatalog.renderDisciplineOptions([]);
                CourseCatalog.renderLessonOptions(0);
            });
        }
        if (elements.disciplinaSelect) {
            elements.disciplinaSelect.addEventListener('change', () => {
                CourseCatalog.loadLessons(elements.cursoSelect?.value || '', elements.disciplinaSelect.value);
            });
        }
        
        if (elements.searchInput) {
            elements.searchInput.addEventListener('input', () => {
                UIRenderer.renderNotasList();
                const clearButton = document.getElementById('clearNotesSearchBtn');
                if (clearButton) clearButton.hidden = !elements.searchInput.value;
            });
            document.getElementById('clearNotesSearchBtn')?.addEventListener('click', () => {
                elements.searchInput.value = '';
                document.getElementById('clearNotesSearchBtn').hidden = true;
                UIRenderer.renderNotasList();
                elements.searchInput.focus();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey && e.key === 'Enter') {
                e.preventDefault();
                UIRenderer.handleSaveNota();
            }
        });

        // Botões de idioma locais
        const langPtBtn = document.getElementById('langPtBtn');
        const langEnBtn = document.getElementById('langEnBtn');
        const langEsBtn = document.getElementById('langEsBtn');
        if (langPtBtn) {
            langPtBtn.addEventListener('click', () => I18n.setLanguage('pt-br'));
        }
        if (langEnBtn) {
            langEnBtn.addEventListener('click', () => I18n.setLanguage('en'));
        }
        if (langEsBtn) {
            langEsBtn.addEventListener('click', () => I18n.setLanguage('es'));
        }

        // Sincronizar com outras abas
        window.addEventListener('storage', (e) => {
            if (e.key === STORAGE_KEY) {
                Storage.loadNotas();
                UIRenderer.renderNotasList();
                UIRenderer.renderTagFilterChips();
            }
            if (e.key === TAGS_STORAGE_KEY) {
                TagManager.loadTags();
                UIRenderer.renderNotasList();
                UIRenderer.renderTagFilterChips();
            }
        });

        UIRenderer.updateEditorTitle();

        console.log('[Notas] Aplicação inicializada com sucesso');
    }

    // ========== EXPOSIÇÃO GLOBAL ==========
    window.NoteApp = {
        init,
        I18n,
        Storage,
        TagManager,
        Utils,
        UIRenderer
    };

    // Inicializar quando o DOM estiver pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            Promise.resolve(NoteApp.init()).then(() => {
                window.__applicationReady = true;
                window.dispatchEvent(new Event('applicationReady'));
            });
        });
    } else {
        Promise.resolve(NoteApp.init()).then(() => {
            window.__applicationReady = true;
            window.dispatchEvent(new Event('applicationReady'));
        });
    }

})();
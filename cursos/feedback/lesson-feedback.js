(function() {
    'use strict';

    const endpoint = 'https://formspree.io/f/mljgalaq';
    let modal = document.getElementById('lessonFeedbackModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'lessonFeedbackModal';
        modal.className = 'lesson-feedback-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-hidden', 'true');
        modal.setAttribute('aria-labelledby', 'lessonFeedbackTitle');
        modal.hidden = true;
        modal.innerHTML = `
            <div class="lesson-feedback-content">
                <div class="lesson-feedback-header">
                    <div>
                        <span class="lesson-feedback-kicker" data-i18n="lesson_feedback_kicker">Aula concluída</span>
                        <h2 id="lessonFeedbackTitle" data-i18n="lesson_feedback_title">Como foi essa aula?</h2>
                        <p id="lessonFeedbackContext" class="lesson-feedback-context"></p>
                    </div>
                    <button class="lesson-feedback-close" type="button" data-i18n-aria="close" aria-label="Fechar">&times;</button>
                </div>
                <form id="lessonFeedbackForm" class="lesson-feedback-form">
                    <fieldset class="lesson-feedback-rating">
                        <legend data-i18n="lesson_feedback_rating_label">Que nota você dá para esta aula?</legend>
                        <div class="lesson-feedback-stars" role="radiogroup" data-i18n-aria="lesson_feedback_rating_label" aria-label="Nota da aula">
                            <label><input type="radio" name="rating" value="1" required><span aria-hidden="true">★</span><span class="lesson-feedback-rating-text" data-i18n="lesson_feedback_rating_1">Péssimo</span></label>
                            <label><input type="radio" name="rating" value="2"><span aria-hidden="true">★</span><span class="lesson-feedback-rating-text" data-i18n="lesson_feedback_rating_2">Ruim</span></label>
                            <label><input type="radio" name="rating" value="3"><span aria-hidden="true">★</span><span class="lesson-feedback-rating-text" data-i18n="lesson_feedback_rating_3">Mais ou menos</span></label>
                            <label><input type="radio" name="rating" value="4"><span aria-hidden="true">★</span><span class="lesson-feedback-rating-text" data-i18n="lesson_feedback_rating_4">Bom</span></label>
                            <label><input type="radio" name="rating" value="5"><span aria-hidden="true">★</span><span class="lesson-feedback-rating-text" data-i18n="lesson_feedback_rating_5">Muito bom</span></label>
                        </div>
                    </fieldset>
                    <label class="lesson-feedback-comment-label" for="lessonFeedbackComment" data-i18n="lesson_feedback_comment_label">Comentário (opcional)</label>
                    <textarea id="lessonFeedbackComment" name="comment" rows="4" maxlength="2000" data-i18n-placeholder="lesson_feedback_comment_placeholder"></textarea>
                    <input type="hidden" name="course">
                    <input type="hidden" name="course_id">
                    <input type="hidden" name="discipline">
                    <input type="hidden" name="lesson">
                    <input type="hidden" name="_subject">
                    <p id="lessonFeedbackStatus" class="lesson-feedback-status" role="status" aria-live="polite"></p>
                    <div class="lesson-feedback-actions">
                        <button class="lesson-feedback-skip" type="button" data-i18n="lesson_feedback_skip">Agora não</button>
                        <button class="lesson-feedback-submit" type="submit" data-i18n="lesson_feedback_submit">Enviar avaliação</button>
                    </div>
                </form>
            </div>`;
        document.body.appendChild(modal);
    }
    const form = document.getElementById('lessonFeedbackForm');
    const context = document.getElementById('lessonFeedbackContext');
    const status = document.getElementById('lessonFeedbackStatus');
    if (!modal || !form || !context || !status) {
        console.error('[LessonFeedback] Elementos do formulário de avaliação não encontrados.');
        return;
    }

    const closeButton = modal.querySelector('.lesson-feedback-close');
    const skipButton = modal.querySelector('.lesson-feedback-skip');
    const submitButton = modal.querySelector('.lesson-feedback-submit');
    const ratingInputs = Array.from(form.querySelectorAll('input[name="rating"]'));
    const closeControls = [closeButton, skipButton].filter(Boolean);
    let activeElementBeforeOpen = null;
    let isSubmitting = false;
    let closeTimer = null;

    const fallbackTranslations = {
        lesson_feedback_context: '{{course}} · {{discipline}} · Aula {{lesson}}',
        lesson_feedback_rating_aria: 'Nota {{rating}} de 5',
        lesson_feedback_sending: 'Enviando avaliação...',
        lesson_feedback_success: 'Obrigado! Sua avaliação foi enviada.',
        lesson_feedback_error: 'Não foi possível enviar sua avaliação. Tente novamente.',
        video_feedback_context: '{{location}} · {{title}}',
        video_feedback_default_title: 'Vídeo'
    };

    const videoFeedbackKeys = {
        kicker: 'video_feedback_kicker',
        title: 'video_feedback_title',
        rating: 'video_feedback_rating_label',
        comment: 'video_feedback_comment_placeholder'
    };
    const lessonFeedbackKeys = {
        kicker: 'lesson_feedback_kicker',
        title: 'lesson_feedback_title',
        rating: 'lesson_feedback_rating_label',
        comment: 'lesson_feedback_comment_placeholder'
    };
    const feedbackSeenForVideo = new Set();

    function t(key, replacements = {}) {
        const translate = window.getTranslation || window.t;
        if (typeof translate === 'function') {
            try {
                return translate(key, replacements);
            } catch (error) {
                console.warn('[LessonFeedback] Não foi possível carregar uma tradução:', error);
            }
        }
        return Object.entries(replacements).reduce(
            (text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)),
            fallbackTranslations[key] || key
        );
    }

    function applyFeedbackCopy(isVideo) {
        const keys = isVideo ? videoFeedbackKeys : lessonFeedbackKeys;
        modal.querySelector('.lesson-feedback-kicker')?.setAttribute('data-i18n', keys.kicker);
        modal.querySelector('#lessonFeedbackTitle')?.setAttribute('data-i18n', keys.title);
        const rating = modal.querySelector('.lesson-feedback-rating legend');
        rating?.setAttribute('data-i18n', keys.rating);
        modal.querySelector('.lesson-feedback-stars')?.setAttribute('data-i18n-aria', keys.rating);
        document.getElementById('lessonFeedbackComment')?.setAttribute('data-i18n-placeholder', keys.comment);
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
    }

    function setSubmitting(submitting) {
        isSubmitting = submitting;
        if (submitButton) submitButton.disabled = submitting;
        closeControls.forEach(button => { button.disabled = submitting; });
        form.querySelectorAll('fieldset, textarea').forEach(control => {
            control.disabled = submitting;
        });
        modal.setAttribute('aria-busy', String(submitting));
    }

    function closeModal() {
        if (isSubmitting) return;
        if (closeTimer) {
            window.clearTimeout(closeTimer);
            closeTimer = null;
        }
        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
        modal.removeAttribute('aria-busy');
        status.textContent = '';
        applyFeedbackCopy(false);
        activeElementBeforeOpen?.focus();
    }

    function openModal(detail, isVideo = false) {
        if (modal.hidden === false) return;
        activeElementBeforeOpen = document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        form.reset();
        status.textContent = '';
        applyFeedbackCopy(isVideo);
        if (isVideo) {
            form.elements.namedItem('course').value = detail.location;
            form.elements.namedItem('course_id').value = detail.videoId || '';
            form.elements.namedItem('discipline').value = detail.title;
            form.elements.namedItem('lesson').value = 'Vídeo';
            form.elements.namedItem('_subject').value = `Avaliação do vídeo: ${detail.title}`;
            context.textContent = t('video_feedback_context', {
                location: detail.location,
                title: detail.title
            });
        } else {
            form.elements.namedItem('course').value = detail.courseName;
            form.elements.namedItem('course_id').value = detail.courseId || '';
            form.elements.namedItem('discipline').value = detail.disciplineName;
            form.elements.namedItem('lesson').value = detail.lessonNumber;
            form.elements.namedItem('_subject').value = `Avaliação da aula ${detail.lessonNumber}: ${detail.disciplineName}`;
            context.textContent = t('lesson_feedback_context', {
                course: detail.courseName,
                discipline: detail.disciplineName || '',
                lesson: detail.lessonNumber
            });
        }
        ratingInputs.forEach(input => {
            input.setAttribute('aria-label', t('lesson_feedback_rating_aria', { rating: input.value }));
        });
        if (typeof window.applyTranslations === 'function') window.applyTranslations();
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        ratingInputs[0]?.focus();
    }

    window.addEventListener('lessonFeedback:lessonCompleted', event => {
        const detail = event.detail;
        if (!detail?.courseName || !detail?.lessonNumber) {
            console.error('[LessonFeedback] Dados da aula incompletos; avaliação não exibida.', detail);
            return;
        }
        openModal(detail);
    });

    window.addEventListener('lessonFeedback:videoCompleted', event => {
        const detail = event.detail;
        if (!detail?.location || !detail?.title) {
            console.error('[LessonFeedback] Dados do vídeo incompletos; avaliação não exibida.', detail);
            return;
        }
        const key = `${detail.location}:${detail.videoId || detail.title}`;
        if (feedbackSeenForVideo.has(key)) return;
        feedbackSeenForVideo.add(key);
        openModal(detail, true);
    });

    closeButton?.addEventListener('click', closeModal);
    skipButton?.addEventListener('click', closeModal);
    modal.addEventListener('click', event => {
        if (event.target === modal) closeModal();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !modal.hidden) closeModal();
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!form.reportValidity() || isSubmitting) return;

        const feedback = new FormData(form);
        setSubmitting(true);
        status.textContent = t('lesson_feedback_sending');
        status.classList.remove('is-error', 'is-success');
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                body: feedback,
                headers: { Accept: 'application/json' }
            });
            if (!response.ok) throw new Error(`Formspree respondeu com HTTP ${response.status}.`);

            status.textContent = t('lesson_feedback_success');
            status.classList.add('is-success');
            closeTimer = window.setTimeout(() => {
                setSubmitting(false);
                closeModal();
            }, 1800);
        } catch (error) {
            console.error('[LessonFeedback] Falha ao enviar avaliação:', error);
            status.textContent = t('lesson_feedback_error');
            status.classList.add('is-error');
            setSubmitting(false);
        }
    });
})();

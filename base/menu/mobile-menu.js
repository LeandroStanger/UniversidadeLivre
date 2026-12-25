(function () {
    'use strict';

    function initializeMobileMenu() {
        document.querySelectorAll('.header > .stats, .app-header > .app-actions').forEach(menu => {
            const header = menu.parentElement;
            const logo = header?.querySelector(':scope > .logo');
            if (menu.dataset.mobileMenuReady === 'true' || !header || !logo) return;
            menu.dataset.mobileMenuReady = 'true';
            logo.classList.add('mobile-menu-brand');
            const logoImage = logo.querySelector('.logo-universidade');
            const fullLogoSrc = logoImage?.src;
            const compactLogoSrc = fullLogoSrc
                ? new URL('logo-da-universidade-livre3.png', fullLogoSrc).href
                : null;

            const translate = (key, fallback) => {
                const value = typeof window.t === 'function' ? window.t(key) : '';
                return value && value !== key ? value : fallback;
            };
            const versionElement = logo.querySelector('.header-version') ||
                document.getElementById('headerVersion') ||
                document.createElement('span');
            versionElement.id = 'headerVersion';
            versionElement.classList.add('header-version');
            versionElement.setAttribute(
                'aria-label',
                translate('about_version_label', 'Versão da Universidade Livre')
            );
            if (!logo.contains(versionElement)) {
                const logoLink = logo.querySelector(':scope > a');
                if (logoLink) logoLink.insertAdjacentElement('afterend', versionElement);
                else logo.prepend(versionElement);
            }

            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'mobile-menu-toggle';
            toggle.setAttribute('aria-expanded', 'false');
            toggle.dataset.i18nAria = 'menu_toggle_expand';
            toggle.setAttribute('aria-label', translate('menu_toggle_expand', 'Expandir menu de navegação'));
            toggle.innerHTML = '<i class="fas fa-bars" aria-hidden="true"></i><span class="mobile-menu-toggle-label" data-i18n="menu_toggle_label"></span>';
            toggle.querySelector('.mobile-menu-toggle-label').textContent = translate('menu_toggle_label', 'Menu');

            const panel = document.createElement('nav');
            panel.className = 'mobile-menu-panel mobile-menu-collapsed';
            panel.id = 'mobileNavigationMenu';
            panel.dataset.i18nAria = 'menu_navigation_label';
            panel.setAttribute('aria-label', translate('menu_navigation_label', 'Navegação principal'));
            panel.setAttribute('aria-hidden', 'false');
            toggle.setAttribute('aria-controls', panel.id);
            panel.appendChild(logo);
            panel.appendChild(toggle);

            const navigationNodes = [...menu.children];
            navigationNodes.forEach(node => panel.appendChild(node));

            document.body.prepend(panel);
            header.classList.add('mobile-menu-header-replaced');

            const tooltip = document.createElement('div');
            tooltip.id = `${panel.id}Tooltip`;
            tooltip.className = 'mobile-menu-tooltip';
            tooltip.setAttribute('role', 'tooltip');
            tooltip.hidden = true;
            document.body.appendChild(tooltip);

            let tooltipTarget = null;
            let previousDescription = null;
            const getTooltipTarget = target => {
                if (!(target instanceof Element)) return null;
                const item = target.closest(
                    '.mobile-menu-brand, .mobile-menu-toggle, .stat-item, .language-switch, .donate-button, ' +
                    '.library-dropdown > button, .header-dropdown > button, ' +
                    '.btn-biblioteca, .btn-back, #profileBtn'
                );
                return item && panel.contains(item) ? item : null;
            };
            const getTooltipLabel = item => {
                if (item.classList.contains('mobile-menu-brand')) {
                    return translate(
                        'menu_tooltip_brand',
                        'Universidade Livre · Cursos de graduação e pós-graduação.'
                    );
                }

                if (item.classList.contains('mobile-menu-toggle')) {
                    return item.querySelector('.mobile-menu-toggle-label')?.textContent.trim() || 'Menu';
                }

                if (item.classList.contains('language-switch')) {
                    const language = item.querySelector('#selectedLanguageLabel')?.textContent.trim();
                    return language
                        ? `${translate('menu_tooltip_language', 'Idioma')}: ${language}`
                        : translate('menu_tooltip_language', 'Idioma');
                }

                if (item.matches('.stat-item')) {
                    const studyTime = item.querySelector('#totalTimeDisplay');
                    if (studyTime) {
                        return `${translate('menu_tooltip_study_time', 'Tempo de estudo')}: ${studyTime.textContent.trim()}`;
                    }
                    const streak = item.querySelector('#streakDisplay');
                    if (streak) {
                        const days = item.querySelector('[data-i18n="streak_days"]')?.textContent.trim() || '';
                        return `${translate('menu_tooltip_streak', 'Dias seguidos')}: ${streak.textContent.trim()} ${days}`.trim();
                    }
                }

                const control = item.matches('button, a') ? item : item.querySelector('button, a');
                if (!control) return '';
                const label = control.cloneNode(true);
                label.querySelectorAll('i, iconify-icon, svg, [aria-hidden="true"]').forEach(icon => icon.remove());
                return label.textContent.replace(/\s+/g, ' ').trim() || control.getAttribute('aria-label') || '';
            };
            const hideTooltip = () => {
                if (tooltipTarget) {
                    if (previousDescription) {
                        tooltipTarget.setAttribute('aria-describedby', previousDescription);
                    } else {
                        tooltipTarget.removeAttribute('aria-describedby');
                    }
                }
                tooltipTarget = null;
                previousDescription = null;
                tooltip.hidden = true;
            };
            const showTooltip = item => {
                if (!panel.classList.contains('mobile-menu-collapsed')) {
                    hideTooltip();
                    return;
                }
                const label = getTooltipLabel(item);
                if (!label) {
                    hideTooltip();
                    return;
                }
                if (tooltipTarget !== item) {
                    hideTooltip();
                    tooltipTarget = item;
                    previousDescription = item.getAttribute('aria-describedby');
                }

                tooltip.textContent = label;
                tooltip.hidden = false;
                const itemRect = item.getBoundingClientRect();
                const tooltipRect = tooltip.getBoundingClientRect();
                const gap = 8;
                const left = Math.min(
                    panel.getBoundingClientRect().right + gap,
                    window.innerWidth - tooltipRect.width - gap
                );
                const top = Math.min(
                    Math.max(gap, itemRect.top + (itemRect.height - tooltipRect.height) / 2),
                    window.innerHeight - tooltipRect.height - gap
                );
                tooltip.style.left = `${Math.max(gap, left)}px`;
                tooltip.style.top = `${Math.max(gap, top)}px`;
                const descriptions = (previousDescription || '').split(/\s+/).filter(Boolean);
                if (!descriptions.includes(tooltip.id)) descriptions.push(tooltip.id);
                item.setAttribute('aria-describedby', descriptions.join(' '));
            };

            const setExpanded = (expanded, restoreFocus = false) => {
                panel.classList.toggle('mobile-menu-expanded', expanded);
                panel.classList.toggle('mobile-menu-collapsed', !expanded);
                document.body.classList.toggle('mobile-menu-expanded', expanded);
                if (logoImage && compactLogoSrc) {
                    logoImage.src = expanded ? fullLogoSrc : compactLogoSrc;
                }
                hideTooltip();
                toggle.setAttribute('aria-expanded', String(expanded));
                const labelKey = expanded ? 'menu_toggle_collapse' : 'menu_toggle_expand';
                toggle.dataset.i18nAria = labelKey;
                toggle.setAttribute('aria-label', translate(
                    labelKey,
                    expanded ? 'Recolher menu de navegação' : 'Expandir menu de navegação'
                ));
                if (restoreFocus) toggle.focus();
            };

            toggle.addEventListener('click', event => {
                event.stopPropagation();
                setExpanded(toggle.getAttribute('aria-expanded') !== 'true');
            });

            panel.addEventListener('pointerover', event => {
                if (event.pointerType === 'touch') return;
                const item = getTooltipTarget(event.target);
                if (item && event.relatedTarget instanceof Node && item.contains(event.relatedTarget)) return;
                if (item) showTooltip(item);
                else hideTooltip();
            });
            panel.addEventListener('pointerout', event => {
                const item = getTooltipTarget(event.target);
                if (item && event.relatedTarget instanceof Node && item.contains(event.relatedTarget)) return;
                hideTooltip();
            });
            panel.addEventListener('focusin', event => {
                const item = getTooltipTarget(event.target);
                if (item) showTooltip(item);
            });
            panel.addEventListener('focusout', event => {
                const nextItem = getTooltipTarget(event.relatedTarget);
                if (nextItem) showTooltip(nextItem);
                else hideTooltip();
            });

            panel.addEventListener('click', event => {
                if (event.target instanceof Element && event.target.closest('a') &&
                    toggle.getAttribute('aria-expanded') === 'true') {
                    setExpanded(false);
                }
            });
            document.addEventListener('click', event => {
                if (toggle.getAttribute('aria-expanded') === 'true' &&
                    event.target instanceof Node && !panel.contains(event.target)) {
                    setExpanded(false);
                }
            });
            document.addEventListener('keydown', event => {
                if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
                    setExpanded(false, true);
                }
            });

            setExpanded(window.matchMedia('(min-width: 1101px)').matches);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeMobileMenu, { once: true });
    } else {
        initializeMobileMenu();
    }
})();

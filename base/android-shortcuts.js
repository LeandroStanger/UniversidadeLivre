(() => {
    const destinations = {
        library: 'biblioteca/biblioteca.html',
        auditorium: 'auditorio/auditorio.html',
        notes: 'notas/notas.html',
        community: 'comunidade/comunidade.html'
    };

    function appRootUrl() {
        return new URL('/', window.location.href);
    }

    function openProfile() {
        const homePage = /\/(?:index\.html)?$/.test(window.location.pathname);
        if (!homePage) {
            window.location.assign(new URL('index.html?shortcut=profile', appRootUrl()));
            return;
        }

        const open = () => {
            if (typeof window.openProfileModal === 'function') window.openProfileModal();
            else document.getElementById('profileBtn')?.click();
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', open, { once: true });
        } else {
            open();
        }
    }

    function openDestination(route) {
        if (route === 'profile') {
            openProfile();
            return;
        }
        const destination = destinations[route];
        if (!destination) return;

        const target = new URL(destination, appRootUrl());
        if (window.location.pathname !== target.pathname) window.location.assign(target);
    }

    window.addEventListener('universidadeLivreShortcut', event => {
        openDestination(event.detail?.route);
    });

    const pendingRoute = window.__UNIVERSIDADE_LIVRE_SHORTCUT__;
    if (pendingRoute) {
        delete window.__UNIVERSIDADE_LIVRE_SHORTCUT__;
        openDestination(pendingRoute);
    }

    const query = new URLSearchParams(window.location.search);
    if (query.get('shortcut') === 'profile') {
        query.delete('shortcut');
        const search = query.toString();
        window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
        openProfile();
    }
})();

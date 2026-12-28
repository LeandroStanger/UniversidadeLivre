(() => {
    'use strict';

    const GAME_URL = 'https://pbmobile.ch/';

    function open() {
        if (window.universidadeLivreMobile) {
            window.location.assign(GAME_URL);
            return;
        }

        window.open(GAME_URL, '_blank', 'noopener,noreferrer');
    }

    window.PBMobileGame = { open };
})();

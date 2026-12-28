const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('Auditorium downloads use the selected subtitle language', async () => {
    const source = fs.readFileSync(
        path.resolve(__dirname, '..', 'base', 'offline-media', 'offline-media.js'),
        'utf8'
    );
    const statusRequests = [];
    let downloadRequest;
    let clickHandler;
    const button = {
        classList: { add() {} },
        addEventListener: (event, handler) => {
            if (event === 'click') clickHandler = handler;
        },
        removeEventListener() {},
        setAttribute() {},
        hidden: true
    };
    const api = {
        getStageDownloadStatus: async options => {
            statusRequests.push(options);
            return { downloadedIndexes: [] };
        },
        onDownloadProgress: () => () => {},
        downloadStage: async options => {
            downloadRequest = options;
            return { failed: [] };
        },
        resolveOfflineVideo: async () => 'file:///offline-video.mp4'
    };
    const window = {
        universidadeLivreMobile: api,
        getCurrentLanguage: () => 'pt-BR',
        crypto: { randomUUID: () => 'auditorium-download' },
        alert() {}
    };
    const document = {
        head: { appendChild() {} },
        createElement: () => ({ textContent: '' }),
        getElementById: () => ({ value: 'en' })
    };

    vm.runInNewContext(source, { window, document, console, URL });
    window.UniversidadeLivreOfflineMedia.bindButton(
        button,
        'https://www.youtube.com/watch?v=rwbho0CgEAE',
        'Test video',
        null,
        'auditorio'
    );
    await clickHandler();

    assert.equal(statusRequests[0].language, 'en');
    assert.equal(downloadRequest.language, 'en');
});

test('a downloaded auditorium video continues offline without downloading it again', async () => {
    const source = fs.readFileSync(
        path.resolve(__dirname, '..', 'base', 'offline-media', 'offline-media.js'),
        'utf8'
    );
    let clickHandler;
    let downloadCount = 0;
    let continuedUrl = null;
    const button = {
        classList: { add() {} },
        addEventListener: (event, handler) => {
            if (event === 'click') clickHandler = handler;
        },
        removeEventListener() {},
        setAttribute() {},
        hidden: true
    };
    const api = {
        getStageDownloadStatus: async () => ({ downloadedIndexes: [0] }),
        onDownloadProgress: () => () => {},
        downloadStage: async () => {
            downloadCount++;
            return { failed: [] };
        },
        resolveOfflineVideo: async () => 'file:///offline-auditorium.mp4'
    };
    const window = {
        universidadeLivreMobile: api,
        getCurrentLanguage: () => 'pt-BR',
        crypto: { randomUUID: () => 'auditorium-download' },
        alert() {}
    };
    const document = {
        head: { appendChild() {} },
        createElement: () => ({ textContent: '' }),
        getElementById: () => ({ value: 'pt' })
    };

    vm.runInNewContext(source, { window, document, console, URL });
    window.UniversidadeLivreOfflineMedia.bindButton(
        button,
        'https://www.youtube.com/watch?v=rwbho0CgEAE',
        'Test video',
        offlineUrl => { continuedUrl = offlineUrl; },
        'auditorio'
    );
    await new Promise(resolve => setImmediate(resolve));
    await clickHandler();

    assert.equal(button.disabled, false);
    assert.match(button.innerHTML, /continuar aula/i);
    assert.equal(continuedUrl, 'file:///offline-auditorium.mp4');
    assert.equal(downloadCount, 0);
});

test('Android shows continue download for an interrupted video and retries that item', async () => {
    const source = fs.readFileSync(
        path.resolve(__dirname, '..', 'base', 'offline-media', 'offline-media.js'),
        'utf8'
    );
    let clickHandler;
    let statusCallCount = 0;
    let downloadCount = 0;
    const button = {
        classList: { add() {} },
        addEventListener: (event, handler) => {
            if (event === 'click') clickHandler = handler;
        },
        removeEventListener() {},
        setAttribute() {},
        hidden: true
    };
    const api = {
        getStageDownloadStatus: async () => {
            statusCallCount++;
            return statusCallCount === 1
                ? { downloadedIndexes: [], partialIndexes: [0] }
                : { downloadedIndexes: [0], partialIndexes: [] };
        },
        onDownloadProgress: () => () => {},
        downloadStage: async () => {
            downloadCount++;
            return { failed: [] };
        },
        resolveOfflineVideo: async () => 'file:///resumed-video.mp4'
    };
    const window = {
        universidadeLivreMobile: api,
        getCurrentLanguage: () => 'pt-BR',
        crypto: { randomUUID: () => 'resumed-download' },
        alert() {}
    };
    const document = {
        head: { appendChild() {} },
        createElement: () => ({ textContent: '' }),
        getElementById: () => ({ value: 'pt' })
    };

    vm.runInNewContext(source, { window, document, console, URL });
    window.UniversidadeLivreOfflineMedia.bindButton(
        button,
        'https://www.youtube.com/watch?v=rwbho0CgEAE',
        'Interrupted video',
        null,
        'auditorio'
    );
    await new Promise(resolve => setImmediate(resolve));
    assert.match(button.innerHTML, /continuar download/i);

    await clickHandler();

    assert.equal(downloadCount, 1);
    assert.equal(statusCallCount, 2);
    assert.match(button.innerHTML, /baixado/i);
});

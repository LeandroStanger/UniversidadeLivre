const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Android stage downloads wait for progress listeners and do not install a separate app', async () => {
    const bridgePath = path.resolve(__dirname, '..', 'mobile', 'android-capacitor-bridge.js');
    const bridgeSource = fs.readFileSync(bridgePath, 'utf8').replace(
        "import { Capacitor, registerPlugin } from '@capacitor/core';",
        'const { Capacitor, registerPlugin } = globalThis.__capacitor;'
    );
    const calls = [];
    let resolveListener;
    const offlineMedia = {
        addListener: () => {
            calls.push('listener-registering');
            return new Promise(resolve => {
                resolveListener = () => {
                    calls.push('listener-ready');
                    resolve({ remove() {} });
                };
            });
        },
        downloadStage: async () => {
            calls.push('download-started');
            return { downloaded: 1, failed: [] };
        }
    };
    const window = {};
    vm.runInNewContext(bridgeSource, {
        window,
        console,
        __capacitor: {
            Capacitor: {},
            registerPlugin: name => name === 'OfflineMedia' ? offlineMedia : {}
        }
    });

    const removeListener = window.universidadeLivreMobile.onDownloadProgress(() => {});
    const download = window.universidadeLivreMobile.downloadStage({ videos: [] });
    await Promise.resolve();
    assert.deepEqual(calls, ['listener-registering']);

    resolveListener();
    const result = await download;
    assert.deepEqual(calls, ['listener-registering', 'listener-ready', 'download-started']);
    assert.equal(result.downloaded, 1);
    assert.deepEqual(result.failed, []);
    assert.equal('installBundledYtdlnis' in window.universidadeLivreMobile, false);
    removeListener();
});

test('Android video descriptions are retrieved through the native media plugin', async () => {
    const bridgePath = path.resolve(__dirname, '..', 'mobile', 'android-capacitor-bridge.js');
    const bridgeSource = fs.readFileSync(bridgePath, 'utf8').replace(
        "import { Capacitor, registerPlugin } from '@capacitor/core';",
        'const { Capacitor, registerPlugin } = globalThis.__capacitor;'
    );
    const request = { videoId: 'rwbho0CgEAE' };
    const calls = [];
    const offlineMedia = {
        getYouTubeDescription: async options => {
            calls.push(options);
            return { ...options, description: 'Descrição do vídeo' };
        }
    };
    const window = {};

    vm.runInNewContext(bridgeSource, {
        window,
        console,
        __capacitor: {
            Capacitor: {},
            registerPlugin: name => name === 'OfflineMedia' ? offlineMedia : {}
        }
    });

    const result = await window.universidadeLivreMobile.getYouTubeDescription(request);
    assert.deepEqual(calls, [request]);
    assert.equal(result.description, 'Descrição do vídeo');
});

test('Android offline library files are resolved and released through the native media plugin', async () => {
    const bridgePath = path.resolve(__dirname, '..', 'mobile', 'android-capacitor-bridge.js');
    const bridgeSource = fs.readFileSync(bridgePath, 'utf8').replace(
        "import { Capacitor, registerPlugin } from '@capacitor/core';",
        'const { Capacitor, registerPlugin } = globalThis.__capacitor;'
    );
    const calls = [];
    const offlineMedia = {
        getOfflineMediaLibrary: async () => ({ items: [{ filename: 'lesson.mp4' }] }),
        resolveOfflineMediaFile: async options => {
            calls.push(['resolve', options]);
            return { fileUrl: 'file:///cache/lesson.mp4', cacheKey: 'cache-key' };
        },
        releaseOfflineMediaFile: async options => {
            calls.push(['release', options]);
        }
    };
    const window = {};

    vm.runInNewContext(bridgeSource, {
        window,
        console,
        __capacitor: {
            Capacitor: { convertFileSrc: fileUrl => `capacitor:${fileUrl}` },
            registerPlugin: name => name === 'OfflineMedia' ? offlineMedia : {}
        }
    });

    const library = await window.universidadeLivreMobile.getOfflineMediaLibrary();
    const item = { relativePath: 'Documents/Universidade Livre/Auditório/', filename: 'lesson.mp4' };
    const resolved = await window.universidadeLivreMobile.resolveOfflineMediaFile(item);
    await window.universidadeLivreMobile.releaseOfflineMediaFile(resolved.cacheKey);

    assert.equal(library.items[0].filename, 'lesson.mp4');
    assert.equal(calls.length, 2);
    assert.equal(calls[0][0], 'resolve');
    assert.equal(calls[0][1].relativePath, item.relativePath);
    assert.equal(calls[0][1].filename, item.filename);
    assert.equal(calls[1][0], 'release');
    assert.equal(calls[1][1].cacheKey, 'cache-key');
    assert.equal(resolved.fileUrl, 'capacitor:file:///cache/lesson.mp4');
});

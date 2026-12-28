const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class FakeElement {
    constructor(id = '') {
        this.id = id;
        this.attributes = {};
        this.children = [];
        this.listeners = new Map();
        this.hidden = id === 'offlineLibraryModal';
        this.value = '';
        this.textContent = '';
        this.classList = {
            toggle() {}
        };
    }

    addEventListener(type, listener) {
        this.listeners.set(type, listener);
    }

    append(...elements) {
        this.children.push(...elements);
    }

    appendChild(element) {
        this.children.push(element);
        return element;
    }

    focus() {}

    load() {}

    pause() {}

    play() {
        return Promise.resolve();
    }

    querySelectorAll() {
        return [];
    }

    removeAttribute(name) {
        delete this.attributes[name];
    }

    replaceChildren(...elements) {
        this.children = [...elements];
    }

    setAttribute(name, value) {
        this.attributes[name] = value;
    }
}

test('offline library searches downloaded titles and paths without diacritics', async () => {
    const sourcePath = path.resolve(__dirname, '..', 'base', 'offline-media', 'offline-library.js');
    const elements = new Map();
    const document = {
        readyState: 'complete',
        visibilityState: 'visible',
        addEventListener() {},
        createElement: () => new FakeElement(),
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, new FakeElement(id));
            return elements.get(id);
        }
    };
    const window = {
        universidadeLivreMobile: {
            getOfflineMediaLibrary: async () => ({
                items: [
                    {
                        filename: 'lesson-one.mp4',
                        title: 'Introdução à Biologia',
                        relativePath: 'Documents/Universidade Livre/Cursos/Biologia/',
                        size: 1024
                    },
                    {
                        filename: 'lesson-two.mp4',
                        title: 'Cálculo I',
                        relativePath: 'Documents/Universidade Livre/Cursos/Matemática/',
                        size: 2048
                    }
                ]
            }),
            resolveOfflineMediaFile: async () => ({ fileUrl: 'file:///video.mp4', cacheKey: null }),
            releaseOfflineMediaFile: async () => {}
        },
        addEventListener() {},
        getCurrentLanguage: () => 'pt-br',
        t: key => key,
        setTimeout
    };

    vm.runInNewContext(fs.readFileSync(sourcePath, 'utf8'), {
        document,
        window,
        console,
        URL
    });
    await new Promise(resolve => setImmediate(resolve));

    const search = elements.get('offlineLibrarySearch');
    const results = elements.get('offlineLibraryItems');
    assert.equal(elements.get('offlineLibraryButton').hidden, false);
    assert.equal(results.children.length, 2);

    search.value = 'biologia';
    search.listeners.get('input')();

    assert.equal(results.children.length, 1);
    assert.equal(results.children[0].children[1].children[0].textContent, 'Introdução à Biologia');
});

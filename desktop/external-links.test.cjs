const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

test('desktop bridge opens external URLs through the main process', async () => {
    const preloadSource = fs.readFileSync(path.join(__dirname, 'preload.cjs'), 'utf8');
    const calls = [];
    let desktopApi;
    const ipcRenderer = {
        invoke: (...args) => {
            calls.push(args);
            return Promise.resolve(true);
        },
        send() {},
        on() {},
        removeListener() {}
    };

    vm.runInNewContext(preloadSource, {
        require: name => {
            assert.equal(name, 'electron');
            return {
                contextBridge: {
                    exposeInMainWorld: (key, api) => {
                        if (key === 'universidadeLivreDesktop') desktopApi = api;
                    }
                },
                ipcRenderer
            };
        },
        window: { addEventListener() {} }
    });

    await desktopApi.openExternalUrl('https://drivefromhome.com');
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'desktop:open-external-url');
    assert.equal(calls[0][1], 'https://drivefromhome.com');
});

test('auditorium external cards use the desktop bridge before opening a popup', () => {
    const auditoriumSource = fs.readFileSync(path.join(root, 'auditorio', 'auditorio.js'), 'utf8');
    const mainSource = fs.readFileSync(path.join(__dirname, 'main.cjs'), 'utf8');

    assert.match(
        auditoriumSource,
        /const desktopApp = window\.universidadeLivreDesktop;[\s\S]*desktopApp\.openExternalUrl\(card\.href\)/
    );
    assert.match(
        mainSource,
        /ipcMain\.handle\('desktop:open-external-url', async \(event, value\) => \{[\s\S]*isApplicationUrl\(event\.senderFrame\?\.url \|\| ''\)[\s\S]*shell\.openExternal\(url\.href\)/
    );
});

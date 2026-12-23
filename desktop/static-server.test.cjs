const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { getPhpTarget } = require('./prepare-php.cjs');
const { startStaticServer } = require('./static-server.cjs');

test('serves organized offline media and existing flat downloads', async t => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-static-offline-'));
    t.after(async () => fs.rm(root, { recursive: true, force: true }));
    const offlineDirectory = path.join(root, 'Documents', 'Universidade Livre');
    const legacyDirectory = path.join(root, 'user-data', 'offline-videos');
    const hash = 'a'.repeat(64);
    const organizedDirectory = path.join(offlineDirectory, 'Português', 'Trilhas', 'Analista de Dados', 'Etapa 1', 'Excel');
    await fs.mkdir(organizedDirectory, { recursive: true });
    await fs.mkdir(legacyDirectory, { recursive: true });
    await fs.writeFile(path.join(organizedDirectory, `${hash}.mp4`), 'organized video');
    await fs.writeFile(path.join(legacyDirectory, `${hash}.webm`), 'legacy video');
    await fs.writeFile(path.join(root, 'LICENSE'), 'GNU GPL 3.0 license');
    await fs.writeFile(path.join(root, 'LICENSE.pt-br.txt'), 'Licenca GPL 3.0');
    await fs.writeFile(path.join(root, 'LICENSE.es.txt'), 'Licencia GPL 3.0');

    const { server, url } = await startStaticServer(
        root,
        offlineDirectory,
        null,
        null,
        null,
        legacyDirectory,
        null,
        0
    );
    t.after(async () => {
        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    });

    const organizedResponse = await fetch(
        `${url}/offline-media/Portugu%C3%AAs/Trilhas/Analista%20de%20Dados/Etapa%201/Excel/${hash}.mp4`
    );
    assert.equal(organizedResponse.status, 200);
    assert.equal(await organizedResponse.text(), 'organized video');

    const legacyResponse = await fetch(`${url}/offline-media/${hash}.webm`);
    assert.equal(legacyResponse.status, 200);
    assert.equal(await legacyResponse.text(), 'legacy video');

    const traversalResponse = await fetch(`${url}/offline-media/..%2F${hash}.mp4`);
    assert.equal(traversalResponse.status, 404);

    const licenseResponse = await fetch(`${url}/LICENSE`);
    assert.equal(licenseResponse.status, 200);
    assert.equal(licenseResponse.headers.get('content-type'), 'text/plain; charset=utf-8');
    assert.equal(await licenseResponse.text(), 'GNU GPL 3.0 license');

    const portugueseLicenseResponse = await fetch(`${url}/LICENSE.pt-br.txt`);
    assert.equal(portugueseLicenseResponse.status, 200);
    assert.equal(await portugueseLicenseResponse.text(), 'Licenca GPL 3.0');

    const spanishLicenseResponse = await fetch(`${url}/LICENSE.es.txt`);
    assert.equal(spanishLicenseResponse.status, 200);
    assert.equal(await spanishLicenseResponse.text(), 'Licencia GPL 3.0');
});

test('executes bundled PHP endpoints and keeps other PHP files private', async t => {
    const target = getPhpTarget();
    const phpExecutable = path.join(__dirname, 'bin', 'php', target.platformDirectory, target.executableName);
    try {
        await fs.access(phpExecutable);
    } catch {
        t.skip('The bundled PHP runtime has not been prepared.');
        return;
    }

    const offlineDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-static-server-'));
    const phpEndpointPath = path.join(offlineDirectory, 'youtube-description.php');
    const typingProgressEndpointPath = path.join(offlineDirectory, 'typing-progress.php');
    await fs.copyFile(path.resolve(__dirname, '..', 'api', 'youtube-description.php'), phpEndpointPath);
    await fs.copyFile(path.resolve(__dirname, '..', 'api', 'typing-progress.php'), typingProgressEndpointPath);
    const { server, url } = await startStaticServer(
        path.resolve(__dirname, '..'),
        offlineDirectory,
        phpExecutable,
        phpEndpointPath,
        typingProgressEndpointPath
    );
    t.after(async () => {
        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
        await fs.rm(offlineDirectory, { recursive: true, force: true });
    });

    const invalidIdResponse = await fetch(`${url}/api/youtube-description.php?id=invalid`);
    assert.equal(invalidIdResponse.status, 400);
    assert.equal(invalidIdResponse.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.match((await invalidIdResponse.json()).error, /video ID is required/);

    const clientId = '0123456789abcdef0123456789abcdef';
    const state = {
        version: 1,
        clientId,
        updatedAt: 123456789,
        currentLesson: 1,
        currentStep: 2,
        completedLessons: [0],
        completedSteps: { '0:0': true },
        stats: { attempts: 10, mistakes: 1, characters: 120, seconds: 60 }
    };
    const postResponse = await fetch(`${url}/api/typing-progress.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: clientId, state })
    });
    assert.equal(postResponse.status, 200);
    assert.equal(postResponse.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await postResponse.json()).state, state);

    const getResponse = await fetch(`${url}/api/typing-progress.php?client_id=${clientId}`);
    assert.equal(getResponse.status, 200);
    assert.deepEqual((await getResponse.json()).state, state);

    const privatePhpResponse = await fetch(`${url}/api/private.php`);
    assert.equal(privatePhpResponse.status, 404);
});

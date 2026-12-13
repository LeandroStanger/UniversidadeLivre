const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { getPhpTarget } = require('./prepare-php.cjs');
const { startStaticServer } = require('./static-server.cjs');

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

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { getPhpTarget } = require('./prepare-php.cjs');
const { startStaticServer } = require('./static-server.cjs');

test('executes the bundled PHP description endpoint and keeps other PHP files private', async t => {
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
    await fs.copyFile(path.resolve(__dirname, '..', 'api', 'youtube-description.php'), phpEndpointPath);
    const { server, url } = await startStaticServer(
        path.resolve(__dirname, '..'),
        offlineDirectory,
        phpExecutable,
        phpEndpointPath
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

    const privatePhpResponse = await fetch(`${url}/api/private.php`);
    assert.equal(privatePhpResponse.status, 404);
});

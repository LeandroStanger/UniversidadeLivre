const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ALLOWED_ROOTS = new Set([
    'auditorio',
    'api',
    'base',
    'biblioteca',
    'comunidade',
    'cursos',
    'notas',
    'index.html',
    'script.js',
    'style.css'
]);

const MIME_TYPES = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.pdf': 'application/pdf',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.wasm': 'application/wasm'
};

const OFFLINE_MEDIA_PATTERN = /^\/offline-media\/([a-f0-9]{64})\.(mp4|webm)$/;
const OFFLINE_SUBTITLE_PATTERN = /^\/offline-subtitles\/([a-f0-9]{64})\.(pt|en|es)\.vtt$/;
const PHP_DESCRIPTION_ENDPOINT = '/api/youtube-description.php';
const PHP_TYPING_PROGRESS_ENDPOINT = '/api/typing-progress.php';
const PHP_RESPONSE_MARKER = '__ULIVRE_HTTP_STATUS__:';
const MAX_REQUEST_BODY_BYTES = 65_536;

function sendError(response, statusCode, message) {
    response.writeHead(statusCode, {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff'
    });
    response.end(message);
}

async function serveOfflineMedia(request, response, pathname, offlineDirectory) {
    const match = OFFLINE_MEDIA_PATTERN.exec(pathname);
    if (!match || !offlineDirectory) {
        sendError(response, 404, 'Not found');
        return;
    }

    const filePath = path.join(offlineDirectory, `${match[1]}.${match[2]}`);
    let fileStats;
    try {
        fileStats = await fs.promises.stat(filePath);
    } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
            sendError(response, 404, 'Not found');
            return;
        }
        console.error(`Unable to read offline video ${filePath}:`, error);
        sendError(response, 500, 'Unable to read offline video');
        return;
    }

    if (!fileStats.isFile()) {
        sendError(response, 404, 'Not found');
        return;
    }
    if (fileStats.size === 0) {
        sendError(response, 404, 'Not found');
        return;
    }

    const headers = {
        'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()],
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store'
    };
    let start = 0;
    let end = fileStats.size - 1;
    const range = request.headers.range;
    if (range) {
        const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!rangeMatch || (!rangeMatch[1] && !rangeMatch[2])) {
            response.writeHead(416, { 'Content-Range': `bytes */${fileStats.size}` });
            response.end();
            return;
        }
        if (!rangeMatch[1]) {
            const suffixLength = Number(rangeMatch[2]);
            if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
                response.writeHead(416, { 'Content-Range': `bytes */${fileStats.size}` });
                response.end();
                return;
            }
            start = Math.max(0, fileStats.size - suffixLength);
        } else {
            start = Number(rangeMatch[1]);
            end = rangeMatch[2] ? Number(rangeMatch[2]) : end;
        }
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= fileStats.size || end < start) {
            response.writeHead(416, { 'Content-Range': `bytes */${fileStats.size}` });
            response.end();
            return;
        }
        end = Math.min(end, fileStats.size - 1);
        headers['Content-Range'] = `bytes ${start}-${end}/${fileStats.size}`;
        headers['Content-Length'] = end - start + 1;
    } else {
        headers['Content-Length'] = fileStats.size;
    }

    response.writeHead(range ? 206 : 200, headers);
    if (request.method === 'HEAD') {
        response.end();
        return;
    }

    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', error => {
        console.error(`Unable to stream offline video ${filePath}:`, error);
        if (!response.headersSent) sendError(response, 500, 'Unable to read offline video');
        else response.destroy();
    });
    stream.pipe(response);
}

async function serveOfflineSubtitle(request, response, pathname, offlineDirectory) {
    const match = OFFLINE_SUBTITLE_PATTERN.exec(pathname);
    if (!match || !offlineDirectory) {
        sendError(response, 404, 'Not found');
        return;
    }

    const filePath = path.join(offlineDirectory, `${match[1]}.${match[2]}.vtt`);
    let fileStats;
    try {
        fileStats = await fs.promises.stat(filePath);
    } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
            sendError(response, 404, 'Not found');
            return;
        }
        console.error(`Unable to read offline subtitle ${filePath}:`, error);
        sendError(response, 500, 'Unable to read offline subtitle');
        return;
    }
    if (!fileStats.isFile() || fileStats.size === 0) {
        sendError(response, 404, 'Not found');
        return;
    }

    response.writeHead(200, {
        'Content-Type': 'text/vtt; charset=utf-8',
        'Content-Length': fileStats.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
    });
    if (request.method === 'HEAD') {
        response.end();
        return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', error => {
        console.error(`Unable to stream offline subtitle ${filePath}:`, error);
        if (!response.headersSent) sendError(response, 500, 'Unable to read offline subtitle');
        else response.destroy();
    });
    stream.pipe(response);
}

function servePhpEndpoint(request, response, root, phpExecutable, phpEndpointPath, options = {}) {
    if (!phpExecutable) {
        sendError(response, 503, 'PHP runtime is unavailable');
        return;
    }

    const phpEndpoint = phpEndpointPath || path.join(root, 'api', 'youtube-description.php');
    const phpCode = [
        'parse_str(getenv("QUERY_STRING") ?: "", $_GET);',
        '$_SERVER["REQUEST_METHOD"] = getenv("REQUEST_METHOD") ?: "";',
        `register_shutdown_function(static function (): void { fwrite(STDERR, "\\n${PHP_RESPONSE_MARKER}" . (http_response_code() ?: 200) . "\\n"); });`,
        'require getenv("ULIVRE_PHP_ENDPOINT");'
    ].join(' ');
    const queryString = new URL(request.url, 'http://localhost').search.slice(1);
    const child = spawn(phpExecutable, ['-r', phpCode], {
        env: {
            ...process.env,
            REQUEST_METHOD: request.method,
            QUERY_STRING: queryString,
            ULIVRE_PHP_ENDPOINT: phpEndpoint,
            ULIVRE_REQUEST_BODY: options.requestBody || '',
            CONTENT_TYPE: request.headers['content-type'] || ''
        },
        stdio: ['ignore', 'pipe', 'pipe']
    });
    const output = [];
    let outputSize = 0;
    let diagnostics = '';
    let timedOut = false;
    let completed = false;

    const timeout = setTimeout(() => {
        timedOut = true;
        child.kill();
    }, 20_000);

    child.stdout.on('data', chunk => {
        outputSize += chunk.length;
        if (outputSize > 1_048_576) {
            child.kill();
            return;
        }
        output.push(chunk);
    });
    child.stderr.on('data', chunk => {
        diagnostics = `${diagnostics}${chunk.toString('utf8')}`.slice(-8192);
    });
    child.once('error', error => {
        completed = true;
        clearTimeout(timeout);
        console.error('Unable to run the bundled PHP endpoint:', error);
        sendError(response, 503, 'PHP runtime is unavailable');
    });
    child.once('close', (exitCode, signal) => {
        if (completed) return;
        completed = true;
        clearTimeout(timeout);
        if (response.destroyed) return;

        const statusMatch = new RegExp(`${PHP_RESPONSE_MARKER}(\\d{3})\\s*$`).exec(diagnostics);
        if (timedOut || outputSize > 1_048_576 || exitCode !== 0 || !statusMatch) {
            console.error('PHP endpoint failed.', {
                exitCode,
                signal,
                timedOut,
                outputSize,
                diagnostics: diagnostics.replace(new RegExp(`${PHP_RESPONSE_MARKER}\\d{3}\\s*$`), '').trim()
            });
            sendError(response, timedOut ? 504 : 502, 'Unable to run PHP endpoint');
            return;
        }

        const statusCode = Number(statusMatch[1]);
        response.writeHead(statusCode, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': options.cacheControl || 'public, max-age=3600',
            'X-Content-Type-Options': 'nosniff'
        });
        response.end(request.method === 'HEAD' ? undefined : Buffer.concat(output));
    });

    response.once('close', () => {
        if (!completed) child.kill();
    });
}

async function readRequestBody(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_REQUEST_BODY_BYTES) {
            const error = new Error('Request body too large');
            error.statusCode = 413;
            throw error;
        }
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

function createStaticServer(rootDirectory, offlineDirectory, phpExecutable, phpEndpointPath, typingProgressEndpointPath) {
    const root = path.resolve(rootDirectory);

    return http.createServer(async (request, response) => {
        response.setHeader('X-Content-Type-Options', 'nosniff');
        response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

        let pathname;
        try {
            pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        } catch {
            sendError(response, 400, 'Invalid URL');
            return;
        }

        const isTypingProgressRequest = pathname === PHP_TYPING_PROGRESS_ENDPOINT;
        if (
            request.method !== 'GET'
            && request.method !== 'HEAD'
            && !(request.method === 'POST' && isTypingProgressRequest)
        ) {
            response.setHeader('Allow', isTypingProgressRequest ? 'GET, HEAD, POST' : 'GET, HEAD');
            sendError(response, 405, 'Method not allowed');
            return;
        }

        if (pathname.startsWith('/offline-media/')) {
            await serveOfflineMedia(request, response, pathname, offlineDirectory);
            return;
        }
        if (pathname.startsWith('/offline-subtitles/')) {
            await serveOfflineSubtitle(request, response, pathname, offlineDirectory);
            return;
        }
        if (pathname === PHP_DESCRIPTION_ENDPOINT) {
            servePhpEndpoint(request, response, root, phpExecutable, phpEndpointPath);
            return;
        }
        if (pathname === PHP_TYPING_PROGRESS_ENDPOINT) {
            let requestBody = '';
            if (request.method === 'POST') {
                try {
                    requestBody = await readRequestBody(request);
                } catch (error) {
                    sendError(response, error.statusCode || 400, error.statusCode === 413 ? 'Request body too large' : 'Invalid request body');
                    return;
                }
            }
            servePhpEndpoint(
                request,
                response,
                root,
                phpExecutable,
                typingProgressEndpointPath || path.join(root, 'api', 'typing-progress.php'),
                { requestBody, cacheControl: 'no-store' }
            );
            return;
        }
        if (path.extname(pathname).toLowerCase() === '.php') {
            sendError(response, 404, 'Not found');
            return;
        }

        if (pathname === '/') pathname = '/index.html';
        const segments = pathname.split('/').filter(Boolean);
        if (
            segments.length === 0
            || segments.some(segment => segment.startsWith('.'))
            || !ALLOWED_ROOTS.has(segments[0])
        ) {
            sendError(response, 404, 'Not found');
            return;
        }

        const filePath = path.resolve(root, ...segments);
        if (!filePath.startsWith(`${root}${path.sep}`)) {
            sendError(response, 404, 'Not found');
            return;
        }

        let fileStats;
        try {
            fileStats = await fs.promises.stat(filePath);
        } catch (error) {
            if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
                sendError(response, 404, 'Not found');
                return;
            }
            console.error(`Unable to read desktop resource ${filePath}:`, error);
            sendError(response, 500, 'Unable to read resource');
            return;
        }

        if (!fileStats.isFile()) {
            sendError(response, 404, 'Not found');
            return;
        }

        response.writeHead(200, {
            'Content-Type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
            'Content-Length': fileStats.size,
            'Cache-Control': 'no-cache'
        });
        if (request.method === 'HEAD') {
            response.end();
            return;
        }

        const stream = fs.createReadStream(filePath);
        stream.on('error', error => {
            console.error(`Unable to stream desktop resource ${filePath}:`, error);
            if (!response.headersSent) sendError(response, 500, 'Unable to read resource');
            else response.destroy();
        });
        stream.pipe(response);
    });
}

function startStaticServer(rootDirectory, offlineDirectory, phpExecutable, phpEndpointPath, typingProgressEndpointPath) {
    const server = createStaticServer(
        rootDirectory,
        offlineDirectory,
        phpExecutable,
        phpEndpointPath,
        typingProgressEndpointPath
    );

    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
            server.removeListener('error', reject);
            const address = server.address();
            if (!address || typeof address === 'string') {
                server.close();
                reject(new Error('The desktop content server did not bind to a TCP port.'));
                return;
            }
            resolve({
                server,
                url: `http://127.0.0.1:${address.port}`
            });
        });
    });
}

module.exports = { startStaticServer };

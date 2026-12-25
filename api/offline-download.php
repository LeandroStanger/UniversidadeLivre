<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function respondPayload(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function emitProgress(array $progress): void
{
    fwrite(STDOUT, 'ULIVRE_PROGRESS:' . json_encode(
        $progress,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    ) . PHP_EOL);
    fflush(STDOUT);
}

function storageDirectory(array $location, string $root): string
{
    $languageDirectories = ['pt' => 'Português', 'en' => 'English', 'es' => 'Español'];
    $categoryDirectories = [
        'graduacao' => 'Graduação',
        'idiomas' => 'Idiomas',
        'pos-graduacao' => 'Pós-graduação',
        'ensino-medio' => 'Ensino Médio',
        'trilha' => 'Trilhas'
    ];

    if (($location['type'] ?? null) === 'auditorio') return $root . DIRECTORY_SEPARATOR . 'Auditório';
    if (($location['type'] ?? null) === 'biblioteca-audio') {
        return $root . DIRECTORY_SEPARATOR . 'Biblioteca' . DIRECTORY_SEPARATOR . 'Áudio';
    }

    $language = $location['language'] ?? 'pt';
    $category = $location['category'] ?? 'outros';
    $course = $location['course'] ?? 'Curso';
    $stage = $location['stage'] ?? 'Etapa';
    $discipline = $location['discipline'] ?? 'Disciplina';
    $base = (($location['type'] ?? null) === 'course')
        ? $root . DIRECTORY_SEPARATOR . 'Cursos'
        : $root;
    return $base
        . DIRECTORY_SEPARATOR . ($languageDirectories[$language] ?? 'Português')
        . DIRECTORY_SEPARATOR . ($categoryDirectories[$category] ?? 'Outros')
        . DIRECTORY_SEPARATOR . $course
        . DIRECTORY_SEPARATOR . $stage
        . DIRECTORY_SEPARATOR . $discipline;
}

function youtubeVideoId(string $value): ?string
{
    $parts = parse_url($value);
    if (!is_array($parts) || (($parts['scheme'] ?? '') !== 'https')) return null;
    $host = strtolower($parts['host'] ?? '');
    $host = str_starts_with($host, 'www.') ? substr($host, 4) : $host;
    $id = null;
    if ($host === 'youtu.be') {
        $id = explode('/', ltrim($parts['path'] ?? '', '/'))[0];
    } elseif (in_array($host, ['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'], true)) {
        $path = trim($parts['path'] ?? '', '/');
        if ($path === 'watch') {
            parse_str($parts['query'] ?? '', $query);
            $id = $query['v'] ?? null;
        } else {
            $segments = explode('/', $path);
            if (count($segments) >= 2 && in_array($segments[0], ['embed', 'shorts', 'live'], true)) {
                $id = $segments[1];
            }
        }
    }
    return is_string($id) && preg_match('/^[A-Za-z0-9_-]{11}$/', $id) === 1 ? $id : null;
}

function mediaDetails(string $value): ?array
{
    $parts = parse_url($value);
    if (!is_array($parts) || (($parts['scheme'] ?? '') !== 'https')) return null;
    $path = $parts['path'] ?? '';
    $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    return in_array('.' . $extension, ['.mp4', '.webm'], true)
        ? ['url' => $value, 'extension' => '.' . $extension]
        : null;
}

function videoKey(string $value): ?string
{
    $youtubeId = youtubeVideoId($value);
    if ($youtubeId !== null) return hash('sha256', 'youtube:' . $youtubeId);
    if (mediaDetails($value) !== null) return hash('sha256', $value);
    return null;
}

function resolveVideoFile(string $value, array $location, string $root, string $legacyRoot): ?string
{
    $hash = videoKey($value);
    if ($hash === null) return null;
    $directory = storageDirectory($location, $root);
    $directories = [$directory];
    if ($legacyRoot !== '' && !in_array(realpath($legacyRoot) ?: $legacyRoot, array_map(static fn ($path) => realpath($path) ?: $path, $directories), true)) {
        $directories[] = $legacyRoot;
    }
    foreach ($directories as $candidateDirectory) {
        foreach (['.mp4', '.webm'] as $extension) {
            $file = rtrim($candidateDirectory, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $hash . $extension;
            if (is_file($file) && filesize($file) > 0) return $file;
        }
    }
    foreach ([$root, $legacyRoot] as $base) {
        if ($base === '') continue;
        if (!is_dir($base)) continue;
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($base, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::SELF_FIRST
        );
        foreach ($iterator as $entry) {
            if (!$entry->isFile()) continue;
            $candidate = $entry->getPathname();
            $extension = strtolower(pathinfo($candidate, PATHINFO_EXTENSION));
            if (in_array($extension, ['mp4', 'webm'], true)
                && basename($candidate) === $hash . '.' . $extension
                && filesize($candidate) > 0) {
                return $candidate;
            }
        }
    }
    return null;
}

function findCaptionFile(string $root, string $hash, string $language, string $legacyRoot): ?string
{
    $directories = [$root];
    if ($legacyRoot !== '' && $legacyRoot !== $root) $directories[] = $legacyRoot;
    foreach ($directories as $base) {
        if (!is_dir($base)) continue;
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($base, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::SELF_FIRST
        );
        foreach ($iterator as $entry) {
            if (!$entry->isFile()) continue;
            $candidate = $entry->getPathname();
            if (basename($candidate) === $hash . '.' . $language . '.vtt'
                && filesize($candidate) > 0) {
                return $candidate;
            }
        }
    }
    return null;
}

function isYoutubeDownloadCompatible(string $value, string $directory): bool
{
    $hash = videoKey($value);
    if ($hash === null) return false;
    $marker = $directory . DIRECTORY_SEPARATOR . $hash . '.playback.json';
    if (!is_file($marker)) return false;
    try {
        $data = json_decode((string) file_get_contents($marker), true, 512, JSON_THROW_ON_ERROR);
        return ($data['formatVersion'] ?? null) === 2;
    } catch (JsonException) {
        return false;
    }
}

function getYoutubeCookieArgs(array $paths): array
{
    $cookieFile = getenv('ULIVRE_YOUTUBE_COOKIES');
    if (is_string($cookieFile) && $cookieFile !== '' && is_file($cookieFile) && filesize($cookieFile) > 0) {
        return ['--cookies', $cookieFile];
    }

    $home = getenv('HOME');
    if (!is_string($home) || $home === '') return [];
    $profiles = [
        ['browser' => 'chromium', 'directory' => $home . DIRECTORY_SEPARATOR . '.config' . DIRECTORY_SEPARATOR . 'chromium'],
        ['browser' => 'chrome', 'directory' => $home . DIRECTORY_SEPARATOR . '.config' . DIRECTORY_SEPARATOR . 'google-chrome'],
        ['browser' => 'edge', 'directory' => $home . DIRECTORY_SEPARATOR . '.config' . DIRECTORY_SEPARATOR . 'microsoft-edge'],
        ['browser' => 'brave', 'directory' => $home . DIRECTORY_SEPARATOR . '.config' . DIRECTORY_SEPARATOR . 'BraveSoftware' . DIRECTORY_SEPARATOR . 'Brave-Browser'],
        ['browser' => 'firefox', 'directory' => $home . DIRECTORY_SEPARATOR . '.mozilla' . DIRECTORY_SEPARATOR . 'firefox']
    ];
    foreach ($profiles as $profile) {
        if (is_dir($profile['directory'])) {
            return ['--cookies-from-browser', $profile['browser']];
        }
    }
    return [];
}

function downloadYoutubeSubtitle(string $value, string $language, string $directory, array $paths): ?string
{
    $youtubeId = youtubeVideoId($value);
    if ($youtubeId === null || !in_array($language, ['pt', 'en', 'es'], true)) return null;
    $hash = videoKey($value);
    $captionPath = $directory . DIRECTORY_SEPARATOR . $hash . '.' . $language . '.vtt';
    if (is_file($captionPath) && filesize($captionPath) > 0) return $captionPath;

    $outputPrefix = $directory . DIRECTORY_SEPARATOR . $hash . '.caption-' . bin2hex(random_bytes(12));
    $args = [
        '--no-warnings',
        '--no-playlist',
        '--skip-download',
        ...getYoutubeCookieArgs($paths),
        '--write-subs',
        '--write-auto-subs',
        '--sub-langs', $language . ',' . $language . '-.*',
        '--sub-format', 'vtt/best',
        '--convert-subs', 'vtt',
        '--output', $outputPrefix . '.%(ext)s',
        '--js-runtimes', 'deno:' . $paths['denoPath'],
        '--',
        'https://www.youtube.com/watch?v=' . $youtubeId
    ];
    $process = proc_open(array_merge([$paths['ytDlpPath']], $args), [
        0 => ['pipe', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w']
    ], $pipes);
    if (!is_resource($process)) return null;
    fclose($pipes[0]);
    stream_get_contents($pipes[1]);
    stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    proc_close($process);

    $matches = array_values(array_filter(
        glob($outputPrefix . '*') ?: [],
        static function (string $file) use ($language): bool {
            return str_starts_with(strtolower(pathinfo($file, PATHINFO_EXTENSION)), 'vtt')
                && str_contains(basename($file), '.' . $language);
        }
    ));
    if (!$matches) {
        foreach (glob($outputPrefix . '*') ?: [] as $temporaryFile) @unlink($temporaryFile);
        return null;
    }
    sort($matches);
    if (rename($matches[0], $captionPath)) return $captionPath;
    return null;
}

function runYoutubeDownload(array $video, array $paths): array
{
    $value = (string) ($video['url'] ?? '');
    $youtubeId = youtubeVideoId($value);
    if ($youtubeId === null) return ['ok' => false, 'error' => 'URL do YouTube inválida.'];

    $root = $paths['offlineRoot'];
    $directory = storageDirectory($video['location'] ?? [], $root);
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
        return ['ok' => false, 'error' => 'Não foi possível criar a pasta do download.'];
    }
    $hash = videoKey($value);
    $marker = $directory . DIRECTORY_SEPARATOR . $hash . '.playback.json';

    foreach (['.mp4', '.webm'] as $extension) {
        $existing = $directory . DIRECTORY_SEPARATOR . $hash . $extension;
        if (is_file($existing) && filesize($existing) > 0 && isYoutubeDownloadCompatible($value, $directory)) {
            downloadYoutubeSubtitle($value, (string) ($video['subtitleLanguage'] ?? 'pt'), $directory, $paths);
            return ['ok' => true, 'file' => $existing];
        }
    }

    $outputPrefix = $directory . DIRECTORY_SEPARATOR . $hash . '.download-' . bin2hex(random_bytes(12));
    $format = 'bestvideo[height<=1080][ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]/'
        . 'best[height<=1080][ext=mp4][vcodec^=avc1]/'
        . 'bestvideo[height<=1080][ext=webm]+bestaudio[ext=webm]/'
        . 'best[height<=1080][ext=webm]';
    $args = [
        '--no-warnings',
        '--no-playlist',
        '--newline',
        ...getYoutubeCookieArgs($paths),
        '--extractor-args', 'youtube:player_client=tv,web_embedded',
        '--max-filesize', '5G',
        '--concurrent-fragments', '16',
        '--buffer-size', '4M',
        '--socket-timeout', '30',
        '--retries', '10',
        '--fragment-retries', '20',
        '--retry-sleep', 'fragment:exp=1:10',
        '--continue',
        '--format', $format,
        '--merge-output-format', 'mp4/webm',
        '--output', $outputPrefix . '.%(ext)s',
        '--no-mtime',
        '--js-runtimes', 'deno:' . $paths['denoPath'],
        '--progress-template',
        'download:UL_PROGRESS:%(progress._percent)s|%(progress._downloaded_bytes)s|%(progress._total_bytes)s|%(progress._speed)s|%(progress._eta)s',
        '--',
        'https://www.youtube.com/watch?v=' . $youtubeId
    ];

    $command = array_merge([$paths['ytDlpPath']], $args);
    $descriptors = [
        0 => ['pipe', 'r'],
        1 => ['pipe', 'w'],
        2 => ['pipe', 'w']
    ];
    $process = proc_open($command, $descriptors, $pipes);
    if (!is_resource($process)) return ['ok' => false, 'error' => 'Não foi possível iniciar o yt-dlp.'];
    fclose($pipes[0]);
    stream_set_blocking($pipes[1], false);
    stream_set_blocking($pipes[2], false);

    $errorOutput = '';
    $combined = '';
    do {
        $stdout = fgets($pipes[1]);
        $stderr = fgets($pipes[2]);
        $combined .= is_string($stdout) ? $stdout : '';
        if (is_string($stderr) && $stderr !== '') {
            $errorOutput .= $stderr;
        }
        $combined .= is_string($stderr) ? $stderr : '';
        $lines = preg_split('/\r?\n/', $combined) ?: [];
        $combined = array_pop($lines) ?: '';
        foreach ($lines as $line) {
            $markerIndex = strpos($line, 'UL_PROGRESS:');
            if ($markerIndex === false) continue;
            $parts = explode('|', substr($line, $markerIndex + 12), 5);
            $number = static function (mixed $value): ?float {
                $number = is_string($value) && trim($value) !== '' ? (float) $value : null;
                return is_finite($number ?? NAN) ? $number : null;
            };
            $percent = isset($parts[0]) ? (float) $parts[0] : null;
            emitProgress([
                'downloadedBytes' => $number($parts[1] ?? null),
                'totalBytes' => $number($parts[2] ?? null),
                'videoPercent' => is_finite($percent ?? NAN) ? max(0, min(100, $percent)) : null,
                'speedBytesPerSecond' => $number($parts[3] ?? null),
                'etaSeconds' => $number($parts[4] ?? null)
            ]);
        }
        usleep(20_000);
        $status = proc_get_status($process);
    } while ($status['running']);

    $remaining = stream_get_contents($pipes[1]);
    $errorOutput .= (string) stream_get_contents($pipes[2]);
    $remaining = is_string($remaining) ? $remaining : '';
    fclose($pipes[1]);
    fclose($pipes[2]);
    $status = proc_get_status($process);
    $statusExitCode = is_int($status['exitcode'] ?? null) ? $status['exitcode'] : -1;
    $closeExitCode = proc_close($process);
    $exitCode = $statusExitCode >= 0 ? $statusExitCode : $closeExitCode;
    if ($exitCode !== 0) {
        foreach (glob($outputPrefix . '*') ?: [] as $file) {
            if (str_ends_with($file, '.part') || str_ends_with($file, '.ytdl')) @unlink($file);
        }
        return ['ok' => false, 'error' => 'yt-dlp terminou com código ' . $exitCode . ': ' . trim($errorOutput)];
    }

    $matches = array_values(array_filter(
        glob($outputPrefix . '.*') ?: [],
        static function (string $file): bool {
            $extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
            return in_array($extension, ['mp4', 'webm'], true) && filesize($file) > 0;
        }
    ));
    if (!$matches) return ['ok' => false, 'error' => 'yt-dlp terminou sem produzir um vídeo.'];
    $temporaryFile = $matches[0];
    $extension = strtolower(pathinfo($temporaryFile, PATHINFO_EXTENSION));
    $destination = $directory . DIRECTORY_SEPARATOR . $hash . '.' . $extension;
    if (!rename($temporaryFile, $destination)) {
        return ['ok' => false, 'error' => 'Não foi possível finalizar o arquivo baixado.'];
    }
    $temporaryMarker = $marker . '.' . bin2hex(random_bytes(6)) . '.tmp';
    if (file_put_contents($temporaryMarker, json_encode(['formatVersion' => 2], JSON_UNESCAPED_SLASHES)) === false
        || !rename($temporaryMarker, $marker)) {
        @unlink($temporaryMarker);
        return ['ok' => false, 'error' => 'Não foi possível salvar o marcador de reprodução.'];
    }
    downloadYoutubeSubtitle($value, (string) ($video['subtitleLanguage'] ?? 'pt'), $directory, $paths);
    return ['ok' => true, 'file' => $destination];
}

$requestJson = getenv('ULIVRE_OFFLINE_REQUEST') ?: '';
try {
    $request = json_decode($requestJson, true, 512, JSON_THROW_ON_ERROR);
} catch (JsonException) {
    respondPayload(['error' => 'Requisição JSON inválida.'], 400);
}
if (!is_array($request)) respondPayload(['error' => 'Requisição inválida.'], 400);

$operation = (string) ($request['operation'] ?? '');
$paths = [
    'offlineRoot' => (string) ($request['offlineRoot'] ?? ''),
    'legacyRoot' => (string) ($request['legacyRoot'] ?? ''),
    'origin' => (string) ($request['origin'] ?? ''),
    'ytDlpPath' => (string) ($request['ytDlpPath'] ?? ''),
    'denoPath' => (string) ($request['denoPath'] ?? '')
];
$root = $paths['offlineRoot'];

if ($operation === 'resolve') {
    $value = (string) ($request['url'] ?? '');
    $file = resolveVideoFile($value, $request['location'] ?? [], $root, $paths['legacyRoot']);
    if ($file === null) respondPayload(['resolved' => null]);
    $relative = str_replace(DIRECTORY_SEPARATOR, '/', substr($file, strlen(rtrim($root, DIRECTORY_SEPARATOR)) + 1));
    if ($paths['legacyRoot'] !== '' && str_starts_with($file, rtrim($paths['legacyRoot'], DIRECTORY_SEPARATOR))) {
        $relative = basename($file);
    }
    respondPayload([
        'resolved' => ($paths['legacyRoot'] !== '' && str_starts_with($file, rtrim($paths['legacyRoot'], DIRECTORY_SEPARATOR)))
            ? $paths['origin'] . '/offline-media/' . rawurlencode(basename($file))
            : $paths['origin'] . '/offline-media/' . implode('/', array_map('rawurlencode', explode('/', $relative)))
    ]);
}

if ($operation === 'status') {
    $downloaded = [];
    foreach (($request['videos'] ?? []) as $index => $video) {
        if (!is_array($video)) continue;
        $file = resolveVideoFile((string) ($video['url'] ?? ''), $video['location'] ?? [], $root, $paths['legacyRoot']);
        if ($file !== null) $downloaded[] = $index;
    }
    respondPayload(['downloadedIndexes' => $downloaded]);
}

if ($operation === 'resolve-subtitle') {
    $value = (string) ($request['url'] ?? '');
    $language = (string) ($request['language'] ?? '');
    $hash = videoKey($value);
    if ($hash === null || !in_array($language, ['pt', 'en', 'es'], true)) {
        respondPayload(['resolved' => null]);
    }
    $caption = findCaptionFile($root, $hash, $language, $paths['legacyRoot']);
    if ($caption !== null) {
        $relative = substr($caption, strlen(rtrim($root, DIRECTORY_SEPARATOR)) + 1);
        $relative = str_replace(DIRECTORY_SEPARATOR, '/', $relative);
        respondPayload([
            'resolved' => $paths['origin'] . '/offline-subtitles/' . implode('/', array_map('rawurlencode', explode('/', $relative)))
        ]);
    }
    respondPayload(['resolved' => null]);
}

if ($operation === 'remove') {
    $removed = 0;
    foreach (($request['videos'] ?? []) as $video) {
        if (!is_array($video)) continue;
        $file = resolveVideoFile((string) ($video['url'] ?? ''), $video['location'] ?? [], $root, $paths['legacyRoot']);
        if ($file === null) continue;
        $directory = dirname($file);
        $hash = videoKey((string) ($video['url'] ?? ''));
        $candidates = [$file, $directory . DIRECTORY_SEPARATOR . $hash . '.playback.json'];
        foreach (['pt', 'en', 'es'] as $language) {
            $candidates[] = $directory . DIRECTORY_SEPARATOR . $hash . '.' . $language . '.vtt';
            $candidates[] = $directory . DIRECTORY_SEPARATOR . $hash . '.' . $language . '.captions.json';
        }
        foreach ($candidates as $candidate) {
            if (is_file($candidate) && @unlink($candidate)) $removed++;
        }
    }
    respondPayload(['removedCount' => $removed]);
}

if ($operation === 'download') {
    $video = $request['video'] ?? null;
    if (!is_array($video)) respondPayload(['ok' => false, 'error' => 'Vídeo inválido.'], 400);
    $value = (string) ($video['url'] ?? '');
    $youtubeId = youtubeVideoId($value);
    if ($youtubeId !== null) {
        $result = runYoutubeDownload($video, $paths);
        if (!($result['ok'] ?? false)) respondPayload($result, 500);
        $directory = storageDirectory($video['location'] ?? [], $root);
        $relative = substr($result['file'], strlen(rtrim($root, DIRECTORY_SEPARATOR)) + 1);
        $relative = str_replace(DIRECTORY_SEPARATOR, '/', $relative);
        respondPayload([
            'ok' => true,
            'resolved' => $paths['origin'] . '/offline-media/' . implode('/', array_map('rawurlencode', explode('/', $relative)))
        ]);
    }

    $details = mediaDetails($value);
    if ($details === null) respondPayload(['ok' => false, 'error' => 'URL de vídeo não suportada.'], 400);
    $hash = videoKey($value);
    $directory = storageDirectory($video['location'] ?? [], $root);
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
        respondPayload(['ok' => false, 'error' => 'Não foi possível criar a pasta do download.'], 500);
    }
    $destination = $directory . DIRECTORY_SEPARATOR . $hash . $details['extension'];
    $temporary = $destination . '.part';
    @unlink($temporary);
    $context = stream_context_create([
        'http' => ['timeout' => 30, 'follow_location' => true, 'header' => "User-Agent: UniversidadeLivreDesktop/1.0\r\n"],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true]
    ]);
    $input = @fopen($value, 'rb', false, $context);
    $output = @fopen($temporary, 'xb');
    if (!is_resource($input) || !is_resource($output)) {
        if (is_resource($input)) fclose($input);
        if (is_resource($output)) fclose($output);
        @unlink($temporary);
        respondPayload(['ok' => false, 'error' => 'Não foi possível baixar o vídeo direto.'], 500);
    }
    $received = 0;
    $lastReport = 0;
    while (!feof($input)) {
        $chunk = fread($input, 1024 * 1024);
        if ($chunk === false) break;
        $received += strlen($chunk);
        if ($received > 5 * 1024 * 1024 * 1024) {
            fclose($input);
            fclose($output);
            @unlink($temporary);
            respondPayload(['ok' => false, 'error' => 'O vídeo excede o limite de tamanho permitido.'], 500);
        }
        if (fwrite($output, $chunk) === false) break;
        if (microtime(true) - $lastReport >= 0.25) {
            emitProgress(['downloadedBytes' => $received, 'totalBytes' => null, 'videoPercent' => null, 'speedBytesPerSecond' => null, 'etaSeconds' => null]);
            $lastReport = microtime(true);
        }
    }
    fclose($input);
    if (!fflush($output) || fclose($output) === false) {
        @unlink($temporary);
        respondPayload(['ok' => false, 'error' => 'Não foi possível salvar o vídeo.'], 500);
    }
    if (!is_file($temporary) || filesize($temporary) === 0) {
        @unlink($temporary);
        respondPayload(['ok' => false, 'error' => 'O servidor forneceu um arquivo vazio.'], 500);
    }
    if (!rename($temporary, $destination)) {
        @unlink($temporary);
        respondPayload(['ok' => false, 'error' => 'Não foi possível finalizar o vídeo.'], 500);
    }
    $relative = substr($destination, strlen(rtrim($root, DIRECTORY_SEPARATOR)) + 1);
    $relative = str_replace(DIRECTORY_SEPARATOR, '/', $relative);
    respondPayload([
        'ok' => true,
        'resolved' => $paths['origin'] . '/offline-media/' . implode('/', array_map('rawurlencode', explode('/', $relative)))
    ]);
}

respondPayload(['error' => 'Operação offline não suportada.'], 400);

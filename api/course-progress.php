<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function validClientId(mixed $clientId): bool
{
    return is_string($clientId) && preg_match('/^[a-f0-9]{32}$/', $clientId) === 1;
}

function validCourseId(mixed $courseId): bool
{
    return is_string($courseId)
        && preg_match('/^[A-Za-z0-9_-]{1,100}$/', $courseId) === 1;
}

function progressDirectory(): string
{
    $root = getenv('ULIVRE_PROGRESS_ROOT');
    $directory = is_string($root) && $root !== ''
        ? rtrim($root, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'course-progress'
        : sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'universidade-livre' . DIRECTORY_SEPARATOR . 'course-progress';
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
        respond(500, ['error' => 'Unable to prepare course progress storage.']);
    }
    return $directory;
}

function progressPath(string $clientId, string $courseId): string
{
    return progressDirectory()
        . DIRECTORY_SEPARATOR
        . hash('sha256', $clientId)
        . '-'
        . hash('sha256', $courseId)
        . '.json';
}

function readProgress(string $path): ?array
{
    if (!is_file($path)) return null;
    $handle = fopen($path, 'rb');
    if ($handle === false) respond(500, ['error' => 'Unable to read course progress.']);
    try {
        if (!flock($handle, LOCK_SH)) respond(500, ['error' => 'Unable to lock course progress.']);
        $contents = stream_get_contents($handle);
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }
    if ($contents === false || $contents === '') return null;
    try {
        $progress = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        error_log('[Course progress] Invalid stored JSON.');
        return null;
    }
    return is_array($progress) ? $progress : null;
}

function writeProgress(string $path, array $progress): array
{
    $lockPath = $path . '.lock';
    $lockHandle = fopen($lockPath, 'cb');
    if ($lockHandle === false) respond(500, ['error' => 'Unable to prepare course progress lock.']);
    try {
        if (!flock($lockHandle, LOCK_EX)) respond(500, ['error' => 'Unable to lock course progress update.']);

        $existing = readProgress($path);
        $existingUpdatedAt = is_array($existing) ? ($existing['time_updated'] ?? '') : '';
        $incomingUpdatedAt = $progress['time_updated'] ?? '';
        if (is_string($existingUpdatedAt)
            && is_string($incomingUpdatedAt)
            && strtotime($existingUpdatedAt) !== false
            && strtotime($incomingUpdatedAt) !== false
            && strtotime($existingUpdatedAt) > strtotime($incomingUpdatedAt)) {
            return ['progress' => $existing, 'superseded' => true];
        }

        $json = json_encode($progress, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        if ($json === false) respond(500, ['error' => 'Unable to encode course progress.']);

        $temporaryPath = $path . '.' . getmypid() . '.' . bin2hex(random_bytes(6)) . '.tmp';
        $handle = fopen($temporaryPath, 'xb');
        if ($handle === false) respond(500, ['error' => 'Unable to prepare course progress update.']);
        try {
            if (fwrite($handle, $json) !== strlen($json) || !fflush($handle)) {
                respond(500, ['error' => 'Unable to save course progress.']);
            }
        } finally {
            fclose($handle);
        }
        if (!rename($temporaryPath, $path)) {
            @unlink($temporaryPath);
            respond(500, ['error' => 'Unable to finalize course progress.']);
        }
        return ['progress' => $progress, 'superseded' => false];
    } finally {
        flock($lockHandle, LOCK_UN);
        fclose($lockHandle);
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    respond(405, ['error' => 'Method not allowed.']);
}

if ($method === 'GET') {
    $clientId = $_GET['client_id'] ?? '';
    $courseId = $_GET['course_id'] ?? '';
    if (!validClientId($clientId)) respond(400, ['error' => 'A valid client_id is required.']);
    if (!validCourseId($courseId)) respond(400, ['error' => 'A valid course_id is required.']);
    respond(200, [
        'client_id' => $clientId,
        'course_id' => $courseId,
        'progress' => readProgress(progressPath($clientId, $courseId))
    ]);
}

$body = getenv('ULIVRE_REQUEST_BODY');
if (!is_string($body) || $body === '') {
    $body = file_get_contents('php://input');
}
if (!is_string($body) || $body === '') {
    respond(400, ['error' => 'A JSON request body is required.']);
}
try {
    $payload = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
} catch (JsonException) {
    respond(400, ['error' => 'The request body is not valid JSON.']);
}

$clientId = $payload['client_id'] ?? '';
$courseId = $payload['course_id'] ?? '';
$progress = $payload['progress'] ?? null;
if (!validClientId($clientId)) respond(400, ['error' => 'A valid client_id is required.']);
if (!validCourseId($courseId)) respond(400, ['error' => 'A valid course_id is required.']);
if (!is_array($progress)) respond(400, ['error' => 'A valid progress object is required.']);

$updatedAt = $progress['time_updated'] ?? null;
if (!is_string($updatedAt) || strtotime($updatedAt) === false) {
    respond(400, ['error' => 'A valid time_updated is required.']);
}

$path = progressPath($clientId, $courseId);
$writeResult = writeProgress($path, $progress);
respond(200, [
    'client_id' => $clientId,
    'course_id' => $courseId,
    'progress' => $writeResult['progress'],
    'superseded' => $writeResult['superseded']
]);

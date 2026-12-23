<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
    );
    exit;
}

function validClientId(mixed $clientId): bool
{
    return is_string($clientId) && preg_match('/^[a-f0-9]{32}$/', $clientId) === 1;
}

function validState(mixed $state): bool
{
    if (!is_array($state) || ($state['version'] ?? null) !== 1) return false;
    if (!is_int($state['updatedAt'] ?? null) || $state['updatedAt'] < 0) return false;
    if (!is_int($state['currentLesson'] ?? null) || $state['currentLesson'] < 0) return false;
    if (!is_int($state['currentStep'] ?? null) || $state['currentStep'] < 0) return false;
    if (!is_array($state['completedLessons'] ?? null)) return false;
    if (!is_array($state['completedSteps'] ?? null)) return false;
    if (!is_array($state['stats'] ?? null)) return false;
    return true;
}

function progressPath(string $clientId): string
{
    $root = getenv('ULIVRE_PROGRESS_ROOT');
    $directory = is_string($root) && $root !== ''
        ? rtrim($root, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'typing-progress'
        : sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'universidade-livre' . DIRECTORY_SEPARATOR . 'typing-progress';
    if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) {
        respond(500, ['error' => 'Unable to prepare progress storage.']);
    }
    return $directory . DIRECTORY_SEPARATOR . hash('sha256', $clientId) . '.json';
}

function readProgress(string $path): ?array
{
    if (!is_file($path)) return null;
    $handle = fopen($path, 'rb');
    if ($handle === false) respond(500, ['error' => 'Unable to read progress.']);
    try {
        if (!flock($handle, LOCK_SH)) respond(500, ['error' => 'Unable to lock progress.']);
        $contents = stream_get_contents($handle);
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }
    if ($contents === false || $contents === '') return null;
    try {
        $state = json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        error_log('[Typing progress] Invalid stored JSON.');
        return null;
    }
    return validState($state) ? $state : null;
}

function writeProgress(string $path, array $state): void
{
    $json = json_encode(
        $state,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
    );
    if ($json === false) respond(500, ['error' => 'Unable to encode progress.']);
    if (file_put_contents($path, $json, LOCK_EX) === false) {
        respond(500, ['error' => 'Unable to save progress.']);
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'GET' && $method !== 'POST') {
    header('Allow: GET, POST');
    respond(405, ['error' => 'Method not allowed.']);
}

if ($method === 'GET') {
    $clientId = $_GET['client_id'] ?? '';
    if (!validClientId($clientId)) respond(400, ['error' => 'A valid client_id is required.']);
    $state = readProgress(progressPath($clientId));
    respond(200, ['client_id' => $clientId, 'state' => $state]);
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
$state = $payload['state'] ?? null;
if (!validClientId($clientId)) respond(400, ['error' => 'A valid client_id is required.']);
if (!validState($state)) respond(400, ['error' => 'The progress state is invalid.']);
if (($state['clientId'] ?? null) !== $clientId) respond(400, ['error' => 'The client_id does not match the state.']);

$path = progressPath($clientId);
$existing = readProgress($path);
if ($existing !== null && ($existing['updatedAt'] ?? 0) > ($state['updatedAt'] ?? 0)) {
    respond(200, ['client_id' => $clientId, 'state' => $existing]);
}

writeProgress($path, $state);
respond(200, ['client_id' => $clientId, 'state' => $state]);

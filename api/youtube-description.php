<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=3600');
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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    respond(405, ['error' => 'Method not allowed.']);
}

$videoId = $_GET['id'] ?? '';
if (!is_string($videoId) || !preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId)) {
    respond(400, ['error' => 'A valid YouTube video ID is required.']);
}

if (!function_exists('curl_init')) {
    error_log('[YouTube description] PHP cURL extension is not available.');
    respond(500, ['error' => 'The description service is not configured.']);
}

$handle = curl_init('https://www.youtube.com/watch?v=' . rawurlencode($videoId));
curl_setopt_array($handle, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 12,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_HTTPHEADER => ['Accept: text/html'],
    CURLOPT_USERAGENT => 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
]);

$html = curl_exec($handle);
$responseStatus = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
$curlError = $html === false ? curl_error($handle) : '';
if (PHP_VERSION_ID < 80500) {
    curl_close($handle);
}

if ($html === false) {
    error_log('[YouTube description] YouTube request failed: ' . $curlError);
    respond(502, ['error' => 'YouTube is unavailable.']);
}

if ($responseStatus < 200 || $responseStatus >= 300) {
    error_log('[YouTube description] YouTube returned HTTP ' . $responseStatus . '.');
    respond($responseStatus === 404 ? 404 : 502, ['error' => 'YouTube could not provide this video.']);
}

$pattern = '/"videoDetails"\s*:\s*\{\s*"videoId"\s*:\s*"' . preg_quote($videoId, '/') . '".*?"shortDescription"\s*:\s*("(?:\\\\.|[^"\\\\])*")/s';
if (!preg_match($pattern, $html, $matches)) {
    error_log('[YouTube description] The page did not contain videoDetails.shortDescription.');
    respond(502, ['error' => 'YouTube did not provide a description for this video.']);
}

try {
    $description = json_decode($matches[1], true, 512, JSON_THROW_ON_ERROR);
} catch (JsonException $error) {
    error_log('[YouTube description] YouTube returned an invalid description string.');
    respond(502, ['error' => 'YouTube returned an invalid description.']);
}

if (!is_string($description)) {
    error_log('[YouTube description] The description value was not text.');
    respond(502, ['error' => 'YouTube returned an invalid description.']);
}

respond(200, [
    'videoId' => $videoId,
    'description' => $description,
]);

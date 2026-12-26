<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$owner = 'LeandroStanger';
$repository = 'UniversidadeLivre';
$currentVersion = isset($_GET['current']) ? trim((string) $_GET['current']) : '';
$currentReleaseDate = isset($_GET['date']) ? trim((string) $_GET['date']) : '';

if ($currentVersion === '') {
    $projectInfoPath = __DIR__ . '/../base/project-info.json';
    if (is_readable($projectInfoPath)) {
        $projectInfo = json_decode(file_get_contents($projectInfoPath), true);
        $currentVersion = is_array($projectInfo)
            ? (string) ($projectInfo['launcherVersion'] ?? $projectInfo['desktopVersion'] ?? $projectInfo['version'] ?? '')
            : '';
        $currentReleaseDate = is_array($projectInfo)
            ? (string) ($projectInfo['launcherReleaseDate'] ?? $projectInfo['desktopReleaseDate'] ?? '')
            : '';
    }
}

if ($currentVersion === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Versão atual não informada'], JSON_UNESCAPED_UNICODE);
    exit;
}

$ch = curl_init("https://api.github.com/repos/{$owner}/{$repository}/releases/latest");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_TIMEOUT => 15,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_USERAGENT => 'Universidade-Livre-Launcher',
    CURLOPT_HTTPHEADER => ['Accept: application/vnd.github+json']
]);
$response = curl_exec($ch);
$status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);

if ($response === false || $status < 200 || $status >= 300) {
    http_response_code($status >= 400 ? 502 : 500);
    echo json_encode([
        'error' => 'Não foi possível consultar as versões no GitHub.',
        'detail' => $curlError ?: "GitHub respondeu com status {$status}"
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$release = json_decode($response, true);
if (!is_array($release)) {
    http_response_code(502);
    echo json_encode(['error' => 'Resposta inválida do GitHub.'], JSON_UNESCAPED_UNICODE);
    exit;
}

function ulivre_normalize_semver(string $version): ?string
{
    if (preg_match('/(?:^|[-_])launcher[-_]v?(\d+(?:\.\d+){1,2})(?:-[a-z][a-z0-9.-]*)?$/i', $version, $launcherRelease)) {
        $version = $launcherRelease[1];
    }

    if (!preg_match('/(?:^|[vV_-])(\d+(?:\.\d+){0,2})(?:[-+.]([0-9A-Za-z.-]+))?/', $version, $matches)) {
        return null;
    }

    $parts = array_map('intval', explode('.', $matches[1]));
    while (count($parts) < 3) {
        $parts[] = 0;
    }

    $suffix = isset($matches[2]) ? '-' . $matches[2] : '';
    return implode('.', array_slice($parts, 0, 3)) . $suffix;
}

function ulivre_valid_release_date(string $value): ?DateTimeImmutable
{
    if ($value === '') {
        return null;
    }

    try {
        return new DateTimeImmutable($value);
    } catch (Exception) {
        return null;
    }
}

$latestVersion = (string) ($release['tag_name'] ?? $release['name'] ?? '');
$releaseName = (string) ($release['name'] ?? $latestVersion);
$releaseNotes = (string) ($release['body'] ?? '');
$latestPublishedAt = (string) ($release['published_at'] ?? $release['created_at'] ?? '');
$currentSemver = ulivre_normalize_semver($currentVersion);
$latestSemver = ulivre_normalize_semver($latestVersion);
$compareMethod = 'version';
$hasUpdate = false;

if ($currentSemver !== null && $latestSemver !== null) {
    $hasUpdate = version_compare($latestSemver, $currentSemver, '>');
}

if (!$hasUpdate && $currentSemver !== null && $latestSemver !== null && version_compare($latestSemver, $currentSemver, '==')) {
    $currentDate = ulivre_valid_release_date($currentReleaseDate);
    $latestDate = ulivre_valid_release_date($latestPublishedAt);
    if ($currentDate !== null && $latestDate !== null) {
        $compareMethod = 'release-date';
        $hasUpdate = $latestDate->format('Y-m-d') > $currentDate->format('Y-m-d');
    }
}

if ($currentSemver === null || $latestSemver === null) {
    $currentDate = ulivre_valid_release_date($currentReleaseDate);
    $latestDate = ulivre_valid_release_date($latestPublishedAt);
    $compareMethod = 'release-date';
    $hasUpdate = $latestDate !== null
        && $currentDate !== null
        && $latestDate->format('Y-m-d') > $currentDate->format('Y-m-d');
}
$assets = [];
foreach (($release['assets'] ?? []) as $asset) {
    $assets[] = [
        'name' => (string) ($asset['name'] ?? ''),
        'downloadUrl' => (string) ($asset['browser_download_url'] ?? '')
    ];
}

echo json_encode([
    'currentVersion' => $currentVersion,
    'latestVersion' => $latestVersion,
    'releaseName' => $releaseName,
    'releaseNotes' => $releaseNotes,
    'hasUpdate' => $hasUpdate,
    'compareMethod' => $compareMethod,
    'currentReleaseDate' => $currentReleaseDate,
    'latestPublishedAt' => $latestPublishedAt,
    'releaseUrl' => (string) ($release['html_url'] ?? "https://github.com/{$owner}/{$repository}/releases"),
    'assets' => $assets
], JSON_UNESCAPED_UNICODE);

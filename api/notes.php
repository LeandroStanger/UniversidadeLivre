<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$rawBody = getenv('ULIVRE_REQUEST_BODY');
if ($rawBody === false || $rawBody === '') {
    $rawBody = file_get_contents('php://input');
}
$request = json_decode((string) $rawBody, true);
if (!is_array($request)) {
    $request = [];
}

$notesRoot = getenv('ULIVRE_NOTES_ROOT');
if ($notesRoot === false || trim($notesRoot) === '') {
    $notesRoot = __DIR__ . '/../notes-data';
}
$notesRoot = rtrim($notesRoot, DIRECTORY_SEPARATOR);

function notes_json_response(int $status, array $payload): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function notes_safe_name(string $value, string $fallback = 'item'): string
{
    $value = trim($value);
    $value = preg_replace('/[^\pL\pN._-]+/u', '-', $value) ?: '';
    $value = trim($value, '-.');
    if ($value === '' || $value === '.' || $value === '..') {
        $value = $fallback;
    }
    return substr($value, 0, 120);
}

function notes_real_directory(string $path): ?string
{
    $path = realpath($path);
    return $path !== false ? $path : null;
}

function notes_validate_path(string $notesRoot, string $relativePath): ?string
{
    $relativePath = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, trim($relativePath, "/\\"));
    if ($relativePath === '') {
        return rtrim($notesRoot, DIRECTORY_SEPARATOR);
    }
    $base = rtrim($notesRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    $target = $base . $relativePath;
    $resolvedBase = notes_real_directory($notesRoot);
    $resolvedParent = notes_real_directory(dirname($target));
    if ($resolvedBase === null || ($resolvedParent !== null && !str_starts_with($resolvedParent, $resolvedBase))) {
        return null;
    }
    return $target;
}

if (!is_dir($notesRoot) && !mkdir($notesRoot, 0755, true) && !is_dir($notesRoot)) {
    notes_json_response(500, ['error' => 'Não foi possível criar a pasta de notas.']);
    exit;
}

$operation = (string) ($request['operation'] ?? 'get');

if ($method === 'GET') {
    $operation = (string) ($_GET['operation'] ?? $operation);
}

try {
    if ($operation === 'status') {
        $diskFree = disk_free_space($notesRoot);
        notes_json_response(200, [
            'ok' => true,
            'root' => $notesRoot,
            'diskFreeBytes' => $diskFree === false ? null : $diskFree
        ]);
        exit;
    }

    if ($operation === 'save') {
        $relativePath = notes_safe_name((string) ($request['path'] ?? ''), 'page');
        if ($relativePath === 'page') {
            $notebook = notes_safe_name((string) ($request['notebook'] ?? 'Universidade Livre'), 'Universidade-Livre');
            $section = notes_safe_name((string) ($request['section'] ?? 'Geral'), 'Geral');
            $page = notes_safe_name((string) ($request['title'] ?? 'Nova página'), 'Nova-pagina');
            $relativePath = implode(DIRECTORY_SEPARATOR, [$notebook, $section, $page]);
        }
        $targetDirectory = notes_validate_path($notesRoot, $relativePath);
        if ($targetDirectory === null) {
            notes_json_response(400, ['error' => 'Caminho de nota inválido.']);
            exit;
        }
        if (!is_dir($targetDirectory) && !mkdir($targetDirectory, 0755, true) && !is_dir($targetDirectory)) {
            throw new RuntimeException('Não foi possível criar a página.');
        }

        $format = ($request['format'] ?? 'html') === 'markdown' ? 'markdown' : 'html';
        $content = (string) ($request['content'] ?? '');
        $title = (string) ($request['title'] ?? 'Nova página');
        $createdAt = (string) ($request['createdAt'] ?? gmdate('c'));
        $updatedAt = gmdate('c');
        $pageId = (string) ($request['id'] ?? bin2hex(random_bytes(8)));

        if ($format === 'markdown') {
            $body = "---\n";
            $body .= "id: {$pageId}\n";
            $body .= 'title: "' . str_replace(['"', "\\"], ['\"', '\\\\'], $title) . "\"\n";
            $body .= "created: {$createdAt}\n";
            $body .= "updated: {$updatedAt}\n";
            $body .= "tags: " . json_encode(array_values((array) ($request['tags'] ?? [])), JSON_UNESCAPED_UNICODE) . "\n";
            $body .= "---\n\n" . $content;
            $fileName = 'index.md';
        } else {
            $body = "<!doctype html>\n<html>\n<head>\n";
            $body .= '<meta charset="utf-8">' . "\n";
            $body .= '<title>' . htmlspecialchars($title, ENT_QUOTES | ENT_XML1, 'UTF-8') . "</title>\n";
            $body .= '<meta name="notecraft:id" content="' . htmlspecialchars($pageId, ENT_QUOTES, 'UTF-8') . "\">\n";
            $body .= '<meta name="notecraft:created" content="' . htmlspecialchars($createdAt, ENT_QUOTES, 'UTF-8') . "\">\n";
            $body .= '<meta name="notecraft:updated" content="' . htmlspecialchars($updatedAt, ENT_QUOTES, 'UTF-8') . "\">\n";
            $body .= "</head>\n<body>\n{$content}\n</body>\n</html>\n";
            $fileName = 'index.html';
        }

        $targetFile = $targetDirectory . DIRECTORY_SEPARATOR . $fileName;
        $temporaryFile = $targetDirectory . DIRECTORY_SEPARATOR . '.' . $fileName . '.tmp-' . bin2hex(random_bytes(4));
        if (file_put_contents($temporaryFile, $body, LOCK_EX) === false) {
            throw new RuntimeException('Não foi possível escrever o arquivo temporário.');
        }
        if (!rename($temporaryFile, $targetFile)) {
            @unlink($temporaryFile);
            throw new RuntimeException('Não foi possível salvar a página.');
        }

        $assetsDirectory = $targetDirectory . DIRECTORY_SEPARATOR . 'assets';
        if (!is_dir($assetsDirectory)) {
            mkdir($assetsDirectory, 0755, true);
        }
        foreach ((array) ($request['attachments'] ?? []) as $attachment) {
            if (!is_array($attachment) || empty($attachment['name']) || empty($attachment['dataUrl'])) {
                continue;
            }
            if (!preg_match('/^data:[^;]+;base64,(.*)$/s', (string) $attachment['dataUrl'], $matches)) {
                continue;
            }
            $assetName = notes_safe_name((string) $attachment['name'], 'arquivo');
            $decoded = base64_decode($matches[1], true);
            if ($decoded !== false) {
                file_put_contents($assetsDirectory . DIRECTORY_SEPARATOR . $assetName, $decoded, LOCK_EX);
            }
        }

        $nodeFile = $targetDirectory . DIRECTORY_SEPARATOR . '_node.toml';
        file_put_contents($nodeFile, "kind = \"page\"\nformat = \"{$format}\"\n");

        notes_json_response(200, [
            'ok' => true,
            'path' => str_replace(DIRECTORY_SEPARATOR, '/', $relativePath),
            'file' => $fileName,
            'createdAt' => $createdAt,
            'updatedAt' => $updatedAt,
            'id' => $pageId
        ]);
        exit;
    }

    if ($operation === 'list') {
        $pages = [];
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($notesRoot, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::SELF_FIRST
        );
        foreach ($iterator as $item) {
            if (!$item->isFile()) {
                continue;
            }
            $name = $item->getFilename();
            if (!in_array($name, ['index.html', 'index.md'], true)) {
                continue;
            }
            $relative = str_replace('\\', '/', substr($item->getPathname(), strlen($notesRoot) + 1));
            $relative = substr($relative, 0, strrpos($relative, '/') !== false ? strrpos($relative, '/') : strlen($relative));
            $content = file_get_contents($item->getPathname());
            $title = basename(str_replace('/', DIRECTORY_SEPARATOR, $relative));
            if ($name === 'index.html' && preg_match('/<title[^>]*>(.*?)<\\/title>/si', (string) $content, $match)) {
                $title = html_entity_decode(trim(strip_tags($match[1])), ENT_QUOTES | ENT_HTML5, 'UTF-8');
            } elseif ($name === 'index.md' && preg_match('/^---\s*\R(.*?)\R---/s', (string) $content, $frontMatter)) {
                if (preg_match('/^title:\s*"?(.*?)"?$/m', $frontMatter[1], $match)) {
                    $title = trim($match[1], "\"'");
                }
            }
            $pages[] = [
                'path' => $relative,
                'title' => $title,
                'format' => $name === 'index.md' ? 'markdown' : 'html',
                'updatedAt' => gmdate('c', $item->getMTime())
            ];
        }
        usort($pages, static fn(array $a, array $b): int => strcmp($b['updatedAt'], $a['updatedAt']));
        notes_json_response(200, ['ok' => true, 'pages' => $pages]);
        exit;
    }

    if ($operation === 'read') {
        $relativePath = (string) ($request['path'] ?? '');
        $targetDirectory = notes_validate_path($notesRoot, $relativePath);
        if ($targetDirectory === null) {
            notes_json_response(400, ['error' => 'Caminho de página inválido.']);
            exit;
        }
        foreach (['index.html', 'index.md'] as $fileName) {
            $file = rtrim($targetDirectory, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $fileName;
            if (is_file($file)) {
                notes_json_response(200, [
                    'ok' => true,
                    'format' => $fileName === 'index.md' ? 'markdown' : 'html',
                    'content' => file_get_contents($file),
                    'updatedAt' => gmdate('c', filemtime($file))
                ]);
                exit;
            }
        }
        notes_json_response(404, ['error' => 'Página não encontrada.']);
        exit;
    }

    if ($operation === 'delete') {
        $relativePath = (string) ($request['path'] ?? '');
        $targetDirectory = notes_validate_path($notesRoot, $relativePath);
        if ($targetDirectory === null) {
            notes_json_response(400, ['error' => 'Caminho de página inválido.']);
            exit;
        }
        $recycleRoot = $notesRoot . DIRECTORY_SEPARATOR . '_Recycle Bin';
        if (!is_dir($recycleRoot)) {
            mkdir($recycleRoot, 0755, true);
        }
        $destination = $recycleRoot . DIRECTORY_SEPARATOR . notes_safe_name(basename($targetDirectory), 'page') . '-' . time();
        if (is_dir($targetDirectory) && rename($targetDirectory, $destination)) {
            notes_json_response(200, ['ok' => true, 'recyclePath' => basename($destination)]);
            exit;
        }
        notes_json_response(404, ['error' => 'Página não encontrada.']);
        exit;
    }

    notes_json_response(400, ['error' => 'Operação desconhecida.']);
} catch (Throwable $error) {
    notes_json_response(500, ['error' => $error->getMessage()]);
}

const path = require('node:path');

const AUDIO_EXTENSIONS = new Set(['.aac', '.flac', '.m4a', '.m4b', '.mp3', '.ogg', '.wav']);

function getDownloadDestination(rootDirectory, pathname, mimeType, fileName) {
    let directories;
    if (pathname.startsWith('/auditorio/')) {
        directories = ['Auditório'];
    } else if (pathname.startsWith('/biblioteca/')) {
        const extension = path.extname(String(fileName || '').replace(/\\/g, '/')).toLowerCase();
        const isAudio = String(mimeType || '').toLowerCase().startsWith('audio/')
            || AUDIO_EXTENSIONS.has(extension);
        directories = ['Biblioteca', isAudio ? 'Áudio' : 'Livros'];
    } else {
        return null;
    }

    const baseName = String(fileName || 'download')
        .normalize('NFC')
        .replace(/\\/g, '/')
        .split('/')
        .pop()
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
        .replace(/[. ]+$/g, '')
        .slice(0, 180);
    const safeName = !baseName || baseName === '.' || baseName === '..'
        ? 'download'
        : /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(baseName)
            ? `_${baseName}`
            : baseName;

    return path.join(path.resolve(rootDirectory), ...directories, safeName);
}

module.exports = { getDownloadDestination };

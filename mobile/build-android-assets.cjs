const fs = require('node:fs/promises');
const path = require('node:path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const webDirectory = path.join(root, 'mobile-web');
const entries = [
    'index.html',
    'style.css',
    'script.js',
    'LICENSE',
    'LICENSE.pt-br.txt',
    'LICENSE.es.txt',
    'auditorio',
    'base',
    'biblioteca',
    'comunidade',
    'cursos',
    'notas'
];

async function buildAndroidAssets() {
    await fs.rm(webDirectory, { recursive: true, force: true });
    await fs.mkdir(webDirectory, { recursive: true });

    for (const entry of entries) {
        await fs.cp(path.join(root, entry), path.join(webDirectory, entry), {
            recursive: true,
            force: true
        });
    }

    const bridgePath = path.join(webDirectory, 'base/mobile-capacitor-bridge.js');
    await esbuild.build({
        entryPoints: [path.join(__dirname, 'android-capacitor-bridge.js')],
        outfile: bridgePath,
        bundle: true,
        platform: 'browser',
        format: 'iife',
        target: 'es2020'
    });

    await injectAndroidScripts(webDirectory, webDirectory, bridgePath);
    console.log(`Android web assets copied to ${webDirectory}.`);
}

async function injectAndroidScripts(directory, rootDirectory, bridgePath) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
        const entryPath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            await injectAndroidScripts(entryPath, rootDirectory, bridgePath);
            continue;
        }
        if (!entry.isFile() || !entry.name.endsWith('.html')) continue;

        const relativeBridgePath = path.relative(path.dirname(entryPath), bridgePath).split(path.sep).join('/');
        const relativeShortcutsPath = path.relative(path.dirname(entryPath), path.join(rootDirectory, 'base/android-shortcuts.js')).split(path.sep).join('/');
        const scripts = `    <script src="${relativeBridgePath}"></script>\n    <script src="${relativeShortcutsPath}"></script>\n`;
        const html = await fs.readFile(entryPath, 'utf8');
        const headIndex = html.search(/<\/head>/i);
        if (headIndex < 0) throw new Error(`Could not inject Android bridge into ${entryPath}: missing </head>.`);
        await fs.writeFile(entryPath, `${html.slice(0, headIndex)}${scripts}${html.slice(headIndex)}`);
    }
}

buildAndroidAssets().catch(error => {
    console.error('Could not prepare Android web assets:', error);
    process.exitCode = 1;
});

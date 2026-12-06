const path = require('node:path');
const fs = require('node:fs/promises');
const esbuild = require('esbuild');

async function build() {
    const outputPath = path.join(__dirname, '..', 'base', 'video', 'videojs-v10.bundle.js');
    const { outputFiles } = await esbuild.build({
        entryPoints: [path.join(__dirname, 'videojs-v10.js')],
        bundle: true,
        minify: true,
        format: 'iife',
        globalName: 'UniversidadeLivreVideoJs10',
        legalComments: 'none',
        outfile: outputPath,
        write: false
    });
    const javascript = outputFiles.find(file => file.path === outputPath);
    if (!javascript) throw new Error('The Video.js bundle output was not generated.');

    // The allow policy already enables fullscreen, so omit the redundant legacy attribute.
    const patchedJavaScript = javascript.text.replaceAll('picture-in-picture" allowfullscreen', 'picture-in-picture"');
    await Promise.all(outputFiles.map(file => fs.writeFile(
        file.path,
        file === javascript ? patchedJavaScript : file.contents
    )));
}

build().catch(error => {
    console.error('Unable to build the local Video.js 10 player:', error);
    process.exitCode = 1;
});

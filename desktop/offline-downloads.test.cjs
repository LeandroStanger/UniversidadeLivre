const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');
const {
    createOfflineDownloads,
    getDownloadableStageVideos,
    getYoutubeDownloadArgs
} = require('./offline-downloads.cjs');
const { createPhpOfflineDownloads } = require('./php-offline-downloads.cjs');

test('configures YouTube downloads for parallel fragments and resumable retries', () => {
    const args = getYoutubeDownloadArgs('/tmp/video', '/tmp/deno', 'rwbho0CgEAE');

    assert.ok(args.includes('youtube:player_client=tv,web_embedded'));
    assert.equal(args[args.indexOf('--concurrent-fragments') + 1], '16');
    assert.equal(args[args.indexOf('--buffer-size') + 1], '4M');
    assert.equal(args[args.indexOf('--retries') + 1], '10');
    assert.equal(args[args.indexOf('--fragment-retries') + 1], '20');
    assert.ok(args.includes('--continue'));
    assert.ok(args.includes('deno:/tmp/deno'));
    assert.ok(args.includes('https://www.youtube.com/watch?v=rwbho0CgEAE'));
});

test('PHP YouTube downloads use the TV and embedded clients', async () => {
    const phpSource = await fs.readFile(
        path.resolve(__dirname, '..', 'api', 'offline-download.php'),
        'utf8'
    );
    assert.match(phpSource, /youtube:player_client=tv,web_embedded/);
    assert.doesNotMatch(phpSource, /player_client=android,web/);
});

test('uses the PHP backend for offline status and removal', async t => {
    const php = spawnSync('php', ['-v'], { encoding: 'utf8' });
    if (php.status !== 0) {
        t.skip('The PHP runtime is not available in this environment.');
        return;
    }

    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-php-offline-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    const location = {
        type: 'course',
        language: 'pt',
        category: 'trilha',
        course: 'Curso',
        stage: 'Etapa',
        discipline: 'Disciplina'
    };
    const videoUrl = 'https://www.youtube.com/embed/rwbho0CgEAE';
    const hash = crypto.createHash('sha256').update('youtube:rwbho0CgEAE').digest('hex');
    const directory = path.join(root, 'Cursos', 'Português', 'Trilhas', 'Curso', 'Etapa', 'Disciplina');
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, `${hash}.mp4`), 'video');

    const downloads = createPhpOfflineDownloads(
        root,
        'http://localhost',
        { ytDlpPath: '/tmp/yt-dlp', denoPath: '/tmp/deno' },
        null,
        'php',
        path.resolve(__dirname, '..', 'api', 'offline-download.php')
    );
    const videos = [{ title: 'Aula', url: videoUrl, subtitleLanguage: 'pt', location }];

    assert.match(
        await downloads.resolveVideo(videoUrl),
        /\/offline-media\/Cursos\/Portugu%C3%AAs\/Trilhas\/Curso\/Etapa\/Disciplina\/[a-f0-9]{64}\.mp4/
    );
    assert.deepEqual(await downloads.getStageDownloadStatus(videos), { downloadedIndexes: [0] });
    assert.deepEqual(await downloads.removeStageDownloads(videos), { removedCount: 1 });
    assert.deepEqual(await downloads.getStageDownloadStatus(videos), { downloadedIndexes: [] });
});

test('returns no offline subtitle when the download directory does not exist', async t => {
    const php = spawnSync('php', ['-v'], { encoding: 'utf8' });
    if (php.status !== 0) {
        t.skip('The PHP runtime is not available in this environment.');
        return;
    }

    const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-missing-subtitles-'));
    t.after(() => fs.rm(temporaryRoot, { recursive: true, force: true }));
    const downloads = createPhpOfflineDownloads(
        path.join(temporaryRoot, 'Documents', 'Universidade Livre'),
        'http://localhost',
        {},
        null,
        'php',
        path.resolve(__dirname, '..', 'api', 'offline-download.php')
    );

    assert.equal(
        await downloads.resolveOfflineSubtitle('https://www.youtube.com/embed/rwbho0CgEAE', 'pt'),
        null
    );
});

const courseStages = [
    {
        language: 'pt',
        file: '../cursos/portugues/trilha/analista-dados/analista-dados-data.json',
        stageNames: ['5ª Etapa · Power BI']
    },
    {
        language: 'en',
        file: '../cursos/ingles/trilha/data-analyst/data-analyst-data.json',
        stageNames: [
            'Stage 1 · Excel',
            'Stage 2 · SQL Server',
            'Stage 3 · Power BI'
        ]
    }
];

for (const { language, file, stageNames } of courseStages) {
    test(`checks downloads for the ${language} data-analysis material with over 500 lessons`, async t => {
        const course = JSON.parse(await fs.readFile(path.join(__dirname, file), 'utf8'));
        const stages = stageNames.map(stageName => {
            const stage = course.stages.find(item => item.name === stageName);
            assert.ok(stage, `Missing course stage: ${stageName}`);
            return stage;
        });

        const videos = getDownloadableStageVideos({
            language,
            videos: stages.flatMap(stage =>
                stage.disciplines.flatMap(discipline =>
                    (discipline.videoIds || []).map((id, index) => ({
                        title: `${discipline.name} - Lesson ${index + 1}`,
                        url: `https://www.youtube.com/embed/${id}`,
                        location: {
                            language,
                            category: 'trilha',
                            course: course.name,
                            stage: stage.name,
                            discipline: discipline.name
                        }
                    }))
                )
            )
        });
        assert.ok(videos.length > 500);

        const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-download-status-'));
        t.after(() => fs.rm(directory, { recursive: true, force: true }));
        const downloads = createOfflineDownloads(directory, 'http://localhost');

        assert.deepEqual(await downloads.getStageDownloadStatus(videos), { downloadedIndexes: [] });
    });
}

test('moves legacy downloads into the course, stage, and discipline folders', async t => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-download-migration-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    const libraryDirectory = path.join(root, 'Documents', 'Universidade Livre');
    const legacyDirectory = path.join(root, 'user-data', 'offline-videos');
    await fs.mkdir(legacyDirectory, { recursive: true });

    const videoId = 'rwbho0CgEAE';
    const videoUrl = `https://www.youtube.com/embed/${videoId}`;
    const hash = crypto.createHash('sha256').update(`youtube:${videoId}`).digest('hex');
    await fs.writeFile(path.join(legacyDirectory, `${hash}.mp4`), 'video data');
    await fs.writeFile(path.join(legacyDirectory, `${hash}.playback.json`), JSON.stringify({ formatVersion: 2 }));
    await fs.writeFile(path.join(legacyDirectory, `${hash}.pt.vtt`), 'WEBVTT\n');

    const videos = getDownloadableStageVideos({
        language: 'pt',
        videos: [{
            title: 'Excel - Aula 1',
            url: videoUrl,
            location: {
                language: 'pt',
                category: 'trilha',
                course: 'Análise de Dados',
                stage: '1ª Etapa',
                discipline: 'Excel'
            }
        }]
    });
    const downloads = createOfflineDownloads(libraryDirectory, 'http://localhost', {}, legacyDirectory);

    assert.deepEqual(await downloads.getStageDownloadStatus(videos), { downloadedIndexes: [0] });
    const destinationDirectory = path.join(
        libraryDirectory,
        'Cursos',
        'Português',
        'Trilhas',
        'Análise de Dados',
        '1ª Etapa',
        'Excel'
    );
    assert.equal(await fs.readFile(path.join(destinationDirectory, `${hash}.mp4`), 'utf8'), 'video data');
    await assert.rejects(fs.access(path.join(legacyDirectory, `${hash}.mp4`)), { code: 'ENOENT' });
    assert.match(
        await downloads.resolveVideo(videoUrl),
        /\/offline-media\/Cursos\/Portugu%C3%AAs\/Trilhas\/An%C3%A1lise%20de%20Dados\/1%C2%AA%20Etapa\/Excel\//
    );
    assert.match(
        await downloads.resolveOfflineSubtitle(videoUrl, 'pt'),
        /\/offline-subtitles\/Cursos\/Portugu%C3%AAs\/Trilhas\/An%C3%A1lise%20de%20Dados\/1%C2%AA%20Etapa\/Excel\//
    );
    const restartedDownloads = createOfflineDownloads(libraryDirectory, 'http://localhost');
    assert.match(
        await restartedDownloads.resolveVideo(videoUrl),
        /\/offline-media\/Cursos\/Portugu%C3%AAs\/Trilhas\/An%C3%A1lise%20de%20Dados\/1%C2%AA%20Etapa\/Excel\//
    );
    assert.equal((await downloads.removeStageDownloads(videos)).removedCount, 3);
    assert.deepEqual(await downloads.getStageDownloadStatus(videos), { downloadedIndexes: [] });
});

test('moves existing course folders under Cursos on startup', async t => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-course-folder-migration-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    const videoUrl = 'https://www.youtube.com/embed/rwbho0CgEAE';
    const hash = crypto.createHash('sha256').update('youtube:rwbho0CgEAE').digest('hex');
    const oldDirectory = path.join(root, 'Português', 'Trilhas', 'Análise de Dados', '1ª Etapa', 'Excel');
    await fs.mkdir(oldDirectory, { recursive: true });
    await fs.writeFile(path.join(oldDirectory, `${hash}.mp4`), 'video data');
    await fs.writeFile(path.join(oldDirectory, `${hash}.playback.json`), JSON.stringify({ formatVersion: 2 }));

    const videos = getDownloadableStageVideos({
        language: 'pt',
        videos: [{
            title: 'Excel - Aula 1',
            url: videoUrl,
            location: {
                language: 'pt',
                category: 'trilha',
                course: 'Análise de Dados',
                stage: '1ª Etapa',
                discipline: 'Excel'
            }
        }]
    });
    const downloads = createOfflineDownloads(root, 'http://localhost');
    assert.deepEqual(await downloads.getStageDownloadStatus(videos), { downloadedIndexes: [0] });

    const destinationDirectory = path.join(root, 'Cursos', 'Português', 'Trilhas', 'Análise de Dados', '1ª Etapa', 'Excel');
    assert.equal(await fs.readFile(path.join(destinationDirectory, `${hash}.mp4`), 'utf8'), 'video data');
    await assert.rejects(fs.access(oldDirectory), { code: 'ENOENT' });
});

for (const { type, directory } of [
    { type: 'auditorio', directory: ['Auditório'] },
    { type: 'biblioteca-audio', directory: ['Biblioteca', 'Áudio'] }
]) {
    test(`stores ${type} offline videos in their own folder`, async t => {
        const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ulivre-special-media-'));
        t.after(() => fs.rm(root, { recursive: true, force: true }));
        const videoId = 'rwbho0CgEAE';
        const videoUrl = `https://www.youtube.com/embed/${videoId}`;
        const hash = crypto.createHash('sha256').update(`youtube:${videoId}`).digest('hex');
        const mediaDirectory = path.join(root, ...directory);
        await fs.mkdir(mediaDirectory, { recursive: true });
        await fs.writeFile(path.join(mediaDirectory, `${hash}.mp4`), 'video data');
        await fs.writeFile(path.join(mediaDirectory, `${hash}.playback.json`), JSON.stringify({ formatVersion: 2 }));

        const videos = getDownloadableStageVideos({
            language: 'pt',
            videos: [{ title: 'Mídia', url: videoUrl, location: { type } }]
        });
        const downloads = createOfflineDownloads(root, 'http://localhost');

        assert.deepEqual(await downloads.getStageDownloadStatus(videos), { downloadedIndexes: [0] });
        assert.match(await downloads.resolveVideo(videoUrl), new RegExp(
            `/offline-media/${directory.map(segment => encodeURIComponent(segment)).join('/')}/`
        ));
    });
}

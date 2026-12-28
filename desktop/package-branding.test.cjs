const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const packageLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
const workflow = fs.readFileSync(path.join(root, '.github', 'workflows', 'desktop.yml'), 'utf8');

test('desktop, Android, and Flatpak metadata use the same launcher version', () => {
    const projectInfo = JSON.parse(fs.readFileSync(path.join(root, 'base', 'project-info.json'), 'utf8'));
    const androidGradle = fs.readFileSync(path.join(root, 'android', 'app', 'build.gradle'), 'utf8');
    const flatpakMetadata = fs.readFileSync(
        path.join(root, 'packaging', 'flatpak', 'io.github.leandrostanger.universidadelivre.metainfo.xml'),
        'utf8'
    );

    assert.equal(packageLock.version, packageJson.version);
    assert.equal(packageLock.packages[''].version, packageJson.version);
    assert.equal(projectInfo.launcherVersion, packageJson.version);
    assert.match(androidGradle, new RegExp(`versionName "${packageJson.version}"`));
    assert.match(flatpakMetadata, new RegExp(`<release version="${packageJson.version}"`));
    assert.match(androidGradle, /versionCode 40102/);
});

test('desktop packages use the Universidade Livre Launcher brand', () => {
    assert.equal(packageJson.name, 'universidade-livre-launcher');
    assert.equal(packageJson.build.productName, 'Universidade Livre Launcher');
    assert.equal(packageJson.build.win.icon, 'packaging/icons/universidade-livre.ico');
    assert.equal(packageJson.build.win.verifyUpdateCodeSignature, false);
    assert.equal(packageJson.build.mac.icon, 'packaging/icons/universidade-livre.icns');
    assert.equal(packageJson.build.linux.icon, 'packaging/flatpak/io.github.leandrostanger.universidadelivre.png');
    assert.equal(packageJson.build.linux.desktop.entry.Icon, packageJson.build.linux.executableName);
    assert.ok(packageJson.build.fileOptions.extraResources.some(resource =>
        resource.from === packageJson.build.linux.icon
        && resource.to === 'icons/universidade-livre.png'
    ));
    assert.equal(packageJson.build.appImage.artifactName, 'Universidade_Livre_Launcher-${version}-${arch}.${ext}');
    assert.equal(packageJson.build.nsis.artifactName, 'Universidade_Livre_Launcher-Setup-${version}-${arch}.${ext}');
    assert.equal(packageJson.build.mac.artifactName, 'Universidade_Livre_Launcher-${version}-macOS-${arch}.${ext}');
    assert.equal(packageJson.build.linux.artifactName, 'Universidade_Livre_Launcher-${version}-${arch}.${ext}');
    assert.equal(packageJson.build.linux.executableName, 'universidade-livre-launcher');

    for (const icon of [packageJson.build.win.icon, packageJson.build.mac.icon, packageJson.build.linux.icon]) {
        assert.ok(fs.existsSync(path.join(root, icon)), `Missing desktop icon: ${icon}`);
    }
});

test('Flatpak exports its icon for software centers and the app window', () => {
    const flatpakDesktop = fs.readFileSync(
        path.join(root, 'packaging', 'flatpak', 'io.github.leandrostanger.universidadelivre.desktop'),
        'utf8'
    );
    const flatpakMetadata = fs.readFileSync(
        path.join(root, 'packaging', 'flatpak', 'io.github.leandrostanger.universidadelivre.metainfo.xml'),
        'utf8'
    );
    const flatpakManifest = fs.readFileSync(
        path.join(root, 'packaging', 'flatpak', 'io.github.leandrostanger.universidadelivre.yml'),
        'utf8'
    );
    const main = fs.readFileSync(path.join(root, 'desktop', 'main.cjs'), 'utf8');

    assert.match(flatpakDesktop, /^Icon=io\.github\.leandrostanger\.universidadelivre$/m);
    assert.match(flatpakManifest, /install -Dm644 source\/packaging\/flatpak\/io\.github\.leandrostanger\.universidadelivre\.png \/app\/main\/resources\/icons\/universidade-livre\.png/);
    assert.match(flatpakManifest, /install -Dm644 source\/packaging\/flatpak\/io\.github\.leandrostanger\.universidadelivre\.png \/app\/share\/icons\/hicolor\/128x128\/apps\/io\.github\.leandrostanger\.universidadelivre\.png/);
    assert.match(flatpakManifest, /--filesystem=xdg-download/);
    assert.match(flatpakMetadata, /<icon type="stock">io\.github\.leandrostanger\.universidadelivre<\/icon>/);
    assert.match(main, /const linuxAppIconPath = process\.platform === 'linux'[\s\S]*path\.join\(process\.resourcesPath, 'icons', 'universidade-livre\.png'\)/);
    assert.match(main, /icon: linuxAppIconPath/);
});

test('desktop workflows do not generate old Universidade Livre Desktop names', () => {
    assert.doesNotMatch(workflow, /Universidade Livre Desktop|Universidade_Livre-|universidade-livre-desktop/i);
    assert.match(workflow, /Universidade_Livre_Launcher-/);
    assert.match(workflow, /dmg_file="release\/Universidade_Livre_Launcher-.*-macOS-\$\{\{ matrix\.architecture \}\}\.dmg"/);
});

test('Windows code signing remains optional', () => {
    assert.doesNotMatch(workflow, /name: Validate Windows code-signing certificate/);
    assert.match(workflow, /WIN_CSC_LINK: \$\{\{ secrets\.WIN_CSC_LINK \}\}/);
    assert.match(workflow, /WIN_CSC_KEY_PASSWORD: \$\{\{ secrets\.WIN_CSC_KEY_PASSWORD \}\}/);
    assert.equal(packageJson.build.nsis.runAfterFinish, true);
});

test('launcher identity and release-asset updates are configured', () => {
    const main = fs.readFileSync(path.join(root, 'desktop', 'main.cjs'), 'utf8');
    const updateApi = fs.readFileSync(path.join(root, 'api', 'check-update.php'), 'utf8');

    assert.match(main, /app\.setName\('Universidade Livre Launcher'\)/);
    assert.match(main, /title: 'Universidade Livre Launcher'/);
    assert.match(main, /supportsAutomaticUpdates:\s*false/);
    assert.doesNotMatch(main, /autoUpdater/);
    assert.equal(packageJson.dependencies['electron-updater'], undefined);
    assert.equal(packageLock.packages['node_modules/electron-updater'], undefined);
    assert.match(updateApi, /launcherVersion/);
    assert.match(updateApi, /Universidade-Livre-Launcher/);
});

test('Flatpak uses the Freedesktop 26.08 runtime and Electron base', () => {
    const manifest = fs.readFileSync(
        path.join(root, 'packaging', 'flatpak', 'io.github.leandrostanger.universidadelivre.yml'),
        'utf8'
    );

    assert.match(manifest, /runtime-version: '26\.08'/);
    assert.match(manifest, /base-version: '26\.08'/);
    assert.doesNotMatch(manifest, /25\.08/);
});

test('menu account actions stay in the bottom-left footer', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
    const downloadIndex = html.indexOf('id="downloadLauncherBtn"');
    const profileIndex = html.indexOf('id="profileBtn"');
    const aboutIndex = html.indexOf('id="aboutBtn"');

    assert.ok(downloadIndex >= 0);
    assert.ok(profileIndex > downloadIndex);
    assert.ok(aboutIndex > profileIndex);
    assert.match(html, /style\.css\?v=mobile-footer-audio-clearance/);
    assert.match(html, /href="https:\/\/github\.com\/LeandroStanger\/UniversidadeLivre\/releases"[^>]*target="_blank"/);
    assert.match(css, /\.mobile-menu-panel > \.download-launcher-button[\s\S]*order: 997;/);
    assert.match(css, /\.mobile-menu-panel > \.profile-header-dropdown,\s*\.mobile-menu-panel > #profileBtn[\s\S]*order: 998;/);
    assert.match(css, /\.mobile-menu-panel > \.about-button,\s*\.mobile-menu-panel > #aboutBtn[\s\S]*order: 999;/);
    assert.match(css, /\.mobile-menu-panel\.mobile-menu-collapsed > \.about-button,[\s\S]*position: fixed !important;/);
    assert.match(css, /\.mobile-menu-panel\.mobile-menu-expanded > #aboutBtn \{\s*bottom: calc\(0\.75rem \+ env\(safe-area-inset-bottom, 0px\)\);/);
    assert.match(
        css,
        /\.mobile-menu-panel\.mobile-menu-expanded > \.download-launcher-button,[\s\S]*?width: min\(16\.1rem, max\(0px, calc\(100vw - 4\.65rem\)\)\) !important;/
    );
    assert.match(
        css,
        /@media \(max-width: 600px\) \{\s*body\.mobile-menu-expanded \.floating-audio-player \{\s*right: 0\.25rem;\s*\}\s*body\.mobile-menu-expanded \.audio-player-toggle \{\s*width: 2\.75rem;\s*height: 2\.75rem;/
    );
    assert.match(css, /@media \(max-width: 768px\)[\s\S]*?\.mobile-menu-panel > \.download-launcher-button\s*\{[^}]*order: 997 !important;[\s\S]*?\.mobile-menu-panel > \.profile-header-dropdown,[\s\S]*?order: 998 !important;[\s\S]*?\.mobile-menu-panel > \.about-button,[\s\S]*?order: 999 !important;/);
    assert.match(css, /\.mobile-menu-panel\.mobile-menu-open > \.profile-header-dropdown,[\s\S]*?grid-column: 1 \/ -1;/);
});

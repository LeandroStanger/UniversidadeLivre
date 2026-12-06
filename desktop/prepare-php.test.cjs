const assert = require('node:assert/strict');
const test = require('node:test');
const { getPhpTarget } = require('./prepare-php.cjs');

test('resolves bundled PHP targets for the supported desktop builds', () => {
    assert.equal(getPhpTarget('linux', 'x64').archive, 'php-8.5.13-cli-linux-x86_64.tar.gz');
    assert.equal(getPhpTarget('linux', 'arm64').archive, 'php-8.5.13-cli-linux-aarch64.tar.gz');
    assert.equal(getPhpTarget('darwin', 'arm64').archive, 'php-8.5.13-cli-macos-aarch64.tar.gz');
    assert.equal(getPhpTarget('win32', 'x64').executableName, 'php.exe');
});

test('builds the portable PHP runtime from source on Intel macOS', () => {
    assert.equal(getPhpTarget('darwin', 'x64').compileFromSource, true);
});

test('reports desktop targets without a PHP runtime', () => {
    assert.throws(() => getPhpTarget('win32', 'arm64'), /Não há um pacote PHP portátil/);
});

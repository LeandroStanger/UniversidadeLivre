const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { getDownloadDestination } = require('./download-destinations.cjs');

const root = path.resolve(path.sep, 'Documents', 'Universidade Livre');

test('stores auditorium downloads directly under Auditório', () => {
    assert.equal(
        getDownloadDestination(root, '/auditorio/auditorio.html', 'video/mp4', 'Palestra.mp4'),
        path.join(root, 'Auditório', 'Palestra.mp4')
    );
});

test('stores library audio and books in separate folders', () => {
    assert.equal(
        getDownloadDestination(root, '/biblioteca/biblioteca.html', 'audio/mpeg', 'livro.mp3'),
        path.join(root, 'Biblioteca', 'Áudio', 'livro.mp3')
    );
    assert.equal(
        getDownloadDestination(root, '/biblioteca/biblioteca.html', 'application/pdf', 'livro.pdf'),
        path.join(root, 'Biblioteca', 'Livros', 'livro.pdf')
    );
});

test('sanitizes downloaded file names and ignores unrelated pages', () => {
    assert.equal(
        getDownloadDestination(root, '/biblioteca/biblioteca.html', 'application/pdf', '../livro.pdf'),
        path.join(root, 'Biblioteca', 'Livros', 'livro.pdf')
    );
    assert.equal(getDownloadDestination(root, '/cursos/curso.html', 'video/mp4', 'aula.mp4'), null);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const AdmZip = require('adm-zip');

const serverModule = require('../server/server');
const db = require('../server/db');
const scanner = require('../server/scanner');

function httpGetJson(port, reqPath) {
    return new Promise((resolve, reject) => {
        http.get({ hostname: '127.0.0.1', port, path: reqPath }, (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
                resolve({
                    statusCode: res.statusCode,
                    body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
                    rawLength: Buffer.concat(chunks).length
                });
            });
        }).on('error', reject);
    });
}

function expandCompact(data) {
    const prefixes = data.folders.map(f => '/image?path=' + encodeURIComponent(f));
    return data.items.map(([idx, name]) => prefixes[idx] + encodeURIComponent(name));
}

test('GET /api/images?compact=1 deduplicates folders and round-trips identically', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imageflow-compact-test-'));
    const mediaDir = path.join(tmpDir, '旅行2025');
    fs.mkdirSync(mediaDir, { recursive: true });
    for (let i = 1; i <= 5; i++) {
        fs.writeFileSync(path.join(mediaDir, `画像_${i} & test.jpg`), 'img');
    }

    const zipPath = path.join(mediaDir, 'archive.zip');
    const zip = new AdmZip();
    zip.addFile('root_in_zip.png', Buffer.from('z0'));
    zip.addFile('sub/chapter 01/page_01.webp', Buffer.from('z1'));
    zip.addFile('sub/chapter 01/page_02.webp', Buffer.from('z2'));
    zip.writeZip(zipPath);

    const prevFolders = [...serverModule.cachedConfig.folders];
    serverModule.cachedConfig.folders = [mediaDir];
    serverModule.cachedConfig.includes = [];
    serverModule.cachedConfig.includesLower = [];
    serverModule.cachedConfig.excludes = [];
    serverModule.cachedConfig.excludesLower = [];

    const dbPath = path.join(tmpDir, 'imageflow_index.sqlite3');
    serverModule.ensureDbInitialized(dbPath);
    await scanner.scanRoots([mediaDir]);

    await new Promise((resolve) => serverModule.server.listen(0, '127.0.0.1', resolve));
    const { port } = serverModule.server.address();

    try {
        const legacy = await httpGetJson(port, '/api/images?sort=asc&enableInclude=false');
        const compact = await httpGetJson(port, '/api/images?sort=asc&enableInclude=false&compact=1');

        assert.equal(legacy.statusCode, 200);
        assert.equal(compact.statusCode, 200);
        assert.equal(compact.body.compact, true);
        assert.equal(compact.body.totalFound, legacy.body.totalFound);
        assert.equal(compact.body.folders.length, 3); // mediaDir, archive.zip, archive.zip|sub/chapter 01
        assert.deepEqual(expandCompact(compact.body), legacy.body.images);
        assert.ok(compact.rawLength < legacy.rawLength);
    } finally {
        await new Promise((resolve) => serverModule.server.close(resolve));
        serverModule.cachedConfig.folders = prevFolders;
        db.closeDb();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

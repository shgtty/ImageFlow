const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const AdmZip = require('adm-zip');

const db = require('../server/db');
const scanner = require('../server/scanner');

test('SQLite DB & async diff scanner: index, skip unchanged, cleanup deleted, zip entries', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imageflow-db-test-'));
    const mediaDir = path.join(tmpDir, 'media');
    const subDir = path.join(mediaDir, 'sub');
    const dbPath = path.join(tmpDir, 'imageflow_index.sqlite3');

    fs.mkdirSync(subDir, { recursive: true });
    fs.writeFileSync(path.join(mediaDir, 'a.jpg'), 'fake-jpg');
    fs.writeFileSync(path.join(mediaDir, 'b.png'), 'fake-png');
    fs.writeFileSync(path.join(mediaDir, 'ignore.txt'), 'text');
    fs.writeFileSync(path.join(subDir, 'c.mp4'), 'fake-mp4');

    const zipPath = path.join(mediaDir, 'archive.zip');
    const zip = new AdmZip();
    zip.addFile('inner/z1.jpg', Buffer.from('zip-img-1'));
    zip.addFile('inner/z2.webp', Buffer.from('zip-img-2'));
    zip.addFile('inner/readme.txt', Buffer.from('not-media'));
    zip.writeZip(zipPath);

    try {
        db.initDb(dbPath);
        await scanner.scanRoots([mediaDir]);

        const stats1 = db.getStats([mediaDir]);
        assert.equal(stats1.mediaCount, 5);
        assert.equal(stats1.folderCount, 3); // mediaDir, subDir, archive.zip|inner

        const foldersRes = db.queryFolders({ rootPaths: [mediaDir], offset: 0, limit: 10 });
        assert.equal(foldersRes.total, 3);
        const zipFolder = foldersRes.folders.find(f => f.is_zip === 1);
        assert.ok(zipFolder);
        assert.equal(zipFolder.item_count, 2);
        assert.ok(zipFolder.first_media_id > 0);

        // Second scan should preserve count (diff skip)
        await scanner.scanRoots([mediaDir]);
        const stats2 = db.getStats([mediaDir]);
        assert.equal(stats2.mediaCount, 5);

        // Delete one file and rescan -> cleanupStale should remove it
        fs.unlinkSync(path.join(mediaDir, 'b.png'));
        await scanner.scanRoots([mediaDir]);
        const stats3 = db.getStats([mediaDir]);
        assert.equal(stats3.mediaCount, 4);

        // Include/exclude filter check
        const filtered = db.queryMediaRows({
            rootPaths: [mediaDir],
            includesLower: ['inner'],
            includeMode: 'AND',
            excludesLower: ['z2']
        });
        assert.equal(filtered.length, 1);
        assert.equal(filtered[0].filename, 'z1.jpg');
    } finally {
        db.closeDb();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

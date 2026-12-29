const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const db = require('./db');

const VALID_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.mp4']);
const BATCH_SIZE = 500;

let scanState = {
    scanning: false,
    processedContainers: 0,
    foundFiles: 0,
    lastCompletedAt: 0,
    lastError: null,
    generation: 0
};

let pendingRescanPaths = null;
let activeScanPromise = null;
const onChangeListeners = new Set();

function onScanUpdate(listener) {
    onChangeListeners.add(listener);
    return () => onChangeListeners.delete(listener);
}

function notifyListeners(event) {
    for (const listener of onChangeListeners) {
        try {
            listener(event);
        } catch (e) {
            // ignore listener error
        }
    }
}

function getScanStatus() {
    return {
        scanning: scanState.scanning,
        processedContainers: scanState.processedContainers,
        foundFiles: scanState.foundFiles,
        lastCompletedAt: scanState.lastCompletedAt,
        lastError: scanState.lastError,
        generation: scanState.generation
    };
}

function getZipFolderKey(zipPath, entryName) {
    const lastSlash = Math.max(entryName.lastIndexOf('/'), entryName.lastIndexOf('\\'));
    if (lastSlash >= 0) {
        return `${zipPath}|${entryName.substring(0, lastSlash)}`;
    }
    return zipPath;
}

async function scanZipFile(rootId, zipPath, stat, gen) {
    const existing = db.getContainer(zipPath);
    if (existing && existing.kind === 'zip' && existing.mtime_ms === stat.mtimeMs && existing.size === stat.size) {
        db.touchContainerAndMedia(existing.id, gen);
        scanState.processedContainers++;
        return 0;
    }

    const containerId = db.upsertContainer(rootId, zipPath, 'zip', stat.mtimeMs, stat.size, gen);
    let added = 0;

    try {
        const zip = new AdmZip(zipPath);
        const entries = zip.getEntries();
        const folderIdCache = new Map();
        const batch = [];

        for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            if (entry.isDirectory) continue;

            const ext = path.extname(entry.entryName).toLowerCase();
            if (!VALID_EXTS.has(ext)) continue;

            const folderKey = getZipFolderKey(zipPath, entry.entryName);
            let folderId = folderIdCache.get(folderKey);
            if (!folderId) {
                folderId = db.upsertFolder(containerId, rootId, folderKey);
                folderIdCache.set(folderKey, folderId);
            }

            const filename = path.basename(entry.entryName);
            batch.push({
                containerId,
                folderId,
                rootId,
                fullPath: `${zipPath}|${entry.entryName}`,
                filename,
                ext,
                isVideo: ext === '.mp4',
                size: entry.header ? entry.header.size : 0,
                mtimeMs: stat.mtimeMs,
                gen
            });

            if (batch.length >= BATCH_SIZE) {
                db.upsertMediaBatch(batch);
                added += batch.length;
                scanState.foundFiles += batch.length;
                batch.length = 0;
            }
        }

        if (batch.length > 0) {
            db.upsertMediaBatch(batch);
            added += batch.length;
            scanState.foundFiles += batch.length;
        }
    } catch (err) {
        console.error(`[Scanner] Error reading ZIP ${zipPath}:`, err.message);
    }

    scanState.processedContainers++;
    return added;
}

async function scanDirectory(rootId, dirPath, gen) {
    let dirStat;
    try {
        dirStat = await fs.promises.stat(dirPath);
    } catch (err) {
        return;
    }

    let dirents;
    try {
        dirents = await fs.promises.readdir(dirPath, { withFileTypes: true });
    } catch (err) {
        return;
    }

    const existing = db.getContainer(dirPath);
    const dirUnchanged = existing && existing.kind === 'dir' && existing.mtime_ms === dirStat.mtimeMs;
    const containerId = dirUnchanged
        ? existing.id
        : db.upsertContainer(rootId, dirPath, 'dir', dirStat.mtimeMs, 0, gen);

    if (dirUnchanged) {
        db.touchContainerAndMedia(containerId, gen);
    }

    const subDirs = [];
    const zipFiles = [];
    const batch = [];
    let folderId = null;

    for (let i = 0; i < dirents.length; i++) {
        const dirent = dirents[i];
        const fullPath = path.join(dirPath, dirent.name);

        let isDir = dirent.isDirectory();
        let isFile = dirent.isFile();

        if (dirent.isSymbolicLink()) {
            try {
                const stat = await fs.promises.stat(fullPath);
                isDir = stat.isDirectory();
                isFile = stat.isFile();
            } catch (err) {
                continue;
            }
        }

        if (isDir) {
            subDirs.push(fullPath);
        } else if (isFile) {
            const ext = path.extname(dirent.name).toLowerCase();
            if (ext === '.zip') {
                zipFiles.push(fullPath);
            } else if (!dirUnchanged && VALID_EXTS.has(ext)) {
                if (!folderId) {
                    folderId = db.upsertFolder(containerId, rootId, dirPath);
                }
                let size = 0;
                let mtimeMs = 0;
                try {
                    const st = await fs.promises.stat(fullPath);
                    size = st.size;
                    mtimeMs = st.mtimeMs;
                } catch (e) {
                    continue;
                }
                batch.push({
                    containerId,
                    folderId,
                    rootId,
                    fullPath,
                    filename: dirent.name,
                    ext,
                    isVideo: ext === '.mp4',
                    size,
                    mtimeMs,
                    gen
                });

                if (batch.length >= BATCH_SIZE) {
                    db.upsertMediaBatch(batch);
                    scanState.foundFiles += batch.length;
                    batch.length = 0;
                }
            }
        }
    }

    if (batch.length > 0) {
        db.upsertMediaBatch(batch);
        scanState.foundFiles += batch.length;
    }

    scanState.processedContainers++;

    // Yield periodically to keep HTTP responses responsive
    if (scanState.processedContainers % 20 === 0) {
        await new Promise(resolve => setImmediate(resolve));
    }

    for (let i = 0; i < zipFiles.length; i++) {
        try {
            const st = await fs.promises.stat(zipFiles[i]);
            await scanZipFile(rootId, zipFiles[i], st, gen);
        } catch (err) {
            // ignore inaccessible zip
        }
    }

    for (let i = 0; i < subDirs.length; i++) {
        await scanDirectory(rootId, subDirs[i], gen);
    }
}

async function scanSingleTarget(targetPath, gen) {
    let stat;
    try {
        stat = await fs.promises.stat(targetPath);
    } catch (err) {
        return;
    }

    const root = db.ensureRoot(targetPath);

    if (stat.isFile()) {
        const ext = path.extname(targetPath).toLowerCase();
        if (ext === '.zip') {
            await scanZipFile(root.id, targetPath, stat, gen);
        } else if (VALID_EXTS.has(ext)) {
            const folderKey = path.dirname(targetPath);
            const containerId = db.upsertContainer(root.id, targetPath, 'file', stat.mtimeMs, stat.size, gen);
            const folderId = db.upsertFolder(containerId, root.id, folderKey);
            db.upsertMediaBatch([{
                containerId,
                folderId,
                rootId: root.id,
                fullPath: targetPath,
                filename: path.basename(targetPath),
                ext,
                isVideo: ext === '.mp4',
                size: stat.size,
                mtimeMs: stat.mtimeMs,
                gen
            }]);
            scanState.foundFiles++;
            scanState.processedContainers++;
        }
    } else if (stat.isDirectory()) {
        await scanDirectory(root.id, targetPath, gen);
    }

    db.cleanupStale(root.id, gen);
    db.refreshFolderStats(root.id);
    db.markRootScanned(root.id, Date.now());
    notifyListeners({ type: 'root-done', targetPath, generation: gen });
}

async function scanRoots(targetPaths) {
    const paths = Array.isArray(targetPaths) ? targetPaths.filter(Boolean) : [];
    if (scanState.scanning) {
        pendingRescanPaths = paths;
        return activeScanPromise;
    }

    scanState.scanning = true;
    scanState.processedContainers = 0;
    scanState.foundFiles = 0;
    scanState.lastError = null;
    scanState.generation = Date.now();
    const gen = scanState.generation;

    activeScanPromise = (async () => {
        try {
            notifyListeners({ type: 'start', generation: gen });
            for (let i = 0; i < paths.length; i++) {
                await scanSingleTarget(paths[i], gen);
            }
            scanState.lastCompletedAt = Date.now();
            notifyListeners({ type: 'done', generation: gen });
        } catch (err) {
            scanState.lastError = err.message;
            console.error('[Scanner] Scan failed:', err);
            notifyListeners({ type: 'error', error: err.message, generation: gen });
        } finally {
            scanState.scanning = false;
            const next = pendingRescanPaths;
            pendingRescanPaths = null;
            if (next) {
                scanRoots(next);
            }
        }
    })();

    return activeScanPromise;
}

module.exports = {
    scanRoots,
    getScanStatus,
    onScanUpdate,
    VALID_EXTS
};

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

let db = null;
let currentDbPath = null;

function ensureDir(filePath) {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

function createSchema(database) {
    database.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS roots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT NOT NULL UNIQUE,
            last_scanned_at INTEGER DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS containers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            root_id INTEGER NOT NULL,
            path TEXT NOT NULL UNIQUE,
            kind TEXT NOT NULL,
            mtime_ms REAL NOT NULL DEFAULT 0,
            size INTEGER NOT NULL DEFAULT 0,
            last_seen_gen INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (root_id) REFERENCES roots(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS folders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            container_id INTEGER NOT NULL,
            root_id INTEGER NOT NULL,
            folder_key TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL,
            sub_title TEXT NOT NULL DEFAULT '',
            is_zip INTEGER NOT NULL DEFAULT 0,
            item_count INTEGER NOT NULL DEFAULT 0,
            first_media_id INTEGER,
            FOREIGN KEY (container_id) REFERENCES containers(id) ON DELETE CASCADE,
            FOREIGN KEY (root_id) REFERENCES roots(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS media (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            container_id INTEGER NOT NULL,
            folder_id INTEGER NOT NULL,
            root_id INTEGER NOT NULL,
            full_path TEXT NOT NULL UNIQUE,
            filename TEXT NOT NULL,
            ext TEXT NOT NULL,
            is_video INTEGER NOT NULL DEFAULT 0,
            size INTEGER NOT NULL DEFAULT 0,
            mtime_ms REAL NOT NULL DEFAULT 0,
            last_seen_gen INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (container_id) REFERENCES containers(id) ON DELETE CASCADE,
            FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE CASCADE,
            FOREIGN KEY (root_id) REFERENCES roots(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_containers_root ON containers(root_id);
        CREATE INDEX IF NOT EXISTS idx_folders_container ON folders(container_id);
        CREATE INDEX IF NOT EXISTS idx_folders_root ON folders(root_id);
        CREATE INDEX IF NOT EXISTS idx_folders_display ON folders(display_name);
        CREATE INDEX IF NOT EXISTS idx_media_container ON media(container_id);
        CREATE INDEX IF NOT EXISTS idx_media_folder ON media(folder_id);
        CREATE INDEX IF NOT EXISTS idx_media_root ON media(root_id);
        CREATE INDEX IF NOT EXISTS idx_media_full_path ON media(full_path);
    `);
}

function initDb(dbPath) {
    if (db && currentDbPath === dbPath) {
        return db;
    }
    closeDb();
    if (dbPath !== ':memory:') {
        ensureDir(dbPath);
    }
    db = new DatabaseSync(dbPath);
    currentDbPath = dbPath;
    createSchema(db);
    return db;
}

function getDb() {
    if (!db) {
        throw new Error('Database has not been initialized. Call initDb() first.');
    }
    return db;
}

function closeDb() {
    if (db) {
        try {
            db.close();
        } catch (e) {
            // ignore close error
        }
        db = null;
        currentDbPath = null;
    }
}

function getDbPath() {
    return currentDbPath;
}

function ensureRoot(rootPath) {
    const database = getDb();
    database.prepare('INSERT INTO roots (path) VALUES (?) ON CONFLICT(path) DO NOTHING').run(rootPath);
    return database.prepare('SELECT id, path, last_scanned_at FROM roots WHERE path = ?').get(rootPath);
}

function markRootScanned(rootId, timestamp = Date.now()) {
    const database = getDb();
    database.prepare('UPDATE roots SET last_scanned_at = ? WHERE id = ?').run(timestamp, rootId);
}

function getContainer(containerPath) {
    const database = getDb();
    return database.prepare('SELECT id, root_id, path, kind, mtime_ms, size, last_seen_gen FROM containers WHERE path = ?').get(containerPath);
}

function upsertContainer(rootId, containerPath, kind, mtimeMs, size, gen) {
    const database = getDb();
    database.prepare(`
        INSERT INTO containers (root_id, path, kind, mtime_ms, size, last_seen_gen)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(path) DO UPDATE SET
            root_id = excluded.root_id,
            kind = excluded.kind,
            mtime_ms = excluded.mtime_ms,
            size = excluded.size,
            last_seen_gen = excluded.last_seen_gen
    `).run(rootId, containerPath, kind, mtimeMs, size, gen);
    return database.prepare('SELECT id FROM containers WHERE path = ?').get(containerPath).id;
}

function touchContainerAndMedia(containerId, gen) {
    const database = getDb();
    database.prepare('UPDATE containers SET last_seen_gen = ? WHERE id = ?').run(gen, containerId);
    database.prepare('UPDATE media SET last_seen_gen = ? WHERE container_id = ?').run(gen, containerId);
}

function parseFolderDisplay(folderKey) {
    if (folderKey.includes('|')) {
        const [zipPath, innerFolder] = folderKey.split('|');
        const zipName = path.basename(zipPath);
        if (innerFolder) {
            return {
                displayName: `${zipName} / ${innerFolder}`,
                subTitle: zipPath,
                isZip: 1
            };
        }
        return {
            displayName: zipName,
            subTitle: zipPath,
            isZip: 1
        };
    }
    const isZip = folderKey.toLowerCase().endsWith('.zip') ? 1 : 0;
    const parts = folderKey.split(/[/\\]/);
    const displayName = parts[parts.length - 1] || folderKey;
    const subTitle = parts.slice(0, -1).join('/');
    return { displayName, subTitle, isZip };
}

function upsertFolder(containerId, rootId, folderKey) {
    const database = getDb();
    const { displayName, subTitle, isZip } = parseFolderDisplay(folderKey);
    database.prepare(`
        INSERT INTO folders (container_id, root_id, folder_key, display_name, sub_title, is_zip)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(folder_key) DO UPDATE SET
            container_id = excluded.container_id,
            root_id = excluded.root_id,
            display_name = excluded.display_name,
            sub_title = excluded.sub_title,
            is_zip = excluded.is_zip
    `).run(containerId, rootId, folderKey, displayName, subTitle, isZip);
    return database.prepare('SELECT id FROM folders WHERE folder_key = ?').get(folderKey).id;
}

function upsertMediaBatch(items) {
    if (!items || items.length === 0) return;
    const database = getDb();
    const stmt = database.prepare(`
        INSERT INTO media (container_id, folder_id, root_id, full_path, filename, ext, is_video, size, mtime_ms, last_seen_gen)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(full_path) DO UPDATE SET
            container_id = excluded.container_id,
            folder_id = excluded.folder_id,
            root_id = excluded.root_id,
            filename = excluded.filename,
            ext = excluded.ext,
            is_video = excluded.is_video,
            size = excluded.size,
            mtime_ms = excluded.mtime_ms,
            last_seen_gen = excluded.last_seen_gen
    `);
    database.exec('BEGIN');
    try {
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            stmt.run(
                it.containerId,
                it.folderId,
                it.rootId,
                it.fullPath,
                it.filename,
                it.ext,
                it.isVideo ? 1 : 0,
                it.size || 0,
                it.mtimeMs || 0,
                it.gen
            );
        }
        database.exec('COMMIT');
    } catch (err) {
        database.exec('ROLLBACK');
        throw err;
    }
}

function cleanupStale(rootId, currentGen) {
    const database = getDb();
    database.exec('BEGIN');
    try {
        database.prepare('DELETE FROM media WHERE root_id = ? AND last_seen_gen < ?').run(rootId, currentGen);
        database.prepare('DELETE FROM containers WHERE root_id = ? AND last_seen_gen < ?').run(rootId, currentGen);
        database.prepare(`
            DELETE FROM folders
            WHERE root_id = ? AND id NOT IN (SELECT DISTINCT folder_id FROM media WHERE root_id = ?)
        `).run(rootId, rootId);
        database.exec('COMMIT');
    } catch (err) {
        database.exec('ROLLBACK');
        throw err;
    }
}

function refreshFolderStats(rootId) {
    const database = getDb();
    database.exec('BEGIN');
    try {
        database.prepare(`
            UPDATE folders
            SET
                item_count = COALESCE((SELECT COUNT(*) FROM media m WHERE m.folder_id = folders.id), 0),
                first_media_id = (
                    SELECT m.id FROM media m
                    WHERE m.folder_id = folders.id
                    ORDER BY m.filename COLLATE NOCASE ASC, m.id ASC
                    LIMIT 1
                )
            WHERE root_id = ?
        `).run(rootId);
        database.exec('COMMIT');
    } catch (err) {
        database.exec('ROLLBACK');
        throw err;
    }
}

function getMediaById(id) {
    const database = getDb();
    return database.prepare('SELECT id, folder_id, full_path, filename, ext, is_video, size, mtime_ms FROM media WHERE id = ?').get(id);
}

function getRootIds(rootPaths) {
    if (!rootPaths || rootPaths.length === 0) return [];
    const database = getDb();
    const placeholders = rootPaths.map(() => '?').join(',');
    const rows = database.prepare(`SELECT id FROM roots WHERE path IN (${placeholders})`).all(...rootPaths);
    return rows.map(r => r.id);
}

function buildFilterWhere(rootIds, includesLower = [], includeMode = 'AND', excludesLower = [], alias = 'm') {
    const clauses = [];
    const params = [];

    if (!rootIds || rootIds.length === 0) {
        return { whereSql: '1 = 0', params: [] };
    }

    clauses.push(`${alias}.root_id IN (${rootIds.map(() => '?').join(',')})`);
    params.push(...rootIds);

    if (includesLower && includesLower.length > 0) {
        if (includeMode === 'OR') {
            const orParts = includesLower.map(() => `LOWER(${alias}.full_path) LIKE ? ESCAPE '\\'`);
            clauses.push(`(${orParts.join(' OR ')})`);
        } else {
            for (const inc of includesLower) {
                clauses.push(`LOWER(${alias}.full_path) LIKE ? ESCAPE '\\'`);
            }
        }
        for (const inc of includesLower) {
            params.push(`%${escapeLike(inc)}%`);
        }
    }

    if (excludesLower && excludesLower.length > 0) {
        for (const exc of excludesLower) {
            clauses.push(`LOWER(${alias}.full_path) NOT LIKE ? ESCAPE '\\'`);
            params.push(`%${escapeLike(exc)}%`);
        }
    }

    return {
        whereSql: clauses.join(' AND '),
        params
    };
}

function escapeLike(str) {
    return String(str).replace(/[\\%_]/g, '\\$&');
}

function queryMediaRows({ rootPaths, includesLower = [], includeMode = 'AND', excludesLower = [] }) {
    const database = getDb();
    const rootIds = getRootIds(rootPaths);
    if (rootIds.length === 0) return [];

    const { whereSql, params } = buildFilterWhere(rootIds, includesLower, includeMode, excludesLower, 'm');
    return database.prepare(`
        SELECT m.id, m.folder_id, m.full_path, m.filename, m.is_video
        FROM media m
        WHERE ${whereSql}
    `).all(...params);
}

function queryMediaItemsByIds(ids) {
    if (!ids || ids.length === 0) return [];
    const database = getDb();
    const placeholders = ids.map(() => '?').join(',');
    const rows = database.prepare(`
        SELECT m.id, m.folder_id, m.full_path, m.filename, m.is_video, m.mtime_ms, f.folder_key, f.display_name
        FROM media m
        JOIN folders f ON f.id = m.folder_id
        WHERE m.id IN (${placeholders})
    `).all(...ids);

    const map = new Map();
    for (let i = 0; i < rows.length; i++) {
        map.set(rows[i].id, rows[i]);
    }
    const ordered = [];
    for (let i = 0; i < ids.length; i++) {
        const row = map.get(ids[i]);
        if (row) ordered.push(row);
    }
    return ordered;
}

function queryFolders({ rootPaths, query = '', offset = 0, limit = 100 }) {
    const database = getDb();
    const rootIds = getRootIds(rootPaths);
    if (rootIds.length === 0) {
        return { total: 0, folders: [] };
    }

    const clauses = [`f.root_id IN (${rootIds.map(() => '?').join(',')})`, 'f.item_count > 0'];
    const params = [...rootIds];

    const trimmed = String(query || '').trim().toLowerCase();
    if (trimmed) {
        const escaped = `%${escapeLike(trimmed)}%`;
        clauses.push(`(LOWER(f.display_name) LIKE ? ESCAPE '\\' OR LOWER(f.folder_key) LIKE ? ESCAPE '\\')`);
        params.push(escaped, escaped);
    }

    const whereSql = clauses.join(' AND ');
    const totalRow = database.prepare(`SELECT COUNT(*) AS cnt FROM folders f WHERE ${whereSql}`).get(...params);
    const total = totalRow ? totalRow.cnt : 0;

    const rows = database.prepare(`
        SELECT f.id, f.folder_key, f.display_name, f.sub_title, f.is_zip, f.item_count, f.first_media_id,
               m.is_video AS first_is_video, m.full_path AS first_full_path
        FROM folders f
        LEFT JOIN media m ON m.id = f.first_media_id
        WHERE ${whereSql}
        ORDER BY f.display_name COLLATE NOCASE ASC, f.id ASC
        LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    return { total, folders: rows };
}

function queryMediaPaths({ rootPaths }) {
    const database = getDb();
    const rootIds = getRootIds(rootPaths);
    if (rootIds.length === 0) return [];
    const placeholders = rootIds.map(() => '?').join(',');
    const rows = database.prepare(`
        SELECT full_path FROM media WHERE root_id IN (${placeholders})
    `).all(...rootIds);
    return rows.map(r => r.full_path);
}

function getStats(rootPaths) {
    const database = getDb();
    const rootIds = getRootIds(rootPaths);
    if (rootIds.length === 0) {
        return { mediaCount: 0, folderCount: 0 };
    }
    const placeholders = rootIds.map(() => '?').join(',');
    const mediaRow = database.prepare(`SELECT COUNT(*) AS cnt FROM media WHERE root_id IN (${placeholders})`).get(...rootIds);
    const folderRow = database.prepare(`SELECT COUNT(*) AS cnt FROM folders WHERE root_id IN (${placeholders}) AND item_count > 0`).get(...rootIds);
    return {
        mediaCount: mediaRow ? mediaRow.cnt : 0,
        folderCount: folderRow ? folderRow.cnt : 0
    };
}

module.exports = {
    initDb,
    getDb,
    closeDb,
    getDbPath,
    ensureRoot,
    markRootScanned,
    getContainer,
    upsertContainer,
    touchContainerAndMedia,
    upsertFolder,
    upsertMediaBatch,
    cleanupStale,
    refreshFolderStats,
    getMediaById,
    queryMediaRows,
    queryMediaItemsByIds,
    queryFolders,
    queryMediaPaths,
    getStats,
    parseFolderDisplay
};

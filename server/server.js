const http = require('http');
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { isPathInside, getResolvedPath } = require('./utils');
const { extractKeyframeFromFile, extractKeyframeFromBuffer, checkVideoToolsAvailability, normalizeKeyframeMode } = require('./video-frame');
const db = require('./db');
const scanner = require('./scanner');

const zipCache = new Map();
const MAX_CACHE_SIZE = 100;

const PORT = 8000;
let initialArg = process.argv[2] || path.join(__dirname, '..', 'config', 'folders.txt');
let CONFIG_FILES = [];
let configDir = null;

function getDefaultDbPath() {
    if (configDir) {
        return path.join(configDir, 'imageflow_index.sqlite3');
    }
    return path.join(__dirname, '..', 'data', 'imageflow_index.sqlite3');
}

function ensureDbInitialized(customPath = null) {
    const targetPath = customPath || db.getDbPath() || getDefaultDbPath();
    db.initDb(targetPath);
    return targetPath;
}

function getStateFilePath(mode) {
    if (!configDir) return null;
    const targetMode = mode === 'dual' ? 'dual' : 'gallery';
    return path.join(configDir, `.last_config_${targetMode}.state`);
}

function readSavedConfigFiles(mode) {
    if (!configDir) return null;
    const targetMode = mode === 'dual' ? 'dual' : 'gallery';
    const statePath = getStateFilePath(targetMode);

    if (statePath && fs.existsSync(statePath)) {
        try {
            const saved = fs.readFileSync(statePath, 'utf8').trim();
            if (saved) {
                try {
                    const parsed = JSON.parse(saved);
                    if (Array.isArray(parsed)) {
                        const existing = parsed.filter(f => fs.existsSync(path.join(configDir, f)));
                        if (existing.length > 0) return existing;
                    }
                } catch(e) {
                    const split = saved.split(',').map(f => f.trim()).filter(f => f && fs.existsSync(path.join(configDir, f)));
                    if (split.length > 0) return split;
                }
            }
        } catch(e) {}
    }

    // デフォルトフォールバック
    if (targetMode === 'dual') {
        if (fs.existsSync(path.join(configDir, 'dual_folders.txt'))) {
            return ['dual_folders.txt'];
        }
    }
    if (fs.existsSync(path.join(configDir, 'folders.txt'))) {
        return ['folders.txt'];
    }

    return null;
}

if (fs.existsSync(initialArg) && fs.statSync(initialArg).isDirectory()) {
    configDir = initialArg;
    // 設定フォルダ内に前回の設定ファイル名を保存する
    let activeConfs = readSavedConfigFiles('gallery');
    if (!activeConfs || activeConfs.length === 0) {
        let files = [];
        try {
            files = fs.readdirSync(configDir).filter(f => f.endsWith('.txt'));
        } catch(e) {}
        if (files.length > 0) {
            activeConfs = [files[0]];
        } else {
            activeConfs = ['folders.txt'];
        }
    }
    CONFIG_FILES = activeConfs.map(f => path.join(configDir, f));
} else {
    CONFIG_FILES = [initialArg];
}
let CONFIG_FILE = CONFIG_FILES[0] || initialArg;
const INCLUDE_FILE = process.argv[3] || path.join(__dirname, '..', 'config', 'include.txt');
const EXCLUDE_FILE = process.argv[4] || path.join(__dirname, '..', 'config', 'exclude.txt');
let isInitialArgDir = false;
try {
    isInitialArgDir = fs.existsSync(initialArg) && fs.statSync(initialArg).isDirectory();
} catch(e) {}
let BOOKMARKS_FILE = isInitialArgDir ? path.join(initialArg, 'bookmarks.csv') : path.join(path.dirname(initialArg), 'bookmarks.csv');

function setBookmarksFile(newPath) {
    BOOKMARKS_FILE = newPath;
}

// ⚡ Bolt Optimization: Cache parsed bookmarks to avoid synchronous file reads blocking the event loop on every image request
let bookmarksCache = { mtime: 0, paths: [], resolvedPathsSet: new Set() };

function parseCSV(text) {
    const lines = [];
    let row = [];
    let inQuotes = false;
    let current = '';
    
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        const nextChar = text[i + 1];
        
        if (inQuotes) {
            if (char === '"') {
                if (nextChar === '"') {
                    current += '"';
                    i++; // skip next double quote
                } else {
                    inQuotes = false;
                }
            } else {
                current += char;
            }
        } else {
            if (char === '"') {
                inQuotes = true;
            } else if (char === ',') {
                row.push(current);
                current = '';
            } else if (char === '\r' || char === '\n') {
                row.push(current);
                current = '';
                if (row.length > 0 && row.some(cell => cell !== '')) {
                    lines.push(row);
                }
                row = [];
                if (char === '\r' && nextChar === '\n') {
                    i++;
                }
            } else {
                current += char;
            }
        }
    }
    if (current || row.length > 0) {
        row.push(current);
        if (row.some(cell => cell !== '')) {
            lines.push(row);
        }
    }
    return lines;
}

function toCSV(rows) {
    return rows.map(row => {
        return row.map(cell => {
            const str = String(cell);
            if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        }).join(',');
    }).join('\n') + '\n';
}

function pathToRow(fullPath, configFileName) {
    if (fullPath.includes('|')) {
        const parts = fullPath.split('|');
        return [parts[0], parts[1], configFileName];
    } else {
        return [path.dirname(fullPath), path.basename(fullPath), configFileName];
    }
}

function rowToPath(row) {
    if (!row || row.length < 3) return null;
    const dirOrZip = row[0].trim();
    const fileOrEntry = row[1].trim();
    const configFile = row[2].trim();
    if (!dirOrZip || !fileOrEntry) return null;
    const isZip = dirOrZip.toLowerCase().endsWith('.zip');
    return isZip ? `${dirOrZip}|${fileOrEntry}` : path.join(dirOrZip, fileOrEntry);
}

const VALID_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.mp4']);
const MAX_BODY_SIZE = 1 * 1024 * 1024; // 1MB

/**
 * Safely collects the request body, enforcing a maximum size limit.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {function(string): void} callback
 */
function collectRequestBody(req, res, callback) {
    let body = '';
    let size = 0;
    let limitExceeded = false;

    req.on('data', chunk => {
        if (limitExceeded) return;
        size += chunk.length;
        if (size > MAX_BODY_SIZE) {
            limitExceeded = true;
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Payload Too Large' }));
            req.destroy();
            return;
        }
        body += chunk.toString();
    });

    req.on('end', () => {
        if (!limitExceeded) {
            callback(body);
        }
    });
}

// ⚡ Bolt Optimization: Memory cache for configuration to avoid synchronous file reads blocking event loop
const cachedConfig = {
    folders: [],
    includes: [],
    excludes: [],
    includeMode: 'AND',
    includesLower: [],
    excludesLower: []
};

function loadFolders() {
    try {
        const foldersSet = new Set();
        for (const filePath of CONFIG_FILES) {
            if (!fs.existsSync(filePath)) {
                if (path.basename(filePath) === 'folders.txt' || CONFIG_FILES.length === 1) {
                    const defaultFoldersText = `# 画像を読み込みたいフォルダのフルパスを1行ずつ記述してください。サブフォルダも自動的に検索されます。\n# 先頭が「#」で始まる行はコメントとして無視されます。\n\n# 例:\n# C:\\Users\\Public\\Pictures\n# D:\\Photos\\Vacation\n`;
                    fs.writeFileSync(filePath, defaultFoldersText, 'utf-8');
                } else {
                    continue;
                }
            }
            const content = fs.readFileSync(filePath, 'utf-8');
            content.split('\n')
                   .map(line => line.trim())
                   .filter(line => line && !line.startsWith('#'))
                   .map(line => getResolvedPath(line))
                   .filter(line => fs.existsSync(line))
                   .forEach(folder => foldersSet.add(folder));
        }
        cachedConfig.folders = Array.from(foldersSet);
    } catch (err) {
        console.error('Error handling folders.txt:', err);
    }
}

function getConfigFileForPath(fullPath) {
    if (CONFIG_FILES.length === 0) return 'folders.txt';
    if (CONFIG_FILES.length === 1) return path.basename(CONFIG_FILES[0]);
    
    const resolvedPath = getResolvedPath(fullPath.includes('|') ? fullPath.split('|')[0] : fullPath);
    for (const filePath of CONFIG_FILES) {
        try {
            if (fs.existsSync(filePath)) {
                const content = fs.readFileSync(filePath, 'utf-8');
                const fileFolders = content.split('\n')
                    .map(line => line.trim())
                    .filter(line => line && !line.startsWith('#'))
                    .map(line => getResolvedPath(line));
                for (const folder of fileFolders) {
                    if (resolvedPath.startsWith(folder)) {
                        return path.basename(filePath);
                    }
                }
            }
        } catch(e) {}
    }
    return path.basename(CONFIG_FILES[0]);
}

function loadIncludes() {
    try {
        if (!fs.existsSync(INCLUDE_FILE)) {
            const defaultIncludeText = `# ここに記述された文字列がファイルパスに含まれる画像のみを表示します（1行に1つ）\n# デフォルトはすべての単語を含む画像を表示する「AND検索」です。\n# どれか一つでも含むものを表示する「OR検索」に切り替えたい場合は、ファイル内に MODE:OR と記述してください。\n\n# 例:\nanime\nsummer\n`;
            fs.writeFileSync(INCLUDE_FILE, defaultIncludeText, 'utf-8');
        }
        let lines = fs.readFileSync(INCLUDE_FILE, 'utf-8')
                     .split('\n')
                     .map(l => l.trim())
                     .filter(l => l && !l.startsWith('#'));

        if (lines.includes('MODE:OR')) {
            cachedConfig.includeMode = 'OR';
            lines = lines.filter(l => l !== 'MODE:OR');
        } else if (lines.includes('MODE:AND')) {
            cachedConfig.includeMode = 'AND';
            lines = lines.filter(l => l !== 'MODE:AND');
        } else {
            cachedConfig.includeMode = 'AND';
        }

        cachedConfig.includes = lines;
        cachedConfig.includesLower = cachedConfig.includes.map(inc => inc.toLowerCase());
    } catch (err) {
        console.error('Error handling include.txt:', err);
    }
}

function loadExcludes() {
    try {
        if (!fs.existsSync(EXCLUDE_FILE)) {
            fs.writeFileSync(EXCLUDE_FILE, '# ここに記述された文字列がファイルパスに含まれる画像を除外します（1行に1つ）\n# 例: thumbnail\n', 'utf-8');
        }
        cachedConfig.excludes = fs.readFileSync(EXCLUDE_FILE, 'utf-8')
                     .split('\n')
                     .map(l => l.trim())
                     .filter(l => l && !l.startsWith('#'));
        cachedConfig.excludesLower = cachedConfig.excludes.map(exc => exc.toLowerCase());
    } catch (err) {
        console.error('Error handling exclude.txt:', err);
    }
}

let configWatcher = null;
let configWatchers = [];
function clearConfigWatchers() {
    configWatchers.forEach(w => {
        try {
            w.close();
        } catch(e) {}
    });
    configWatchers = [];
    configWatcher = null;
}
function watchFile(filePath, reloadFunc, label) {
    if (!fs.existsSync(path.dirname(filePath))) {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
    }
    let watchDebounceTimeout = null;
    const watcher = fs.watch(filePath, (eventType) => {
        if (eventType === 'change' || eventType === 'rename') {
            if (watchDebounceTimeout) clearTimeout(watchDebounceTimeout);
            watchDebounceTimeout = setTimeout(() => {
                try {
                    reloadFunc();
                    console.log(`[Config Watcher] Reloaded ${label} (${eventType})`);
                } catch(e) {
                    // Ignore transient read errors during save
                }
            }, 100);
        }
    });
    if (watcher.unref) watcher.unref();
    return watcher;
}

function getZipInstance(zipPath, providedMtime = null) {
    let mtime = providedMtime;
    if (mtime === null) {
        const stats = fs.statSync(zipPath);
        mtime = stats.mtimeMs;
    }

    if (zipCache.has(zipPath)) {
        const cached = zipCache.get(zipPath);
        if (cached.mtime === mtime) {
            return cached.zip;
        }
    }

    const zip = new AdmZip(zipPath);

    // Simple FIFO eviction: delete the oldest entry if cache grows too large
    if (zipCache.size >= MAX_CACHE_SIZE) {
        zipCache.delete(zipCache.keys().next().value);
    }

    zipCache.set(zipPath, { zip, mtime });
    return zip;
}

function getAllowedPaths() {
    return cachedConfig.folders;
}

/**
 * Parses ZIP contents and adds valid image entries to the results array.
 * @param {string} zipPath - The path to the ZIP file.
 * @param {string[]} results - The array to collect image paths.
 */
function getImagesFromZip(zipPath, results) {
    try {
        const zip = getZipInstance(zipPath);
        const zipEntries = zip.getEntries();
        for (const entry of zipEntries) {
            if (!entry.isDirectory) {
                const entryExt = path.extname(entry.entryName).toLowerCase();
                if (VALID_EXTS.has(entryExt)) {
                    results.push(`${zipPath}|${entry.entryName}`);
                }
            }
        }
    } catch (zipErr) {
        console.error(`Error reading ZIP file ${zipPath}:`, zipErr.message);
    }
}

// ⚡ Bolt Optimization: Recursive helper that takes Dirent array from withFileTypes to prevent redundant fs.statSync calls
function processDirents(basePath, dirents, results) {
    for (const dirent of dirents) {
        const fullPath = path.join(basePath, dirent.name);

        let isDir = dirent.isDirectory();
        let isFil = dirent.isFile();

        // ⚡ Bolt: Handle symlinks by falling back to statSync, preserving original behavior
        if (dirent.isSymbolicLink()) {
            try {
                const stat = fs.statSync(fullPath);
                isDir = stat.isDirectory();
                isFil = stat.isFile();
            } catch (err) {
                continue; // Skip broken symlinks
            }
        }

        if (isDir) {
            try {
                // ⚡ Bolt: Read subdirectories directly using withFileTypes
                const subDirents = fs.readdirSync(fullPath, { withFileTypes: true });
                processDirents(fullPath, subDirents, results);
            } catch (err) {
                // Ignore inaccessible directories
            }
        } else if (isFil) {
            const ext = path.extname(dirent.name).toLowerCase();
            if (VALID_EXTS.has(ext)) {
                results.push(fullPath);
            } else if (ext === '.zip') {
                getImagesFromZip(fullPath, results);
            }
        }
    }
}

// 指定されたパス（ディレクトリまたは単一ファイル）を処理し、画像ファイルのリストを取得する
function getImagesFromPath(targetPath, results = []) {
    try {
        const stat = fs.statSync(targetPath);
        
        if (stat.isFile()) {
            const ext = path.extname(targetPath).toLowerCase();
            if (VALID_EXTS.has(ext)) {
                results.push(targetPath);
            } else if (ext === '.zip') {
                getImagesFromZip(targetPath, results);
            }
            return results;
        }

        if (stat.isDirectory()) {
            // ⚡ Bolt Optimization: Use withFileTypes: true to avoid calling statSync on every file
            const dirents = fs.readdirSync(targetPath, { withFileTypes: true });
            processDirents(targetPath, dirents, results);
            return results;
        }
    } catch (err) {
        // アクセス権限等で読めないパスは静かにスキップする
    }
    return results;
}

const server = http.createServer((req, res) => {
    // Security headers
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none';");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const reqUrl = new URL(req.url, `http://${req.headers.host}`);
    const rawPathname = req.url.split('?')[0];

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    // Block cross-origin POST requests (CSRF protection)
    if (req.method === 'POST' && req.headers.origin) {
        let isSameOrigin = false;
        try {
            const originUrl = new URL(req.headers.origin);
            isSameOrigin = originUrl.host === req.headers.host;
        } catch (e) {
            isSameOrigin = false;
        }
        if (!isSameOrigin) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Forbidden' }));
            return;
        }
    }

    if (reqUrl.pathname === '/api/config-files') {
        if (!configDir) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Config directory is not set' }));
            return;
        }
        const reqMode = reqUrl.searchParams.get('mode'); // 'gallery' or 'dual'
        fs.promises.readdir(configDir)
            .then(files => {
                const txtFiles = files.filter(f => f.toLowerCase().endsWith('.txt'));
                let modeCurrent = null;
                if (reqMode) {
                    modeCurrent = readSavedConfigFiles(reqMode);
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    files: txtFiles,
                    current: CONFIG_FILES.map(f => path.basename(f)),
                    mode: reqMode,
                    modeCurrent: modeCurrent
                }));
            })
            .catch(e => {
                res.writeHead(500);
                res.end(JSON.stringify({ error: 'Failed to read config directory' }));
            });
        return;
    }

    function resolveValidConfigFile(file) {
        if (!configDir || typeof file !== 'string' || path.extname(file).toLowerCase() !== '.txt') {
            return null;
        }
        const targetPath = path.join(configDir, file);
        if (isPathInside(configDir, targetPath) && fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()) {
            return targetPath;
        }
        return null;
    }

    if (reqUrl.pathname === '/api/set-config-file') {
        if (req.method === 'POST') {
            collectRequestBody(req, res, (body) => {
                try {
                    const data = JSON.parse(body);
                    let inputFiles = [];
                    if (data.files && Array.isArray(data.files)) {
                        inputFiles = data.files;
                    } else if (data.file) {
                        inputFiles = [data.file];
                    }

                    if (inputFiles.length > 0 && configDir) {
                        const validatedFiles = [];
                        const validatedPaths = [];
                        for (const file of inputFiles) {
                            const newConfigPath = resolveValidConfigFile(file);
                            if (newConfigPath) {
                                validatedFiles.push(file);
                                validatedPaths.push(newConfigPath);
                            }
                        }

                        if (validatedFiles.length > 0) {
                            CONFIG_FILES = validatedPaths;
                            CONFIG_FILE = CONFIG_FILES[0];

                            const targetMode = data.mode === 'dual' ? 'dual' : 'gallery';
                            const modeStatePath = getStateFilePath(targetMode);
                            if (modeStatePath) {
                                fs.writeFileSync(modeStatePath, JSON.stringify(validatedFiles), 'utf8');
                            }

                            clearConfigWatchers();
                            CONFIG_FILES.forEach(filePath => {
                                configWatchers.push(watchFile(filePath, loadFolders, path.basename(filePath)));
                            });
                            if (configWatchers.length > 0) {
                                configWatcher = configWatchers[0];
                            }

                            loadFolders();
                            ensureDbInitialized();
                            scanner.scanRoots(cachedConfig.folders);

                            res.writeHead(200, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({ success: true, files: validatedFiles, mode: targetMode, configFile: validatedFiles.join(', ') }));
                            return;
                        }
                    }
                } catch(e) {
                    console.error('Error changing config file:', e);
                }
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Bad Request' }));
            });
            return;
        }
    }

    if (reqUrl.pathname === '/api/config-file-content') {
        if (req.method === 'GET') {
            const file = reqUrl.searchParams.get('file');
            const targetPath = resolveValidConfigFile(file);
            if (targetPath) {
                try {
                    const content = fs.readFileSync(targetPath, 'utf8');
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ content }));
                    return;
                } catch (e) {
                    console.error('Error reading config file content:', e);
                    res.writeHead(500);
                    res.end(JSON.stringify({ error: 'Failed to read file' }));
                    return;
                }
            }
            res.writeHead(400);
            res.end(JSON.stringify({ error: 'Bad Request' }));
            return;
        } else if (req.method === 'POST') {
            collectRequestBody(req, res, (body) => {
                try {
                    const data = JSON.parse(body);
                    if (data.content !== undefined) {
                        const targetPath = resolveValidConfigFile(data.file);
                        if (targetPath) {
                            fs.writeFileSync(targetPath, data.content, 'utf8');
                            res.writeHead(200, { 'Content-Type': 'application/json' });
                            res.end(JSON.stringify({ success: true }));
                            return;
                        }
                    }
                } catch(e) {
                    console.error('Error saving config file content:', e);
                }
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Bad Request' }));
            });
            return;
        }
    }

    if (reqUrl.pathname === '/api/include-file') {
        if (req.method === 'GET') {
            try {
                let text = '';
                if (fs.existsSync(INCLUDE_FILE)) {
                    text = fs.readFileSync(INCLUDE_FILE, 'utf-8');
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ text }));
            } catch (e) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: 'Failed to read include.txt' }));
            }
            return;
        } else if (req.method === 'POST') {
            collectRequestBody(req, res, (body) => {
                try {
                    const data = JSON.parse(body);
                    if (data.text !== undefined) {
                        fs.writeFileSync(INCLUDE_FILE, data.text, 'utf-8');
                        // loadIncludes will be triggered by file watcher
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ success: true }));
                        return;
                    }
                } catch(e) {
                    console.error('Error writing include file:', e);
                }
                res.writeHead(400);
                res.end(JSON.stringify({ error: 'Bad Request' }));
            });
            return;
        }
    }

    if (reqUrl.pathname === '/api/bookmarks') {

        if (req.method === 'GET') {
            try {
                let bookmarks = [];
                if (fs.existsSync(BOOKMARKS_FILE)) {
                    try {
                        const csvContent = fs.readFileSync(BOOKMARKS_FILE, 'utf-8');
                        const rows = parseCSV(csvContent);
                        bookmarks = rows.map(rowToPath).filter(Boolean);
                    } catch (e) {
                        console.error('Error reading bookmarks CSV:', e);
                    }
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ bookmarks }));
            } catch (e) {
                res.writeHead(500, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Failed to read bookmarks' }));
            }
            return;
        } else if (req.method === 'POST') {
            collectRequestBody(req, res, (body) => {
                try {
                    const data = JSON.parse(body);
                    if (data.action === 'add' || data.action === 'remove' || data.action === 'clear') {
                        let rows = [];
                        if (data.action !== 'clear' && fs.existsSync(BOOKMARKS_FILE)) {
                            try {
                                const csvContent = fs.readFileSync(BOOKMARKS_FILE, 'utf-8');
                                rows = parseCSV(csvContent);
                            } catch (e) {}
                        }
                        
                        const configFileName = getConfigFileForPath(data.path);
                        
                        if (data.action === 'add' && data.path) {
                            const exists = rows.some(row => {
                                const p = rowToPath(row);
                                return p === data.path;
                            });
                            if (!exists) {
                                rows.push(pathToRow(data.path, configFileName));
                            }
                        } else if (data.action === 'remove' && data.path) {
                            rows = rows.filter(row => {
                                const p = rowToPath(row);
                                return p !== data.path;
                            });
                        } else if (data.action === 'clear') {
                            rows = [];
                        }
                        
                        fs.writeFileSync(BOOKMARKS_FILE, toCSV(rows), 'utf-8');
                        bookmarksCache.mtime = 0; // Invalidate cache since file was modified
                        const bookmarks = rows.map(rowToPath).filter(Boolean);
                        
                        res.writeHead(200, { 'Content-Type': 'application/json' });
                        res.end(JSON.stringify({ success: true, bookmarks }));
                        return;
                    }
                } catch(e) {
                    console.error('Error handling bookmark POST:', e);
                }
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Bad Request' }));
            });
            return;
        }
    }

    if (reqUrl.pathname === '/api/bookmark-config') {
        if (req.method === 'GET') {
            const targetPath = reqUrl.searchParams.get('path');
            if (targetPath) {
                let configFile = null;
                if (fs.existsSync(BOOKMARKS_FILE)) {
                    try {
                        const csvContent = fs.readFileSync(BOOKMARKS_FILE, 'utf-8');
                        const rows = parseCSV(csvContent);
                        const matchedRow = rows.find(row => rowToPath(row) === targetPath);
                        if (matchedRow && matchedRow[2]) {
                            configFile = matchedRow[2].trim();
                        }
                    } catch (e) {
                        console.error('Error reading bookmarks CSV for config:', e);
                    }
                }
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ configFile }));
                return;
            }
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Missing path parameter' }));
            return;
        }
    }

    if (reqUrl.pathname === '/api/images') {
        const sortMode = reqUrl.searchParams.get('sort') || 'random';
        const enableInclude = reqUrl.searchParams.get('enableInclude') !== 'false';
        let folders = getAllowedPaths();
        
        // ⚡ Bolt Optimization: Use cached configuration arrays instead of synchronous file reads
        let includes = [];
        let includesLower = [];
        let includeMode = cachedConfig.includeMode;
        
        if (enableInclude) {
            includes = cachedConfig.includes;
            includesLower = cachedConfig.includesLower;
        }

        const excludes = cachedConfig.excludes;
        const excludesLower = cachedConfig.excludesLower;

        let allImages = [];

        // Load file list from SQLite index when available; fall back to filesystem scan on cold start.
        let allImagesRaw = [];
        try {
            ensureDbInitialized();
            const dbPaths = db.queryMediaPaths({ rootPaths: folders });
            if (dbPaths.length > 0) {
                allImagesRaw = dbPaths;
            } else {
                for (const target of folders) {
                    getImagesFromPath(target, allImagesRaw);
                }
                const scanStatus = scanner.getScanStatus();
                if (folders.length > 0 && !scanStatus.scanning && scanStatus.lastCompletedAt === 0) {
                    scanner.scanRoots(folders);
                }
            }
        } catch (err) {
            console.error('Error reading media paths from DB, falling back to filesystem scan:', err);
            allImagesRaw = [];
            for (const target of folders) {
                getImagesFromPath(target, allImagesRaw);
            }
        }

        // Apply filters directly to allImagesRaw in-place or pushing to allImages to avoid mapping
        // ⚡ Bolt Optimization: Skip O(N) string processing when no filters are set
        if (includesLower.length === 0 && excludesLower.length === 0) {
            allImages = allImagesRaw;
        } else {
            for (let i = 0; i < allImagesRaw.length; i++) {
                const imgPath = allImagesRaw[i];
                const pathLower = imgPath.toLowerCase();

                let includeMatch = true;
                if (includesLower.length > 0) {
                    if (includeMode === 'AND') {
                        includeMatch = includesLower.every(inc => pathLower.includes(inc));
                    } else {
                        includeMatch = includesLower.some(inc => pathLower.includes(inc));
                    }
                }

                let excludeMatch = false;
                if (excludesLower.length > 0) {
                    excludeMatch = excludesLower.some(exc => pathLower.includes(exc));
                }

                if (includeMatch && !excludeMatch) {
                    allImages.push(imgPath);
                }
            }
        }

        // ⚡ Bolt Optimization: Pre-instantiate Intl.Collator for massive sorting performance gains over String.prototype.localeCompare
        const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

        if (sortMode === 'asc') {
            allImages.sort(collator.compare);
        } else if (sortMode === 'folder-random') {
            const groups = new Map();
            for (let i = 0; i < allImages.length; i++) {
                const img = allImages[i];
                let folderKey;
                if (img.includes('|')) {
                    const parts = img.split('|');
                    const archivePath = parts[0];
                    const innerPath = parts[1];
                    if (innerPath) {
                        const lastSlash = Math.max(innerPath.lastIndexOf('/'), innerPath.lastIndexOf('\\'));
                        if (lastSlash >= 0) {
                            folderKey = archivePath + '|' + innerPath.substring(0, lastSlash);
                        } else {
                            folderKey = archivePath;
                        }
                    } else {
                        folderKey = archivePath;
                    }
                } else {
                    folderKey = path.dirname(img);
                }
                if (!groups.has(folderKey)) {
                    groups.set(folderKey, []);
                }
                groups.get(folderKey).push(img);
            }
            const sortedKeys = Array.from(groups.keys()).sort(collator.compare);
            
            allImages = [];
            for (const key of sortedKeys) {
                const groupImgs = groups.get(key);
                for (let i = groupImgs.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [groupImgs[i], groupImgs[j]] = [groupImgs[j], groupImgs[i]];
                }
                for (let i = 0; i < groupImgs.length; i++) {
                    allImages.push(groupImgs[i]);
                }
            }
        } else {
            // Shuffle (Fisher-Yates)
            for (let i = allImages.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [allImages[i], allImages[j]] = [allImages[j], allImages[i]];
            }
        }

        const limitImages = allImages; // 制限を解除 (Remove the 1000 image limit)
        const useCompact = reqUrl.searchParams.get('compact') === '1';

        res.writeHead(200, { 
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
        });

        if (useCompact) {
            const folderIndexMap = new Map();
            const compactFolders = [];
            const compactItems = new Array(limitImages.length);

            for (let i = 0; i < limitImages.length; i++) {
                const img = limitImages[i];
                const pipeIdx = img.indexOf('|');
                let splitPos = -1;
                if (pipeIdx >= 0) {
                    const lastSlash = Math.max(img.lastIndexOf('/'), img.lastIndexOf('\\'));
                    splitPos = (lastSlash > pipeIdx) ? lastSlash + 1 : pipeIdx + 1;
                } else {
                    const lastSlash = Math.max(img.lastIndexOf('/'), img.lastIndexOf('\\'));
                    splitPos = (lastSlash >= 0) ? lastSlash + 1 : 0;
                }

                const prefix = img.slice(0, splitPos);
                const name = img.slice(splitPos);
                let folderIdx = folderIndexMap.get(prefix);
                if (folderIdx === undefined) {
                    folderIdx = compactFolders.length;
                    folderIndexMap.set(prefix, folderIdx);
                    compactFolders.push(prefix);
                }
                compactItems[i] = [folderIdx, name];
            }

            res.end(JSON.stringify({
                totalFound: allImages.length,
                count: limitImages.length,
                compact: true,
                folders: compactFolders,
                items: compactItems,
                foldersUsed: folders,
                filterMode: includeMode,
                filterInclude: includes,
                isConfigDir: !!configDir,
                configFile: CONFIG_FILES.map(f => path.basename(f)).join(', ')
            }));
            return;
        }

        const imageUrls = limitImages.map(img => `/image?path=${encodeURIComponent(img)}`);
        res.end(JSON.stringify({
            totalFound: allImages.length,
            count: limitImages.length,
            images: imageUrls,
            foldersUsed: folders,
            filterMode: includeMode,
            filterInclude: includes,
            isConfigDir: !!configDir,
            configFile: CONFIG_FILES.map(f => path.basename(f)).join(', ')
        }));
        return;
    }

    function isPathAllowedForMedia(resolvedPath) {
        const allowedPaths = getAllowedPaths();
        let isAllowed = allowedPaths.some(allowed => isPathInside(allowed, resolvedPath));

        // ⚡ Bolt Optimization: Cache bookmarks to avoid synchronous fs.readFileSync blocking event loop on every /image request
        if (!isAllowed) {
            try {
                if (fs.existsSync(BOOKMARKS_FILE)) {
                    const stats = fs.statSync(BOOKMARKS_FILE);
                    if (bookmarksCache.mtime !== stats.mtimeMs) {
                        const csvContent = fs.readFileSync(BOOKMARKS_FILE, 'utf-8');
                        bookmarksCache.paths = parseCSV(csvContent).map(rowToPath).filter(Boolean);

                        // ⚡ Bolt Optimization: Pre-calculate resolved paths and store them in a Set for O(1) lookups
                        bookmarksCache.resolvedPathsSet = new Set(bookmarksCache.paths.map(bookmarkPath => {
                            const bPath = bookmarkPath.includes('|') ? bookmarkPath.split('|')[0] : bookmarkPath;
                            return getResolvedPath(bPath);
                        }));
                        bookmarksCache.mtime = stats.mtimeMs;
                    }
                    // ⚡ Bolt Optimization: O(1) Set lookup instead of O(N) array iteration with repeated path.resolve calls
                    isAllowed = bookmarksCache.resolvedPathsSet.has(resolvedPath);
                }
            } catch (e) {
                console.error('Error checking allowed path in bookmarks:', e);
            }
        }

        return isAllowed;
    }

    if (reqUrl.pathname === '/api/video-tools') {
        checkVideoToolsAvailability()
            .then((status) => {
                res.writeHead(200, {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                    'Pragma': 'no-cache',
                    'Expires': '0'
                });
                res.end(JSON.stringify(status));
            })
            .catch(() => {
                res.writeHead(200, {
                    'Content-Type': 'application/json',
                    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                    'Pragma': 'no-cache',
                    'Expires': '0'
                });
                res.end(JSON.stringify({ available: false, ffmpeg: false, ffprobe: false }));
            });
        return;
    }

    if (reqUrl.pathname === '/video-frame') {
        const imgPath = reqUrl.searchParams.get('path');
        if (!imgPath) {
            res.writeHead(404);
            res.end('Video not found');
            return;
        }

        const isZipEntry = imgPath.includes('|');
        const [basePath, entryName] = isZipEntry ? imgPath.split('|') : [imgPath, null];
        const resolvedPath = getResolvedPath(basePath);

        if (!isPathAllowedForMedia(resolvedPath)) {
            res.writeHead(403);
            res.end('Access denied');
            return;
        }

        const actualExt = isZipEntry ? path.extname(entryName).toLowerCase() : path.extname(resolvedPath).toLowerCase();
        if (actualExt !== '.mp4') {
            res.writeHead(403);
            res.end('Access denied');
            return;
        }

        const headers = {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
        };

        const keyframeMode = normalizeKeyframeMode(reqUrl.searchParams.get('mode'));

        if (isZipEntry) {
            fs.promises.stat(resolvedPath)
                .then(stats => {
                    const zip = getZipInstance(resolvedPath, stats.mtimeMs);
                    zip.readFileAsync(entryName, async (data, err) => {
                        if (err || !data) {
                            if (err) console.error('Error extracting video from zip:', err);
                            if (!res.headersSent) {
                                res.writeHead(404);
                                res.end('Video not found');
                            }
                            return;
                        }
                        try {
                            const frameBuffer = await extractKeyframeFromBuffer(data, `${resolvedPath}|${entryName}`, stats.mtimeMs, keyframeMode);
                            if (!res.headersSent) {
                                res.writeHead(200, {
                                    ...headers,
                                    'Content-Length': frameBuffer.length
                                });
                                res.end(frameBuffer);
                            }
                        } catch (extractErr) {
                            console.error('Error extracting keyframe from zip video:', extractErr.message);
                            if (!res.headersSent) {
                                res.writeHead(500);
                                res.end('Failed to extract video keyframe');
                            }
                        }
                    });
                })
                .catch(() => {
                    if (!res.headersSent) {
                        res.writeHead(404);
                        res.end('Video not found');
                    }
                });
            return;
        } else {
            fs.promises.stat(resolvedPath)
                .then(async (stats) => {
                    if (!stats.isFile()) {
                        res.writeHead(404);
                        res.end('Video not found');
                        return;
                    }
                    try {
                        const frameBuffer = await extractKeyframeFromFile(resolvedPath, resolvedPath, stats.mtimeMs, keyframeMode);
                        if (!res.headersSent) {
                            res.writeHead(200, {
                                ...headers,
                                'Content-Length': frameBuffer.length
                            });
                            res.end(frameBuffer);
                        }
                    } catch (extractErr) {
                        console.error('Error extracting keyframe from video:', extractErr.message);
                        if (!res.headersSent) {
                            res.writeHead(500);
                            res.end('Failed to extract video keyframe');
                        }
                    }
                })
                .catch(() => {
                    if (!res.headersSent) {
                        res.writeHead(404);
                        res.end('Video not found');
                    }
                });
            return;
        }
    }

    if (reqUrl.pathname === '/image') {
        const imgPath = reqUrl.searchParams.get('path');
        
        if (imgPath) {
            // ZIP内の仮想パスかどうかを判定
            const isZipEntry = imgPath.includes('|');
            const [basePath, entryName] = isZipEntry ? imgPath.split('|') : [imgPath, null];

            // Path Traversal check
            const resolvedPath = getResolvedPath(basePath);
            const isAllowed = isPathAllowedForMedia(resolvedPath);

            if (!isAllowed) {
                res.writeHead(403);
                res.end('Access denied');
                return;
            }

            const actualExt = isZipEntry ? path.extname(entryName).toLowerCase() : path.extname(resolvedPath).toLowerCase();
            
            if (!VALID_EXTS.has(actualExt)) {
                res.writeHead(403);
                res.end('Access denied');
                return;
            }

            let mimeType = 'image/jpeg';
            if (actualExt === '.png') mimeType = 'image/png';
            if (actualExt === '.gif') mimeType = 'image/gif';
            if (actualExt === '.webp') mimeType = 'image/webp';
            if (actualExt === '.mp4') mimeType = 'video/mp4';

            const headers = {
                'Content-Type': mimeType,
                'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0'
            };

            if (isZipEntry) {
                // ZIPファイルの特定データをメモリに展開・バッファ提供フロー
                // ⚡ Bolt Optimization: Use async fs.promises.stat and readFileAsync to avoid blocking the event loop
                fs.promises.stat(resolvedPath)
                    .then(stats => {
                        try {
                            const zip = getZipInstance(resolvedPath, stats.mtimeMs);
                            zip.readFileAsync(entryName, (data, err) => {
                                if (err || !data) {
                                    if (err) console.error('Error extracting from zip:', err);
                                    if (!res.headersSent) {
                                        res.writeHead(404);
                                        res.end('Image not found');
                                    }
                                    return;
                                }
                                if (!res.headersSent) {
                                    res.writeHead(200, headers);
                                    res.end(data); // メモリ上のバッファを直接レスポンスするためHDD消費なし
                                }
                            });
                        } catch (e) {
                            console.error('Error initializing zip extraction:', e.message);
                            if (!res.headersSent) {
                                res.writeHead(404);
                                res.end('Image not found');
                            }
                        }
                    })
                    .catch(() => {
                        if (!res.headersSent) {
                            res.writeHead(404);
                            res.end('Image not found');
                        }
                    });
                return;
            } else {
                // 通常のファイル提供ストリーミングフロー
                // ⚡ Bolt Optimization: Use async fs.promises.stat to preserve isFile check without blocking event loop
                fs.promises.stat(resolvedPath)
                    .then(stats => {
                        if (stats.isFile()) {
                            const range = req.headers.range;
                            if (range) {
                                const parts = range.replace(/bytes=/, "").split("-");
                                const start = parseInt(parts[0], 10);
                                const end = parts[1] ? parseInt(parts[1], 10) : stats.size - 1;

                                if (start >= stats.size || end >= stats.size) {
                                    res.writeHead(416, {
                                        'Content-Range': `bytes */${stats.size}`
                                    });
                                    res.end();
                                    return;
                                }

                                const chunksize = (end - start) + 1;
                                const stream = fs.createReadStream(resolvedPath, { start, end });
                                
                                res.writeHead(206, {
                                    ...headers,
                                    'Content-Range': `bytes ${start}-${end}/${stats.size}`,
                                    'Accept-Ranges': 'bytes',
                                    'Content-Length': chunksize,
                                    'Content-Type': mimeType
                                });
                                stream.pipe(res);

                                stream.on('error', () => {
                                    if (!res.headersSent) {
                                        res.writeHead(500);
                                        res.end('Internal server error');
                                    } else {
                                        res.end();
                                    }
                                });
                            } else {
                                const stream = fs.createReadStream(resolvedPath);
                                stream.on('open', () => {
                                    res.writeHead(200, {
                                        ...headers,
                                        'Content-Length': stats.size,
                                        'Accept-Ranges': 'bytes'
                                    });
                                    stream.pipe(res);
                                });
                                stream.on('error', () => {
                                    if (!res.headersSent) {
                                        res.writeHead(404);
                                        res.end('Image not found');
                                    } else {
                                        res.end();
                                    }
                                });
                            }
                        } else {
                            res.writeHead(404);
                            res.end('Image not found');
                        }
                    })
                    .catch(() => {
                        res.writeHead(404);
                        res.end('Image not found');
                    });
                return;
            }
        }
        
        res.writeHead(404);
        res.end('Image not found');
        return;
    }

    // Serve static files from 'public' directory
    const publicDir = getResolvedPath(path.join(__dirname, '..', 'public'));
    let requestedPath = (rawPathname === '/' || rawPathname === '') ? '/index.html' : rawPathname;

    // Decode URI component to handle %2e etc.
    try {
        requestedPath = decodeURIComponent(requestedPath);
    } catch (e) {
        res.writeHead(400);
        res.end('Bad Request');
        return;
    }

    const filePath = path.join(publicDir, requestedPath);
    const resolvedPath = getResolvedPath(filePath);

    // Security check: ensure the resolved path is within the public directory
    if (!isPathInside(publicDir, resolvedPath)) {
        res.writeHead(403);
        res.end('Access denied');
        return;
    }

    const ext = path.extname(resolvedPath);
    let contentType = 'text/html';
    if (ext === '.js') contentType = 'text/javascript';
    if (ext === '.css') contentType = 'text/css';

    // ⚡ Bolt Optimization: Use async fs.promises.stat to preserve isFile check without blocking event loop
    fs.promises.stat(resolvedPath)
        .then(stats => {
            if (stats.isFile()) {
                res.writeHead(200, {
                    'Content-Type': contentType,
                    'Cache-Control': 'no-cache, must-revalidate',
                    'Pragma': 'no-cache'
                });
                fs.createReadStream(resolvedPath).pipe(res);
            } else {
                res.writeHead(404);
                res.end('Not found');
            }
        })
        .catch(() => {
            res.writeHead(404);
            res.end('Not found');
        });
});

function setConfigFile(newPath) {
    CONFIG_FILES = [newPath];
    CONFIG_FILE = newPath;
}

function setConfigDir(newDir) {
    configDir = newDir;
}

if (require.main === module) {
    // Initial load
    loadFolders();
    loadIncludes();
    loadExcludes();
    ensureDbInitialized();
    const initialDbStats = db.getStats(cachedConfig.folders);
    if (initialDbStats.mediaCount === 0) {
        scanner.scanRoots(cachedConfig.folders);
    } else {
        setTimeout(() => {
            scanner.scanRoots(cachedConfig.folders);
        }, 2000).unref();
    }

    // Watch for changes
    clearConfigWatchers();
    CONFIG_FILES.forEach(filePath => {
        configWatchers.push(watchFile(filePath, () => {
            loadFolders();
            scanner.scanRoots(cachedConfig.folders);
        }, path.basename(filePath)));
    });
    if (configWatchers.length > 0) {
        configWatcher = configWatchers[0];
    }
    watchFile(INCLUDE_FILE, loadIncludes, 'include.txt');
    watchFile(EXCLUDE_FILE, loadExcludes, 'exclude.txt');

    const shutdown = (signal) => {
        console.log(`\n[Server] Received ${signal}, closing database and shutting down...`);
        clearConfigWatchers();
        db.closeDb();
        server.close(() => {
            process.exit(0);
        });
        setTimeout(() => {
            process.exit(0);
        }, 3000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));

    server.listen(PORT, () => {
        console.log(`=========================================`);
        console.log(`Image Server is running at http://localhost:${PORT}/`);
        console.log(`Please edit the 'folders.txt' file in the 'config' directory`);
        console.log(`to add or change the target image folders.`);
        console.log(`=========================================`);
    });
}

module.exports = {
    getImagesFromPath,
    VALID_EXTS,
    loadFolders,
    cachedConfig,
    setConfigFile,
    setConfigDir,
    getStateFilePath,
    readSavedConfigFiles,
    setBookmarksFile,
    ensureDbInitialized,
    server
};

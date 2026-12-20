const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_KEYFRAME_CACHE_SIZE = 200;
const MAX_CONCURRENT_EXTRACTIONS = 4;
const FFPROBE_TIMEOUT_MS = 30000;
const FFMPEG_TIMEOUT_MS = 20000;

const keyframeCache = new Map();
let activeExtractions = 0;
const extractionQueue = [];

function runWithLimit(fn) {
    return new Promise((resolve, reject) => {
        const execute = () => {
            activeExtractions++;
            Promise.resolve()
                .then(fn)
                .then(resolve, reject)
                .finally(() => {
                    activeExtractions--;
                    const next = extractionQueue.shift();
                    if (next) next();
                });
        };

        if (activeExtractions < MAX_CONCURRENT_EXTRACTIONS) {
            execute();
        } else {
            extractionQueue.push(execute);
        }
    });
}

function parseKeyframeTimestamps(output) {
    if (!output) return [];
    const seen = new Set();
    const timestamps = [];
    const lines = String(output).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].trim().replace(/,+$/, '');
        if (!trimmed || trimmed === 'N/A') continue;
        const val = parseFloat(trimmed);
        if (Number.isFinite(val) && val >= 0 && !seen.has(val)) {
            seen.add(val);
            timestamps.push(val);
        }
    }
    return timestamps;
}

function getKeyframes(filePath, cacheKey, mtimeMs) {
    if (cacheKey && keyframeCache.has(cacheKey)) {
        const entry = keyframeCache.get(cacheKey);
        if (entry.mtimeMs === mtimeMs && entry.timestamps.length > 0) {
            return Promise.resolve(entry.timestamps);
        }
    }

    return new Promise((resolve, reject) => {
        const args = [
            '-v', 'error',
            '-select_streams', 'v:0',
            '-skip_frame', 'nokey',
            '-show_entries', 'frame=best_effort_timestamp_time',
            '-of', 'csv=p=0',
            filePath
        ];

        execFile('ffprobe', args, { timeout: FFPROBE_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
            if (err) {
                reject(new Error(`ffprobe failed: ${stderr || err.message}`));
                return;
            }
            const timestamps = parseKeyframeTimestamps(stdout);
            if (timestamps.length === 0) {
                reject(new Error('No keyframes found in video'));
                return;
            }
            if (cacheKey) {
                if (keyframeCache.size >= MAX_KEYFRAME_CACHE_SIZE) {
                    const firstKey = keyframeCache.keys().next().value;
                    keyframeCache.delete(firstKey);
                }
                keyframeCache.set(cacheKey, { mtimeMs, timestamps });
            }
            resolve(timestamps);
        });
    });
}

function extractFrameBuffer(filePath, timestampSec) {
    return new Promise((resolve, reject) => {
        const args = [
            '-v', 'error',
            '-ss', String(timestampSec),
            '-i', filePath,
            '-frames:v', '1',
            '-q:v', '2',
            '-f', 'image2pipe',
            '-vcodec', 'mjpeg',
            'pipe:1'
        ];

        const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
        const stdoutChunks = [];
        const stderrChunks = [];
        let settled = false;

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                proc.kill('SIGKILL');
                reject(new Error('ffmpeg timed out'));
            }
        }, FFMPEG_TIMEOUT_MS);

        proc.stdout.on('data', (chunk) => stdoutChunks.push(chunk));
        proc.stderr.on('data', (chunk) => stderrChunks.push(chunk));

        proc.on('error', (err) => {
            clearTimeout(timer);
            if (!settled) {
                settled = true;
                reject(err);
            }
        });

        proc.on('close', (code) => {
            clearTimeout(timer);
            if (settled) return;
            settled = true;
            if (code !== 0) {
                const errMsg = Buffer.concat(stderrChunks).toString('utf8').trim();
                reject(new Error(`ffmpeg exited with code ${code}: ${errMsg}`));
                return;
            }
            const buffer = Buffer.concat(stdoutChunks);
            if (buffer.length === 0) {
                reject(new Error('ffmpeg produced empty output'));
                return;
            }
            resolve(buffer);
        });
    });
}

const sequentialIndexMap = new Map();

function normalizeKeyframeMode(mode) {
    return mode === 'sequential' ? 'sequential' : 'random';
}

function pickRandomKeyframe(timestamps) {
    if (!Array.isArray(timestamps) || timestamps.length === 0) {
        return null;
    }
    const idx = Math.floor(Math.random() * timestamps.length);
    return timestamps[idx];
}

function pickNextKeyframe(timestamps, cacheKey) {
    if (!Array.isArray(timestamps) || timestamps.length === 0) {
        return null;
    }
    const key = cacheKey || '__default__';
    const currentIdx = sequentialIndexMap.get(key) || 0;
    const safeIdx = currentIdx % timestamps.length;
    const chosen = timestamps[safeIdx];

    if (sequentialIndexMap.size >= MAX_KEYFRAME_CACHE_SIZE && !sequentialIndexMap.has(key)) {
        const firstKey = sequentialIndexMap.keys().next().value;
        sequentialIndexMap.delete(firstKey);
    }
    sequentialIndexMap.set(key, (safeIdx + 1) % timestamps.length);
    return chosen;
}

function pickKeyframe(timestamps, mode, cacheKey) {
    if (normalizeKeyframeMode(mode) === 'sequential') {
        return pickNextKeyframe(timestamps, cacheKey);
    }
    return pickRandomKeyframe(timestamps);
}

async function extractKeyframeFromFile(filePath, cacheKey, mtimeMs, mode = 'random') {
    const key = cacheKey || filePath;
    return runWithLimit(async () => {
        const timestamps = await getKeyframes(filePath, key, mtimeMs);
        const chosen = pickKeyframe(timestamps, mode, key);
        return extractFrameBuffer(filePath, chosen);
    });
}

async function extractKeyframeFromBuffer(videoBuffer, cacheKey, mtimeMs, mode = 'random') {
    return runWithLimit(async () => {
        const tempFilePath = path.join(os.tmpdir(), `imageflow-vf-${crypto.randomUUID()}.mp4`);
        try {
            await fs.promises.writeFile(tempFilePath, videoBuffer);
            const timestamps = await getKeyframes(tempFilePath, cacheKey, mtimeMs);
            const chosen = pickKeyframe(timestamps, mode, cacheKey);
            return await extractFrameBuffer(tempFilePath, chosen);
        } finally {
            fs.promises.unlink(tempFilePath).catch(() => {});
        }
    });
}

function extractRandomKeyframeFromFile(filePath, cacheKey, mtimeMs) {
    return extractKeyframeFromFile(filePath, cacheKey, mtimeMs, 'random');
}

function extractRandomKeyframeFromBuffer(videoBuffer, cacheKey, mtimeMs) {
    return extractKeyframeFromBuffer(videoBuffer, cacheKey, mtimeMs, 'random');
}

let cachedToolsAvailability = null;

function checkCommandAvailable(command) {
    return new Promise((resolve) => {
        execFile(command, ['-version'], { timeout: 5000 }, (err) => {
            resolve(!err);
        });
    });
}

async function checkVideoToolsAvailability(forceRefresh = false) {
    if (!forceRefresh && cachedToolsAvailability) {
        return cachedToolsAvailability;
    }
    const [ffmpeg, ffprobe] = await Promise.all([
        checkCommandAvailable('ffmpeg'),
        checkCommandAvailable('ffprobe')
    ]);
    cachedToolsAvailability = {
        available: ffmpeg && ffprobe,
        ffmpeg,
        ffprobe
    };
    return cachedToolsAvailability;
}

function clearKeyframeCache() {
    keyframeCache.clear();
    sequentialIndexMap.clear();
}

module.exports = {
    parseKeyframeTimestamps,
    normalizeKeyframeMode,
    pickRandomKeyframe,
    pickNextKeyframe,
    pickKeyframe,
    extractKeyframeFromFile,
    extractKeyframeFromBuffer,
    extractRandomKeyframeFromFile,
    extractRandomKeyframeFromBuffer,
    checkVideoToolsAvailability,
    checkCommandAvailable,
    clearKeyframeCache
};

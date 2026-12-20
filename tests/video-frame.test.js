const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');

const {
    parseKeyframeTimestamps,
    normalizeKeyframeMode,
    pickRandomKeyframe,
    pickNextKeyframe,
    extractRandomKeyframeFromFile,
    extractRandomKeyframeFromBuffer,
    checkVideoToolsAvailability,
    clearKeyframeCache
} = require('../server/video-frame.js');
const { isVideoKeyframeMode, getVideoKeyframeOrderMode, getVideoFrameUrl, resolveMediaDisplay, STORAGE_KEY_VIDEO_KEYFRAME, STORAGE_KEY_VIDEO_KEYFRAME_MODE } = require('../public/js/utils.js');
const { server, setConfigFile, loadFolders } = require('../server/server.js');

test('video-frame parser and selector', () => {
    const parsed = parseKeyframeTimestamps('0.000000\n2.500000,\nN/A\n\n2.500000\n5.125\n-1\n');
    assert.deepStrictEqual(parsed, [0, 2.5, 5.125]);

    assert.strictEqual(pickRandomKeyframe([]), null);
    const chosen = pickRandomKeyframe(parsed);
    assert.strictEqual(parsed.includes(chosen), true);

    assert.strictEqual(normalizeKeyframeMode('sequential'), 'sequential');
    assert.strictEqual(normalizeKeyframeMode('random'), 'random');
    assert.strictEqual(normalizeKeyframeMode('invalid'), 'random');
    assert.strictEqual(normalizeKeyframeMode(null), 'random');

    clearKeyframeCache();
    assert.strictEqual(pickNextKeyframe([], 'k1'), null);
    assert.strictEqual(pickNextKeyframe(parsed, 'k1'), 0);
    assert.strictEqual(pickNextKeyframe(parsed, 'k1'), 2.5);
    assert.strictEqual(pickNextKeyframe(parsed, 'k1'), 5.125);
    assert.strictEqual(pickNextKeyframe(parsed, 'k1'), 0); // loops back
    assert.strictEqual(pickNextKeyframe(parsed, 'k2'), 0); // independent per video key
    clearKeyframeCache();
});

test('frontend video keyframe URL helpers', () => {
    const url = '/image?path=C%3A%5Cvideos%5Csample.mp4';
    const frameUrl = getVideoFrameUrl(url, 'seed123');
    assert.strictEqual(frameUrl, '/video-frame?path=C%3A%5Cvideos%5Csample.mp4&mode=random&t=seed123');

    const seqFrameUrl = getVideoFrameUrl(url, 'seed456', 'sequential');
    assert.strictEqual(seqFrameUrl, '/video-frame?path=C%3A%5Cvideos%5Csample.mp4&mode=sequential&t=seed456');

    const imgUrl = '/image?path=C%3A%5Cimages%5Cphoto.jpg';
    assert.deepStrictEqual(resolveMediaDisplay(imgUrl, { keyframeMode: true, seed: 's' }), {
        isVideo: false,
        asKeyframe: false,
        renderAsVideo: false,
        src: imgUrl
    });

    assert.deepStrictEqual(resolveMediaDisplay(url, { keyframeMode: false, seed: 's' }), {
        isVideo: true,
        asKeyframe: false,
        renderAsVideo: true,
        src: url
    });

    assert.deepStrictEqual(resolveMediaDisplay(url, { keyframeMode: true, orderMode: 'sequential', seed: 's' }), {
        isVideo: true,
        asKeyframe: true,
        renderAsVideo: false,
        src: '/video-frame?path=C%3A%5Cvideos%5Csample.mp4&mode=sequential&t=s'
    });

    // isVideoKeyframeMode returns false when tools are marked unavailable
    const prevWindow = global.window;
    const prevStorage = global.localStorage;
    try {
        global.localStorage = {
            getItem: (k) => {
                if (k === STORAGE_KEY_VIDEO_KEYFRAME) return 'true';
                if (k === STORAGE_KEY_VIDEO_KEYFRAME_MODE) return 'sequential';
                return null;
            }
        };
        global.window = { imageflowVideoToolsAvailable: true };
        assert.strictEqual(isVideoKeyframeMode(), true);
        assert.strictEqual(getVideoKeyframeOrderMode(), 'sequential');
        global.window = { imageflowVideoToolsAvailable: false };
        assert.strictEqual(isVideoKeyframeMode(), false);
    } finally {
        global.window = prevWindow;
        global.localStorage = prevStorage;
    }
});

test('extracts random JPEG keyframe from mp4 file, zip entry, and /video-frame endpoint', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imageflow-vf-test-'));
    const videoPath = path.join(tmpDir, 'sample.mp4');
    const zipPath = path.join(tmpDir, 'videos.zip');
    const foldersConfigPath = path.join(tmpDir, 'folders.txt');
    let listeningServer = null;

    try {
        // Generate a tiny 2-second mp4 with keyframes every 1 second
        execFileSync('ffmpeg', [
            '-y', '-v', 'error',
            '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=10:duration=2',
            '-g', '10',
            '-keyint_min', '10',
            '-pix_fmt', 'yuv420p',
            videoPath
        ]);

        // Direct file extraction
        const fileFrame = await extractRandomKeyframeFromFile(videoPath, videoPath, fs.statSync(videoPath).mtimeMs);
        assert.ok(Buffer.isBuffer(fileFrame));
        assert.ok(fileFrame.length > 100);
        assert.strictEqual(fileFrame[0], 0xff);
        assert.strictEqual(fileFrame[1], 0xd8);

        // Buffer extraction (ZIP entry simulation)
        const zip = new AdmZip();
        zip.addLocalFile(videoPath);
        zip.writeZip(zipPath);
        const zipData = fs.readFileSync(videoPath);
        const bufFrame = await extractRandomKeyframeFromBuffer(zipData, `${zipPath}|sample.mp4`, fs.statSync(zipPath).mtimeMs);
        assert.ok(Buffer.isBuffer(bufFrame));
        assert.strictEqual(bufFrame[0], 0xff);
        assert.strictEqual(bufFrame[1], 0xd8);

        // HTTP endpoint test
        fs.writeFileSync(foldersConfigPath, tmpDir + '\n', 'utf-8');
        setConfigFile(foldersConfigPath);
        loadFolders();

        await new Promise((resolve) => {
            listeningServer = server.listen(0, '127.0.0.1', resolve);
        });
        const port = listeningServer.address().port;

        const httpGet = (reqPath) => new Promise((resolve, reject) => {
            http.get({ hostname: '127.0.0.1', port, path: reqPath }, (res) => {
                const chunks = [];
                res.on('data', c => chunks.push(c));
                res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
            }).on('error', reject);
        });

        const okRes = await httpGet(`/video-frame?path=${encodeURIComponent(videoPath)}`);
        assert.strictEqual(okRes.statusCode, 200);
        assert.strictEqual(okRes.headers['content-type'], 'image/jpeg');
        assert.strictEqual(okRes.body[0], 0xff);
        assert.strictEqual(okRes.body[1], 0xd8);

        const seqRes1 = await httpGet(`/video-frame?path=${encodeURIComponent(videoPath)}&mode=sequential`);
        const seqRes2 = await httpGet(`/video-frame?path=${encodeURIComponent(videoPath)}&mode=sequential`);
        assert.strictEqual(seqRes1.statusCode, 200);
        assert.strictEqual(seqRes2.statusCode, 200);
        assert.strictEqual(seqRes1.headers['content-type'], 'image/jpeg');
        assert.strictEqual(seqRes2.headers['content-type'], 'image/jpeg');
        assert.strictEqual(seqRes1.body[0], 0xff);
        assert.strictEqual(seqRes1.body[1], 0xd8);
        assert.strictEqual(seqRes2.body[0], 0xff);
        assert.strictEqual(seqRes2.body[1], 0xd8);

        const zipRes = await httpGet(`/video-frame?path=${encodeURIComponent(`${zipPath}|sample.mp4`)}`);
        assert.strictEqual(zipRes.statusCode, 200);
        assert.strictEqual(zipRes.headers['content-type'], 'image/jpeg');
        assert.strictEqual(zipRes.body[0], 0xff);
        assert.strictEqual(zipRes.body[1], 0xd8);

        const denyRes = await httpGet(`/video-frame?path=${encodeURIComponent(path.join(tmpDir, 'not-video.jpg'))}`);
        assert.strictEqual(denyRes.statusCode, 403);

        const toolsStatus = await checkVideoToolsAvailability();
        assert.strictEqual(toolsStatus.available, true);
        assert.strictEqual(toolsStatus.ffmpeg, true);
        assert.strictEqual(toolsStatus.ffprobe, true);

        const toolsRes = await httpGet('/api/video-tools');
        assert.strictEqual(toolsRes.statusCode, 200);
        assert.deepStrictEqual(JSON.parse(toolsRes.body.toString('utf8')), {
            available: true,
            ffmpeg: true,
            ffprobe: true
        });
    } finally {
        clearKeyframeCache();
        if (listeningServer) {
            await new Promise((resolve) => listeningServer.close(resolve));
        }
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

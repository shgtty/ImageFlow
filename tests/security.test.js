const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { isPathInside } = require('../server/utils.js');
const { server, setConfigDir } = require('../server/server.js');

test('Path Traversal protection logic', async (t) => {
    const publicDir = path.resolve('/app/public');

    await t.test('allows files inside public directory', () => {
        assert.strictEqual(isPathInside(publicDir, '/app/public/index.html'), true);
        assert.strictEqual(isPathInside(publicDir, '/app/public/js/script.js'), true);
    });

    await t.test('allows the public directory itself', () => {
        assert.strictEqual(isPathInside(publicDir, '/app/public'), true);
        assert.strictEqual(isPathInside(publicDir, '/app/public/'), true);
    });

    await t.test('denies files in similarly named directories (path traversal attack vector)', () => {
        assert.strictEqual(isPathInside(publicDir, '/app/publicsecret'), false);
        assert.strictEqual(isPathInside(publicDir, '/app/public-private/file.txt'), false);
    });

    await t.test('denies files outside the public directory', () => {
        assert.strictEqual(isPathInside(publicDir, '/app/etc/passwd'), false);
        assert.strictEqual(isPathInside(publicDir, '/app/home/user/.ssh/id_rsa'), false);
    });

    await t.test('handles root directory correctly', () => {
        const rootDir = path.resolve('/');
        assert.strictEqual(isPathInside(rootDir, '/etc/passwd'), true);
        assert.strictEqual(isPathInside(rootDir, '/'), true);
    });

    await t.test('handles relative baseDir correctly', () => {
        // Mocking a relative base directory scenario
        const relativeBase = './public';
        const absoluteBase = path.resolve(relativeBase);
        assert.strictEqual(isPathInside(relativeBase, path.join(absoluteBase, 'index.html')), true);
    });
});

test('Config File Path Traversal protection', async (t) => {
    const configDir = path.resolve('/app/config');

    await t.test('allows files inside config directory', () => {
        assert.strictEqual(isPathInside(configDir, '/app/config/folders.txt'), true);
        assert.strictEqual(isPathInside(configDir, '/app/config/custom.txt'), true);
    });

    await t.test('denies files outside the config directory', () => {
        assert.strictEqual(isPathInside(configDir, '/app/secret.txt'), false);
        assert.strictEqual(isPathInside(configDir, '/app/config/../secret.txt'), false);
        assert.strictEqual(isPathInside(configDir, '/etc/passwd'), false);
    });
});

test('CORS and cross-origin POST protection', async (t) => {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    const sendRequest = (reqPath, method = 'GET', headers = {}, body = null) => new Promise((resolve, reject) => {
        const req = http.request({
            hostname: '127.0.0.1',
            port,
            path: reqPath,
            method,
            headers
        }, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body: data }));
        });
        req.on('error', reject);
        if (body !== null) req.write(body);
        req.end();
    });

    try {
        await t.test('does not send wildcard Access-Control-Allow-Origin header', async () => {
            const res = await sendRequest('/api/video-tools', 'GET', { Origin: 'https://evil.example' });
            assert.strictEqual(res.headers['access-control-allow-origin'], undefined);
        });

        await t.test('blocks cross-origin POST requests with 403', async () => {
            const body = JSON.stringify({ action: 'clear' });
            const res = await sendRequest('/api/bookmarks', 'POST', {
                Origin: 'https://evil.example',
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            }, body);
            assert.strictEqual(res.statusCode, 403);
        });

        await t.test('rejects malformed Origin with 403', async () => {
            const body = JSON.stringify({ text: 'test' });
            const res = await sendRequest('/api/include-file', 'POST', {
                Origin: 'not-a-valid-url',
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            }, body);
            assert.strictEqual(res.statusCode, 403);
        });

        await t.test('allows same-origin POST requests', async () => {
            const body = JSON.stringify({});
            const res = await sendRequest('/api/bookmarks', 'POST', {
                Origin: `http://127.0.0.1:${port}`,
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            }, body);
            assert.notStrictEqual(res.statusCode, 403);
        });
    } finally {
        await new Promise((resolve) => server.close(resolve));
    }
});

test('Config file APIs restrict access to .txt files', async (t) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'imageflow-cfg-test-'));
    const txtFile = path.join(tempDir, 'folders.txt');
    const csvFile = path.join(tempDir, 'bookmarks.csv');
    const stateFile = path.join(tempDir, '.last_config_gallery.state');
    fs.writeFileSync(txtFile, '# test\n', 'utf8');
    fs.writeFileSync(csvFile, 'a,b,c\n', 'utf8');
    fs.writeFileSync(stateFile, '["folders.txt"]', 'utf8');

    setConfigDir(tempDir);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    const sendRequest = (reqPath, method = 'GET', body = null) => new Promise((resolve, reject) => {
        const headers = {};
        if (body !== null) {
            headers['Content-Type'] = 'application/json';
            headers['Content-Length'] = Buffer.byteLength(body);
        }
        const req = http.request({
            hostname: '127.0.0.1',
            port,
            path: reqPath,
            method,
            headers
        }, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
        });
        req.on('error', reject);
        if (body !== null) req.write(body);
        req.end();
    });

    try {
        await t.test('allows reading and writing .txt config files', async () => {
            const getRes = await sendRequest('/api/config-file-content?file=folders.txt');
            assert.strictEqual(getRes.statusCode, 200);
            assert.strictEqual(JSON.parse(getRes.body).content, '# test\n');

            const postRes = await sendRequest('/api/config-file-content', 'POST', JSON.stringify({
                file: 'folders.txt',
                content: '# updated\n'
            }));
            assert.strictEqual(postRes.statusCode, 200);
            assert.strictEqual(fs.readFileSync(txtFile, 'utf8'), '# updated\n');
        });

        await t.test('rejects non-.txt files in GET/POST /api/config-file-content', async () => {
            const getCsv = await sendRequest('/api/config-file-content?file=bookmarks.csv');
            assert.strictEqual(getCsv.statusCode, 400);

            const getState = await sendRequest('/api/config-file-content?file=.last_config_gallery.state');
            assert.strictEqual(getState.statusCode, 400);

            const postCsv = await sendRequest('/api/config-file-content', 'POST', JSON.stringify({
                file: 'bookmarks.csv',
                content: 'overwritten'
            }));
            assert.strictEqual(postCsv.statusCode, 400);
            assert.strictEqual(fs.readFileSync(csvFile, 'utf8'), 'a,b,c\n');
        });

        await t.test('rejects non-.txt files in POST /api/set-config-file', async () => {
            const res = await sendRequest('/api/set-config-file', 'POST', JSON.stringify({
                files: ['bookmarks.csv', '.last_config_gallery.state']
            }));
            assert.strictEqual(res.statusCode, 400);
        });
    } finally {
        setConfigDir(null);
        await new Promise((resolve) => server.close(resolve));
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});

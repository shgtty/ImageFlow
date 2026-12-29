const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function createScrollAnchorHarness() {
    const windowListeners = new Map();
    const documentListeners = new Map();
    const store = new Map();
    let rafQueue = [];

    const layoutState = {
        innerWidth: 1920,
        innerHeight: 1080,
        scrollY: 0,
        colCount: 2,
        // 各画像の「アスペクト比 (h / w)」を保持
        items: []
    };

    function createClassList() {
        const set = new Set();
        return {
            add: (c) => set.add(c),
            remove: (c) => set.delete(c),
            contains: (c) => set.has(c)
        };
    }

    function createStyle() {
        const props = new Map();
        return {
            setProperty: (k, v) => props.set(k, String(v)),
            getPropertyValue: (k) => props.get(k) || ''
        };
    }

    function getItemRect(el) {
        const idx = parseInt(el.dataset.index, 10);
        const colWidth = layoutState.innerWidth / layoutState.colCount;
        // 単純な2列均等配置でトップ座標を算出
        const colIndex = idx % layoutState.colCount;
        let topDoc = 20;
        for (let i = colIndex; i < idx; i += layoutState.colCount) {
            const prev = layoutState.items[i];
            if (prev) topDoc += colWidth * prev.aspectRatio;
        }
        const curr = layoutState.items[idx];
        const height = curr ? colWidth * curr.aspectRatio : colWidth;
        const top = topDoc - layoutState.scrollY;
        return {
            top,
            bottom: top + height,
            left: colIndex * colWidth,
            right: (colIndex + 1) * colWidth,
            width: colWidth,
            height
        };
    }

    function createElement(tag) {
        const children = [];
        const el = {
            tagName: tag.toUpperCase(),
            className: '',
            classList: createClassList(),
            dataset: {},
            style: createStyle(),
            children,
            innerHTML: '',
            src: '',
            alt: '',
            naturalWidth: 1000,
            naturalHeight: 1500,
            get offsetWidth() {
                return el.className === 'gallery-col'
                    ? layoutState.innerWidth / layoutState.colCount
                    : layoutState.innerWidth;
            },
            appendChild(child) {
                children.push(child);
                child.parentNode = el;
                return child;
            },
            contains(target) {
                if (target === el) return true;
                return children.some((c) => c === target || (c.contains && c.contains(target)));
            },
            addEventListener() {},
            removeEventListener() {},
            querySelector(sel) {
                if (sel === 'img') {
                    return children.find((c) => c.tagName === 'IMG') || null;
                }
                return null;
            },
            getBoundingClientRect() {
                if (typeof el.className === 'string' && el.className.includes('image-wrapper')) {
                    return getItemRect(el);
                }
                return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 };
            }
        };
        return el;
    }

    const galleryEl = createElement('div');
    Object.defineProperty(galleryEl, 'innerHTML', {
        get() { return ''; },
        set(v) {
            if (v === '') galleryEl.children.length = 0;
        }
    });
    const speedEl = createElement('div');

    const localStorage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k)
    };

    const scrollByCalls = [];

    const windowObj = {
        get innerWidth() { return layoutState.innerWidth; },
        get innerHeight() { return layoutState.innerHeight; },
        get scrollY() { return layoutState.scrollY; },
        addEventListener(type, fn) {
            if (!windowListeners.has(type)) windowListeners.set(type, new Set());
            windowListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            const set = windowListeners.get(type);
            if (set) set.delete(fn);
        },
        scrollBy({ top = 0 }) {
            scrollByCalls.push(top);
            layoutState.scrollY = Math.max(0, layoutState.scrollY + top);
        }
    };

    const documentObj = {
        documentElement: {
            get scrollHeight() {
                const colWidth = layoutState.innerWidth / layoutState.colCount;
                const perCol = Math.ceil(layoutState.items.length / layoutState.colCount);
                return 20 + perCol * colWidth * 1.5;
            }
        },
        getElementById(id) {
            if (id === 'gallery') return galleryEl;
            if (id === 'speed-indicator') return speedEl;
            return null;
        },
        createElement,
        addEventListener(type, fn) {
            if (!documentListeners.has(type)) documentListeners.set(type, new Set());
            documentListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            const set = documentListeners.get(type);
            if (set) set.delete(fn);
        }
    };

    const context = {
        console,
        Math,
        parseInt,
        parseFloat,
        isNaN,
        Array,
        Map,
        Set,
        Object,
        setTimeout: (fn) => { fn(); return 0; },
        clearTimeout: () => {},
        requestAnimationFrame: (fn) => {
            rafQueue.push(fn);
            return rafQueue.length;
        },
        localStorage,
        document: documentObj,
        window: windowObj,
        isVideoUrl: () => false,
        getFilename: (url) => url.split('/').pop()
    };

    const code = fs.readFileSync(
        path.join(__dirname, '..', 'public', 'js', 'gallery-view.js'),
        'utf8'
    );
    vm.runInNewContext(code + '\nthis.GalleryView = GalleryView;', context);

    function createAndEnter(count, aspectRatio = 1.5) {
        const createdImgs = [];
        const origCreateElement = documentObj.createElement;
        documentObj.createElement = (tag) => {
            const el = origCreateElement(tag);
            if (tag === 'img') createdImgs.push(el);
            return el;
        };

        layoutState.items = Array.from({ length: count }, (_, i) => ({
            url: `/images/${i}.jpg`,
            aspectRatio
        }));
        const urls = layoutState.items.map((it) => it.url);
        context.GalleryView.init();
        context.GalleryView.enter(urls, 0);
        documentObj.createElement = origCreateElement;

        createdImgs.forEach((img) => {
            img.naturalWidth = 1000;
            img.naturalHeight = Math.round(1000 * aspectRatio);
            if (typeof img.onload === 'function') img.onload();
        });
    }

    function emitWindow(type) {
        const set = windowListeners.get(type);
        if (!set) return;
        for (const fn of set) fn();
    }

    function emitDocument(type) {
        const set = documentListeners.get(type);
        if (!set) return;
        for (const fn of set) fn();
    }

    function flushRaf() {
        const pending = rafQueue;
        rafQueue = [];
        pending.forEach((fn) => fn());
    }

    return {
        GalleryView: context.GalleryView,
        layoutState,
        galleryEl,
        scrollByCalls,
        windowListeners,
        documentListeners,
        createAndEnter,
        emitWindow,
        emitDocument,
        flushRaf,
        getItemRect
    };
}

test('GalleryView restores anchor position when exiting fullscreen to a narrower window', () => {
    const h = createScrollAnchorHarness();
    h.createAndEnter(20, 1.5); // 2 columns, each image height = colWidth * 1.5

    // フルスクリーン (1920x1080): colWidth = 960, imageHeight = 1440
    // index 6 (col 0, row 3) の上端 = 20 + 3 * 1440 = 4340
    // index 6 の 35% の位置を画面中央 (540px) に合わせる
    const targetDocY = 4340 + 1440 * 0.35;
    h.layoutState.scrollY = targetDocY - h.layoutState.innerHeight / 2;
    h.GalleryView.captureScrollAnchor();

    // ウィンドウ表示 (1280x720) に切り替え
    h.layoutState.innerWidth = 1280;
    h.layoutState.innerHeight = 720;
    h.emitDocument('fullscreenchange');
    h.flushRaf();
    h.flushRaf();

    // 新サイズ: colWidth = 640, imageHeight = 960
    // index 6 の上端 = 20 + 3 * 960 = 2900
    // 期待される画面中央のドキュメントY = 2900 + 960 * 0.35 = 3236
    const expectedScrollY = 2900 + 960 * 0.35 - 720 / 2;
    assert.ok(
        Math.abs(h.layoutState.scrollY - expectedScrollY) < 1,
        `expected scrollY ~${expectedScrollY}, got ${h.layoutState.scrollY}`
    );
});

test('GalleryView restores anchor position when entering fullscreen to a wider window', () => {
    const h = createScrollAnchorHarness();
    h.layoutState.innerWidth = 1280;
    h.layoutState.innerHeight = 720;
    h.createAndEnter(20, 1.5);

    // index 6 の 60% の位置を画面中央 (360px) に合わせる
    const targetDocY = 20 + 3 * 960 + 960 * 0.6;
    h.layoutState.scrollY = targetDocY - 720 / 2;
    h.GalleryView.captureScrollAnchor();

    // フルスクリーン (1920x1080) に拡大
    h.layoutState.innerWidth = 1920;
    h.layoutState.innerHeight = 1080;
    h.emitWindow('resize');
    h.flushRaf();
    h.flushRaf();

    const expectedScrollY = 20 + 3 * 1440 + 1440 * 0.6 - 1080 / 2;
    assert.ok(
        Math.abs(h.layoutState.scrollY - expectedScrollY) < 1,
        `expected scrollY ~${expectedScrollY}, got ${h.layoutState.scrollY}`
    );
});

test('GalleryView ignores scroll-triggered anchor overwrite during viewport resize', () => {
    const h = createScrollAnchorHarness();
    h.createAndEnter(20, 1.5);

    // index 6 の 40% の位置を画面中央に合わせる
    h.layoutState.scrollY = 20 + 3 * 1440 + 1440 * 0.4 - 540;
    h.GalleryView.captureScrollAnchor();

    // サイズ変更直後に scroll イベントが先に発火しても上書きしない
    h.layoutState.innerWidth = 1280;
    h.layoutState.innerHeight = 720;
    h.emitWindow('scroll');
    h.flushRaf();

    h.emitWindow('resize');
    h.flushRaf();
    h.flushRaf();

    const expectedScrollY = 20 + 3 * 960 + 960 * 0.4 - 360;
    assert.ok(
        Math.abs(h.layoutState.scrollY - expectedScrollY) < 1,
        `expected scrollY ~${expectedScrollY}, got ${h.layoutState.scrollY}`
    );
});

test('GalleryView does not scroll away from top when resizing at scrollY === 0', () => {
    const h = createScrollAnchorHarness();
    h.createAndEnter(20, 1.5);

    h.layoutState.scrollY = 0;
    h.GalleryView.captureScrollAnchor();

    h.layoutState.innerWidth = 1280;
    h.layoutState.innerHeight = 720;
    h.emitDocument('fullscreenchange');
    h.flushRaf();
    h.flushRaf();

    assert.strictEqual(h.layoutState.scrollY, 0);
    assert.strictEqual(h.scrollByCalls.length, 0);
});

test('GalleryView cleans up resize and fullscreenchange listeners on exit', () => {
    const h = createScrollAnchorHarness();
    h.createAndEnter(10, 1.5);

    assert.strictEqual(h.windowListeners.get('resize').size, 1);
    assert.strictEqual(h.documentListeners.get('fullscreenchange').size, 1);

    h.GalleryView.exit();

    assert.strictEqual(h.windowListeners.get('resize').size, 0);
    assert.strictEqual(h.documentListeners.get('fullscreenchange').size, 0);
});

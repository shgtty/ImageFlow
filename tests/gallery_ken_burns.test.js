const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadGalleryView({ storageInit = {} } = {}) {
    const store = new Map(Object.entries(storageInit));
    const localStorage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
        removeItem: (k) => store.delete(k)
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

    const createdElements = [];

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
            offsetWidth: 400,
            textContent: '',
            src: '',
            alt: '',
            appendChild(child) {
                children.push(child);
                return child;
            },
            addEventListener() {},
            removeEventListener() {},
            querySelector(sel) {
                if (sel === 'img') {
                    return children.find((c) => c.tagName === 'IMG') || null;
                }
                return null;
            }
        };
        createdElements.push(el);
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

    const context = {
        console,
        Math,
        parseInt,
        parseFloat,
        isNaN,
        Array,
        Map,
        Set,
        setTimeout: (fn) => { fn(); return 0; },
        clearTimeout: () => {},
        requestAnimationFrame: () => 0,
        localStorage,
        document: {
            documentElement: { scrollHeight: 4000 },
            getElementById: (id) => {
                if (id === 'gallery') return galleryEl;
                if (id === 'speed-indicator') return speedEl;
                return null;
            },
            createElement
        },
        window: {
            innerHeight: 800,
            innerWidth: 800,
            scrollY: 0,
            addEventListener: () => {},
            removeEventListener: () => {},
            scrollBy: () => {},
            updateCursorTooltipContent: undefined
        },
        isVideoUrl: (url) => url.endsWith('.mp4'),
        getFilename: (url) => url.split('/').pop()
    };

    const code = fs.readFileSync(
        path.join(__dirname, '..', 'public', 'js', 'gallery-view.js'),
        'utf8'
    );
    vm.runInNewContext(code + '\nthis.GalleryView = GalleryView;', context);

    return {
        GalleryView: context.GalleryView,
        galleryEl,
        createdElements,
        store
    };
}

test('GalleryView Ken Burns defaults to disabled and loads from localStorage', () => {
    const env = loadGalleryView();
    env.GalleryView.init();
    assert.strictEqual(env.GalleryView.isKenBurnsEnabled, false);
    assert.strictEqual(env.GalleryView.kenBurnsStrength, 15);
    assert.strictEqual(env.galleryEl.classList.contains('ken-burns-enabled'), false);
    assert.strictEqual(env.galleryEl.style.getPropertyValue('--kb-s'), '0.150');
    assert.strictEqual(env.galleryEl.style.getPropertyValue('--kb-speed-factor'), '1.000');

    const envEnabled = loadGalleryView({
        storageInit: {
            imageflow_gallery_ken_burns: 'true',
            imageflow_gallery_ken_burns_strength: '25'
        }
    });
    envEnabled.GalleryView.init();
    assert.strictEqual(envEnabled.GalleryView.isKenBurnsEnabled, true);
    assert.strictEqual(envEnabled.GalleryView.kenBurnsStrength, 25);
    assert.strictEqual(envEnabled.galleryEl.classList.contains('ken-burns-enabled'), true);
    assert.strictEqual(envEnabled.galleryEl.style.getPropertyValue('--kb-s'), '0.250');
    assert.ok(parseFloat(envEnabled.galleryEl.style.getPropertyValue('--kb-speed-factor')) < 1);
});

test('GalleryView Ken Burns clamps strength between 5 and 30 and updates CSS variable', () => {
    const env = loadGalleryView();
    env.GalleryView.init();
    env.GalleryView.setKenBurnsStrength(1);
    assert.strictEqual(env.GalleryView.kenBurnsStrength, 5);
    assert.strictEqual(env.galleryEl.style.getPropertyValue('--kb-s'), '0.050');
    assert.strictEqual(env.galleryEl.style.getPropertyValue('--kb-speed-factor'), '1.400');

    env.GalleryView.setKenBurnsStrength(50);
    assert.strictEqual(env.GalleryView.kenBurnsStrength, 30);
    assert.strictEqual(env.galleryEl.style.getPropertyValue('--kb-s'), '0.300');
    assert.strictEqual(env.galleryEl.style.getPropertyValue('--kb-speed-factor'), '0.450');

    env.GalleryView.setKenBurnsEnabled(true);
    assert.strictEqual(env.galleryEl.classList.contains('ken-burns-enabled'), true);
    assert.strictEqual(env.store.get('imageflow_gallery_ken_burns'), 'true');

    env.GalleryView.setKenBurnsEnabled(false);
    assert.strictEqual(env.galleryEl.classList.contains('ken-burns-enabled'), false);
    assert.strictEqual(env.store.get('imageflow_gallery_ken_burns'), 'false');
});

test('GalleryView assigns Ken Burns classes and vars to images only (not videos)', () => {
    const env = loadGalleryView();
    env.GalleryView.init();
    env.GalleryView.setKenBurnsEnabled(true);
    env.GalleryView.enter(['a.jpg', 'b.mp4'], 0);

    const imgs = env.createdElements.filter((el) => el.tagName === 'IMG');
    const vids = env.createdElements.filter((el) => el.tagName === 'VIDEO');
    assert.ok(imgs.length > 0);
    assert.ok(vids.length > 0);

    for (const img of imgs) {
        const hasPreset = [0, 1, 2, 3].some((n) => img.classList.contains(`kb-preset-${n}`));
        assert.strictEqual(hasPreset, true);
        assert.match(img.style.getPropertyValue('--kb-duration'), /^\d+s$/);
        assert.match(img.style.getPropertyValue('--kb-delay'), /^-?\d+s$/);
    }

    for (const vid of vids) {
        const hasPreset = [0, 1, 2, 3].some((n) => vid.classList.contains(`kb-preset-${n}`));
        assert.strictEqual(hasPreset, false);
        assert.strictEqual(vid.style.getPropertyValue('--kb-duration'), '');
    }
});

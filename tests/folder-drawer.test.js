const test = require('node:test');
const assert = require('node:assert');
const utils = require('../public/js/utils.js');
global.getFolderPath = utils.getFolderPath;
global.getFolderDisplayName = utils.getFolderDisplayName;
global.isVideoUrl = utils.isVideoUrl;

const FolderDrawer = require('../public/js/folder-drawer.js');

test('FolderDrawer.extractFolders', async (t) => {
    await t.test('returns empty array when imageUrls is empty or null', () => {
        assert.deepStrictEqual(FolderDrawer.extractFolders([]), []);
        assert.deepStrictEqual(FolderDrawer.extractFolders(null), []);
    });

    await t.test('groups normal directory images and calculates count and first image', () => {
        const imageUrls = [
            '/image?path=C%3A%5CPhotos%5CVacation%5Cphoto1.jpg',
            '/image?path=C%3A%5CPhotos%5CVacation%5Cphoto2.jpg',
            '/image?path=C%3A%5CPhotos%5CVacation%5Cphoto3.jpg',
            '/image?path=C%3A%5CPhotos%5CFamily%5Cpic1.png'
        ];

        const folders = FolderDrawer.extractFolders(imageUrls);
        assert.strictEqual(folders.length, 2);

        // Vacation folder
        const vacation = folders.find(f => f.displayName === 'Vacation');
        assert.ok(vacation);
        assert.strictEqual(vacation.count, 3);
        assert.strictEqual(vacation.firstImageUrl, imageUrls[0]);
        assert.strictEqual(vacation.firstIndex, 0);
        assert.strictEqual(vacation.isZip, false);

        // Family folder
        const family = folders.find(f => f.displayName === 'Family');
        assert.ok(family);
        assert.strictEqual(family.count, 1);
        assert.strictEqual(family.firstImageUrl, imageUrls[3]);
        assert.strictEqual(family.firstIndex, 3);
        assert.strictEqual(family.isZip, false);
    });

    await t.test('correctly handles ZIP files and ZIP subfolders', () => {
        const imageUrls = [
            '/image?path=C%3A%5CArchives%5CArchive.zip%7Cphoto1.jpg',
            '/image?path=C%3A%5CArchives%5CArchive.zip%7Cphoto2.jpg',
            '/image?path=C%3A%5CArchives%5CArchive.zip%7Csubfolder%2Fimg1.png',
            '/image?path=C%3A%5CArchives%5CArchive.zip%7Csubfolder%2Fimg2.png'
        ];

        const folders = FolderDrawer.extractFolders(imageUrls);
        assert.strictEqual(folders.length, 2);

        // ZIP root
        const zipRoot = folders.find(f => f.displayName === 'Archive.zip');
        assert.ok(zipRoot);
        assert.strictEqual(zipRoot.count, 2);
        assert.strictEqual(zipRoot.isZip, true);
        assert.strictEqual(zipRoot.firstIndex, 0);

        // ZIP subfolder
        const zipSub = folders.find(f => f.displayName.includes('subfolder'));
        assert.ok(zipSub);
        assert.strictEqual(zipSub.count, 2);
        assert.strictEqual(zipSub.isZip, true);
        assert.strictEqual(zipSub.firstIndex, 2);
    });
});

test('FolderDrawer focus release on item selection and close', async (t) => {
    function createMockElement(tagName = 'div') {
        const listeners = {};
        const attributes = {};
        const classes = new Set();
        const children = [];
        return {
            tagName: tagName.toUpperCase(),
            dataset: {},
            style: {},
            children,
            classList: {
                add: (c) => classes.add(c),
                remove: (c) => classes.delete(c),
                contains: (c) => classes.has(c)
            },
            addEventListener: (type, fn) => {
                if (!listeners[type]) listeners[type] = [];
                listeners[type].push(fn);
            },
            dispatchEvent: (type, eventObj = {}) => {
                const ev = {
                    stopPropagation: () => {},
                    preventDefault: () => {},
                    ...eventObj
                };
                (listeners[type] || []).forEach(fn => fn(ev));
            },
            setAttribute: (k, v) => { attributes[k] = v; },
            getAttribute: (k) => attributes[k],
            appendChild: (child) => { children.push(child); return child; },
            querySelectorAll: () => [],
            querySelector: () => null,
            contains: (el) => el === this || children.includes(el),
            blurCalled: 0,
            blur() {
                this.blurCalled++;
                if (global.document.activeElement === this) {
                    global.document.activeElement = null;
                }
            },
            focus() {
                global.document.activeElement = this;
            },
            set innerHTML(val) {
                if (val === '') children.length = 0;
            }
        };
    }

    const prevDocument = global.document;
    const prevLocalStorage = global.localStorage;
    const prevCSS = global.CSS;

    const drawerEl = createMockElement('aside');
    const listEl = createMockElement('div');
    const pinBtn = createMockElement('button');
    const closeBtn = createMockElement('button');
    const folderCountBadge = createMockElement('span');

    // Make drawerEl.contains check listEl children as well
    drawerEl.contains = (el) => el === drawerEl || el === pinBtn || el === closeBtn || listEl.children.includes(el);

    global.CSS = { escape: (s) => s };
    global.localStorage = {
        getItem: () => 'true', // pinned so we can test focus release even when drawer stays open
        setItem: () => {}
    };

    global.document = {
        activeElement: null,
        getElementById: (id) => {
            if (id === 'folder-drawer') return drawerEl;
            if (id === 'folder-drawer-list') return listEl;
            if (id === 'drawer-pin-btn') return pinBtn;
            if (id === 'drawer-close-btn') return closeBtn;
            if (id === 'drawer-folder-count') return folderCountBadge;
            return null;
        },
        addEventListener: () => {},
        createDocumentFragment: () => {
            const fragChildren = [];
            return {
                appendChild: (c) => fragChildren.push(c),
                get _children() { return fragChildren; }
            };
        },
        createElement: (tag) => createMockElement(tag)
    };
    listEl.appendChild = (frag) => {
        if (frag && frag._children) {
            listEl.children.push(...frag._children);
        } else {
            listEl.children.push(frag);
        }
    };

    try {
        // Re-require fresh instance with mocked globals
        delete require.cache[require.resolve('../public/js/folder-drawer.js')];
        const FreshDrawer = require('../public/js/folder-drawer.js');

        let jumpCount = 0;
        FreshDrawer.init({ onJump: () => { jumpCount++; } });
        FreshDrawer.setImages(['/image?path=C%3A%5CPhotos%5CVacation%5Cphoto1.jpg']);

        assert.strictEqual(listEl.children.length, 1);
        const item = listEl.children[0];

        // Simulate focus landing on the item when clicked, then click handler firing
        item.focus();
        assert.strictEqual(global.document.activeElement, item);
        item.dispatchEvent('click');

        assert.strictEqual(jumpCount, 1);
        assert.strictEqual(item.blurCalled, 1);
        assert.strictEqual(global.document.activeElement, null);

        // Simulate keyboard Enter/Space activation also releasing focus
        item.focus();
        item.dispatchEvent('keydown', { key: ' ' });
        assert.strictEqual(jumpCount, 2);
        assert.strictEqual(item.blurCalled, 2);
        assert.strictEqual(global.document.activeElement, null);

        // Simulate force close releasing any remaining focus inside the drawer
        FreshDrawer.open();
        pinBtn.focus();
        assert.strictEqual(global.document.activeElement, pinBtn);
        FreshDrawer.close(true);
        assert.strictEqual(pinBtn.blurCalled, 1);
        assert.strictEqual(global.document.activeElement, null);
    } finally {
        global.document = prevDocument;
        global.localStorage = prevLocalStorage;
        global.CSS = prevCSS;
        delete require.cache[require.resolve('../public/js/folder-drawer.js')];
    }
});

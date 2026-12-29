/**
 * ImageFlow Main Controller
 * Orchestrates mode selection and common UI.
 */
document.addEventListener('DOMContentLoaded', () => {
    // --- Common Elements ---
    // --- Common Elements ---
    const reloadBtn = document.getElementById('reloadBtn');
    const modeBtn = document.getElementById('modeBtn');
    const sortBtn = document.getElementById('sortBtn');
    const sortIcon = document.getElementById('sortIcon');
    const fullscreenBtn = document.getElementById('fullscreenBtn');
    const fullscreenIcon = document.getElementById('fullscreenIcon');
    const includeToggleBtn = document.getElementById('includeToggleBtn');
    const includeToggleIcon = document.getElementById('includeToggleIcon');
    const colorModeBtn = document.getElementById('colorModeBtn');
    const cursorTooltipBtn = document.getElementById('cursorTooltipBtn');
    const cursorTooltipIcon = document.getElementById('cursorTooltipIcon');
    const cursorTooltip = document.getElementById('cursor-tooltip');
    
    // File selection UI elements
    const fileSelectBtn = document.getElementById('fileSelectBtn');
    const fileSelectBtnWrapper = document.getElementById('fileSelectBtnWrapper');
    const fileSelectModal = document.getElementById('file-select-modal');
    const closeFileModal = document.getElementById('close-file-modal');
    const fileListContainer = document.getElementById('file-list');
    const applyFileModal = document.getElementById('apply-file-modal');
    const configFilterInput = document.getElementById('config-filter-input');
    const uncheckAllConfig = document.getElementById('uncheck-all-config');
    const clearConfigFilter = document.getElementById('clear-config-filter');
    const configSelectError = document.getElementById('config-select-error');
    const selectedFilesContainer = document.getElementById('selected-files-container');

    // Filter modal UI elements
    const filterModal = document.getElementById('filter-modal');
    const filterGlobalEnable = document.getElementById('filter-global-enable');
    const filterModeRadios = document.getElementsByName('filter-mode');
    const filterNewWord = document.getElementById('filter-new-word');
    const filterAddBtn = document.getElementById('filter-add-btn');
    const filterList = document.getElementById('filter-list');
    const closeFilterModalBtn = document.getElementById('close-filter-modal');
    const saveFilterModalBtn = document.getElementById('save-filter-modal');

    // Bookmark modal UI elements
    const bookmarkModal = document.getElementById('bookmark-modal');
    const closeBookmarkModalBtn = document.getElementById('close-bookmark-modal');
    const bookmarkListContainer = document.getElementById('bookmark-list');
    const openBookmarkBtn = document.getElementById('open-bookmark-btn');

    // Gallery specific control buttons
    const scrollUpBtn = document.getElementById('scrollUpBtn');
    const scrollDownBtn = document.getElementById('scrollDownBtn');
    const stopBtn = document.getElementById('stopBtn');
    const colMinusBtn = document.getElementById('colMinusBtn');
    const colPlusBtn = document.getElementById('colPlusBtn');

    // Dual-View specific control buttons
    const dirBtn = document.getElementById('dirBtn');
    const dirBtnWrapper = document.getElementById('dirBtnWrapper');
    const dirIcon = document.getElementById('dirIcon');
    const seekbar = document.getElementById('seekbar');
    const seekbarInfo = document.getElementById('seekbar-info');
    const seekbarContainer = document.getElementById('seekbar-container');
    const seekbarTooltip = document.getElementById('seekbar-tooltip');
    const seekbarToggleBtn = document.getElementById('seekbarToggleBtn');
    const seekbarToggleIcon = document.getElementById('seekbarToggleIcon');
    const settingsModal = document.getElementById('settings-modal');
    const settingsBtn = document.getElementById('settingsBtn');
    const settingsResetConfirmOverlay = document.getElementById('settings-reset-confirm-overlay');
    const settingsResetConfirmBtn = document.getElementById('settings-reset-confirm-btn');
    const settingsResetCancelBtn = document.getElementById('settings-reset-cancel-btn');
    const modeOverlay = document.getElementById('mode-overlay');
    let currentFilterDisplay = '<span><span class="filter-label">フィルター:</span> フィルタ無し</span>'; 
    let currentModeMessage = '';
    let currentConfigFile = '';
    let overlayHideTimer = null;

    let previousFocus = null;

    // --- State Management ---
    const STORAGE_KEY_MODE = 'imageflow_display_mode'; // 'gallery' or 'dual'
    const STORAGE_KEY_GALLERY_SORT = 'imageflow_gallery_sort';
    const STORAGE_KEY_DUAL_SORT = 'imageflow_dual_sort';
    const STORAGE_KEY_DUAL_INTERVAL = 'imageflow_dual_interval';
    const STORAGE_KEY_DUAL_RTL = 'imageflow_dual_rtl';
    const STORAGE_KEY_DUAL_INDEX = 'imageflow_dual_index';
    const STORAGE_KEY_DUAL_SPEED = 'imageflow_dual_speed';
    const STORAGE_KEY_GALLERY_INDEX = 'imageflow_gallery_index';
    const STORAGE_KEY_GALLERY_FOLDER_PATH = 'imageflow_gallery_folder_path';
    const STORAGE_KEY_DUAL_FOLDER_PATH = 'imageflow_dual_folder_path';
    const STORAGE_KEY_SEEKBAR_VISIBLE = 'imageflow_seekbar_visible';
    const STORAGE_KEY_SEEKBAR_HOVER_PEEK = 'imageflow_seekbar_hover_peek';
    const STORAGE_KEY_SEEKBAR_HOVER_AREA = 'imageflow_seekbar_hover_area';
    const DEFAULT_SEEKBAR_HOVER_PEEK = true;
    const DEFAULT_SEEKBAR_HOVER_AREA = 'center'; // 'center' or 'all'
    let isSeekbarHoverPeekEnabled = localStorage.getItem(STORAGE_KEY_SEEKBAR_HOVER_PEEK) !== 'false';
    let seekbarHoverArea = localStorage.getItem(STORAGE_KEY_SEEKBAR_HOVER_AREA) || DEFAULT_SEEKBAR_HOVER_AREA;
    let seekbarPeekHideTimer = null;
    const SEEKBAR_PEEK_HIDE_DELAY = 1000;
    const STORAGE_KEY_ENABLE_INCLUDE = 'imageflow_enable_include';
    const STORAGE_KEY_VIDEO_KEYFRAME = 'imageflow_video_as_keyframe';
    const STORAGE_KEY_VIDEO_KEYFRAME_MODE = 'imageflow_video_keyframe_mode';
    let videoAsKeyframe = localStorage.getItem(STORAGE_KEY_VIDEO_KEYFRAME) === 'true';
    let videoKeyframeMode = localStorage.getItem(STORAGE_KEY_VIDEO_KEYFRAME_MODE) === 'sequential' ? 'sequential' : 'random';
    let videoToolsStatus = null; // null = unchecked, { available, ffmpeg, ffprobe }

    function updateVideoKeyframeSettingUI() {
        const videoKeyframeCheckbox = document.getElementById('settings-video-keyframe');
        const videoKeyframeToggle = document.getElementById('settings-video-keyframe-toggle');
        const videoKeyframeWarning = document.getElementById('settings-video-keyframe-warning');
        const videoKeyframeModeSelect = document.getElementById('settings-video-keyframe-mode');
        const isUnavailable = videoToolsStatus !== null && !videoToolsStatus.available;

        if (videoKeyframeCheckbox) {
            videoKeyframeCheckbox.disabled = isUnavailable;
            videoKeyframeCheckbox.checked = !isUnavailable && videoAsKeyframe;
        }
        if (videoKeyframeToggle) {
            videoKeyframeToggle.style.opacity = isUnavailable ? '0.5' : '';
            videoKeyframeToggle.style.cursor = isUnavailable ? 'not-allowed' : '';
        }
        if (videoKeyframeModeSelect) {
            videoKeyframeModeSelect.value = videoKeyframeMode;
            videoKeyframeModeSelect.disabled = isUnavailable || !videoAsKeyframe;
            videoKeyframeModeSelect.style.opacity = (isUnavailable || !videoAsKeyframe) ? '0.5' : '';
            videoKeyframeModeSelect.style.cursor = (isUnavailable || !videoAsKeyframe) ? 'not-allowed' : '';
        }
        if (videoKeyframeWarning) {
            if (isUnavailable) {
                const missing = [];
                if (!videoToolsStatus.ffmpeg) missing.push('ffmpeg');
                if (!videoToolsStatus.ffprobe) missing.push('ffprobe');
                const missingText = missing.length > 0 ? missing.join(' / ') : 'ffmpeg / ffprobe';
                videoKeyframeWarning.textContent = `${missingText} がインストールされていないため利用できません。`;
                videoKeyframeWarning.style.display = 'block';
            } else {
                videoKeyframeWarning.textContent = '';
                videoKeyframeWarning.style.display = 'none';
            }
        }
    }

    async function checkVideoTools() {
        try {
            const res = await fetch('/api/video-tools');
            if (!res.ok) throw new Error('Failed to check video tools');
            videoToolsStatus = await res.json();
        } catch (e) {
            videoToolsStatus = { available: false, ffmpeg: false, ffprobe: false };
        }
        window.imageflowVideoToolsAvailable = !!videoToolsStatus.available;
        updateVideoKeyframeSettingUI();

        if (!videoToolsStatus.available && videoAsKeyframe) {
            refreshViewsForVideoMode();
        }
    }

    function refreshViewsForVideoMode() {
        if (typeof DualView !== 'undefined' && typeof DualView.refresh === 'function') {
            DualView.refresh();
        }
        if (typeof GalleryView !== 'undefined' && GalleryView.isActive && typeof GalleryView.enter === 'function' && Array.isArray(allImagesUrls)) {
            const currentIdx = GalleryView.currentIndex || 0;
            GalleryView.enter(allImagesUrls, currentIdx, { onEnd: handleGalleryEnd });
        }
        if (typeof FolderDrawer !== 'undefined' && typeof FolderDrawer.refresh === 'function') {
            FolderDrawer.refresh();
        }
        if (typeof bookmarkModal !== 'undefined' && bookmarkModal && bookmarkModal.style.display === 'block' && typeof renderBookmarkList === 'function') {
            renderBookmarkList();
        }
    }
    const STORAGE_KEY_COLOR_MODE = 'imageflow_color_mode';
    const STORAGE_KEY_CURSOR_TOOLTIP = 'imageflow_cursor_tooltip';
    const STORAGE_KEY_GALLERY_CONFIG_FILES = 'imageflow_gallery_config_files';
    const STORAGE_KEY_DUAL_CONFIG_FILES = 'imageflow_dual_config_files';
    const STORAGE_KEY_MOUSE_THRESHOLD = 'imageflow_mouse_threshold';
    const DEFAULT_MOUSE_ACTIVITY_THRESHOLD = 60;
    let mouseActivityThreshold = parseInt(localStorage.getItem(STORAGE_KEY_MOUSE_THRESHOLD), 10);
    if (isNaN(mouseActivityThreshold)) {
        mouseActivityThreshold = DEFAULT_MOUSE_ACTIVITY_THRESHOLD;
    }

    function getModeConfigFiles(mode) {
        const key = mode === 'dual' ? STORAGE_KEY_DUAL_CONFIG_FILES : STORAGE_KEY_GALLERY_CONFIG_FILES;
        const val = localStorage.getItem(key);
        if (val) {
            try {
                const parsed = JSON.parse(val);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            } catch(e) {}
        }
        return null;
    }

    function setModeConfigFiles(mode, files) {
        const key = mode === 'dual' ? STORAGE_KEY_DUAL_CONFIG_FILES : STORAGE_KEY_GALLERY_CONFIG_FILES;
        localStorage.setItem(key, JSON.stringify(files));
    }

    function areConfigFilesMatching(currentConfigStr, targetFiles) {
        if (!currentConfigStr || !targetFiles || targetFiles.length === 0) return false;
        const currentList = currentConfigStr.split(',').map(s => s.trim()).filter(Boolean).sort();
        const targetList = targetFiles.slice().sort();
        if (currentList.length !== targetList.length) return false;
        return currentList.every((file, i) => file === targetList[i]);
    }

    async function ensureConfigFileForMode(mode) {
        const targetFiles = getModeConfigFiles(mode);
        if (!targetFiles || targetFiles.length === 0) {
            return false;
        }
        if (areConfigFilesMatching(currentConfigFile, targetFiles)) {
            return false;
        }
        try {
            const res = await fetch('/api/set-config-file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ files: targetFiles, mode: mode })
            });
            const data = await res.json();
            if (data.success) {
                currentConfigFile = data.configFile || targetFiles.join(', ');
                return true;
            }
        } catch (e) {
            console.error('Error switching config file for mode:', mode, e);
        }
        return false;
    }

    let isDraggingSeekbar = false;
    let isResetting = false;
    let allImagesUrls = [];
    let enableInclude = localStorage.getItem(STORAGE_KEY_ENABLE_INCLUDE) === 'true';
    let enableCursorTooltip = localStorage.getItem(STORAGE_KEY_CURSOR_TOOLTIP) === 'true';
    let lastMouseX = 0;
    let lastMouseY = 0;
    let hoveredImageElement = null;
    let lastDualIndex = parseInt(localStorage.getItem(STORAGE_KEY_DUAL_INDEX)) || -1; 
    let gallerySortMode = localStorage.getItem(STORAGE_KEY_GALLERY_SORT) || 'random';
    let dualSortMode = localStorage.getItem(STORAGE_KEY_DUAL_SORT) || 'asc';
    let dualInterval = parseFloat(localStorage.getItem(STORAGE_KEY_DUAL_INTERVAL)) || 0;
    let lastActiveDualInterval = parseFloat(localStorage.getItem(STORAGE_KEY_DUAL_SPEED)) || 10;
    if (dualInterval > 0) lastActiveDualInterval = dualInterval;
    let lastActiveGallerySpeed = parseFloat(localStorage.getItem('imageflow_scroll_speed')) || 2.0;
    if (lastActiveGallerySpeed === 0) lastActiveGallerySpeed = 2.0;

    let currentColorModeIndex = parseInt(localStorage.getItem(STORAGE_KEY_COLOR_MODE)) || 0;
    const colorModeNames = ['無加工', 'グレイ', 'セピア', 'ネガティブ', '高コントラスト', '高彩度', 'ぼかし', 'ドット絵', 'ブラウン管'];

    // --- Bookmark State ---
    window.bookmarks = [];
    // ⚡ Bolt Optimization: Use a Set for O(1) bookmark lookups to prevent O(N * M) performance degradation when navigating large lists
    window.bookmarksSet = new Set();

    // --- Initialization ---
    if (typeof DualView !== 'undefined') DualView.init();
    if (typeof GalleryView !== 'undefined') GalleryView.init();
    if (typeof FolderDrawer !== 'undefined') {
        FolderDrawer.init({
            onJump: async (url, index, folder) => {
                const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
                const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;

                if (currentSort === 'random') {
                    // ランダム表示時にドロワーからフォルダを選択した場合は、
                    // 選択したフォルダの「フォルダ単位ランダム表示」に切り替える
                    const targetFolderPath = folder ? folder.folderPath : (typeof getFolderPath === 'function' ? getFolderPath(url) : '');
                    
                    if (mode === 'dual') {
                        dualSortMode = 'folder-random';
                        localStorage.setItem(STORAGE_KEY_DUAL_SORT, 'folder-random');
                        if (targetFolderPath) {
                            localStorage.setItem(STORAGE_KEY_DUAL_FOLDER_PATH, targetFolderPath);
                        }
                    } else {
                        gallerySortMode = 'folder-random';
                        localStorage.setItem(STORAGE_KEY_GALLERY_SORT, 'folder-random');
                        if (targetFolderPath) {
                            localStorage.setItem(STORAGE_KEY_GALLERY_FOLDER_PATH, targetFolderPath);
                        }
                    }
                    updateSortIcon();

                    try {
                        const res = await fetch(`/api/images?sort=folder-random&enableInclude=${enableInclude}&compact=1`);
                        if (!res.ok) throw new Error('Failed to fetch folder-random images');
                        const data = await res.json();

                        currentConfigFile = data.configFile || '';
                        allImagesUrls = expandCompactImages(data);
                        updateFolderDrawer();

                        if (allImagesUrls.length === 0) {
                            seekbar.max = 0;
                            seekbar.value = 0;
                            seekbarInfo.textContent = '0 / 0';
                            seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                            if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                                DualView.updateImagesAndReset([], 0, true);
                            } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                GalleryView.updateImagesAndReset([], 0);
                            }
                            return;
                        }

                        // 選択されたフォルダに属する先頭の画像インデックスを探す
                        let targetIndex = -1;
                        if (targetFolderPath) {
                            for (let i = 0; i < allImagesUrls.length; i++) {
                                if (getFolderPath(allImagesUrls[i]) === targetFolderPath) {
                                    targetIndex = i;
                                    break;
                                }
                            }
                        }
                        if (targetIndex === -1) {
                            targetIndex = 0;
                        }

                        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                        if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                            DualView.updateImagesAndReset(allImagesUrls, targetIndex, true);
                        } else if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                            GalleryView.updateImagesAndReset(allImagesUrls, targetIndex, { restoreSpeed: true });
                        }
                        updateSeekbar();

                        const folderDisplayName = folder ? folder.displayName : (typeof getFolderDisplayName === 'function' ? getFolderDisplayName(allImagesUrls[targetIndex]) : '');
                        const displayCount = getFolderBounds(targetIndex, allImagesUrls).total;
                        const modeName = mode === 'dual' ? 'デュアルビュー' : 'ギャラリービュー';
                        const sortNames = {
                            'asc': '昇順',
                            'folder-random': 'フォルダ単位ランダム',
                            'random': 'ランダム'
                        };
                        const iconHtml = mode === 'dual'
                            ? '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h10v6zm0-7h5V5h-5v6zm6-6v6h5V5h-5z"/></svg>'
                            : '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 4h7v7H4V4zm9 0h7v7h-7V4zm-9 9h7v7H4v-7zm9 0h7v7h-7v-7z"/></svg>';
                        showModeOverlay(modeName, `${sortNames['folder-random']} [${folderDisplayName}]`, displayCount, iconHtml);
                    } catch (err) {
                        console.error('Error switching to folder-random mode:', err);
                        jumpToImage(url);
                    }
                } else {
                    jumpToImage(url);
                }
            }
        });
    }

    function expandCompactImages(data) {
        if (!data || !data.compact || !Array.isArray(data.folders) || !Array.isArray(data.items)) {
            return (data && Array.isArray(data.images)) ? data.images : [];
        }
        const encodedPrefixes = new Array(data.folders.length);
        for (let i = 0; i < data.folders.length; i++) {
            encodedPrefixes[i] = '/image?path=' + encodeURIComponent(data.folders[i]);
        }
        const items = data.items;
        const urls = new Array(items.length);
        for (let i = 0; i < items.length; i++) {
            const entry = items[i];
            urls[i] = encodedPrefixes[entry[0]] + encodeURIComponent(entry[1]);
        }
        return urls;
    }

    function updateFolderDrawer() {
        if (typeof FolderDrawer !== 'undefined') {
            FolderDrawer.setImages(allImagesUrls);
        }
    }

    updateSortIcon();
    updateModeIcon();
    updateDirIcon();

    // Initial RTL setting
    const isRtl = localStorage.getItem(STORAGE_KEY_DUAL_RTL) !== 'false';
    if (typeof DualView !== 'undefined') DualView.setDirection(isRtl);
    if (typeof GalleryView !== 'undefined') GalleryView.setDirection(isRtl);
 
    // Initial Seekbar visibility
    const isSeekbarVisible = localStorage.getItem(STORAGE_KEY_SEEKBAR_VISIBLE) === 'true';
    if (isSeekbarVisible) {
        seekbarContainer.classList.remove('user-hidden');
        if (seekbarToggleIcon) seekbarToggleIcon.style.color = '#3498db';
    }
 
    // Initial Color Mode
    const initColorModes = ['', 'color-mode-gray', 'color-mode-sepia', 'color-mode-invert', 'color-mode-contrast', 'color-mode-saturate', 'color-mode-blur', 'color-mode-pixel', 'color-mode-crt'];
    if (initColorModes[currentColorModeIndex]) {
        document.body.classList.add(initColorModes[currentColorModeIndex]);
    }

    // Initial Cursor Tooltip
    if (cursorTooltipIcon) {
        cursorTooltipIcon.style.color = enableCursorTooltip ? '#3498db' : '';
    }

    updateIncludeIcon();
    loadBookmarks().then(() => {
        loadImages();
    });

    // --- State Persistence ---
    setInterval(() => {
        if (typeof DualView !== 'undefined' && DualView.isActive) {
            if (dualSortMode === 'asc') {
                localStorage.setItem(STORAGE_KEY_DUAL_INDEX, DualView.currentIndex);
            } else if (dualSortMode === 'folder-random') {
                const url = allImagesUrls[DualView.currentIndex];
                if (url && typeof getFolderPath === 'function') {
                    const fp = getFolderPath(url);
                    if (fp) localStorage.setItem(STORAGE_KEY_DUAL_FOLDER_PATH, fp);
                }
            }
        } else if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
            if (gallerySortMode === 'asc') {
                localStorage.setItem(STORAGE_KEY_GALLERY_INDEX, GalleryView.currentIndex);
            } else if (gallerySortMode === 'folder-random') {
                const url = allImagesUrls[GalleryView.currentIndex];
                if (url && typeof getFolderPath === 'function') {
                    const fp = getFolderPath(url);
                    if (fp) localStorage.setItem(STORAGE_KEY_GALLERY_FOLDER_PATH, fp);
                }
            }
        }
        updateSeekbar();
    }, 2000);

    // 高頻度な更新（再生中など）
    setInterval(() => {
        if ((typeof DualView !== 'undefined' && DualView.isActive && DualView.interval > 0 && !DualView.isPaused) ||
            (typeof GalleryView !== 'undefined' && GalleryView.isActive && GalleryView.scrollSpeed !== 0 && !GalleryView.isPaused)) {
            updateSeekbar();
            updateCursorTooltipContent(true);
        }
    }, 500);

    // --- Functions ---

    function updateSortIcon() {
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        if (currentSort === 'asc') {
            // 現在は昇順なので、フォルダ単位ランダムへ切替えるためのアイコンを表示
            sortIcon.innerHTML = '<path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" opacity="0.4"/><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/>';
            sortBtn.title = 'フォルダ単位ランダムに切替 (R)';
            sortBtn.setAttribute('aria-label', sortBtn.title);
        } else if (currentSort === 'folder-random') {
            // 現在はフォルダ単位ランダムなので、ランダムへ切替えるためのアイコンを表示
            sortIcon.innerHTML = '<path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/>';
            sortBtn.title = 'ランダム順に切替 (R)';
            sortBtn.setAttribute('aria-label', sortBtn.title);
        } else {
            // 現在はランダムなので、昇順(A-Z)へ切替えるためのアイコンを表示
            sortIcon.innerHTML = '<path d="M3 18h6v-2H3v2zM3 6v2h18V6H3zm0 7h12v-2H3v2z"/>';
            sortBtn.title = '昇順(A-Z)に切替 (R)';
            sortBtn.setAttribute('aria-label', sortBtn.title);
        }
    }

    function updateModeIcon() {
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        const modeIcon = document.getElementById('modeIcon');

        if (dirBtnWrapper) {
            dirBtnWrapper.style.display = 'block';
        }

        if (colMinusBtn && colMinusBtn.parentElement) {
            colMinusBtn.parentElement.style.display = (mode === 'dual') ? 'none' : 'block';
        }
        if (colPlusBtn && colPlusBtn.parentElement) {
            colPlusBtn.parentElement.style.display = (mode === 'dual') ? 'none' : 'block';
        }

        if (modeIcon) {
            if (mode === 'dual') {
                // デュアルビュー中なので、ギャラリービューへ切替えるための "G" アイコンを表示
                modeIcon.innerHTML = '<text x="50%" y="72%" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="20" fill="currentColor">G</text>';
                modeBtn.title = 'ギャラリービューへ切替 (M)';
                modeBtn.setAttribute('aria-label', modeBtn.title);
            } else {
                // ギャラリービュー中なので、デュアルビューへ切替えるための "D" アイコンを表示
                modeIcon.innerHTML = '<text x="50%" y="72%" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="20" fill="currentColor">D</text>';
                modeBtn.title = 'デュアルビューへ切替 (M)';
                modeBtn.setAttribute('aria-label', modeBtn.title);
            }
        }
    }

    function updateDirIcon() {
        if (!dirIcon) return;
        const isRtl = localStorage.getItem(STORAGE_KEY_DUAL_RTL) !== 'false';
        if (isRtl) {
            // 現在は右から(RTL)なので、左から(LTR)へ切り替えるためのアイコンを表示
            dirBtn.title = '左から右へ表示 (O)';
            dirBtn.setAttribute('aria-label', dirBtn.title);
            dirIcon.style.color = ''; // 初期値(RTL)は色なし
        } else {
            // 現在は左から(LTR)なので、右から(RTL)へ切り替えるためのアイコンを表示
            dirBtn.title = '右から左へ表示 (O)';
            dirBtn.setAttribute('aria-label', dirBtn.title);
            dirIcon.style.color = '#3498db'; // 変更後(LTR)にアクティブ色
        }
    }

    function handleGalleryEnd() {
        if (typeof GalleryView !== 'undefined') {
            GalleryView.updateImagesAndReset(allImagesUrls, 0, { restoreSpeed: true });
            window.scrollTo(0, 0);
            if (gallerySortMode === 'asc') {
                localStorage.setItem(STORAGE_KEY_GALLERY_INDEX, 0);
            }
        }
        if (gallerySortMode !== 'asc') {
            loadImages();
        }
    }

    async function loadImages() {
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        await ensureConfigFileForMode(mode);
        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;

        if (reloadBtn) {
            reloadBtn.disabled = true;
            reloadBtn.setAttribute('aria-busy', 'true');
            const svg = reloadBtn.querySelector('svg');
            if (svg) svg.classList.add('spin');
        }

        try {
            const response = await fetch(`/api/images?sort=${currentSort}&enableInclude=${enableInclude}&compact=1`);
            if (!response.ok) throw new Error(`Server status: ${response.status}`);
            const data = await response.json();
            currentConfigFile = data.configFile || '';

            if (fileSelectBtnWrapper) {
                fileSelectBtnWrapper.style.display = data.isConfigDir ? 'block' : 'none';
            }

            if (data.totalFound === 0) {
                allImagesUrls = []; // Clear current list if nothing found
                updateFolderDrawer();
                seekbar.max = 0;
                seekbar.value = 0;
                seekbarInfo.textContent = '0 / 0';
                seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                    GalleryView.updateImagesAndReset([], 0);
                }
                if (typeof DualView !== 'undefined' && DualView.isActive) {
                    DualView.updateImagesAndReset([], 0, true);
                }
                showModeOverlay('画像が見つかりませんでした (folders.txtを確認してください)', '', 0);
                updateFilterBar(data);
                return;
            }

            allImagesUrls = expandCompactImages(data);
            updateFolderDrawer();
            // Calculate targetIndex first so we know where we start
            let targetIndex = 0;
            if (mode === 'dual' && typeof DualView !== 'undefined') {
                if (dualSortMode === 'asc') {
                    targetIndex = parseInt(localStorage.getItem(STORAGE_KEY_DUAL_INDEX)) || 0;
                    if (targetIndex >= allImagesUrls.length) targetIndex = 0;
                } else if (dualSortMode === 'folder-random') {
                    const savedFolder = localStorage.getItem(STORAGE_KEY_DUAL_FOLDER_PATH);
                    if (savedFolder && typeof getFolderPath === 'function') {
                        for (let i = 0; i < allImagesUrls.length; i++) {
                            if (getFolderPath(allImagesUrls[i]) === savedFolder) {
                                targetIndex = i;
                                break;
                            }
                        }
                    }
                }
            } else if (typeof GalleryView !== 'undefined') {
                if (gallerySortMode === 'asc') {
                    targetIndex = parseInt(localStorage.getItem(STORAGE_KEY_GALLERY_INDEX)) || 0;
                    if (targetIndex >= allImagesUrls.length) targetIndex = 0;
                } else if (gallerySortMode === 'folder-random') {
                    const savedFolder = localStorage.getItem(STORAGE_KEY_GALLERY_FOLDER_PATH);
                    if (savedFolder && typeof getFolderPath === 'function') {
                        for (let i = 0; i < allImagesUrls.length; i++) {
                            if (getFolderPath(allImagesUrls[i]) === savedFolder) {
                                targetIndex = i;
                                break;
                            }
                        }
                    }
                }
            }

            seekbar.max = Math.max(0, allImagesUrls.length - 1);
            updateSeekbar(); // Will update correctly based on updated getFolderBounds once mode enters. Wait, updateSeekbar relies on View state. We'll update it again afterward.
            updateFilterBar(data);

            const sortNames = {
                'asc': '昇順',
                'folder-random': 'フォルダ単位ランダム',
                'random': 'ランダム'
            };
            const sortName = sortNames[currentSort] || 'ランダム';
            const modeName = mode === 'dual' ? 'デュアルビュー' : 'ギャラリービュー';
            const iconHtml = mode === 'dual'
                ? '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h10v6zm0-7h5V5h-5v6zm6-6v6h5V5h-5z"/></svg>'
                : '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 4h7v7H4zm9 0h7v7h-7zm-9 9h7v7H4zm9 0h7v7h-7z"/></svg>';

            let displayCount = allImagesUrls.length;
            if (currentSort === 'folder-random') {
                displayCount = getFolderBounds(targetIndex, allImagesUrls).total;
            }

            showModeOverlay(modeName, sortName, displayCount, iconHtml);

            // Startup based on mode
            if (mode === 'dual' && typeof DualView !== 'undefined') {
                if (DualView.isActive) {
                    DualView.updateImagesAndReset(allImagesUrls, targetIndex, true);
                } else {
                    DualView.enter(allImagesUrls, targetIndex, dualInterval, handleDualExit);
                }
            } else if (typeof GalleryView !== 'undefined') {
                GalleryView.enter(allImagesUrls, targetIndex, { onEnd: handleGalleryEnd });
            }
            updateSeekbar();
            updateStopBtnIcon();
        } catch (error) {
            console.error('Error fetching images:', error);
            showModeOverlay('サーバーと通信できません', '', 0);
        } finally {
            if (reloadBtn) {
                reloadBtn.disabled = false;
                reloadBtn.removeAttribute('aria-busy');
                const svg = reloadBtn.querySelector('svg');
                if (svg) svg.classList.remove('spin');
            }
        }
    }

    function showModeOverlay(modeName, sortName, count, iconHtml) {
        if (!modeOverlay) return;

        const safeModeName = escapeHTML(modeName);
        const sortPart = sortName ? ` [${escapeHTML(sortName)}]` : '';
        const countPart = (typeof count === 'number' && count > 0) ? ` [${count}枚]` : '';
        currentModeMessage = `${iconHtml || ''} <span>${safeModeName}${sortPart}${countPart}</span>`;
        
        displayOverlayTemporarily();
    }

    function getStatusOverlayHTML() {
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        const modeName = mode === 'dual' ? 'デュアルビュー' : 'ギャラリービュー';
        const modeIcon = mode === 'dual'
            ? '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h10v6zm0-7h5V5h-5v6zm6-6v6h5V5h-5z"/></svg>'
            : '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 4h7v7H4zm9 0h7v7h-7zm-9 9h7v7H4zm9 0h7v7h-7z"/></svg>';

        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        const sortNames = {
            'asc': '昇順',
            'folder-random': 'フォルダ単位ランダム',
            'random': 'ランダム'
        };
        const sortName = sortNames[currentSort] || 'ランダム';

        let displayCount = allImagesUrls.length;
        if (currentSort === 'folder-random') {
            let currentIndex = 0;
            if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                currentIndex = DualView.currentIndex;
            } else if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                currentIndex = GalleryView.currentIndex;
            }
            displayCount = getFolderBounds(currentIndex, allImagesUrls).total;
        }

        const countPart = (displayCount > 0) ? ` [${displayCount}枚]` : '';
        let msg = `${modeIcon} <span>${escapeHTML(modeName)} [${escapeHTML(sortName)}]${countPart}</span>`;

        const colorModeName = colorModeNames[currentColorModeIndex] || '無加工';
        msg += `<span style="opacity: 0.3; margin: 0 15px;">|</span><span><span class="filter-label">色モード:</span> ${escapeHTML(colorModeName)}</span>`;

        if (currentConfigFile) {
            msg += `<span style="opacity: 0.3; margin: 0 15px;">|</span><span><span class="filter-label">設定:</span> ${escapeHTML(currentConfigFile)}</span>`;
        }

        return msg;
    }

    function updateFilterBar(data) {
        if (!modeOverlay) return;
        
        if (!enableInclude || !data.filterInclude || data.filterInclude.length === 0) {
            currentFilterDisplay = '<span><span class="filter-label">フィルター:</span> フィルタ無し</span>';
        } else {
            const modeText = data.filterMode === 'OR' ? 'OR条件' : 'AND条件';
            const keywords = data.filterInclude.map(k => escapeHTML(k)).join(', ');
            currentFilterDisplay = `<span><span class="filter-label">${escapeHTML(modeText)}:</span> ${keywords}</span>`;
        }
        
        displayOverlayTemporarily();
    }

    function displayOverlayTemporarily() {
        refreshOverlayContent();
        modeOverlay.classList.add('show');

        if (overlayHideTimer) clearTimeout(overlayHideTimer);
        overlayHideTimer = setTimeout(() => {
            modeOverlay.classList.remove('show');
            // After fade-out, reset internal message state
            setTimeout(() => {
                currentModeMessage = '';
            }, 400);
        }, 3000);
    }

    function refreshOverlayContent() {
        if (!modeOverlay) return;
        
        let html = '';
        if (currentModeMessage) {
            html += currentModeMessage;
        } else {
            html += getStatusOverlayHTML();
        }
        
        if (currentFilterDisplay) {
            const separator = (currentModeMessage || html) ? 
                '<span style="opacity: 0.3; margin: 0 15px;">|</span>' : '';
            html += separator + currentFilterDisplay;
        }

        modeOverlay.innerHTML = html;
    }

    function showDirectionArrow(isRtl) {
        const overlay = document.getElementById('direction-overlay');
        if (!overlay) return;

        // 右から左(isRtl=true)なら左向きの矢印、左から右(isRtl=false)なら右向きの矢印を表示
        const arrowPath = isRtl
            ? '<path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/>' // Left arrow
            : '<path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/>'; // Right arrow

        overlay.innerHTML = `<svg viewBox="0 0 24 24">${arrowPath}</svg>`;
        
        // アニメーションの再実行（クラスの付け替え）
        overlay.classList.remove('animate');
        void overlay.offsetWidth; // 強制リフロー
        overlay.classList.add('animate');
    }
 
    // --- Seekbar Hover Peek Logic ---
    function showSeekbarPeek() {
        if (!seekbarContainer) return;
        if (seekbarPeekHideTimer) {
            clearTimeout(seekbarPeekHideTimer);
            seekbarPeekHideTimer = null;
        }
        if (seekbarContainer.classList.contains('user-hidden')) {
            seekbarContainer.classList.add('peek-visible');
        }
    }

    function scheduleHideSeekbarPeek(delay = SEEKBAR_PEEK_HIDE_DELAY) {
        if (!seekbarContainer) return;
        if (isDraggingSeekbar) return; // Do not hide while dragging
        if (seekbarPeekHideTimer) {
            clearTimeout(seekbarPeekHideTimer);
        }
        seekbarPeekHideTimer = setTimeout(() => {
            if (!isDraggingSeekbar && seekbarContainer) {
                seekbarContainer.classList.remove('peek-visible');
            }
            seekbarPeekHideTimer = null;
        }, delay);
    }

    function hideSeekbarPeekImmediately() {
        if (seekbarPeekHideTimer) {
            clearTimeout(seekbarPeekHideTimer);
            seekbarPeekHideTimer = null;
        }
        if (seekbarContainer) {
            seekbarContainer.classList.remove('peek-visible');
        }
    }

    function handleSeekbarHoverCheck(clientX, clientY) {
        if (!seekbarContainer || !seekbarContainer.classList.contains('user-hidden')) return;
        if (!isSeekbarHoverPeekEnabled) {
            hideSeekbarPeekImmediately();
            return;
        }

        const isInArea = typeof isCursorInSeekbarHoverArea === 'function'
            ? isCursorInSeekbarHoverArea(clientX, clientY, window.innerWidth, window.innerHeight, {
                enabled: isSeekbarHoverPeekEnabled,
                area: seekbarHoverArea,
                thresholdY: 90
            })
            : false;

        if (isInArea) {
            showSeekbarPeek();
        } else {
            if (seekbarContainer.classList.contains('peek-visible')) {
                scheduleHideSeekbarPeek();
            }
        }
    }

    function toggleSeekbar() {
        if (!seekbarContainer) return;
        hideSeekbarPeekImmediately();
        const isHidden = seekbarContainer.classList.contains('user-hidden');
        if (isHidden) {
            seekbarContainer.classList.remove('user-hidden');
            if (seekbarToggleIcon) seekbarToggleIcon.style.color = '#3498db';
            localStorage.setItem(STORAGE_KEY_SEEKBAR_VISIBLE, 'true');
            if (seekbarToggleBtn) {
                seekbarToggleBtn.title = 'シークバー非表示 (S)';
                seekbarToggleBtn.setAttribute('aria-label', seekbarToggleBtn.title);
            }
        } else {
            seekbarContainer.classList.add('user-hidden');
            if (seekbarToggleIcon) seekbarToggleIcon.style.color = '';
            localStorage.setItem(STORAGE_KEY_SEEKBAR_VISIBLE, 'false');
            if (seekbarToggleBtn) {
                seekbarToggleBtn.title = 'シークバー表示 (S)';
                seekbarToggleBtn.setAttribute('aria-label', seekbarToggleBtn.title);
            }
        }
    }

    function updateIncludeIcon() {
        if (!includeToggleIcon) return;
        if (enableInclude) {
            includeToggleIcon.style.color = '#3498db';
            if (includeToggleBtn) {
                includeToggleBtn.title = 'フィルター無効にする (F)';
                includeToggleBtn.setAttribute('aria-label', includeToggleBtn.title);
            }
        } else {
            includeToggleIcon.style.color = '';
            if (includeToggleBtn) {
                includeToggleBtn.title = 'フィルター有効にする (F)';
                includeToggleBtn.setAttribute('aria-label', includeToggleBtn.title);
            }
        }
    }

    function toggleInclude() {
        openFilterModal();
    }

    const SYSTEM_COMMENTS = [
        "# ここに記述された文字列がファイルパスに含まれる画像のみを表示します（1行に1つ）",
        "# デフォルトはすべての単語を含む画像を表示する「AND検索」です。",
        "# どれか一つでも含むものを表示する「OR検索」に切り替えたい場合は、ファイル内に MODE:OR と記述してください。",
        "# 例:"
    ];

    function openFilterModal() {
        if (!filterModal) return;
        
        filterGlobalEnable.checked = enableInclude;
        
        fetch('/api/include-file')
            .then(r => r.json())
            .then(res => {
                if (res.error) {
                    alert('設定ファイルの読み込みに失敗しました');
                    return;
                }
                const text = res.text || '';
                const lines = text.split(/\r?\n/);
                
                let mode = 'AND';
                let filters = [];
                
                for (let line of lines) {
                    let trimmed = line.trim();
                    if (!trimmed) continue;
                    if (SYSTEM_COMMENTS.includes(trimmed)) continue;
                    if (trimmed === 'MODE:OR' || trimmed === '# MODE:OR') { mode = 'OR'; continue; }
                    if (trimmed === 'MODE:AND' || trimmed === '# MODE:AND') { mode = 'AND'; continue; }
                    
                    let checked = true;
                    if (trimmed.startsWith('#')) {
                        checked = false;
                        trimmed = trimmed.replace(/^#\s*/, '');
                    }
                    if (trimmed) {
                        filters.push({ word: trimmed, checked });
                    }
                }
                
                Array.from(filterModeRadios).forEach(r => {
                    r.checked = (r.value === mode);
                });
                
                filterList.innerHTML = '';
                
                filters.sort((a, b) => {
                    if (a.checked && !b.checked) return -1;
                    if (!a.checked && b.checked) return 1;
                    return 0; // Maintain original order for equally checked/unchecked items
                });
                
                filters.forEach(f => {
                    addFilterCheckboxUI(f.word, f.checked);
                });
                
                filterNewWord.value = '';
                
                previousFocus = document.activeElement;
                filterModal.style.display = 'block';
                document.body.style.overflow = 'hidden';
            })
            .catch(console.error);
    }

    function addFilterCheckboxUI(word, checked) {
        const lbl = document.createElement('label');
        lbl.style.display = 'flex';
        lbl.style.alignItems = 'center';
        lbl.style.gap = '8px';
        lbl.style.padding = '8px 12px';
        lbl.style.background = 'rgba(255,255,255,0.05)';
        lbl.style.borderRadius = '6px';
        lbl.style.cursor = 'pointer';
        
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = word;
        cb.checked = checked;
        cb.className = 'filter-word-cb';
        cb.style.transform = 'scale(1.2)';
        
        const span = document.createElement('span');
        span.textContent = word;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.setAttribute('aria-label', `フィルター「${word}」を削除`);
        delBtn.textContent = '×';
        delBtn.style.marginLeft = 'auto';
        delBtn.style.color = '#e74c3c';
        delBtn.style.fontWeight = 'bold';
        delBtn.style.padding = '0 5px';
        delBtn.style.cursor = 'pointer';
        delBtn.style.background = 'transparent';
        delBtn.style.border = 'none';
        delBtn.onclick = (e) => {
            e.preventDefault();
            lbl.remove();
        };
        
        lbl.appendChild(cb);
        lbl.appendChild(span);
        lbl.appendChild(delBtn);
        filterList.appendChild(lbl);
    }

    function closeFilterModal() {
        if (!filterModal) return;
        filterModal.style.display = 'none';
        document.body.style.overflow = '';
        if (previousFocus) previousFocus.focus();
    }

    function saveFilterModal() {
        if (!filterModal) return;
        
        const newEnableInclude = filterGlobalEnable.checked;
        const enableIncludeChanged = (enableInclude !== newEnableInclude);
        enableInclude = newEnableInclude;
        localStorage.setItem(STORAGE_KEY_ENABLE_INCLUDE, enableInclude);
        
        let selectedMode = 'AND';
        Array.from(filterModeRadios).forEach(r => {
            if (r.checked) selectedMode = r.value;
        });
        
        let newText = SYSTEM_COMMENTS.join('\n') + '\n\n';
        newText += `MODE:${selectedMode}\n`;
        
        const cbs = filterList.querySelectorAll('.filter-word-cb');
        cbs.forEach(cb => {
            const word = cb.value;
            if (cb.checked) {
                newText += `${word}\n`;
            } else {
                newText += `# ${word}\n`;
            }
        });
        
        const originalText = saveFilterModalBtn.textContent;
        saveFilterModalBtn.disabled = true;
        saveFilterModalBtn.textContent = '保存中...';

        fetch('/api/include-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: newText })
        }).then(r => r.json()).then(res => {
            if (res.success) {
                closeFilterModal();
                updateIncludeIcon();
                // サーバー側のファイル更新と再読込を少し待機してから画像を再取得
                setTimeout(() => {
                    // 現在の画像URLなどを保存しておく
                    const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
                    const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
                    
                    let currentImgUrl = null;
                    if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive && allImagesUrls.length > 0) {
                        currentImgUrl = allImagesUrls[DualView.currentIndex];
                    } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive && allImagesUrls.length > 0) {
                        currentImgUrl = allImagesUrls[GalleryView.currentIndex];
                    }
                    
                    fetch(`/api/images?sort=${currentSort}&enableInclude=${enableInclude}&compact=1`)
                        .then(r => r.json())
                        .then(data => {
                            currentConfigFile = data.configFile || '';
                            allImagesUrls = expandCompactImages(data);
                            updateFolderDrawer();
                            const total = data.totalFound !== undefined ? data.totalFound : allImagesUrls.length;
                            
                            if (total === 0) {
                                seekbar.max = 0;
                                seekbar.value = 0;
                                seekbarInfo.textContent = '0 / 0';
                                seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                                if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                    GalleryView.updateImagesAndReset([], 0);
                                }
                                if (typeof DualView !== 'undefined' && DualView.isActive) {
                                    DualView.updateImagesAndReset([], 0, true);
                                }
                                const filterStatus = enableInclude ? '有効' : '無効';
                                showModeOverlay('画像が見つかりませんでした', `フィルター${filterStatus}`, 0);
                            } else {
                                seekbar.max = Math.max(0, allImagesUrls.length - 1);
                                
                                const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z"/></svg>';
                                let displayCount = allImagesUrls.length;
                                
                                let targetIndex = 0;
                                if (currentImgUrl) {
                                    const newIdx = allImagesUrls.indexOf(currentImgUrl);
                                    if (newIdx >= 0) {
                                        targetIndex = newIdx;
                                    }
                                }
            
                                if (currentSort === 'folder-random') {
                                    displayCount = getFolderBounds(targetIndex, allImagesUrls).total;
                                }
            
                                showModeOverlay('フィルター適用', enableInclude ? '有効' : '無効', displayCount, iconHtml);
                                
                                if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                                    DualView.updateImagesAndReset(allImagesUrls, targetIndex, true);
                                } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                    GalleryView.updateImagesAndReset(allImagesUrls, targetIndex, { restoreSpeed: true });
                                } else {
                                    loadImages();
                                }
                            }
                            updateSeekbar();
                            updateFilterBar(data);
                        })
                        .catch(err => {
                            console.error('Error fetching filtered images:', err);
                            loadImages();
                        });
                }, 300);
            }
        }).catch(err => {
            console.error('Failed to save filter:', err);
            closeFilterModal();
            updateIncludeIcon();
            loadImages();
        }).finally(() => {
            saveFilterModalBtn.disabled = false;
            saveFilterModalBtn.textContent = originalText;
        });
    }

    function updateSeekbar() {
        if (!seekbar || allImagesUrls.length === 0 || isDraggingSeekbar) return;
        let currentIndex = 0;
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
            currentIndex = DualView.currentIndex;
        } else if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
            currentIndex = GalleryView.currentIndex;
        }
        
        // ⚡ Bolt Optimization: Prevent layout thrashing by checking if DOM actually needs updating
        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        let newMax = 0;
        let newVal = 0;
        let newText = '';

        if (currentSort === 'folder-random' || currentSort === 'asc') {
            const bounds = getFolderBounds(currentIndex, allImagesUrls);
            newMax = Math.max(0, bounds.total - 1);
            newVal = bounds.relativeIndex;
            newText = `${bounds.relativeIndex + 1} / ${bounds.total}`;
        } else {
            newMax = Math.max(0, allImagesUrls.length - 1);
            newVal = currentIndex;
            newText = `${currentIndex + 1} / ${allImagesUrls.length}`;
        }

        const newMaxStr = newMax.toString();
        const newValStr = newVal.toString();

        if (seekbar.max !== newMaxStr) seekbar.max = newMaxStr;
        if (seekbar.value !== newValStr) seekbar.value = newValStr;
        if (seekbarInfo.textContent !== newText) {
            seekbarInfo.textContent = newText;
            seekbar.setAttribute('aria-valuetext', newText);
        }

        if (typeof FolderDrawer !== 'undefined' && allImagesUrls[currentIndex]) {
            FolderDrawer.setActiveImage(allImagesUrls[currentIndex]);
        }

        updateStopBtnIcon();
    }

    window.updateSeekbar = updateSeekbar;

    function updateStopBtnIcon() {
        if (!stopBtn) return;
        const svg = stopBtn.querySelector('svg');
        if (!svg) return;

        const isStopped = (typeof DualView !== 'undefined' && DualView.isActive && (DualView.interval === 0 || DualView.isPaused)) ||
                         (typeof GalleryView !== 'undefined' && GalleryView.isActive && (GalleryView.scrollSpeed === 0 || GalleryView.isPaused));

        // ⚡ Bolt Optimization: Prevent layout thrashing by checking if DOM actually needs updating
        if (isStopped) {
            // Play Icon
            const newTitle = '再生開始 (Space)';
            if (stopBtn.title !== newTitle) {
                svg.innerHTML = '<path d="M8 5v14l11-7z" />';
                stopBtn.title = newTitle;
                stopBtn.setAttribute('aria-label', newTitle);
            }
        } else {
            // Stop Icon
            const newTitle = '停止 (Space)';
            if (stopBtn.title !== newTitle) {
                svg.innerHTML = '<path d="M6 6h12v12H6z" />';
                stopBtn.title = newTitle;
                stopBtn.setAttribute('aria-label', newTitle);
            }
        }
    }


    async function toggleMode() {
        if (typeof DualView === 'undefined' || typeof GalleryView === 'undefined') return;

        if (GalleryView.isActive) {
            hoveredImageElement = null;
            if (cursorTooltip) {
                cursorTooltip.style.opacity = '0';
                cursorTooltip.dataset.currentSrc = '';
            }
            // 昇順モード（asc）なら位置復元、ランダムモード（random）ならギャラリーに同期
            const index = GalleryView.currentIndex;
            const currentImgUrl = allImagesUrls[index];
            if (gallerySortMode === 'asc') {
                localStorage.setItem(STORAGE_KEY_GALLERY_INDEX, index);
            } else if (gallerySortMode === 'folder-random' && currentImgUrl && typeof getFolderPath === 'function') {
                const fp = getFolderPath(currentImgUrl);
                if (fp) localStorage.setItem(STORAGE_KEY_GALLERY_FOLDER_PATH, fp);
            }
            GalleryView.exit();

            localStorage.setItem(STORAGE_KEY_MODE, 'dual');
            updateSortIcon();
            updateModeIcon();

            const sortNames = {
                'asc': '昇順',
                'folder-random': 'フォルダ単位ランダム',
                'random': 'ランダム'
            };
            const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h10v6zm0-7h5V5h-5v6zm6-6v6h5V5h-5z"/></svg>';
            let displayCount = allImagesUrls.length;
            if (dualSortMode === 'folder-random') {
                displayCount = getFolderBounds(index, allImagesUrls).total;
            }
            showModeOverlay('デュアルビュー', sortNames[dualSortMode] || 'ランダム', displayCount, iconHtml);

            const switchedConfig = await ensureConfigFileForMode('dual');

            if (switchedConfig || gallerySortMode !== dualSortMode) {
                fetch(`/api/images?sort=${dualSortMode}&enableInclude=${enableInclude}&compact=1`).then(r => r.json()).then(data => {
                    currentConfigFile = data.configFile || '';
                    allImagesUrls = expandCompactImages(data);
                    updateFolderDrawer();
                    
                    if (allImagesUrls.length === 0) {
                        seekbar.max = 0;
                        seekbar.value = 0;
                        seekbarInfo.textContent = '0 / 0';
                        seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                        DualView.enter([], 0, dualInterval, handleDualExit);
                        showModeOverlay('画像が見つかりませんでした', sortNames[dualSortMode] || 'ランダム', 0);
                        return;
                    }

                    // 昇順への復帰かつ以前の位置がある場合は復元を優先、そうでなければ同じ画像を探す
                    let targetIndex;
                    if (dualSortMode === 'asc' && lastDualIndex >= 0) {
                        targetIndex = lastDualIndex;
                    } else if (dualSortMode === 'folder-random') {
                        const savedFolder = localStorage.getItem(STORAGE_KEY_DUAL_FOLDER_PATH);
                        let found = -1;
                        if (savedFolder && typeof getFolderPath === 'function') {
                            for (let i = 0; i < allImagesUrls.length; i++) {
                                if (getFolderPath(allImagesUrls[i]) === savedFolder) {
                                    found = i;
                                    break;
                                }
                            }
                        }
                        targetIndex = (found >= 0) ? found : 0;
                    } else {
                        const newIdx = allImagesUrls.indexOf(currentImgUrl);
                        targetIndex = (newIdx >= 0) ? newIdx : 0;
                    }
                    DualView.enter(allImagesUrls, targetIndex, dualInterval, handleDualExit);
                    updateFilterBar(data);
                }).catch(console.error);
            } else {
                // ソートが同じ場合：昇順なら復元、ランダムなら現在のギャラリー位置を使用
                const targetIndex = (dualSortMode === 'asc' && lastDualIndex >= 0) ? lastDualIndex : index;
                DualView.enter(allImagesUrls, targetIndex, dualInterval, handleDualExit);
            }
            updateStopBtnIcon();
        } else if (DualView.isActive) {
            const index = DualView.currentIndex; // DualView needs an index getter
            const currentImgUrl = allImagesUrls[index];
            if (dualSortMode === 'folder-random' && currentImgUrl && typeof getFolderPath === 'function') {
                const fp = getFolderPath(currentImgUrl);
                if (fp) localStorage.setItem(STORAGE_KEY_DUAL_FOLDER_PATH, fp);
            }
            const isPlaying = (DualView.interval > 0 && !DualView.isPaused);
            if (isPlaying) {
                dualInterval = DualView.interval;
                lastActiveDualInterval = dualInterval;
                localStorage.setItem(STORAGE_KEY_DUAL_SPEED, lastActiveDualInterval);
                localStorage.setItem(STORAGE_KEY_DUAL_INTERVAL, dualInterval);
            } else {
                dualInterval = 0;
                localStorage.setItem(STORAGE_KEY_DUAL_INTERVAL, 0);
            }
            DualView.exit();
        }
    }

    async function handleDualExit(exitIndex) {
        if (isResetting) return;
        hoveredImageElement = null;
        if (cursorTooltip) {
            cursorTooltip.style.opacity = '0';
            cursorTooltip.dataset.currentSrc = '';
        }
        if (dualSortMode === 'asc') {
            lastDualIndex = exitIndex; // ソート（昇順）モード終了時の位置を保存
            localStorage.setItem(STORAGE_KEY_DUAL_INDEX, exitIndex);
        } else if (dualSortMode === 'folder-random') {
            const exitUrl = allImagesUrls[exitIndex];
            if (exitUrl && typeof getFolderPath === 'function') {
                const fp = getFolderPath(exitUrl);
                if (fp) localStorage.setItem(STORAGE_KEY_DUAL_FOLDER_PATH, fp);
            }
        }
        localStorage.setItem(STORAGE_KEY_MODE, 'gallery');
        updateSortIcon();
        updateModeIcon();

        const sortNames = {
            'asc': '昇順',
            'folder-random': 'フォルダ単位ランダム',
            'random': 'ランダム'
        };
        const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 4h7v7H4zm9 0h7v7h-7zm-9 9h7v7H4zm9 0h7v7h-7z"/></svg>';
        let displayCount = allImagesUrls.length;
        if (gallerySortMode === 'folder-random') {
            displayCount = getFolderBounds(exitIndex, allImagesUrls).total;
        }
        showModeOverlay('ギャラリービュー', sortNames[gallerySortMode] || 'ランダム', displayCount, iconHtml);

        const switchedConfig = await ensureConfigFileForMode('gallery');

        if (switchedConfig || gallerySortMode !== dualSortMode) {
            loadImages();
        } else {
            GalleryView.enter(allImagesUrls, exitIndex, { onEnd: handleGalleryEnd });
        }
        updateStopBtnIcon();
    }

    function toggleSort() {
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        let currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        
        // asc -> folder-random -> random -> asc
        const nextSortMode = (current) => {
            if (current === 'asc') return 'folder-random';
            if (current === 'folder-random') return 'random';
            return 'asc';
        };

        let currentImgUrl = null;
        if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive && allImagesUrls.length > 0) {
            currentImgUrl = allImagesUrls[DualView.currentIndex];
            if (dualSortMode === 'asc') {
                lastDualIndex = DualView.currentIndex;
                localStorage.setItem(STORAGE_KEY_DUAL_INDEX, lastDualIndex);
            } else if (dualSortMode === 'folder-random' && currentImgUrl && typeof getFolderPath === 'function') {
                const fp = getFolderPath(currentImgUrl);
                if (fp) localStorage.setItem(STORAGE_KEY_DUAL_FOLDER_PATH, fp);
            }
            dualSortMode = nextSortMode(dualSortMode);
            localStorage.setItem(STORAGE_KEY_DUAL_SORT, dualSortMode);
            currentSort = dualSortMode;
        } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive && allImagesUrls.length > 0) {
            currentImgUrl = allImagesUrls[GalleryView.currentIndex];
            if (gallerySortMode === 'asc') {
                localStorage.setItem(STORAGE_KEY_GALLERY_INDEX, GalleryView.currentIndex);
            } else if (gallerySortMode === 'folder-random' && currentImgUrl && typeof getFolderPath === 'function') {
                const fp = getFolderPath(currentImgUrl);
                if (fp) localStorage.setItem(STORAGE_KEY_GALLERY_FOLDER_PATH, fp);
            }
            gallerySortMode = nextSortMode(gallerySortMode);
            localStorage.setItem(STORAGE_KEY_GALLERY_SORT, gallerySortMode);
            currentSort = gallerySortMode;
        }

        updateSortIcon();

        fetch(`/api/images?sort=${currentSort}&enableInclude=${enableInclude}&compact=1`)
            .then(r => r.json())
            .then(data => {
                currentConfigFile = data.configFile || '';
                allImagesUrls = expandCompactImages(data);
                updateFolderDrawer();

                const sortNames = {
                    'asc': '昇順',
                    'folder-random': 'フォルダ単位ランダム',
                    'random': 'ランダム'
                };
                const sortName = sortNames[currentSort] || 'ランダム';

                if (allImagesUrls.length === 0) {
                    seekbar.max = 0;
                    seekbar.value = 0;
                    seekbarInfo.textContent = '0 / 0';
                    seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                    if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                        DualView.updateImagesAndReset([], 0, true);
                    } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                        GalleryView.updateImagesAndReset([], 0);
                    }
                    showModeOverlay('画像が見つかりませんでした', sortName, 0);
                    return;
                }

                let targetIndex = 0;
                if (currentImgUrl) {
                    const newIdx = allImagesUrls.indexOf(currentImgUrl);
                    if (currentSort === 'asc') {
                        // ランダムやフォルダランダムからソート表示（昇順）へ戻る場合は、以前の場所（lastDualIndex/GALLERY_INDEX）を優先する
                        if (mode === 'dual' && lastDualIndex >= 0) {
                            targetIndex = lastDualIndex;
                        } else if (mode === 'gallery') {
                            const savedGalleryIndex = parseInt(localStorage.getItem(STORAGE_KEY_GALLERY_INDEX)) || 0;
                            targetIndex = savedGalleryIndex;
                        } else if (newIdx >= 0) {
                            targetIndex = newIdx;
                        }
                    } else if (currentSort === 'folder-random') {
                        // フォルダ内ランダムへの遷移: 遷移元の画像があった「フォルダ」を維持しつつ、シャッフルされた先頭から表示する
                        if (newIdx >= 0) {
                            targetIndex = getFolderBounds(newIdx, allImagesUrls).start;
                        } else {
                            const savedFolder = localStorage.getItem(mode === 'dual' ? STORAGE_KEY_DUAL_FOLDER_PATH : STORAGE_KEY_GALLERY_FOLDER_PATH);
                            let found = -1;
                            if (savedFolder && typeof getFolderPath === 'function') {
                                for (let i = 0; i < allImagesUrls.length; i++) {
                                    if (getFolderPath(allImagesUrls[i]) === savedFolder) {
                                        found = i;
                                        break;
                                    }
                                }
                            }
                            targetIndex = (found >= 0) ? found : 0;
                        }
                    } else {
                        // ランダム表示へ移行する場合は、シャッフルされたリストの先頭から表示して画面を完全に再描画する
                        targetIndex = 0;
                    }
                }

                seekbar.max = Math.max(0, allImagesUrls.length - 1);

                let displayCount = allImagesUrls.length;
                if (currentSort === 'folder-random') {
                    displayCount = getFolderBounds(targetIndex, allImagesUrls).total;
                }

                if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                    DualView.updateImagesAndReset(allImagesUrls, targetIndex);
                    const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h10v6zm0-7h5V5h-5v6zm6-6v6h5V5h-5z"/></svg>';
                    showModeOverlay('デュアルビュー', sortName, displayCount, iconHtml);
                } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                    GalleryView.updateImagesAndReset(allImagesUrls, targetIndex, { restoreSpeed: true });
                    window.scrollTo(0, 0);
                    const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M4 4h7v7H4zm9 0h7v7h-7zm-9 9h7v7H4zm9 0h7v7h-7z"/></svg>';
                    showModeOverlay('ギャラリービュー', sortName, displayCount, iconHtml);
                }
                updateSeekbar();
                updateFilterBar(data);
            })
            .catch(err => {
                console.error('Error fetching sorted images:', err);
                loadImages();
            });
    }

    function toggleFullscreen() {
        if (typeof GalleryView !== 'undefined' && GalleryView.isActive && typeof GalleryView.captureScrollAnchor === 'function') {
            GalleryView.captureScrollAnchor();
        }
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().then(() => {
                if (navigator.keyboard && navigator.keyboard.lock) {
                    navigator.keyboard.lock(['Escape']).catch(console.error);
                }
            }).catch(console.error);
        } else {
            if (document.exitFullscreen) document.exitFullscreen();
        }
    }

    function toggleDirection() {
        if (!DualView.isActive && !GalleryView.isActive) return;

        const isRtl = localStorage.getItem(STORAGE_KEY_DUAL_RTL) !== 'false';
        const newState = !isRtl;
        localStorage.setItem(STORAGE_KEY_DUAL_RTL, newState);

        if (typeof DualView !== 'undefined') DualView.setDirection(newState);
        if (typeof GalleryView !== 'undefined') GalleryView.setDirection(newState);

        updateDirIcon();
        showDirectionArrow(newState);
        const dirText = newState ? '右から左へ' : '左から右へ';
        showModeOverlay('表示順変更', dirText, null, '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M19 15l-3.5-3.5L14 13l2.5 2.5H5v2h11.5L14 20l1.5 1.5L19 18v-3zM5 9l3.5 3.5L10 11 7.5 8.5H19v-2H7.5L10 4 8.5 2.5 5 6v3z"/></svg>');
    }

    function toggleColorMode(reverse = false) {
        const colorModes = ['', 'color-mode-gray', 'color-mode-sepia', 'color-mode-invert', 'color-mode-contrast', 'color-mode-saturate', 'color-mode-blur', 'color-mode-pixel', 'color-mode-crt'];
        
        if (colorModes[currentColorModeIndex]) {
            document.body.classList.remove(colorModes[currentColorModeIndex]);
        }
        
        const step = reverse ? -1 : 1;
        currentColorModeIndex = (currentColorModeIndex + step + colorModes.length) % colorModes.length;
        localStorage.setItem(STORAGE_KEY_COLOR_MODE, currentColorModeIndex);
        
        if (colorModes[currentColorModeIndex]) {
            document.body.classList.add(colorModes[currentColorModeIndex]);
        }
        
        const paletteIcon = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1-.23-.27-.38-.62-.38-1 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>';
        showModeOverlay('色モード', colorModeNames[currentColorModeIndex], null, paletteIcon);

        if (colorModeBtn) {
            colorModeBtn.title = `色モード変更 (${colorModeNames[currentColorModeIndex]}) (C)`;
            colorModeBtn.setAttribute('aria-label', colorModeBtn.title);
        }
    }

    function toggleKenBurns() {
        const currentEnabled = (typeof GalleryView !== 'undefined' && typeof GalleryView.isKenBurnsEnabled === 'boolean')
            ? GalleryView.isKenBurnsEnabled
            : localStorage.getItem('imageflow_gallery_ken_burns') === 'true';
        const nextEnabled = !currentEnabled;

        if (typeof GalleryView !== 'undefined' && typeof GalleryView.setKenBurnsEnabled === 'function') {
            GalleryView.setKenBurnsEnabled(nextEnabled);
        } else {
            localStorage.setItem('imageflow_gallery_ken_burns', nextEnabled ? 'true' : 'false');
        }

        const kbCheckbox = document.getElementById('settings-gallery-ken-burns');
        const kbStrengthRange = document.getElementById('settings-gallery-ken-burns-strength');
        if (kbCheckbox) kbCheckbox.checked = nextEnabled;
        if (kbStrengthRange) kbStrengthRange.disabled = !nextEnabled;

        const stateText = nextEnabled ? '有効' : '無効';
        const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z"/></svg>';
        showModeOverlay('ケンバーンズ効果', stateText, 0, iconHtml);
    }

    function toggleCursorTooltip() {
        enableCursorTooltip = !enableCursorTooltip;
        localStorage.setItem(STORAGE_KEY_CURSOR_TOOLTIP, enableCursorTooltip);
        if (cursorTooltipIcon) {
            cursorTooltipIcon.style.color = enableCursorTooltip ? '#3498db' : '';
        }
        if (!enableCursorTooltip && cursorTooltip) {
            cursorTooltip.style.opacity = '0';
        }
        const stateText = enableCursorTooltip ? '有効' : '無効';
        const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>';
        showModeOverlay('ファイル名表示', stateText, null, iconHtml);
        if (enableCursorTooltip) updateCursorTooltipContent();

        if (cursorTooltipBtn) {
            cursorTooltipBtn.title = enableCursorTooltip ? 'ファイル名表示を無効にする (I)' : 'ファイル名表示を有効にする (I)';
            cursorTooltipBtn.setAttribute('aria-label', cursorTooltipBtn.title);
        }
    }

    function getMediaElementUnderMouse() {
        if (lastMouseX <= 0 && lastMouseY <= 0) return null;
        if (lastMouseX >= window.innerWidth || lastMouseY >= window.innerHeight) return null;

        const el = document.elementFromPoint(lastMouseX, lastMouseY);
        if (!el) return null;

        // UI要素（ボタン、ドロワー、シークバー、モーダル）上ならツールチップを表示しない
        if (el.closest && el.closest('.fab, #seekbar-container, #folder-drawer, #drawer-hover-trigger, .modal, .modal-content, #settings-modal, #file-select-modal, #filter-modal, #config-edit-modal, #bookmark-modal')) {
            return null;
        }

        if (el.tagName === 'IMG' || el.tagName === 'VIDEO') {
            return el;
        }

        const wrapper = el.closest ? el.closest('.image-wrapper') : null;
        if (wrapper) {
            return wrapper.querySelector('img, video');
        }

        return null;
    }

    function updateCursorTooltipContent(forceRefresh = false) {
        if (!enableCursorTooltip || !cursorTooltip) return;

        // マウスカーソルが非表示状態（操作がない時など）なら、ツールチップも隠す
        if (document.documentElement.classList.contains('hide-cursor')) {
            cursorTooltip.style.opacity = '0';
            return;
        }

        if (forceRefresh || !hoveredImageElement || !hoveredImageElement.isConnected) {
            hoveredImageElement = getMediaElementUnderMouse();
        }

        const target = hoveredImageElement;
        if (target && (target.tagName === 'IMG' || target.tagName === 'VIDEO') && target.isConnected) {
            const currentSrc = target.currentSrc || target.src;
            let filename = '';

            // ⚡ Bolt Optimization: Only update DOM text content when hovered image changes to prevent text layout recalculation
            let tipWidth = 0;
            let tipHeight = 0;

            if (forceRefresh || cursorTooltip.dataset.currentSrc !== currentSrc) {
                filename = typeof getFilename === 'function' ? getFilename(currentSrc) : '';
                const foldername = typeof getFolderDisplayName === 'function' ? getFolderDisplayName(currentSrc) : '';
                if (filename) {
                    cursorTooltip.textContent = foldername ? `${foldername} > ${filename}` : filename;
                    cursorTooltip.dataset.currentSrc = currentSrc;

                    // ⚡ Bolt Optimization: Cache tooltip dimensions when content changes to prevent DOM reads on every mousemove
                    tipWidth = cursorTooltip.offsetWidth;
                    tipHeight = cursorTooltip.offsetHeight;
                    cursorTooltip.dataset.tipWidth = tipWidth;
                    cursorTooltip.dataset.tipHeight = tipHeight;
                } else {
                    cursorTooltip.style.opacity = '0';
                    cursorTooltip.dataset.currentSrc = '';
                    return;
                }
            } else if (currentSrc) {
                // If the src hasn't changed, we can assume there's a valid filename because of the previous execution
                filename = 'valid';
                tipWidth = parseInt(cursorTooltip.dataset.tipWidth) || 0;
                tipHeight = parseInt(cursorTooltip.dataset.tipHeight) || 0;
            }

            if (filename) {
                // Position the tooltip at the current mouse position
                cursorTooltip.style.left = `${lastMouseX}px`;
                cursorTooltip.style.top = `${lastMouseY}px`;
                
                // Perform boundary checks for fixed tooltip layout
                let offsetX = 15;
                let offsetY = 15;
                
                if (lastMouseX + tipWidth + 15 > window.innerWidth) {
                    offsetX = -(tipWidth + 15);
                }
                if (lastMouseY + tipHeight + 15 > window.innerHeight) {
                    offsetY = -(tipHeight + 15);
                }
                
                cursorTooltip.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
                cursorTooltip.style.opacity = '1';
            } else {
                cursorTooltip.style.opacity = '0';
                cursorTooltip.dataset.currentSrc = '';
            }
        } else {
            cursorTooltip.style.opacity = '0';
            cursorTooltip.dataset.currentSrc = '';
        }
    }

    window.updateCursorTooltipContent = updateCursorTooltipContent;

    function openSettingsModal() {
        if (!settingsModal) return;
        previousFocus = document.activeElement;
        
        syncSettingsToUI();
        if (videoToolsStatus === null) {
            checkVideoTools();
        }
        
        settingsModal.style.display = 'block';
        document.body.style.overflow = 'hidden';
        
        const closeBtn = document.getElementById('close-settings-modal');
        if (closeBtn) closeBtn.focus();
    }

    function closeSettingsModal() {
        if (!settingsModal) return;
        if (settingsResetConfirmOverlay) {
            settingsResetConfirmOverlay.classList.remove('show');
        }
        settingsModal.style.display = 'none';
        document.body.style.overflow = '';
        if (previousFocus) {
            previousFocus.focus();
        }
    }

    function syncSettingsToUI() {
        // Mode
        const modeSelect = document.getElementById('settings-display-mode');
        if (modeSelect) {
            modeSelect.value = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        }
        
        // Gallery Sort
        const gallerySortSelect = document.getElementById('settings-gallery-sort');
        if (gallerySortSelect) {
            gallerySortSelect.value = localStorage.getItem(STORAGE_KEY_GALLERY_SORT) || 'random';
        }
        
        // Dual Sort
        const dualSortSelect = document.getElementById('settings-dual-sort');
        if (dualSortSelect) {
            dualSortSelect.value = localStorage.getItem(STORAGE_KEY_DUAL_SORT) || 'asc';
        }
        
        // Dual RTL (Direction)
        const dualRtlCheckbox = document.getElementById('settings-dual-rtl');
        if (dualRtlCheckbox) {
            dualRtlCheckbox.checked = localStorage.getItem(STORAGE_KEY_DUAL_RTL) !== 'false';
        }
        
        // Seekbar Visible
        const seekbarCheckbox = document.getElementById('settings-seekbar-visible');
        if (seekbarCheckbox) {
            seekbarCheckbox.checked = localStorage.getItem(STORAGE_KEY_SEEKBAR_VISIBLE) === 'true';
        }

        // Seekbar Hover Peek
        const seekbarHoverPeekCheckbox = document.getElementById('settings-seekbar-hover-peek');
        if (seekbarHoverPeekCheckbox) {
            seekbarHoverPeekCheckbox.checked = isSeekbarHoverPeekEnabled;
        }

        // Seekbar Hover Area
        const seekbarHoverAreaSelect = document.getElementById('settings-seekbar-hover-area');
        if (seekbarHoverAreaSelect) {
            seekbarHoverAreaSelect.value = seekbarHoverArea;
            seekbarHoverAreaSelect.disabled = !isSeekbarHoverPeekEnabled;
        }
        
        // Color Mode
        const colorModeSelect = document.getElementById('settings-color-mode');
        if (colorModeSelect) {
            colorModeSelect.innerHTML = '';
            colorModeNames.forEach((name, index) => {
                const opt = document.createElement('option');
                opt.value = index;
                opt.textContent = name;
                colorModeSelect.appendChild(opt);
            });
            colorModeSelect.value = currentColorModeIndex;
        }
        
        // Cursor Tooltip
        const cursorTooltipCheckbox = document.getElementById('settings-cursor-tooltip');
        if (cursorTooltipCheckbox) {
            cursorTooltipCheckbox.checked = enableCursorTooltip;
        }
        
        // Enable Include (Filter)
        const enableIncludeCheckbox = document.getElementById('settings-enable-include');
        if (enableIncludeCheckbox) {
            enableIncludeCheckbox.checked = enableInclude;
        }

        // Video Keyframe Mode
        updateVideoKeyframeSettingUI();

        // Columns
        const columnRange = document.getElementById('settings-column-count');
        const columnValueText = document.getElementById('settings-column-count-value');
        if (columnRange && columnValueText) {
            const cols = parseInt(localStorage.getItem('imageflow_column_count')) || 2;
            columnRange.value = cols;
            columnValueText.textContent = cols;
        }

        // Scroll Speed
        const speedRange = document.getElementById('settings-scroll-speed');
        const speedValueText = document.getElementById('settings-scroll-speed-value');
        if (speedRange && speedValueText) {
            const speed = parseFloat(localStorage.getItem('imageflow_scroll_speed')) || 0;
            speedRange.value = speed;
            speedValueText.textContent = speed.toFixed(1);
        }

        // Gallery Ken Burns
        const kenBurnsCheckbox = document.getElementById('settings-gallery-ken-burns');
        const kenBurnsStrengthRange = document.getElementById('settings-gallery-ken-burns-strength');
        const kenBurnsStrengthValueText = document.getElementById('settings-gallery-ken-burns-strength-value');
        const kenBurnsEnabled = localStorage.getItem('imageflow_gallery_ken_burns') === 'true';
        const kenBurnsStrength = parseInt(localStorage.getItem('imageflow_gallery_ken_burns_strength'), 10);
        const validKenBurnsStrength = isNaN(kenBurnsStrength) ? 15 : Math.min(30, Math.max(5, kenBurnsStrength));
        if (kenBurnsCheckbox) {
            kenBurnsCheckbox.checked = kenBurnsEnabled;
        }
        if (kenBurnsStrengthRange && kenBurnsStrengthValueText) {
            kenBurnsStrengthRange.value = validKenBurnsStrength;
            kenBurnsStrengthValueText.textContent = validKenBurnsStrength + '%';
            kenBurnsStrengthRange.disabled = !kenBurnsEnabled;
        }

        // Dual Interval
        const intervalRange = document.getElementById('settings-dual-interval');
        const intervalValueText = document.getElementById('settings-dual-interval-value');
        if (intervalRange && intervalValueText) {
            const interval = parseFloat(localStorage.getItem(STORAGE_KEY_DUAL_INTERVAL)) || 0;
            intervalRange.value = interval;
            intervalValueText.textContent = interval + 's';
        }

        // Mouse Sensitivity (Threshold)
        const mouseThresholdRange = document.getElementById('settings-mouse-threshold');
        const mouseThresholdValueText = document.getElementById('settings-mouse-threshold-value');
        if (mouseThresholdRange && mouseThresholdValueText) {
            mouseThresholdRange.value = mouseActivityThreshold;
            mouseThresholdValueText.textContent = mouseActivityThreshold + 'px';
        }
    }

    function applySortChange(mode, newSortMode) {
        let currentImgUrl = null;
        if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive && allImagesUrls.length > 0) {
            currentImgUrl = allImagesUrls[DualView.currentIndex];
            if (dualSortMode === 'asc') {
                lastDualIndex = DualView.currentIndex;
                localStorage.setItem(STORAGE_KEY_DUAL_INDEX, lastDualIndex);
            } else if (dualSortMode === 'folder-random' && currentImgUrl && typeof getFolderPath === 'function') {
                const fp = getFolderPath(currentImgUrl);
                if (fp) localStorage.setItem(STORAGE_KEY_DUAL_FOLDER_PATH, fp);
            }
            dualSortMode = newSortMode;
            localStorage.setItem(STORAGE_KEY_DUAL_SORT, dualSortMode);
        } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive && allImagesUrls.length > 0) {
            currentImgUrl = allImagesUrls[GalleryView.currentIndex];
            if (gallerySortMode === 'asc') {
                localStorage.setItem(STORAGE_KEY_GALLERY_INDEX, GalleryView.currentIndex);
            } else if (gallerySortMode === 'folder-random' && currentImgUrl && typeof getFolderPath === 'function') {
                const fp = getFolderPath(currentImgUrl);
                if (fp) localStorage.setItem(STORAGE_KEY_GALLERY_FOLDER_PATH, fp);
            }
            gallerySortMode = newSortMode;
            localStorage.setItem(STORAGE_KEY_GALLERY_SORT, gallerySortMode);
        } else {
            if (mode === 'dual') {
                dualSortMode = newSortMode;
                localStorage.setItem(STORAGE_KEY_DUAL_SORT, dualSortMode);
            } else {
                gallerySortMode = newSortMode;
                localStorage.setItem(STORAGE_KEY_GALLERY_SORT, gallerySortMode);
            }
            updateSortIcon();
            return;
        }

        updateSortIcon();

        const activeSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        fetch(`/api/images?sort=${activeSort}&enableInclude=${enableInclude}&compact=1`)
            .then(r => r.json())
            .then(data => {
                currentConfigFile = data.configFile || '';
                allImagesUrls = expandCompactImages(data);
                updateFolderDrawer();

                const sortNames = {
                    'asc': '昇順',
                    'folder-random': 'フォルダ単位ランダム',
                    'random': 'ランダム'
                };
                const sortName = sortNames[activeSort] || 'ランダム';

                if (allImagesUrls.length === 0) {
                    seekbar.max = 0;
                    seekbar.value = 0;
                    seekbarInfo.textContent = '0 / 0';
                    seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                    if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                        DualView.updateImagesAndReset([], 0, true);
                    } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                        GalleryView.updateImagesAndReset([], 0);
                    }
                    showModeOverlay('画像が見つかりませんでした', sortName, 0);
                    return;
                }

                let targetIndex = 0;
                if (currentImgUrl) {
                    const newIdx = allImagesUrls.indexOf(currentImgUrl);
                    if (activeSort === 'asc') {
                        if (mode === 'dual' && lastDualIndex >= 0) {
                            targetIndex = lastDualIndex;
                        } else if (mode === 'gallery') {
                            const savedGalleryIndex = parseInt(localStorage.getItem(STORAGE_KEY_GALLERY_INDEX)) || 0;
                            targetIndex = savedGalleryIndex;
                        } else if (newIdx >= 0) {
                            targetIndex = newIdx;
                        }
                    } else if (activeSort === 'folder-random') {
                        if (newIdx >= 0) {
                            targetIndex = getFolderBounds(newIdx, allImagesUrls).start;
                        } else {
                            const savedFolder = localStorage.getItem(mode === 'dual' ? STORAGE_KEY_DUAL_FOLDER_PATH : STORAGE_KEY_GALLERY_FOLDER_PATH);
                            let found = -1;
                            if (savedFolder && typeof getFolderPath === 'function') {
                                for (let i = 0; i < allImagesUrls.length; i++) {
                                    if (getFolderPath(allImagesUrls[i]) === savedFolder) {
                                        found = i;
                                        break;
                                    }
                                }
                            }
                            targetIndex = (found >= 0) ? found : 0;
                        }
                    } else {
                        if (newIdx >= 0) targetIndex = newIdx;
                    }
                }

                if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                    DualView.updateImagesAndReset(allImagesUrls, targetIndex, true);
                } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                    GalleryView.updateImagesAndReset(allImagesUrls, targetIndex);
                }
                showModeOverlay('ソート変更', sortName, allImagesUrls.length);
                updateFilterBar(data);
            }).catch(console.error);
    }

    function setDirectionFromUI(isRtl) {
        localStorage.setItem(STORAGE_KEY_DUAL_RTL, isRtl);
        if (typeof DualView !== 'undefined') DualView.setDirection(isRtl);
        if (typeof GalleryView !== 'undefined') GalleryView.setDirection(isRtl);
        updateDirIcon();
        showDirectionArrow(isRtl);
        const dirText = isRtl ? '右から左へ' : '左から右へ';
        const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M19 15l-3.5-3.5L14 13l2.5 2.5H5v2h11.5L14 20l1.5 1.5L19 18v-3zM5 9l3.5 3.5L10 11 7.5 8.5H19v-2H7.5L10 4 8.5 2.5 5 6v3z"/></svg>';
        showModeOverlay('表示順変更', dirText, null, iconHtml);
    }

    function setSeekbarVisibleFromUI(visible) {
        if (!seekbarContainer) return;
        hideSeekbarPeekImmediately();
        if (visible) {
            seekbarContainer.classList.remove('user-hidden');
            if (seekbarToggleIcon) seekbarToggleIcon.style.color = '#3498db';
            localStorage.setItem(STORAGE_KEY_SEEKBAR_VISIBLE, 'true');
            if (seekbarToggleBtn) {
                seekbarToggleBtn.title = 'シークバー非表示 (S)';
                seekbarToggleBtn.setAttribute('aria-label', seekbarToggleBtn.title);
            }
        } else {
            seekbarContainer.classList.add('user-hidden');
            if (seekbarToggleIcon) seekbarToggleIcon.style.color = '';
            localStorage.setItem(STORAGE_KEY_SEEKBAR_VISIBLE, 'false');
            if (seekbarToggleBtn) {
                seekbarToggleBtn.title = 'シークバー表示 (S)';
                seekbarToggleBtn.setAttribute('aria-label', seekbarToggleBtn.title);
            }
        }
    }

    function setColorModeFromUI(index) {
        const colorModes = ['', 'color-mode-gray', 'color-mode-sepia', 'color-mode-invert', 'color-mode-contrast', 'color-mode-saturate', 'color-mode-blur', 'color-mode-pixel', 'color-mode-crt'];
        
        if (colorModes[currentColorModeIndex]) {
            document.body.classList.remove(colorModes[currentColorModeIndex]);
        }
        
        currentColorModeIndex = parseInt(index) || 0;
        localStorage.setItem(STORAGE_KEY_COLOR_MODE, currentColorModeIndex);
        
        if (colorModes[currentColorModeIndex]) {
            document.body.classList.add(colorModes[currentColorModeIndex]);
        }
        
        const paletteIcon = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1-.23-.27-.38-.62-.38-1 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg>';
        showModeOverlay('色モード', colorModeNames[currentColorModeIndex], null, paletteIcon);

        if (colorModeBtn) {
            colorModeBtn.title = `色モード変更 (${colorModeNames[currentColorModeIndex]}) (C)`;
            colorModeBtn.setAttribute('aria-label', colorModeBtn.title);
        }
    }

    function setCursorTooltipFromUI(enable) {
        enableCursorTooltip = !!enable;
        localStorage.setItem(STORAGE_KEY_CURSOR_TOOLTIP, enableCursorTooltip);
        if (cursorTooltipIcon) {
            cursorTooltipIcon.style.color = enableCursorTooltip ? '#3498db' : '';
        }
        if (!enableCursorTooltip && cursorTooltip) {
            cursorTooltip.style.opacity = '0';
        }
        const stateText = enableCursorTooltip ? '有効' : '無効';
        const iconHtml = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>';
        showModeOverlay('ファイル名表示', stateText, null, iconHtml);
        if (enableCursorTooltip) updateCursorTooltipContent();

        if (cursorTooltipBtn) {
            cursorTooltipBtn.title = enableCursorTooltip ? 'ファイル名表示を無効にする (I)' : 'ファイル名表示を有効にする (I)';
            cursorTooltipBtn.setAttribute('aria-label', cursorTooltipBtn.title);
        }
    }

    function setIncludeEnabledFromUI(enable) {
        enableInclude = !!enable;
        localStorage.setItem(STORAGE_KEY_ENABLE_INCLUDE, enableInclude);
        updateIncludeIcon();

        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        
        let currentImgUrl = null;
        if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive && allImagesUrls.length > 0) {
            currentImgUrl = allImagesUrls[DualView.currentIndex];
        } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive && allImagesUrls.length > 0) {
            currentImgUrl = allImagesUrls[GalleryView.currentIndex];
        }
        
        fetch(`/api/images?sort=${currentSort}&enableInclude=${enableInclude}&compact=1`)
            .then(r => r.json())
            .then(data => {
                currentConfigFile = data.configFile || '';
                allImagesUrls = expandCompactImages(data);
                updateFolderDrawer();
                const total = data.totalFound !== undefined ? data.totalFound : allImagesUrls.length;
                
                if (total === 0) {
                    seekbar.max = 0;
                    seekbar.value = 0;
                    seekbarInfo.textContent = '0 / 0';
                    seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                    if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                        GalleryView.updateImagesAndReset([], 0);
                    }
                    if (typeof DualView !== 'undefined' && DualView.isActive) {
                        DualView.updateImagesAndReset([], 0, true);
                    }
                    showModeOverlay('画像が見つかりませんでした', '', 0);
                    return;
                }
                
                let targetIndex = 0;
                if (currentImgUrl) {
                    const newIdx = allImagesUrls.indexOf(currentImgUrl);
                    if (newIdx >= 0) targetIndex = newIdx;
                }
                
                if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                    DualView.updateImagesAndReset(allImagesUrls, targetIndex, true);
                } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                    GalleryView.updateImagesAndReset(allImagesUrls, targetIndex);
                }
                updateFilterBar(data);
                
                const stateText = enableInclude ? '有効' : '無効';
                const includeIcon = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z"/></svg>';
                showModeOverlay('フィルター', stateText, allImagesUrls.length, includeIcon);
            }).catch(console.error);
    }

    // --- Global Event Listeners ---

    reloadBtn.addEventListener('click', (e) => { e.stopPropagation(); loadImages(); });
    modeBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleMode(); });
    sortBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleSort(); });
    fullscreenBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleFullscreen(); });
    dirBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleDirection(); });
    seekbarToggleBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleSeekbar(); });
    if(includeToggleBtn) includeToggleBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleInclude(); });
    if(colorModeBtn) colorModeBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleColorMode(e.shiftKey); });
    if(cursorTooltipBtn) cursorTooltipBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleCursorTooltip(); });

    if (settingsBtn) {
        settingsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openSettingsModal();
        });
    }

    if (settingsModal) {
        settingsModal.addEventListener('click', (e) => {
            e.stopPropagation();
        });
    }

    // Settings modal event listeners
    const closeSettingsModalBtn = document.getElementById('close-settings-modal');
    if (closeSettingsModalBtn) {
        closeSettingsModalBtn.addEventListener('click', closeSettingsModal);
    }

    const settingsResetBtn = document.getElementById('settings-reset-btn');
    if (settingsResetBtn) {
        settingsResetBtn.addEventListener('click', () => {
            if (settingsResetConfirmOverlay) {
                settingsResetConfirmOverlay.classList.add('show');
            }
        });
    }

    if (settingsResetConfirmBtn) {
        settingsResetConfirmBtn.addEventListener('click', () => {
            resetAllSettings();
            if (settingsResetConfirmOverlay) {
                settingsResetConfirmOverlay.classList.remove('show');
            }
            closeSettingsModal();
        });
    }

    if (settingsResetCancelBtn) {
        settingsResetCancelBtn.addEventListener('click', () => {
            if (settingsResetConfirmOverlay) {
                settingsResetConfirmOverlay.classList.remove('show');
            }
        });
    }

    // Display Mode
    const modeSelect = document.getElementById('settings-display-mode');
    if (modeSelect) {
        modeSelect.addEventListener('change', () => {
            const currentMode = GalleryView.isActive ? 'gallery' : 'dual';
            const newMode = modeSelect.value;
            if (currentMode !== newMode) {
                toggleMode();
            }
        });
    }

    // Gallery Sort
    const gallerySortSelect = document.getElementById('settings-gallery-sort');
    if (gallerySortSelect) {
        gallerySortSelect.addEventListener('change', () => {
            applySortChange('gallery', gallerySortSelect.value);
        });
    }

    // Dual Sort
    const dualSortSelect = document.getElementById('settings-dual-sort');
    if (dualSortSelect) {
        dualSortSelect.addEventListener('change', () => {
            applySortChange('dual', dualSortSelect.value);
        });
    }

    // Dual RTL (Direction)
    const dualRtlCheckbox = document.getElementById('settings-dual-rtl');
    if (dualRtlCheckbox) {
        dualRtlCheckbox.addEventListener('change', () => {
            setDirectionFromUI(dualRtlCheckbox.checked);
        });
    }

    // Seekbar Visible
    const seekbarCheckbox = document.getElementById('settings-seekbar-visible');
    if (seekbarCheckbox) {
        seekbarCheckbox.addEventListener('change', () => {
            setSeekbarVisibleFromUI(seekbarCheckbox.checked);
        });
    }

    // Seekbar Hover Peek & Area
    const seekbarHoverPeekCheckbox = document.getElementById('settings-seekbar-hover-peek');
    const seekbarHoverAreaSelect = document.getElementById('settings-seekbar-hover-area');
    if (seekbarHoverPeekCheckbox) {
        seekbarHoverPeekCheckbox.addEventListener('change', () => {
            isSeekbarHoverPeekEnabled = seekbarHoverPeekCheckbox.checked;
            localStorage.setItem(STORAGE_KEY_SEEKBAR_HOVER_PEEK, isSeekbarHoverPeekEnabled ? 'true' : 'false');
            if (seekbarHoverAreaSelect) {
                seekbarHoverAreaSelect.disabled = !isSeekbarHoverPeekEnabled;
            }
            if (!isSeekbarHoverPeekEnabled) {
                hideSeekbarPeekImmediately();
            }
        });
    }
    if (seekbarHoverAreaSelect) {
        seekbarHoverAreaSelect.addEventListener('change', () => {
            seekbarHoverArea = seekbarHoverAreaSelect.value;
            localStorage.setItem(STORAGE_KEY_SEEKBAR_HOVER_AREA, seekbarHoverArea);
        });
    }

    // Color Mode
    const colorModeSelect = document.getElementById('settings-color-mode');
    if (colorModeSelect) {
        colorModeSelect.addEventListener('change', () => {
            setColorModeFromUI(colorModeSelect.value);
        });
    }

    // Cursor Tooltip
    const cursorTooltipCheckbox = document.getElementById('settings-cursor-tooltip');
    if (cursorTooltipCheckbox) {
        cursorTooltipCheckbox.addEventListener('change', () => {
            setCursorTooltipFromUI(cursorTooltipCheckbox.checked);
        });
    }

    // Filter Enable
    const enableIncludeCheckbox = document.getElementById('settings-enable-include');
    if (enableIncludeCheckbox) {
        enableIncludeCheckbox.addEventListener('change', () => {
            setIncludeEnabledFromUI(enableIncludeCheckbox.checked);
        });
    }

    // Video Keyframe Mode
    const videoKeyframeCheckbox = document.getElementById('settings-video-keyframe');
    if (videoKeyframeCheckbox) {
        videoKeyframeCheckbox.addEventListener('change', () => {
            setVideoKeyframeModeFromUI(videoKeyframeCheckbox.checked);
        });
    }

    // Video Keyframe Order Mode
    const videoKeyframeModeSelect = document.getElementById('settings-video-keyframe-mode');
    if (videoKeyframeModeSelect) {
        videoKeyframeModeSelect.addEventListener('change', () => {
            setVideoKeyframeOrderModeFromUI(videoKeyframeModeSelect.value);
        });
    }

    function setVideoKeyframeModeFromUI(enable) {
        if (videoToolsStatus !== null && !videoToolsStatus.available) {
            updateVideoKeyframeSettingUI();
            return;
        }
        videoAsKeyframe = !!enable;
        localStorage.setItem(STORAGE_KEY_VIDEO_KEYFRAME, videoAsKeyframe ? 'true' : 'false');
        updateVideoKeyframeSettingUI();
        refreshViewsForVideoMode();
    }

    function setVideoKeyframeOrderModeFromUI(mode) {
        videoKeyframeMode = mode === 'sequential' ? 'sequential' : 'random';
        localStorage.setItem(STORAGE_KEY_VIDEO_KEYFRAME_MODE, videoKeyframeMode);
        updateVideoKeyframeSettingUI();
        if (videoAsKeyframe && (videoToolsStatus === null || videoToolsStatus.available)) {
            refreshViewsForVideoMode();
        }
    }

    checkVideoTools();

    // Columns
    const columnRange = document.getElementById('settings-column-count');
    const columnValueText = document.getElementById('settings-column-count-value');
    if (columnRange && columnValueText) {
        columnRange.addEventListener('input', () => {
            const cols = parseInt(columnRange.value);
            columnValueText.textContent = cols;
            if (typeof GalleryView !== 'undefined') {
                if (GalleryView.isActive) {
                    const currentCount = parseInt(localStorage.getItem('imageflow_column_count')) || 2;
                    const delta = cols - currentCount;
                    if (delta !== 0) {
                        GalleryView.changeColumnCount(delta);
                    }
                } else {
                    localStorage.setItem('imageflow_column_count', cols);
                }
            }
        });
    }

    // Scroll Speed
    const speedRange = document.getElementById('settings-scroll-speed');
    const speedValueText = document.getElementById('settings-scroll-speed-value');
    if (speedRange && speedValueText) {
        speedRange.addEventListener('input', () => {
            const speed = parseFloat(speedRange.value);
            speedValueText.textContent = speed.toFixed(1);
            if (typeof GalleryView !== 'undefined') {
                if (GalleryView.isActive) {
                    const currentSpeed = parseFloat(localStorage.getItem('imageflow_scroll_speed')) || 0;
                    const delta = speed - currentSpeed;
                    if (delta !== 0) {
                        GalleryView.changeScrollSpeed(delta);
                    }
                } else {
                    localStorage.setItem('imageflow_scroll_speed', speed);
                }
            }
        });
    }

    // Gallery Ken Burns
    const kenBurnsCheckbox = document.getElementById('settings-gallery-ken-burns');
    const kenBurnsStrengthRange = document.getElementById('settings-gallery-ken-burns-strength');
    const kenBurnsStrengthValueText = document.getElementById('settings-gallery-ken-burns-strength-value');
    if (kenBurnsCheckbox) {
        kenBurnsCheckbox.addEventListener('change', () => {
            const enabled = kenBurnsCheckbox.checked;
            if (kenBurnsStrengthRange) {
                kenBurnsStrengthRange.disabled = !enabled;
            }
            if (typeof GalleryView !== 'undefined' && typeof GalleryView.setKenBurnsEnabled === 'function') {
                GalleryView.setKenBurnsEnabled(enabled);
            } else {
                localStorage.setItem('imageflow_gallery_ken_burns', enabled ? 'true' : 'false');
            }
        });
    }
    if (kenBurnsStrengthRange && kenBurnsStrengthValueText) {
        kenBurnsStrengthRange.addEventListener('input', () => {
            const strength = parseInt(kenBurnsStrengthRange.value, 10);
            kenBurnsStrengthValueText.textContent = strength + '%';
            if (typeof GalleryView !== 'undefined' && typeof GalleryView.setKenBurnsStrength === 'function') {
                GalleryView.setKenBurnsStrength(strength);
            } else {
                localStorage.setItem('imageflow_gallery_ken_burns_strength', String(strength));
            }
        });
    }

    // Dual Interval
    const intervalRange = document.getElementById('settings-dual-interval');
    const intervalValueText = document.getElementById('settings-dual-interval-value');
    if (intervalRange && intervalValueText) {
        intervalRange.addEventListener('input', () => {
            const interval = parseFloat(intervalRange.value);
            intervalValueText.textContent = interval + 's';
            dualInterval = interval;
            localStorage.setItem(STORAGE_KEY_DUAL_INTERVAL, interval);
            if (interval !== 0) {
                localStorage.setItem(STORAGE_KEY_DUAL_SPEED, interval);
                lastActiveDualInterval = interval;
            }
            if (typeof DualView !== 'undefined') {
                DualView.setAutoAdvance(interval);
            }
            updateStopBtnIcon();
        });
    }

    // Mouse Sensitivity (Threshold)
    const mouseThresholdRange = document.getElementById('settings-mouse-threshold');
    const mouseThresholdValueText = document.getElementById('settings-mouse-threshold-value');
    if (mouseThresholdRange && mouseThresholdValueText) {
        mouseThresholdRange.addEventListener('input', () => {
            const val = parseInt(mouseThresholdRange.value, 10);
            mouseThresholdValueText.textContent = val + 'px';
            mouseActivityThreshold = val;
            localStorage.setItem(STORAGE_KEY_MOUSE_THRESHOLD, val);
        });
    }

    function updateSelectedFilesDisplay() {
        if (!selectedFilesContainer || !fileListContainer) return;
        selectedFilesContainer.innerHTML = '';
        
        const checkedItems = Array.from(fileListContainer.querySelectorAll('.file-item'))
            .filter(item => {
                const cb = item.querySelector('input[type="checkbox"]');
                return cb && cb.checked;
            });

        if (checkedItems.length === 0) {
            const noSelectionSpan = document.createElement('span');
            noSelectionSpan.textContent = '選択されていません';
            noSelectionSpan.style.color = 'rgba(255, 255, 255, 0.4)';
            noSelectionSpan.style.fontSize = '0.9em';
            noSelectionSpan.style.fontStyle = 'italic';
            noSelectionSpan.style.padding = '4px 0';
            selectedFilesContainer.appendChild(noSelectionSpan);
            return;
        }

        checkedItems.forEach(item => {
            const filename = item.getAttribute('data-filename');
            const chip = document.createElement('span');
            chip.textContent = filename;
            chip.style.background = 'rgba(52, 152, 219, 0.15)';
            chip.style.border = '1px solid rgba(52, 152, 219, 0.4)';
            chip.style.color = '#3498db';
            chip.style.padding = '4px 10px';
            chip.style.borderRadius = '16px';
            chip.style.fontSize = '0.85em';
            chip.style.fontWeight = 'bold';
            chip.style.display = 'inline-flex';
            chip.style.alignItems = 'center';
            selectedFilesContainer.appendChild(chip);
        });
    }

    if(fileSelectBtn) {
        fileSelectBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (configFilterInput) {
                configFilterInput.value = '';
            }
            if (clearConfigFilter) {
                clearConfigFilter.style.display = 'none';
            }
            if (configSelectError) {
                configSelectError.textContent = '';
                configSelectError.style.display = 'none';
            }
            const currentMode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
            const modeBadge = document.getElementById('file-select-mode-badge');
            if (modeBadge) {
                modeBadge.textContent = currentMode === 'dual' ? 'デュアルビュー' : 'ギャラリービュー';
            }
            fetch(`/api/config-files?mode=${encodeURIComponent(currentMode)}`)
                .then(r => r.json())
                .then(res => {
                    if (res.error) {
                        alert(res.error);
                        return;
                    }
                    fileListContainer.innerHTML = '';
                    if (res.files.length === 0) {
                        fileListContainer.innerHTML = `
                            <div style="text-align: center; color: #aaa; padding: 20px 0;">
                                <div style="margin-bottom: 10px;">
                                    <svg viewBox="0 0 24 24" style="width: 48px; height: 48px; fill: rgba(255, 255, 255, 0.2);">
                                        <path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/>
                                    </svg>
                                </div>
                                <div style="font-size: 1.1em; font-weight: bold; margin-bottom: 8px; color: #ddd;">設定ファイルがありません</div>
                                <div style="font-size: 0.9em; color: #888; line-height: 1.4;">
                                    <code>config</code> フォルダ内に <code>.txt</code> ファイルを配置すると<br>
                                    ここに表示されます。
                                </div>
                            </div>
                        `;
                    }
                    const savedModeFiles = getModeConfigFiles(currentMode);
                    let activeConfigFiles = savedModeFiles;
                    if (!activeConfigFiles || activeConfigFiles.length === 0) {
                        if (res.modeCurrent && res.modeCurrent.length > 0) {
                            activeConfigFiles = res.modeCurrent;
                        } else if (currentMode === 'dual' && res.files.includes('dual_folders.txt')) {
                            activeConfigFiles = ['dual_folders.txt'];
                        } else {
                            activeConfigFiles = res.current;
                        }
                    }

                    res.files.forEach(file => {
                        const itemContainer = document.createElement('div');
                        itemContainer.className = 'file-item';
                        itemContainer.setAttribute('role', 'checkbox');
                        const isActive = Array.isArray(activeConfigFiles) ? activeConfigFiles.includes(file) : (file === activeConfigFiles);
                        itemContainer.setAttribute('aria-checked', isActive ? 'true' : 'false');
                        itemContainer.setAttribute('tabindex', '0');
                        itemContainer.setAttribute('data-filename', file);
                        itemContainer.style.display = 'flex';
                        itemContainer.style.alignItems = 'center';
                        itemContainer.style.justifyContent = 'space-between';
                        itemContainer.style.padding = '8px 12px';
                        itemContainer.style.borderRadius = '8px';
                        itemContainer.style.cursor = 'pointer';
                        itemContainer.style.transition = 'background 0.2s';

                        const leftDiv = document.createElement('div');
                        leftDiv.style.display = 'flex';
                        leftDiv.style.alignItems = 'center';
                        leftDiv.style.gap = '10px';
                        leftDiv.style.flex = '1';

                        const checkbox = document.createElement('input');
                        checkbox.type = 'checkbox';
                        checkbox.checked = isActive;
                        checkbox.tabIndex = -1;
                        checkbox.setAttribute('aria-hidden', 'true');
                        checkbox.style.cursor = 'pointer';
                        checkbox.style.width = '18px';
                        checkbox.style.height = '18px';
                        checkbox.style.accentColor = '#3498db';

                        const textSpan = document.createElement('span');
                        textSpan.textContent = file;
                        textSpan.style.fontSize = '1.05em';

                        leftDiv.appendChild(checkbox);
                        leftDiv.appendChild(textSpan);
                        itemContainer.appendChild(leftDiv);

                        const editBtn = document.createElement('button');
                        editBtn.type = 'button';
                        editBtn.className = 'edit-file-btn';
                        editBtn.title = 'ファイルを編集';
                        editBtn.setAttribute('aria-label', `${file} を編集`);
                        editBtn.innerHTML = '<svg viewBox="0 0 24 24" style="width:16px; height:16px; fill:currentColor;"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
                        editBtn.style.background = 'transparent';
                        editBtn.style.border = 'none';
                        editBtn.style.color = '#aaa';
                        editBtn.style.cursor = 'pointer';
                        editBtn.style.padding = '4px';
                        editBtn.style.borderRadius = '4px';
                        editBtn.style.display = 'flex';
                        editBtn.style.alignItems = 'center';
                        editBtn.style.justifyContent = 'center';
                        editBtn.addEventListener('click', (e) => {
                            e.stopPropagation();
                            openConfigEditModal(file);
                        });

                        itemContainer.appendChild(editBtn);

                        if (isActive) {
                            itemContainer.classList.add('active');
                            itemContainer.style.background = 'rgba(52, 152, 219, 0.15)';
                            itemContainer.style.border = '1px solid rgba(52, 152, 219, 0.4)';
                        } else {
                            itemContainer.style.border = '1px solid rgba(255, 255, 255, 0.05)';
                        }

                        const toggleSelection = () => {
                            checkbox.checked = !checkbox.checked;
                            itemContainer.setAttribute('aria-checked', checkbox.checked ? 'true' : 'false');
                            if (checkbox.checked) {
                                itemContainer.classList.add('active');
                                itemContainer.style.background = 'rgba(52, 152, 219, 0.15)';
                                itemContainer.style.border = '1px solid rgba(52, 152, 219, 0.4)';
                            } else {
                                itemContainer.classList.remove('active');
                                itemContainer.style.background = '';
                                itemContainer.style.border = '1px solid rgba(255, 255, 255, 0.05)';
                            }
                            updateSelectedFilesDisplay();
                        };

                        itemContainer.addEventListener('click', (e) => {
                            if (e.target !== checkbox) {
                                toggleSelection();
                            } else {
                                itemContainer.setAttribute('aria-checked', checkbox.checked ? 'true' : 'false');
                                if (checkbox.checked) {
                                    itemContainer.classList.add('active');
                                    itemContainer.style.background = 'rgba(52, 152, 219, 0.15)';
                                    itemContainer.style.border = '1px solid rgba(52, 152, 219, 0.4)';
                                } else {
                                    itemContainer.classList.remove('active');
                                    itemContainer.style.background = '';
                                    itemContainer.style.border = '1px solid rgba(255, 255, 255, 0.05)';
                                }
                                updateSelectedFilesDisplay();
                            }
                        });

                        itemContainer.addEventListener('keydown', (e) => {
                            if (e.key === ' ' || e.key === 'Enter') {
                                e.preventDefault();
                                toggleSelection();
                            }
                        });

                        fileListContainer.appendChild(itemContainer);
                    });
                    updateSelectedFilesDisplay();
                    previousFocus = document.activeElement;
                    fileSelectModal.style.display = 'block';
                    document.body.style.overflow = 'hidden'; // Block background scroll
                    const firstBtn = fileSelectModal.querySelector('.file-item');
                    if (firstBtn) {
                        firstBtn.focus();
                    } else if (closeFileModal) {
                        closeFileModal.focus();
                    }
                })
                .catch(console.error);
        });
    }

    if (applyFileModal) {
        applyFileModal.addEventListener('click', () => {
            const checkedItems = Array.from(fileListContainer.querySelectorAll('.file-item'))
                .filter(item => {
                    const cb = item.querySelector('input[type="checkbox"]');
                    return cb && cb.checked;
                })
                .map(item => item.getAttribute('data-filename'));

            if (checkedItems.length === 0) {
                if (configSelectError) {
                    configSelectError.textContent = '少なくとも1つの設定ファイルを選択してください。';
                    configSelectError.style.display = 'block';
                    if (configSelectError._timeout) clearTimeout(configSelectError._timeout);
                    configSelectError._timeout = setTimeout(() => {
                        configSelectError.style.display = 'none';
                    }, 4000);
                }
                return;
            }

            applyFileModal.disabled = true;
            const originalText = applyFileModal.textContent;
            applyFileModal.textContent = '適用中...';

            const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
            setModeConfigFiles(mode, checkedItems);

            fetch('/api/set-config-file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ files: checkedItems, mode: mode })
            }).then(r => r.json()).then(postRes => {
                applyFileModal.disabled = false;
                applyFileModal.textContent = originalText;
                
                if (postRes.success) {
                    fileSelectModal.style.display = 'none';
                    document.body.style.overflow = ''; // Restore overflow
                    if (previousFocus) {
                        previousFocus.focus();
                    }
                    
                    const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
                    const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
                    
                    fetch(`/api/images?sort=${currentSort}&enableInclude=${enableInclude}&compact=1`)
                        .then(r => r.json())
                        .then(data => {
                            currentConfigFile = data.configFile || checkedItems.join(', ');
                            allImagesUrls = expandCompactImages(data);
                            updateFolderDrawer();
                            
                            if (allImagesUrls.length === 0) {
                                seekbar.max = 0;
                                seekbar.value = 0;
                                seekbarInfo.textContent = '0 / 0';
                                seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                                
                                if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                                    DualView.updateImagesAndReset([], 0, true);
                                } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                    GalleryView.updateImagesAndReset([], 0);
                                }
                                showModeOverlay('画像が見つかりませんでした', `ファイル: ${currentConfigFile}`, 0);
                                return;
                            }

                            seekbar.max = Math.max(0, allImagesUrls.length - 1);
                            
                            if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                                DualView.updateImagesAndReset(allImagesUrls, 0, true);
                            } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                GalleryView.updateImagesAndReset(allImagesUrls, 0, { restoreSpeed: true });
                                window.scrollTo(0, 0);
                            } else {
                                loadImages();
                            }
                            
                            updateSeekbar();
                            // ⚡ Optimization: Update filter bar after reloading images to reflect new server state
                            updateFilterBar(data);
                            
                            let displayCount = allImagesUrls.length;
                            if (currentSort === 'folder-random') {
                                displayCount = getFolderBounds(0, allImagesUrls).total;
                            }
                            showModeOverlay('設定変更', `ファイル: ${currentConfigFile}`, displayCount);
                        })
                        .catch(err => {
                            console.error('Error post-set fetch:', err);
                            loadImages();
                        });
                } else {
                    alert(postRes.error || '設定の更新に失敗しました。');
                }
            }).catch(err => {
                applyFileModal.disabled = false;
                applyFileModal.textContent = originalText;
                console.error(err);
            });
        });
    }

    function updateConfigFilterUI() {
        const query = configFilterInput.value.toLowerCase().trim();
        if (clearConfigFilter) {
            clearConfigFilter.style.display = query ? 'flex' : 'none';
        }
        const items = fileListContainer.querySelectorAll('.file-item');
        items.forEach(item => {
            const filename = item.getAttribute('data-filename').toLowerCase();
            if (filename.includes(query)) {
                item.style.display = 'flex';
            } else {
                item.style.display = 'none';
            }
        });
    }

    if (configFilterInput) {
        // ⚡ Bolt Optimization: Debounce config filter input to prevent redundant UI rendering on every keystroke
        const debouncedUpdateConfigFilterUI = typeof debounce === 'function' ? debounce(updateConfigFilterUI, 300) : updateConfigFilterUI;
        configFilterInput.addEventListener('input', debouncedUpdateConfigFilterUI);
    }

    if (clearConfigFilter) {
        clearConfigFilter.addEventListener('click', () => {
            configFilterInput.value = '';
            updateConfigFilterUI();
            configFilterInput.focus();
        });
    }

    if (uncheckAllConfig) {
        uncheckAllConfig.addEventListener('click', () => {
            const items = fileListContainer.querySelectorAll('.file-item');
            items.forEach(item => {
                const cb = item.querySelector('input[type="checkbox"]');
                if (cb) {
                    cb.checked = false;
                }
                item.setAttribute('aria-checked', 'false');
                item.classList.remove('active');
                item.style.background = '';
                item.style.border = '1px solid rgba(255, 255, 255, 0.05)';
            });
            updateSelectedFilesDisplay();
        });
    }

    if(closeFileModal) {
        closeFileModal.addEventListener('click', () => {
            fileSelectModal.style.display = 'none';
            document.body.style.overflow = ''; // Restore overflow
            if (previousFocus) {
                previousFocus.focus();
            }
        });
    }

    const configEditModal = document.getElementById('config-edit-modal');
    const closeConfigEditModalBtn = document.getElementById('close-config-edit-modal');
    const saveConfigEditModalBtn = document.getElementById('save-config-edit-modal');
    const configEditFilename = document.getElementById('config-edit-filename');
    const configEditTextarea = document.getElementById('config-edit-textarea');
    let editingFileName = '';

    function openConfigEditModal(filename) {
        fetch(`/api/config-file-content?file=${encodeURIComponent(filename)}`)
            .then(r => r.json())
            .then(res => {
                if (res.error) {
                    alert('ファイルの読み込みに失敗しました: ' + res.error);
                    return;
                }
                editingFileName = filename;
                configEditFilename.textContent = filename;
                configEditTextarea.value = res.content || '';
                
                // Switch modals
                if (fileSelectModal.style.display === 'block') {
                    fileSelectModal.style.display = 'none';
                }
                configEditModal.style.display = 'block';
                document.body.style.overflow = 'hidden';
                configEditTextarea.focus();
            })
            .catch(err => {
                console.error('Error fetching config content:', err);
                alert('通信エラーが発生しました');
            });
    }

    if (closeConfigEditModalBtn) {
        closeConfigEditModalBtn.addEventListener('click', () => {
            configEditModal.style.display = 'none';
            // Return to file select modal
            fileSelectModal.style.display = 'block';
            const firstBtn = fileSelectModal.querySelector('.file-item');
            if (firstBtn) {
                firstBtn.focus();
            }
        });
    }

    if (saveConfigEditModalBtn) {
        saveConfigEditModalBtn.addEventListener('click', () => {
            const newContent = configEditTextarea.value;
            const originalText = saveConfigEditModalBtn.textContent;
            saveConfigEditModalBtn.disabled = true;
            saveConfigEditModalBtn.textContent = '保存中...';

            fetch('/api/config-file-content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file: editingFileName, content: newContent })
            })
            .then(r => r.json())
            .then(res => {
                if (res.success) {
                    configEditModal.style.display = 'none';
                    // Optional: we can return to file selection modal
                    fileSelectModal.style.display = 'block';
                    
                    // Trigger reload images if this is the currently active file, but server loadFolders happens automatically,
                    // however we might want to manually reload front-end to reflect changes.
                    // For simplicity, we just reload anyway after a short delay so backend watcher catches it.
                    setTimeout(() => {
                        loadImages();
                    }, 300);
                } else {
                    alert('ファイルの保存に失敗しました: ' + (res.error || '不明なエラー'));
                }
            })
            .catch(err => {
                console.error('Error saving config content:', err);
                alert('通信エラーが発生しました');
            })
            .finally(() => {
                saveConfigEditModalBtn.disabled = false;
                saveConfigEditModalBtn.textContent = originalText;
            });
        });
    }

    if(filterAddBtn) {
        filterAddBtn.addEventListener('click', () => {
            let word = filterNewWord.value.trim();
            if(!word) return;
            addFilterCheckboxUI(word, true);
            filterNewWord.value = '';
        });
    }
    
    if(filterNewWord) {
        filterNewWord.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                filterAddBtn.click();
            }
        });
    }

    if(closeFilterModalBtn) {
        closeFilterModalBtn.addEventListener('click', closeFilterModal);
    }

    if(saveFilterModalBtn) {
        saveFilterModalBtn.addEventListener('click', saveFilterModal);
    }

    // ⚡ Bolt Optimization: Throttle expensive elementFromPoint queries on mousemove
    // High-frequency events (125-1000Hz) cause jank if they do synchronous hit testing.
    // requestAnimationFrame bounds the work to display refresh rate (e.g. 60Hz).
    let isTooltipUpdateScheduled = false;
    document.addEventListener('mousemove', (e) => {
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;

        handleSeekbarHoverCheck(e.clientX, e.clientY);

        // ⚡ Bolt Optimization: Track hovered element via e.target to avoid
        // expensive synchronous document.elementFromPoint hit-testing.
        if (e.target && (e.target.tagName === 'IMG' || e.target.tagName === 'VIDEO')) {
            hoveredImageElement = e.target;
        } else if (e.target && e.target.closest && e.target.closest('.image-wrapper') && !e.target.closest('.fab, #seekbar-container, #folder-drawer, #drawer-hover-trigger, .modal')) {
            hoveredImageElement = e.target.closest('.image-wrapper').querySelector('img, video');
        } else {
            hoveredImageElement = null;
        }

        if (!enableCursorTooltip || !cursorTooltip) return;

        if (!isTooltipUpdateScheduled) {
            isTooltipUpdateScheduled = true;
            requestAnimationFrame(() => {
                updateCursorTooltipContent();
                isTooltipUpdateScheduled = false;
            });
        }
    });

    seekbar.addEventListener('mousedown', () => { isDraggingSeekbar = true; });
    seekbar.addEventListener('touchstart', () => { isDraggingSeekbar = true; }, { passive: true });

    seekbar.addEventListener('input', () => {
        resetActivityTimer();
        isDraggingSeekbar = true;
        if (allImagesUrls.length === 0) return;
        const val = parseInt(seekbar.value);
        let absoluteIndex = val;
        let displayTotal = allImagesUrls.length;
        
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        if (currentSort === 'folder-random' || currentSort === 'asc') {
            const currentIndex = mode === 'dual' ? DualView.currentIndex : GalleryView.currentIndex;
            const bounds = getFolderBounds(currentIndex, allImagesUrls);
            absoluteIndex = bounds.start + val;
            displayTotal = bounds.total;
        }

        seekbarInfo.textContent = `${val + 1} / ${displayTotal}`;
        seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
        
        if (DualView.isActive) {
            DualView.updateImagesAndReset(allImagesUrls, absoluteIndex, true);
        }
    });

    seekbar.addEventListener('change', () => {
        resetActivityTimer(); // 操作後はタイマーリセット
        isDraggingSeekbar = false;
        seekbar.blur();
        if (seekbarContainer && seekbarContainer.classList.contains('user-hidden')) {
            if (typeof lastMouseX === 'number' && typeof lastMouseY === 'number') {
                const isInArea = typeof isCursorInSeekbarHoverArea === 'function'
                    ? isCursorInSeekbarHoverArea(lastMouseX, lastMouseY, window.innerWidth, window.innerHeight, {
                        enabled: isSeekbarHoverPeekEnabled,
                        area: seekbarHoverArea,
                        thresholdY: 90
                    })
                    : false;
                if (!isInArea) {
                    scheduleHideSeekbarPeek();
                }
            } else {
                scheduleHideSeekbarPeek();
            }
        }
        if (allImagesUrls.length === 0) return;
        const val = parseInt(seekbar.value);
        let absoluteIndex = val;
        
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
        if (currentSort === 'folder-random' || currentSort === 'asc') {
            const currentIndex = mode === 'dual' ? DualView.currentIndex : GalleryView.currentIndex;
            const bounds = getFolderBounds(currentIndex, allImagesUrls);
            absoluteIndex = bounds.start + val;
        }
        
        if (GalleryView.isActive) {
            GalleryView.updateImagesAndReset(allImagesUrls, absoluteIndex, { restoreSpeed: true });
            window.scrollTo(0, 0);
        }
    });

    let seekbarTooltipAnimationFrame = null;
    let latestSeekbarMouseX = 0;
    seekbar.addEventListener('mousemove', (e) => {
        if (!seekbarTooltip || allImagesUrls.length === 0) return;
        
        latestSeekbarMouseX = e.clientX;
        
        if (!seekbarTooltipAnimationFrame) {
            seekbarTooltipAnimationFrame = requestAnimationFrame(() => {
                // ⚡ Bolt Optimization: Batch DOM reads before writes to eliminate Layout Thrashing during seekbar hover
                const rect = seekbar.getBoundingClientRect();
                const containerRect = seekbarContainer.getBoundingClientRect();
                const offsetX = latestSeekbarMouseX - rect.left;
                const width = rect.width;

                const pct = Math.max(0, Math.min(1, offsetX / width));
                
                const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
                const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
                if (currentSort === 'folder-random' || currentSort === 'asc') {
                    const currentIndex = mode === 'dual' ? DualView.currentIndex : GalleryView.currentIndex;
                    const bounds = getFolderBounds(currentIndex, allImagesUrls);
                    const index = Math.round(pct * (bounds.total - 1));
                    seekbarTooltip.textContent = `${index + 1} / ${bounds.total}`;
                } else {
                    const index = Math.round(pct * (allImagesUrls.length - 1));
                    seekbarTooltip.textContent = `${index + 1} / ${allImagesUrls.length}`;
                }

                // コンテナ内での相対座標で配置
                seekbarTooltip.style.left = `${latestSeekbarMouseX - containerRect.left}px`;
                seekbarTooltip.style.opacity = '1';
                seekbarTooltipAnimationFrame = null;
            });
        }
    });

    seekbar.addEventListener('mouseleave', () => {
        if (seekbarTooltipAnimationFrame) {
            cancelAnimationFrame(seekbarTooltipAnimationFrame);
            seekbarTooltipAnimationFrame = null;
        }
        if (seekbarTooltip) seekbarTooltip.style.opacity = '0';
    });

    if (seekbarContainer) {
        seekbarContainer.addEventListener('mouseenter', () => {
            if (seekbarContainer.classList.contains('user-hidden') && isSeekbarHoverPeekEnabled) {
                showSeekbarPeek();
            }
        });
        seekbarContainer.addEventListener('mouseleave', () => {
            if (seekbarContainer.classList.contains('user-hidden') && !isDraggingSeekbar) {
                scheduleHideSeekbarPeek();
            }
        });
    }

    seekbar.addEventListener('mouseup', () => {
        seekbar.blur();
    });
    seekbar.addEventListener('touchend', () => {
        seekbar.blur();
    });
    seekbar.addEventListener('click', () => {
        seekbar.blur();
    });

    window.addEventListener('mouseup', () => {
        if (isDraggingSeekbar) {
            isDraggingSeekbar = false;
            seekbar.blur();
            if (seekbarContainer && seekbarContainer.classList.contains('user-hidden')) {
                if (typeof lastMouseX === 'number' && typeof lastMouseY === 'number') {
                    const isInArea = typeof isCursorInSeekbarHoverArea === 'function'
                        ? isCursorInSeekbarHoverArea(lastMouseX, lastMouseY, window.innerWidth, window.innerHeight, {
                            enabled: isSeekbarHoverPeekEnabled,
                            area: seekbarHoverArea,
                            thresholdY: 90
                        })
                        : false;
                    if (!isInArea) {
                        scheduleHideSeekbarPeek();
                    }
                } else {
                    scheduleHideSeekbarPeek();
                }
            }
        }
    });

    window.addEventListener('touchend', () => {
        if (isDraggingSeekbar) {
            isDraggingSeekbar = false;
            seekbar.blur();
            if (seekbarContainer && seekbarContainer.classList.contains('user-hidden')) {
                scheduleHideSeekbarPeek();
            }
        }
    });

    scrollUpBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (GalleryView.isActive) {
            GalleryView.changeScrollSpeed(-1);
            if (GalleryView.scrollSpeed !== 0) lastActiveGallerySpeed = GalleryView.scrollSpeed;
        } else if (DualView.isActive) {
            changeDualInterval(-1);
        }
        updateStopBtnIcon();
    });
    scrollDownBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (GalleryView.isActive) {
            GalleryView.changeScrollSpeed(1);
            if (GalleryView.scrollSpeed !== 0) lastActiveGallerySpeed = GalleryView.scrollSpeed;
        } else if (DualView.isActive) {
            changeDualInterval(1);
        }
        updateStopBtnIcon();
    });
    stopBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (DualView.isActive) {
            if (DualView.interval === 0 || DualView.isPaused) {
                if (DualView.interval === 0) {
                    dualInterval = lastActiveDualInterval;
                    localStorage.setItem(STORAGE_KEY_DUAL_INTERVAL, dualInterval);
                    DualView.setAutoAdvance(dualInterval);
                } else {
                    DualView.togglePause();
                }
            } else {
                dualInterval = 0;
                localStorage.setItem(STORAGE_KEY_DUAL_INTERVAL, 0);
                DualView.stop();
            }
        } else if (GalleryView.isActive) {
            if (GalleryView.scrollSpeed === 0 || GalleryView.isPaused) {
                if (GalleryView.scrollSpeed === 0 && !GalleryView.isPaused) {
                    GalleryView.changeScrollSpeed(lastActiveGallerySpeed);
                } else {
                    GalleryView.togglePause();
                }
            } else {
                GalleryView.stop();
            }
        }
        updateStopBtnIcon();
    });
    colMinusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (GalleryView.isActive) GalleryView.changeColumnCount(-1);
    });
    colPlusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (GalleryView.isActive) GalleryView.changeColumnCount(1);
    });

    document.addEventListener('fullscreenchange', () => {
        if (document.fullscreenElement) {
            fullscreenIcon.innerHTML = '<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>';
            fullscreenBtn.title = 'フルスクリーン解除 (Enter)';
            fullscreenBtn.setAttribute('aria-label', fullscreenBtn.title);
        } else {
            fullscreenIcon.innerHTML = '<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>';
            fullscreenBtn.title = 'フルスクリーン切替 (Enter)';
            fullscreenBtn.setAttribute('aria-label', fullscreenBtn.title);
        }
    });

    // マウスクリック後にボタンからフォーカスを外し、Enterキー押下時の意図しない再クリックを防ぐ
    // またシークバー操作後にフォーカスが残りキーボード操作が奪われるのを防ぐ
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('button, [role="button"]');
        if (btn) {
            btn.blur();
        }
        if (e.target === seekbar) {
            seekbar.blur();
        }
    }, true); // キャプチャフェーズで実行し、stopPropagation() の影響を受けないようにする

    document.addEventListener('keydown', (e) => {
        // --- Input Element Focus Handling ---
        // テキスト入力欄（INPUT text系, TEXTAREA 等）にフォーカスがある場合は、ショートカットキーを無効化
        const activeEl = document.activeElement;
        const isTextInput = typeof isTextInputElement === 'function'
            ? isTextInputElement(activeEl)
            : Boolean(activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable || (activeEl.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(activeEl.type))));
        if (isTextInput) {
            if (e.key === 'Escape') {
                activeEl.blur();
            }
            return;
        }

        // シークバーにフォーカスが残っていた場合のフェイルセーフ：フォーカスを外してキー入力を通常通り処理
        if (activeEl === seekbar) {
            seekbar.blur();
        }

        // --- Soft Reload during Fullscreen ---
        if (e.key === 'F5' || (e.ctrlKey && (e.key === 'r' || e.key === 'R')) || (e.metaKey && (e.key === 'r' || e.key === 'R'))) {
            if (document.fullscreenElement) {
                e.preventDefault();
                loadImages();
                return;
            }
        }

        // --- Modal Interaction Handling ---
        const isFileModalOpen = fileSelectModal && fileSelectModal.style.display === 'block';
        const isFilterModalOpen = filterModal && filterModal.style.display === 'block';
        const isConfigEditModalOpen = configEditModal && configEditModal.style.display === 'block';
        const isBookmarkModalOpen = bookmarkModal && bookmarkModal.style.display === 'block';
        const isSettingsModalOpen = settingsModal && settingsModal.style.display === 'block';
        
        // --- Folder Drawer Interaction ---
        const isFolderDrawerOpen = typeof FolderDrawer !== 'undefined' && FolderDrawer.isOpen;
        if (isFolderDrawerOpen && e.key === 'Escape') {
            e.preventDefault();
            FolderDrawer.close();
            return;
        }

        if (e.key === 'd' || e.key === 'D') {
            if (!isFileModalOpen && !isFilterModalOpen && !isConfigEditModalOpen && !isBookmarkModalOpen && !isSettingsModalOpen) {
                if (!document.activeElement || (document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA')) {
                    e.preventDefault();
                    if (typeof FolderDrawer !== 'undefined') {
                        FolderDrawer.toggle();
                    }
                    return;
                }
            }
        }

        if (e.key === 'p' || e.key === 'P') {
            // Only allow toggling settings if no other modal is open
            if (!isFileModalOpen && !isFilterModalOpen && !isConfigEditModalOpen && !isBookmarkModalOpen) {
                e.preventDefault();
                if (isSettingsModalOpen) {
                    closeSettingsModal();
                } else {
                    openSettingsModal();
                }
                return;
            }
        }

        if (isFileModalOpen || isFilterModalOpen || isConfigEditModalOpen || isBookmarkModalOpen || isSettingsModalOpen) {
            if (e.key === 'Escape') {
                e.preventDefault();
                if (isSettingsModalOpen) {
                    closeSettingsModal();
                } else if (isConfigEditModalOpen) {
                    configEditModal.style.display = 'none';
                    fileSelectModal.style.display = 'block';
                    const firstBtn = fileSelectModal.querySelector('.file-item');
                    if (firstBtn) firstBtn.focus();
                } else if (isFileModalOpen) {
                    fileSelectModal.style.display = 'none';
                    document.body.style.overflow = ''; // Restore overflow
                    if (previousFocus) {
                        previousFocus.focus();
                    }
                } else if (isFilterModalOpen) {
                    filterModal.style.display = 'none';
                    document.body.style.overflow = ''; // Restore overflow
                    if (previousFocus) {
                        previousFocus.focus();
                    }
                } else if (isBookmarkModalOpen) {
                    closeBookmarkModal();
                }
                return;
            }
            // Block custom background interactions by exiting the listener,
            // which allows the browser to natively handle Tab, Space, Enter, etc. for modal controls.
            return;
        }

        if (e.key === 'm' || e.key === 'M') {
            toggleMode();
        } else if (e.key === 'r' || e.key === 'R') {
            toggleSort();
        } else if (e.key === 'o' || e.key === 'O') {
            toggleDirection();
        } else if (e.key === 's' || e.key === 'S') {
            toggleSeekbar();
        } else if (e.key === 'b' || e.key === 'B') {
            openBookmarkModal();
        } else if (e.key === 'c' || e.key === 'C') {
            toggleColorMode(e.shiftKey);
        } else if (e.key === 'i' || e.key === 'I') {
            toggleCursorTooltip();
        } else if (e.key === 'e' || e.key === 'E') {
            toggleKenBurns();
        } else if (e.key === 'f' || e.key === 'F') {
            toggleInclude();
        } else if (e.key === 'Enter') {
            toggleFullscreen();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (GalleryView.isActive) {
                GalleryView.changeScrollSpeed(-1);
                if (GalleryView.scrollSpeed !== 0) lastActiveGallerySpeed = GalleryView.scrollSpeed;
            } else if (DualView.isActive) {
                DualView.prev(undefined, true);
            }
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (GalleryView.isActive) {
                GalleryView.changeScrollSpeed(1);
                if (GalleryView.scrollSpeed !== 0) lastActiveGallerySpeed = GalleryView.scrollSpeed;
            } else if (DualView.isActive) {
                DualView.next(undefined, true);
            }
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            const isRtl = localStorage.getItem(STORAGE_KEY_DUAL_RTL) !== 'false';
            if (DualView.isActive) {
                isRtl ? DualView.next(1, true) : DualView.prev(1, true);
            } else if (GalleryView.isActive) {
                GalleryView.changeColumnCount(-1);
            }
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            const isRtl = localStorage.getItem(STORAGE_KEY_DUAL_RTL) !== 'false';
            if (DualView.isActive) {
                isRtl ? DualView.prev(1, true) : DualView.next(1, true);
            } else if (GalleryView.isActive) {
                GalleryView.changeColumnCount(1);
            }
        } else if (e.key === 'Escape') {
            if (document.fullscreenElement) {
                if (typeof GalleryView !== 'undefined' && GalleryView.isActive && typeof GalleryView.captureScrollAnchor === 'function') {
                    GalleryView.captureScrollAnchor();
                }
                document.exitFullscreen();
            } else {
                window.close();
            }
        } else if (e.key === ' ' || e.code === 'Space') {
            e.preventDefault();
            if (DualView.isActive) {
                if (DualView.interval === 0) {
                    // 停止中からの再開時は、最後に有効だった秒数で再開する
                    dualInterval = lastActiveDualInterval;
                    localStorage.setItem(STORAGE_KEY_DUAL_INTERVAL, dualInterval);
                    DualView.setAutoAdvance(dualInterval);
                } else {
                    DualView.togglePause();
                }
            } else if (GalleryView.isActive) {
                if (GalleryView.scrollSpeed === 0 && !GalleryView.isPaused) {
                    GalleryView.changeScrollSpeed(lastActiveGallerySpeed);
                } else {
                    GalleryView.togglePause();
                }
            }
            updateStopBtnIcon();
        } else if (e.key === 'Home') {
            if (DualView.isActive) {
                e.preventDefault();
                DualView.goToFirst(true);
            }
        } else if (e.key === 'End') {
            if (DualView.isActive) {
                e.preventDefault();
                DualView.goToLast(true);
            }
        } else if (e.key === '0') {
            resetAllSettings();
        } else if (e.key === 'PageUp') {
            e.preventDefault();
            skipFolder(-1, 'folder');
        } else if (e.key === 'PageDown') {
            e.preventDefault();
            skipFolder(1, 'folder');
        } else if (e.key === 'Tab') {
            e.preventDefault();
            skipFolder(e.shiftKey ? -1 : 1, 'bookmark');
        }
    });


    function skipFolder(direction, modeType = 'folder') {
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;

        if (currentSort !== 'asc' && currentSort !== 'folder-random') {
            showModeOverlay('フォルダスキップは昇順またはフォルダ単位ランダム時のみ有効です', '', 0);
            return;
        }

        if (allImagesUrls.length === 0) return;

        let currentIndex = 0;
        if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
            currentIndex = DualView.currentIndex;
        } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
            currentIndex = GalleryView.currentIndex;
        } else {
            return;
        }

        const isStopPoint = (i) => {
            if (modeType === 'bookmark') {
                return typeof window.isBookmarked === 'function' && window.isBookmarked(allImagesUrls[i]);
            } else {
                if (i === 0) return true;
                if (getFolderPath(allImagesUrls[i]) !== getFolderPath(allImagesUrls[i - 1])) return true;
                return false;
            }
        };

        let targetIndex = currentIndex;
        let found = false;

        if (direction > 0) {
            // Search forward
            for (let i = currentIndex + 1; i < allImagesUrls.length; i++) {
                if (isStopPoint(i)) {
                    targetIndex = i;
                    found = true;
                    break;
                }
            }
            if (!found) {
                // Wrap around
                for (let i = 0; i <= currentIndex; i++) {
                    if (isStopPoint(i)) {
                        targetIndex = i;
                        found = true;
                        break;
                    }
                }
            }
        } else {
            // Search backward
            for (let i = currentIndex - 1; i >= 0; i--) {
                if (isStopPoint(i)) {
                    targetIndex = i;
                    found = true;
                    break;
                }
            }
            if (!found) {
                // Wrap around
                for (let i = allImagesUrls.length - 1; i >= currentIndex; i--) {
                    if (isStopPoint(i)) {
                        targetIndex = i;
                        found = true;
                        break;
                    }
                }
            }
        }

        // If we didn't find any stop point (e.g. no bookmarks exist in bookmark mode), do nothing
        if (!found) return;

        const isBookmarked = modeType === 'bookmark' && typeof window.isBookmarked === 'function' && window.isBookmarked(allImagesUrls[targetIndex]);
        const folderName = getFolderDisplayName(allImagesUrls[targetIndex]);

        if (isBookmarked) {
            const filename = typeof getFilename === 'function' ? getFilename(allImagesUrls[targetIndex]) : '';
            showModeOverlay('ブックマーク頭出し', `${folderName} / ${filename}`, null, '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>');
        } else {
            showModeOverlay('フォルダ移動', folderName, null, '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>');
        }

        if (mode === 'dual') {
            DualView.updateImagesAndReset(allImagesUrls, targetIndex, true);
        } else if (mode === 'gallery') {
            GalleryView.updateImagesAndReset(allImagesUrls, targetIndex, { restoreSpeed: false });
            window.scrollTo(0, 0);
        }
    }

    function changeDualInterval(delta) {
        // 現在のインターバルを取得（停止中なら 0 を返す）
        let current = (typeof DualView !== 'undefined' && DualView.isActive) ? DualView.interval : dualInterval;

        if (current === 0) {
            // 停止中なら、最後に有効だった値をベースにして増減を開始
            dualInterval = lastActiveDualInterval;
        } else {
            dualInterval = current;
        }

        // 変化させる
        if (delta > 0) {
            dualInterval = Math.max(1, dualInterval - 1);
        } else {
            dualInterval += 1;
        }

        lastActiveDualInterval = dualInterval;
        localStorage.setItem(STORAGE_KEY_DUAL_SPEED, lastActiveDualInterval);
        localStorage.setItem(STORAGE_KEY_DUAL_INTERVAL, dualInterval);
        DualView.setAutoAdvance(dualInterval);
        updateStopBtnIcon();
    }

    function resetAllSettings() {
        // Stop current playback and ensure views are fully exited
        isResetting = true;
        if (typeof GalleryView !== 'undefined' && GalleryView.isActive) GalleryView.exit();
        if (typeof DualView !== 'undefined' && DualView.isActive) DualView.exit();
        isResetting = false;

        // Clear LocalStorage
        const keysToRemove = [
            STORAGE_KEY_MODE,
            STORAGE_KEY_GALLERY_SORT,
            STORAGE_KEY_DUAL_SORT,
            STORAGE_KEY_DUAL_INTERVAL,
            STORAGE_KEY_DUAL_RTL,
            STORAGE_KEY_DUAL_INDEX,
            STORAGE_KEY_DUAL_SPEED,
            STORAGE_KEY_GALLERY_INDEX,
            STORAGE_KEY_GALLERY_FOLDER_PATH,
            STORAGE_KEY_DUAL_FOLDER_PATH,
            STORAGE_KEY_SEEKBAR_VISIBLE,
            STORAGE_KEY_SEEKBAR_HOVER_PEEK,
            STORAGE_KEY_SEEKBAR_HOVER_AREA,
            STORAGE_KEY_ENABLE_INCLUDE,
            STORAGE_KEY_VIDEO_KEYFRAME,
            STORAGE_KEY_VIDEO_KEYFRAME_MODE,
            STORAGE_KEY_COLOR_MODE,
            STORAGE_KEY_CURSOR_TOOLTIP,
            STORAGE_KEY_GALLERY_CONFIG_FILES,
            STORAGE_KEY_DUAL_CONFIG_FILES,
            STORAGE_KEY_MOUSE_THRESHOLD,
            'imageflow_scroll_speed',
            'imageflow_column_count',
            'imageflow_gallery_ken_burns',
            'imageflow_gallery_ken_burns_strength'
        ];
        keysToRemove.forEach(key => localStorage.removeItem(key));

        // Reset internal variables
        enableInclude = false;
        videoAsKeyframe = false;
        videoKeyframeMode = 'random';
        enableCursorTooltip = false;
        isSeekbarHoverPeekEnabled = DEFAULT_SEEKBAR_HOVER_PEEK;
        seekbarHoverArea = DEFAULT_SEEKBAR_HOVER_AREA;
        lastDualIndex = -1;
        gallerySortMode = 'random';
        dualSortMode = 'asc';
        dualInterval = 0;
        lastActiveDualInterval = 10;
        lastActiveGallerySpeed = 2.0;
        currentColorModeIndex = 0;
        mouseActivityThreshold = DEFAULT_MOUSE_ACTIVITY_THRESHOLD;

        // Reset UI Components
        // 1. Color Mode
        const colorModes = ['', 'color-mode-gray', 'color-mode-sepia', 'color-mode-invert', 'color-mode-contrast', 'color-mode-saturate', 'color-mode-blur', 'color-mode-pixel', 'color-mode-crt'];
        colorModes.forEach(cls => { if (cls) document.body.classList.remove(cls); });

        // 2. Cursor Tooltip
        if (cursorTooltipIcon) cursorTooltipIcon.style.color = '';
        if (cursorTooltip) cursorTooltip.style.opacity = '0';

        // 3. Seekbar Visibility
        hideSeekbarPeekImmediately();
        if (seekbarContainer) seekbarContainer.classList.add('user-hidden');
        if (seekbarToggleIcon) seekbarToggleIcon.style.color = '';
        if (seekbarToggleBtn) {
            seekbarToggleBtn.title = 'シークバー表示 (S)';
            seekbarToggleBtn.setAttribute('aria-label', seekbarToggleBtn.title);
        }

        // 4. Icons & Titles
        updateSortIcon();
        updateModeIcon();
        updateDirIcon();
        updateIncludeIcon();

        // 5. Views Re-Sync
        if (typeof DualView !== 'undefined') {
            DualView.setDirection(true);
            DualView.setAutoAdvance(0);
        }
        if (typeof GalleryView !== 'undefined') {
            GalleryView.setDirection(true);
            GalleryView.init(); // Re-read column count from storage (now reset to null/default 2)
        }

        // Show feedback
        const resetIcon = '<svg class="mode-icon" viewBox="0 0 24 24"><path d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>';
        showModeOverlay('全設定を初期化しました', '', 0, resetIcon);

        // Reload everything
        loadImages();
    }

    // --- UI Auto-Hide ---
    const fabContainer = document.getElementById('fab-container');
    let activityTimeout = null;
    let lastActivityReset = 0;
    let lastActivityMouseX = null;
    let lastActivityMouseY = null;
    let mouseStopTimer = null;
    const MOUSE_STOP_DELAY = 400; // ms: 静止したとみなして移動カウント（基準位置）をリセットする待機時間

    function hideUI() {
        if (typeof FolderDrawer !== 'undefined' && FolderDrawer.isOpen) {
            return;
        }
        if (activityTimeout) {
            clearTimeout(activityTimeout);
            activityTimeout = null;
        }
        if (mouseStopTimer) {
            clearTimeout(mouseStopTimer);
            mouseStopTimer = null;
        }
        fabContainer.classList.add('hidden');
        document.documentElement.classList.add('hide-cursor');
        
        // Hide cursor tooltip
        if (cursorTooltip) {
            cursorTooltip.style.opacity = '0';
            cursorTooltip.dataset.currentSrc = '';
        }

        // Hide seekbar tooltip and peek
        if (seekbarTooltip) {
            seekbarTooltip.style.opacity = '0';
        }
        hideSeekbarPeekImmediately();
        
        // Hide status overlay
        if (modeOverlay) {
            modeOverlay.classList.remove('show');
            // Clear temporary message after hide transition completes
            setTimeout(() => {
                currentModeMessage = '';
            }, 400);
        }
        
        // Hide speed indicator
        const speedIndicator = document.getElementById('speed-indicator');
        if (speedIndicator) {
            speedIndicator.style.opacity = '0';
        }

        lastActivityReset = 0;
        if (typeof lastMouseX === 'number' && typeof lastMouseY === 'number' && (lastMouseX !== 0 || lastMouseY !== 0)) {
            lastActivityMouseX = lastMouseX;
            lastActivityMouseY = lastMouseY;
        }
    }
    window.hideUI = hideUI;

    function resetActivityTimer() {
        // ⚡ Bolt Optimization: Throttle the UI hide timer reset to prevent thousands of clearTimeout/setTimeout calls on continuous mousemove
        const now = Date.now();
        if (now - lastActivityReset < 250) return;
        lastActivityReset = now;

        if (typeof lastMouseX === 'number' && typeof lastMouseY === 'number' && (lastMouseX !== 0 || lastMouseY !== 0)) {
            lastActivityMouseX = lastMouseX;
            lastActivityMouseY = lastMouseY;
        }

        fabContainer.classList.remove('hidden');
        document.documentElement.classList.remove('hide-cursor');
        
        // Show status overlay if no temporary overlay message is active
        if (modeOverlay) {
            if (!currentModeMessage) {
                refreshOverlayContent();
                modeOverlay.classList.add('show');
            }
        }

        if (activityTimeout) clearTimeout(activityTimeout);
        activityTimeout = setTimeout(hideUI, 3000);
    }

    function handleMouseMoveActivity(e) {
        if (lastActivityMouseX === null || lastActivityMouseY === null) {
            lastActivityMouseX = e.clientX;
            lastActivityMouseY = e.clientY;
            return;
        }

        const dx = e.clientX - lastActivityMouseX;
        const dy = e.clientY - lastActivityMouseY;
        const dist = Math.hypot(dx, dy);

        if (dist >= mouseActivityThreshold) {
            if (mouseStopTimer) {
                clearTimeout(mouseStopTimer);
                mouseStopTimer = null;
            }
            lastActivityMouseX = e.clientX;
            lastActivityMouseY = e.clientY;
            resetActivityTimer();
        } else {
            // 閾値未満の微小移動の場合、マウスが停止した時点で基準位置を現在位置にリセットする
            if (mouseStopTimer) clearTimeout(mouseStopTimer);
            mouseStopTimer = setTimeout(() => {
                lastActivityMouseX = lastMouseX;
                lastActivityMouseY = lastMouseY;
                mouseStopTimer = null;
            }, MOUSE_STOP_DELAY);
        }
    }

    function isDualViewNavClick(e) {
        if (typeof DualView === 'undefined' || !DualView.isActive) return false;
        if (e.button !== undefined && e.button !== 0) return false;

        if (e.target && e.target.closest) {
            if (e.target.closest('.fab, #folder-drawer, #drawer-hover-trigger, #seekbar-container, .bookmark-star-btn, video, audio, input, textarea, select, button, label, a')) {
                return false;
            }
            if (e.target.closest('#file-select-modal, #filter-modal, #config-edit-modal, #bookmark-modal, #settings-modal, .modal')) {
                return false;
            }
        }

        const fileSelectModal = document.getElementById('file-select-modal');
        if (fileSelectModal && fileSelectModal.style.display === 'block') return false;
        const filterModal = document.getElementById('filter-modal');
        if (filterModal && filterModal.style.display === 'block') return false;
        const configEditModal = document.getElementById('config-edit-modal');
        if (configEditModal && configEditModal.style.display === 'block') return false;
        const bookmarkModal = document.getElementById('bookmark-modal');
        if (bookmarkModal && bookmarkModal.style.display === 'block') return false;
        const settingsModal = document.getElementById('settings-modal');
        if (settingsModal && settingsModal.style.display === 'block') return false;

        return true;
    }

    window.addEventListener('mousemove', handleMouseMoveActivity, { passive: true });
    ['mousedown', 'touchstart'].forEach(type => {
        window.addEventListener(type, (e) => {
            if (mouseStopTimer) {
                clearTimeout(mouseStopTimer);
                mouseStopTimer = null;
            }
            const touch = e.touches && e.touches[0];
            const clientX = touch ? touch.clientX : e.clientX;
            const clientY = touch ? touch.clientY : e.clientY;
            if (clientX !== undefined && clientY !== undefined) {
                lastActivityMouseX = clientX;
                lastActivityMouseY = clientY;
            }

            // デュアルビュー中に画像領域をクリックしてページを切り替える場合、UIを表示させない
            if (isDualViewNavClick(e)) {
                hideUI();
                return;
            }

            resetActivityTimer();
        }, { passive: true });
    });
    window.addEventListener('wheel', (e) => {
        if (typeof FolderDrawer !== 'undefined' && FolderDrawer.isOpen) return;
        if (e.target && e.target.closest && e.target.closest('#folder-drawer, #drawer-hover-trigger, .modal')) return;
        const fileSelectModal = document.getElementById('file-select-modal');
        if (fileSelectModal && fileSelectModal.style.display === 'block') return;
        const filterModal = document.getElementById('filter-modal');
        if (filterModal && filterModal.style.display === 'block') return;
        const configEditModal = document.getElementById('config-edit-modal');
        if (configEditModal && configEditModal.style.display === 'block') return;
        const bookmarkModal = document.getElementById('bookmark-modal');
        if (bookmarkModal && bookmarkModal.style.display === 'block') return;
        const settingsModal = document.getElementById('settings-modal');
        if (settingsModal && settingsModal.style.display === 'block') return;

        hideUI();
    }, { passive: true });
    window.addEventListener('keydown', (e) => {
        const activeEl = document.activeElement;
        const isTextInput = typeof isTextInputElement === 'function'
            ? isTextInputElement(activeEl)
            : Boolean(activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable || (activeEl.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(activeEl.type))));
        if (isTextInput) return;

        // デュアルビュー中でナビゲーションキー（カーソル、Home/End, PageUp/Down）操作の場合は、
        // 没入感を維持するためUIを非表示にする。
        const isNavKey = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key);
        if (typeof DualView !== 'undefined' && DualView.isActive && isNavKey) {
            hideUI();
            return;
        }
        resetActivityTimer();
    }, { passive: true });
    resetActivityTimer();

    window.addEventListener('mousedown', (e) => {
        if (e.button === 1) {
            e.preventDefault();
            toggleFullscreen();
        }
    });

    // --- Bookmark Functions ---

    // ⚡ Bolt Optimization: Cache for getLocalPathFromUrl to prevent redundant URL object instantiation overhead in hot paths
    const localPathCache = new Map();
    function getLocalPathFromUrl(url) {
        if (!url) return '';
        if (localPathCache.has(url)) return localPathCache.get(url);

        let pathStr = url;
        try {
            const match = /[?&]path=([^&#]*)/.exec(url);
            if (match) {
                pathStr = decodeURIComponent(match[1].replace(/\+/g, ' '));
            } else {
                const urlObj = new URL(url, window.location.origin);
                pathStr = urlObj.searchParams.get('path') || url;
            }
        } catch (e) {
            // fallback
            const match = url.match(/[\?&]path=([^&]+)/);
            if (match) {
                try {
                    pathStr = decodeURIComponent(match[1]);
                } catch(err) {}
            }
        }

        if (localPathCache.size > 10000) localPathCache.clear();
        localPathCache.set(url, pathStr);
        return pathStr;
    }

    function getUrlFromLocalPath(localPath) {
        return `/image?path=${encodeURIComponent(localPath)}`;
    }

    function formatBookmarkName(localPath) {
        if (localPath.includes('|')) {
            const parts = localPath.split('|');
            const zipName = parts[0].split('\\').pop().split('/').pop();
            const entryName = parts[1].split('/').pop().split('\\').pop();
            return `${zipName} / ${entryName}`;
        } else {
            const parts = localPath.split('\\').join('/').split('/');
            if (parts.length >= 2) {
                return `${parts[parts.length - 2]} / ${parts[parts.length - 1]}`;
            }
            return parts[parts.length - 1] || localPath;
        }
    }

    async function loadBookmarks() {
        try {
            const res = await fetch('/api/bookmarks');
            if (res.ok) {
                const data = await res.json();
                window.bookmarks = data.bookmarks || [];
                window.bookmarksSet = new Set(window.bookmarks);
            }
        } catch (e) {
            console.error('Failed to load bookmarks', e);
        }
    }

    window.isBookmarked = function(url) {
        const localPath = getLocalPathFromUrl(url);
        return window.bookmarksSet.has(localPath);
    };

    window.toggleBookmark = async function(url, btnElement) {
        const localPath = getLocalPathFromUrl(url);
        const isCurrentlyBookmarked = window.bookmarksSet.has(localPath);
        const action = isCurrentlyBookmarked ? 'remove' : 'add';

        // Optimistic UI update
        if (action === 'add') {
            window.bookmarks.push(localPath);
            window.bookmarksSet.add(localPath);
            if (btnElement) {
                btnElement.classList.add('bookmarked');
                btnElement.setAttribute('aria-pressed', 'true');
                btnElement.title = 'ブックマークを解除';
                btnElement.setAttribute('aria-label', 'ブックマークを解除');
            }
        } else {
            window.bookmarks = window.bookmarks.filter(p => p !== localPath);
            window.bookmarksSet.delete(localPath);
            if (btnElement) {
                btnElement.classList.remove('bookmarked');
                btnElement.setAttribute('aria-pressed', 'false');
                btnElement.title = 'ブックマークに追加';
                btnElement.setAttribute('aria-label', 'ブックマークに追加');
            }
        }

        try {
            const res = await fetch('/api/bookmarks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, path: localPath })
            });
            if (!res.ok) throw new Error('Failed to save bookmark');
            const data = await res.json();
            if (data.success) {
                window.bookmarks = data.bookmarks;
                window.bookmarksSet = new Set(window.bookmarks);
            }
        } catch (e) {
            console.error('Bookmark toggle failed', e);
            // Revert optimistic update
            await loadBookmarks();
            if (btnElement) {
                const bookmarked = window.isBookmarked(url);
                if (bookmarked) {
                    btnElement.classList.add('bookmarked');
                } else {
                    btnElement.classList.remove('bookmarked');
                }
                btnElement.setAttribute('aria-pressed', bookmarked ? 'true' : 'false');
            }
        }
    };

    window.createBookmarkButton = function(url) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bookmark-star-btn';
        const bookmarked = window.isBookmarked(url);
        if (bookmarked) {
            btn.classList.add('bookmarked');
        }
        btn.setAttribute('aria-pressed', bookmarked ? 'true' : 'false');
        btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>';

        const actionText = bookmarked ? 'ブックマークを解除' : 'ブックマークに追加';
        btn.title = actionText;
        btn.setAttribute('aria-label', actionText);
        
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            window.toggleBookmark(url, btn);
        });
        
        return btn;
    };

    // --- Bookmark Toolbar & State Initialization ---
    let bookmarkSearchQuery = '';
    let bookmarkViewMode = localStorage.getItem('imageflow_bookmark_view_mode') || 'grid';
    let bookmarkGroupByFolder = localStorage.getItem('imageflow_bookmark_group_by') === 'true';
    let bookmarkSortMode = 'default';
    const expandedFolders = new Set();

    const bookmarkSearchInput = document.getElementById('bookmark-search-input');
    const bookmarkSearchClear = document.getElementById('bookmark-search-clear');
    const bookmarkViewToggle = document.getElementById('bookmark-view-toggle');
    const bookmarkGroupToggle = document.getElementById('bookmark-group-toggle');
    const bookmarkExpandAllBtn = document.getElementById('bookmark-expand-all-btn');
    const bookmarkCollapseAllBtn = document.getElementById('bookmark-collapse-all-btn');
    const bookmarkSortSelect = document.getElementById('bookmark-sort-select');
    const bookmarkClearAllBtn = document.getElementById('bookmark-clear-all-btn');
    const bookmarkClearConfirmOverlay = document.getElementById('bookmark-clear-confirm-overlay');
    const bookmarkClearConfirmBtn = document.getElementById('bookmark-clear-confirm-btn');
    const bookmarkClearCancelBtn = document.getElementById('bookmark-clear-cancel-btn');
    const bookmarkModalCount = document.getElementById('bookmark-modal-count');

    function updateBookmarkToolbarUI() {
        if (!bookmarkViewToggle || !bookmarkGroupToggle) return;
        
        // Update view toggle button
        if (bookmarkViewMode === 'grid') {
            bookmarkViewToggle.classList.add('active');
            bookmarkViewToggle.querySelector('span').textContent = 'グリッド表示';
            bookmarkViewToggle.setAttribute('aria-label', 'リスト表示に切替');
            bookmarkViewToggle.querySelector('svg').innerHTML = '<path d="M4 11h5V5H4v6zm0 7h5v-6H4v6zm6 0h5v-6h10v6zm0-7h5V5h-5v6zm6-6v6h5V5h-5z"/>';
        } else {
            bookmarkViewToggle.classList.remove('active');
            bookmarkViewToggle.querySelector('span').textContent = 'リスト表示';
            bookmarkViewToggle.setAttribute('aria-label', 'グリッド表示に切替');
            bookmarkViewToggle.querySelector('svg').innerHTML = '<path d="M3 15h18v-2H3v2zm0 4h18v-2H3v2zm0-8h18V9H3v2zm0-6v2h18V5H3z"/>';
        }
        
        // Update group toggle button and expand/collapse all visibility
        if (bookmarkGroupByFolder) {
            bookmarkGroupToggle.classList.add('active');
            bookmarkGroupToggle.setAttribute('aria-label', 'フォルダのグループ化を解除');
            if (bookmarkExpandAllBtn) bookmarkExpandAllBtn.disabled = false;
            if (bookmarkCollapseAllBtn) bookmarkCollapseAllBtn.disabled = false;
        } else {
            bookmarkGroupToggle.classList.remove('active');
            bookmarkGroupToggle.setAttribute('aria-label', 'フォルダでグループ化');
            if (bookmarkExpandAllBtn) bookmarkExpandAllBtn.disabled = true;
            if (bookmarkCollapseAllBtn) bookmarkCollapseAllBtn.disabled = true;
        }
    }

    // --- Toolbar Event Listeners ---
    if (bookmarkSearchInput) {
        // ⚡ Bolt Optimization: Debounce bookmark search input to prevent redundant UI rendering and string processing on every keystroke
        const debouncedBookmarkSearch = typeof debounce === 'function' ? debounce((query) => {
            bookmarkSearchQuery = query;
            if (bookmarkSearchClear) {
                bookmarkSearchClear.style.display = bookmarkSearchQuery ? 'flex' : 'none';
            }
            renderBookmarkList();
        }, 300) : null;

        bookmarkSearchInput.addEventListener('input', (e) => {
            const query = e.target.value.trim().toLowerCase();
            if (debouncedBookmarkSearch) {
                debouncedBookmarkSearch(query);
            } else {
                bookmarkSearchQuery = query;
                if (bookmarkSearchClear) {
                    bookmarkSearchClear.style.display = bookmarkSearchQuery ? 'flex' : 'none';
                }
                renderBookmarkList();
            }
        });
    }

    if (bookmarkSearchClear) {
        bookmarkSearchClear.addEventListener('click', () => {
            if (bookmarkSearchInput) {
                bookmarkSearchInput.value = '';
                bookmarkSearchInput.focus();
            }
            bookmarkSearchQuery = '';
            bookmarkSearchClear.style.display = 'none';
            renderBookmarkList();
        });
    }

    if (bookmarkViewToggle) {
        bookmarkViewToggle.addEventListener('click', () => {
            bookmarkViewMode = bookmarkViewMode === 'grid' ? 'list' : 'grid';
            localStorage.setItem('imageflow_bookmark_view_mode', bookmarkViewMode);
            updateBookmarkToolbarUI();
            renderBookmarkList();
        });
    }

    if (bookmarkGroupToggle) {
        bookmarkGroupToggle.addEventListener('click', () => {
            bookmarkGroupByFolder = !bookmarkGroupByFolder;
            localStorage.setItem('imageflow_bookmark_group_by', bookmarkGroupByFolder);
            updateBookmarkToolbarUI();
            renderBookmarkList();
        });
    }

    if (bookmarkExpandAllBtn) {
        bookmarkExpandAllBtn.addEventListener('click', () => {
            window.bookmarks.forEach(localPath => {
                expandedFolders.add(getBookmarkParentGroup(localPath));
            });
            renderBookmarkList();
        });
    }

    if (bookmarkCollapseAllBtn) {
        bookmarkCollapseAllBtn.addEventListener('click', () => {
            expandedFolders.clear();
            renderBookmarkList();
        });
    }

    if (bookmarkSortSelect) {
        bookmarkSortSelect.addEventListener('change', (e) => {
            bookmarkSortMode = e.target.value;
            renderBookmarkList();
        });
    }

    if (bookmarkClearAllBtn) {
        bookmarkClearAllBtn.addEventListener('click', () => {
            if (bookmarkClearConfirmOverlay) {
                bookmarkClearConfirmOverlay.classList.add('show');
            }
        });
    }

    if (bookmarkClearConfirmBtn) {
        bookmarkClearConfirmBtn.addEventListener('click', async () => {
            try {
                const res = await fetch('/api/bookmarks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'clear' })
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.success) {
                        window.bookmarks = data.bookmarks || [];
                        window.bookmarksSet = new Set(window.bookmarks);
                        renderBookmarkList();
                        
                        // Update visible main gallery buttons
                        document.querySelectorAll('.bookmark-star-btn').forEach(btn => {
                            btn.classList.remove('bookmarked');
                            btn.setAttribute('aria-pressed', 'false');
                            btn.title = 'ブックマークに追加';
                            btn.setAttribute('aria-label', 'ブックマークに追加');
                        });
                    }
                }
            } catch (e) {
                console.error('Failed to clear bookmarks', e);
            } finally {
                if (bookmarkClearConfirmOverlay) {
                    bookmarkClearConfirmOverlay.classList.remove('show');
                }
            }
        });
    }

    if (bookmarkClearCancelBtn) {
        bookmarkClearCancelBtn.addEventListener('click', () => {
            if (bookmarkClearConfirmOverlay) {
                bookmarkClearConfirmOverlay.classList.remove('show');
            }
        });
    }

    window.openBookmarkModal = function() {
        if (!bookmarkModal) return;
        
        // Sync search input and UI state
        if (bookmarkSearchInput) {
            bookmarkSearchInput.value = bookmarkSearchQuery || '';
        }
        if (bookmarkSearchClear) {
            bookmarkSearchClear.style.display = bookmarkSearchQuery ? 'flex' : 'none';
        }
        if (bookmarkSortSelect) {
            bookmarkSortSelect.value = bookmarkSortMode;
        }
        updateBookmarkToolbarUI();
        
        renderBookmarkList();
        previousFocus = document.activeElement;
        bookmarkModal.style.display = 'block';
        document.body.style.overflow = 'hidden';
        
        if (bookmarkSearchInput) {
            setTimeout(() => bookmarkSearchInput.focus(), 50);
        }
    };

    window.closeBookmarkModal = function() {
        if (!bookmarkModal) return;
        bookmarkModal.style.display = 'none';
        document.body.style.overflow = '';
        if (previousFocus) previousFocus.focus();
    };

    if (closeBookmarkModalBtn) {
        closeBookmarkModalBtn.addEventListener('click', window.closeBookmarkModal);
    }
    
    if (openBookmarkBtn) {
        openBookmarkBtn.addEventListener('click', window.openBookmarkModal);
    }

    // Helper: get bookmark folder/ZIP display group name
    function getBookmarkParentGroup(localPath) {
        if (localPath.includes('|')) {
            const parts = localPath.split('|');
            const zipName = parts[0].split('\\').pop().split('/').pop();
            return `📦 ${zipName}`;
        } else {
            const parts = localPath.split('\\').join('/').split('/');
            if (parts.length >= 2) {
                return `📁 ${parts[parts.length - 2]}`;
            }
            return '📁 ルート';
        }
    }

    // Helper: create a DOM element for a bookmark item
    function createBookmarkItem(localPath, viewMode) {
        if (viewMode === 'list') {
            const item = document.createElement('div');
            item.className = 'file-item';
            item.setAttribute('role', 'button');
            item.setAttribute('tabindex', '0');
            
            const thumbContainer = document.createElement('div');
            thumbContainer.style.width = '48px';
            thumbContainer.style.height = '48px';
            thumbContainer.style.borderRadius = '4px';
            thumbContainer.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
            thumbContainer.style.display = 'flex';
            thumbContainer.style.alignItems = 'center';
            thumbContainer.style.justifyContent = 'center';
            thumbContainer.style.flexShrink = '0';
            thumbContainer.style.overflow = 'hidden';
            thumbContainer.style.position = 'relative';

            const bookmarkUrl = getUrlFromLocalPath(localPath);
            const mediaInfo = typeof resolveMediaDisplay === 'function'
                ? resolveMediaDisplay(bookmarkUrl)
                : { isVideo: typeof isVideoUrl === 'function' ? isVideoUrl(bookmarkUrl) : false, renderAsVideo: typeof isVideoUrl === 'function' ? isVideoUrl(bookmarkUrl) : false, src: bookmarkUrl };
            const isVideo = mediaInfo.renderAsVideo;
            
            const fallbackIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            fallbackIcon.setAttribute('viewBox', '0 0 24 24');
            fallbackIcon.style.width = '24px';
            fallbackIcon.style.height = '24px';
            fallbackIcon.style.fill = 'rgba(255, 255, 255, 0.3)';
            fallbackIcon.style.transition = 'fill 0.2s';
            fallbackIcon.innerHTML = mediaInfo.isVideo 
                ? '<path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>'
                : '<path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>';
            thumbContainer.appendChild(fallbackIcon);

            const mediaEl = document.createElement(isVideo ? 'video' : 'img');
            mediaEl.src = mediaInfo.src;
            mediaEl.loading = 'lazy';
            mediaEl.style.width = '100%';
            mediaEl.style.height = '100%';
            mediaEl.style.objectFit = 'cover';
            mediaEl.style.position = 'absolute';
            mediaEl.style.top = '0';
            mediaEl.style.left = '0';
            mediaEl.style.opacity = '0';
            mediaEl.style.transition = 'opacity 0.2s ease-in-out';
            
            if (isVideo) {
                mediaEl.muted = true;
                mediaEl.preload = 'metadata';
                mediaEl.playsInline = true;
                
                item.addEventListener('mouseenter', () => {
                    mediaEl.play().catch(() => {});
                });
                item.addEventListener('mouseleave', () => {
                    mediaEl.pause();
                    mediaEl.currentTime = 0;
                });
            }

            const handleMediaLoaded = () => {
                mediaEl.style.opacity = '1';
                fallbackIcon.style.display = 'none';
            };

            if (isVideo) {
                mediaEl.addEventListener('loadeddata', handleMediaLoaded);
            } else {
                mediaEl.onload = handleMediaLoaded;
            }

            mediaEl.onerror = () => {
                mediaEl.style.display = 'none';
                fallbackIcon.style.display = 'block';
                fallbackIcon.style.fill = '#e74c3c';
            };

            thumbContainer.appendChild(mediaEl);
            
            const nameSpan = document.createElement('span');
            nameSpan.textContent = formatBookmarkName(localPath);
            nameSpan.title = localPath;
            
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'edit-file-btn';
            delBtn.style.color = '#e74c3c';
            delBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zm2.46-7.12l1.41-1.41L12 12.59l2.12-2.12 1.41 1.41L13.41 14l2.12 2.12-1.41 1.41L12 15.41l-2.12 2.12-1.41-1.41L10.59 14l-2.13-2.12zM15.5 4l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
            delBtn.title = '削除';
            delBtn.setAttribute('aria-label', `${formatBookmarkName(localPath)} のブックマークを削除`);
            
            delBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                window.toggleBookmark(getUrlFromLocalPath(localPath), null).then(() => renderBookmarkList());
            });

            item.appendChild(thumbContainer);
            item.appendChild(nameSpan);
            item.appendChild(delBtn);

            const handleItemClick = (e) => {
                e.stopPropagation();
                jumpToImage(getUrlFromLocalPath(localPath));
                closeBookmarkModal();
            };

            item.addEventListener('click', handleItemClick);
            item.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleItemClick(e);
                }
            });

            return item;
        } else {
            const card = document.createElement('div');
            card.className = 'bookmark-card';
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            
            const thumbContainer = document.createElement('div');
            thumbContainer.className = 'bookmark-card-thumb';

            const bookmarkUrl = getUrlFromLocalPath(localPath);
            const mediaInfo = typeof resolveMediaDisplay === 'function'
                ? resolveMediaDisplay(bookmarkUrl)
                : { isVideo: typeof isVideoUrl === 'function' ? isVideoUrl(bookmarkUrl) : false, renderAsVideo: typeof isVideoUrl === 'function' ? isVideoUrl(bookmarkUrl) : false, src: bookmarkUrl };
            const isVideo = mediaInfo.renderAsVideo;
            
            const fallbackIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            fallbackIcon.setAttribute('viewBox', '0 0 24 24');
            fallbackIcon.style.width = '32px';
            fallbackIcon.style.height = '32px';
            fallbackIcon.style.fill = 'rgba(255, 255, 255, 0.2)';
            fallbackIcon.style.position = 'absolute';
            fallbackIcon.style.inset = '0';
            fallbackIcon.style.margin = 'auto';
            fallbackIcon.style.transition = 'fill 0.2s';
            fallbackIcon.innerHTML = mediaInfo.isVideo 
                ? '<path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>'
                : '<path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>';
            thumbContainer.appendChild(fallbackIcon);

            const mediaEl = document.createElement(isVideo ? 'video' : 'img');
            mediaEl.src = mediaInfo.src;
            mediaEl.loading = 'lazy';
            
            if (isVideo) {
                mediaEl.muted = true;
                mediaEl.preload = 'metadata';
                mediaEl.playsInline = true;
                
                card.addEventListener('mouseenter', () => {
                    mediaEl.play().catch(() => {});
                });
                card.addEventListener('mouseleave', () => {
                    mediaEl.pause();
                    mediaEl.currentTime = 0;
                });
            }

            const handleMediaLoaded = () => {
                mediaEl.style.opacity = '1';
                fallbackIcon.style.display = 'none';
            };

            if (isVideo) {
                mediaEl.addEventListener('loadeddata', handleMediaLoaded);
            } else {
                mediaEl.onload = handleMediaLoaded;
            }

            mediaEl.onerror = () => {
                mediaEl.style.display = 'none';
                fallbackIcon.style.display = 'block';
                fallbackIcon.style.fill = '#e74c3c';
            };

            thumbContainer.appendChild(mediaEl);

            const infoDiv = document.createElement('div');
            infoDiv.className = 'bookmark-card-info';
            
            const titleDiv = document.createElement('div');
            titleDiv.className = 'bookmark-card-title';
            titleDiv.textContent = formatBookmarkName(localPath);
            titleDiv.title = localPath;
            infoDiv.appendChild(titleDiv);

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'bookmark-card-del-btn';
            delBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zm2.46-7.12l1.41-1.41L12 12.59l2.12-2.12 1.41 1.41L13.41 14l2.12 2.12-1.41 1.41L12 15.41l-2.12 2.12-1.41-1.41L10.59 14l-2.13-2.12zM15.5 4l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
            delBtn.title = '削除';
            delBtn.setAttribute('aria-label', `${formatBookmarkName(localPath)} のブックマークを削除`);
            
            delBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                window.toggleBookmark(getUrlFromLocalPath(localPath), null).then(() => renderBookmarkList());
            });

            card.appendChild(thumbContainer);
            card.appendChild(infoDiv);
            card.appendChild(delBtn);

            const handleItemClick = (e) => {
                e.stopPropagation();
                jumpToImage(getUrlFromLocalPath(localPath));
                closeBookmarkModal();
            };

            card.addEventListener('click', handleItemClick);
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleItemClick(e);
                }
            });

            return card;
        }
    }

    // ⚡ Bolt Optimization: Instantiate Intl.Collator once to prevent redundant expensive initialization on every render loop
    const bookmarkCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

    function renderBookmarkList() {
        if (!bookmarkListContainer) return;
        bookmarkListContainer.innerHTML = '';
        
        // ⚡ Bolt Optimization: Use Maps to memoize expensive string operations during filtering, sorting, and grouping to prevent UI freezing for large bookmark lists
        const formatCache = new Map();
        const getFormattedName = (path) => {
            let name = formatCache.get(path);
            if (name === undefined) {
                name = formatBookmarkName(path);
                formatCache.set(path, name);
            }
            return name;
        };

        const groupCache = new Map();
        const getGroupName = (path) => {
            let name = groupCache.get(path);
            if (name === undefined) {
                name = getBookmarkParentGroup(path);
                groupCache.set(path, name);
            }
            return name;
        };

        // 1. Filtering
        let filtered = (window.bookmarks || []).filter(localPath => {
            if (!bookmarkSearchQuery) return true;
            const displayName = getFormattedName(localPath).toLowerCase();
            return displayName.includes(bookmarkSearchQuery) || localPath.toLowerCase().includes(bookmarkSearchQuery);
        });
        
        // Update Modal Counter
        if (bookmarkModalCount) {
            bookmarkModalCount.textContent = `(${filtered.length})`;
        }
        
        if (filtered.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.style.padding = '60px 20px';
            emptyMsg.style.textAlign = 'center';
            emptyMsg.style.color = '#aaa';

            if (bookmarkSearchQuery) {
                emptyMsg.style.fontSize = '1.1em';
                emptyMsg.textContent = '一致するブックマークはありません。';
            } else {
                emptyMsg.innerHTML = `
                    <div style="margin-bottom: 16px;">
                        <svg viewBox="0 0 24 24" style="width: 48px; height: 48px; fill: rgba(255, 255, 255, 0.2);">
                            <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
                        </svg>
                    </div>
                    <div style="font-size: 1.2em; font-weight: bold; margin-bottom: 8px; color: #ddd;">ブックマークはありません</div>
                    <div style="font-size: 0.95em; color: #888; line-height: 1.5; max-width: 400px; margin: 0 auto;">
                        画像にマウスを重ねて右上の☆マークをクリックすると、ここに追加されます。<br>
                        お気に入りの画像を保存して、いつでも見返しましょう。
                    </div>
                `;
            }

            bookmarkListContainer.appendChild(emptyMsg);
            return;
        }

        // 2. Sorting
        if (bookmarkSortMode === 'name-asc') {
            filtered.sort((a, b) => bookmarkCollator.compare(getFormattedName(a), getFormattedName(b)));
        } else if (bookmarkSortMode === 'name-desc') {
            filtered.sort((a, b) => bookmarkCollator.compare(getFormattedName(b), getFormattedName(a)));
        }
        
        // 3. Grouping and Rendering
        if (bookmarkGroupByFolder) {
            bookmarkListContainer.className = ''; // No grid layout on parent directly
            
            // Group the items
            const groups = new Map();
            filtered.forEach(localPath => {
                const groupKey = getGroupName(localPath);
                if (!groups.has(groupKey)) {
                    groups.set(groupKey, []);
                }
                groups.get(groupKey).push(localPath);
            });
            
            // Sort group keys
            const sortedGroupKeys = Array.from(groups.keys()).sort(bookmarkCollator.compare);
            
            sortedGroupKeys.forEach(groupKey => {
                const groupItems = groups.get(groupKey);
                const section = document.createElement('div');
                section.className = 'bookmark-group-section';
                
                const isCollapsed = !expandedFolders.has(groupKey);
                if (isCollapsed) {
                    section.classList.add('collapsed');
                }
                
                // Group Header
                const header = document.createElement('div');
                header.className = 'bookmark-group-header';
                header.setAttribute('role', 'button');
                header.setAttribute('tabindex', '0');
                header.setAttribute('aria-expanded', !isCollapsed);
                
                const arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                arrowSvg.setAttribute('class', 'bookmark-group-arrow');
                arrowSvg.setAttribute('viewBox', '0 0 24 24');
                arrowSvg.innerHTML = '<path d="M7 10l5 5 5-5H7z"/>';
                
                const titleSpan = document.createElement('span');
                titleSpan.className = 'bookmark-group-title';
                titleSpan.textContent = groupKey;
                
                const countSpan = document.createElement('span');
                countSpan.className = 'bookmark-group-count';
                countSpan.textContent = groupItems.length;
                
                header.appendChild(arrowSvg);
                header.appendChild(titleSpan);
                header.appendChild(countSpan);
                
                // Content grid/list container
                const contentDiv = document.createElement('div');
                contentDiv.className = `bookmark-group-content ${bookmarkViewMode === 'grid' ? 'grid-view' : 'list-view'}`;
                
                groupItems.forEach(localPath => {
                    contentDiv.appendChild(createBookmarkItem(localPath, bookmarkViewMode));
                });
                
                // Collapse/Expand events
                const toggleGroup = () => {
                    if (expandedFolders.has(groupKey)) {
                        expandedFolders.delete(groupKey);
                        section.classList.add('collapsed');
                        header.setAttribute('aria-expanded', 'false');
                    } else {
                        expandedFolders.add(groupKey);
                        section.classList.remove('collapsed');
                        header.setAttribute('aria-expanded', 'true');
                    }
                };
                
                header.addEventListener('click', toggleGroup);
                header.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleGroup();
                    }
                });
                
                section.appendChild(header);
                section.appendChild(contentDiv);
                bookmarkListContainer.appendChild(section);
            });
        } else {
            // Un-grouped display
            bookmarkListContainer.className = '';
            const wrapper = document.createElement('div');
            wrapper.className = bookmarkViewMode === 'grid' ? 'grid-view' : 'list-view';
            filtered.forEach(localPath => {
                wrapper.appendChild(createBookmarkItem(localPath, bookmarkViewMode));
            });
            bookmarkListContainer.appendChild(wrapper);
        }
    }

    async function jumpToImage(url) {
        let index = allImagesUrls.indexOf(url);
        if (index === -1) {
            const localPath = getLocalPathFromUrl(url);
            try {
                const configRes = await fetch(`/api/bookmark-config?path=${encodeURIComponent(localPath)}`);
                if (!configRes.ok) throw new Error('Failed to get bookmark config');
                const configData = await configRes.json();
                
                if (configData.configFile) {
                    const setConfigRes = await fetch('/api/set-config-file', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ file: configData.configFile })
                    });
                    if (!setConfigRes.ok) throw new Error('Failed to set config file');
                    const setConfigData = await setConfigRes.json();
                    
                    if (setConfigData.success) {
                        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
                        const currentSort = mode === 'dual' ? dualSortMode : gallerySortMode;
                        
                        const imagesRes = await fetch(`/api/images?sort=${currentSort}&enableInclude=${enableInclude}&compact=1`);
                        if (!imagesRes.ok) throw new Error('Failed to fetch images');
                        const data = await imagesRes.json();
                        
                        currentConfigFile = data.configFile || configData.configFile;
                        allImagesUrls = expandCompactImages(data);
                        updateFolderDrawer();
                        
                        if (allImagesUrls.length === 0) {
                            seekbar.max = 0;
                            seekbar.value = 0;
                            seekbarInfo.textContent = '0 / 0';
                            seekbar.setAttribute('aria-valuetext', seekbarInfo.textContent);
                            if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                                DualView.updateImagesAndReset([], 0, true);
                            } else if (mode === 'gallery' && typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                GalleryView.updateImagesAndReset([], 0);
                            }
                            showModeOverlay('画像が見つかりませんでした (folders.txtを確認してください)', '', 0);
                            return;
                        }

                        seekbar.max = Math.max(0, allImagesUrls.length - 1);
                        updateFilterBar(data);

                        const newIndex = allImagesUrls.indexOf(url);
                        if (newIndex === -1) {
                            if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                                DualView.updateImagesAndReset(allImagesUrls, 0, true);
                            } else if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                GalleryView.updateImagesAndReset(allImagesUrls, 0, { restoreSpeed: true });
                            }
                            updateSeekbar();
                            showModeOverlay('画像が見つかりませんでした (folders.txtを確認してください)', '', 0);
                        } else {
                            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                            if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
                                DualView.updateImagesAndReset(allImagesUrls, newIndex, true);
                            } else if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
                                GalleryView.updateImagesAndReset(allImagesUrls, newIndex, { restoreSpeed: true });
                            }
                            updateSeekbar();
                            showModeOverlay('設定を切り替えて画像を表示しました', `ファイル: ${configData.configFile}`, allImagesUrls.length);
                        }
                        return;
                    }
                }
            } catch (err) {
                console.error('Error auto-switching config for bookmark:', err);
            }
            
            showModeOverlay('選択した画像は現在の検索範囲に見つかりませんでした。', '', 0);
            return;
        }
        
        // ギャラリービューなどでスクロール位置が残っていると、再描画後に先頭が見えずにズレてしまうためリセットする
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        
        const mode = localStorage.getItem(STORAGE_KEY_MODE) || 'gallery';
        if (mode === 'dual' && typeof DualView !== 'undefined' && DualView.isActive) {
            DualView.updateImagesAndReset(allImagesUrls, index, true);
        } else if (typeof GalleryView !== 'undefined' && GalleryView.isActive) {
            GalleryView.updateImagesAndReset(allImagesUrls, index, { restoreSpeed: true });
        }
        updateSeekbar();
    }
});

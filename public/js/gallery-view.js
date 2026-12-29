/**
 * Gallery View Mode for ImageFlow
 * Displays images in a multi-column masonry-style layout.
 */
const GalleryView = (() => {
    let isActive = false;
    let galleryElement = null;
    let speedIndicatorElement = null;

    let allImagesUrls = [];
    let currentIndex = 0;
    let currentStartIndex = 0;
    const BATCH_SIZE = 15;
    let columns = [];
    let columnHeights = [];
    let columnCount = 3;
    let pendingImages = 0;

    let scrollSpeed = 0;
    let isScrolling = false;
    let isPaused = false;
    let savedSpeedForPause = 0;
    let indicatorTimeout = null;
    let isRightToLeft = false;
    let currentRenderId = 0;
    let endDelayStartTime = 0;
    let lastFrameTime = 0;
    let accumulatedScroll = 0;
    let isKenBurnsEnabled = false;
    let kenBurnsStrength = 15; // percent (5 - 30)
    let scrollAnchor = null; // { item, ratio, atTop }
    let lastViewportWidth = 0;
    let lastViewportHeight = 0;
    let isAdjustingScroll = false;

    // Storage keys
    const STORAGE_KEY_SPEED = 'imageflow_scroll_speed';
    const STORAGE_KEY_COLUMNS = 'imageflow_column_count';
    const STORAGE_KEY_KEN_BURNS = 'imageflow_gallery_ken_burns';
    const STORAGE_KEY_KEN_BURNS_STRENGTH = 'imageflow_gallery_ken_burns_strength';
    const DEFAULT_KEN_BURNS_STRENGTH = 15;

    function clampKenBurnsStrength(value) {
        const parsed = parseInt(value, 10);
        if (isNaN(parsed)) return DEFAULT_KEN_BURNS_STRENGTH;
        return Math.min(30, Math.max(5, parsed));
    }

    function calcKenBurnsSpeedFactor(strength) {
        if (strength <= 15) {
            // 5% => 1.40 (slower), 15% => 1.00 (standard)
            return 1.4 - ((strength - 5) / 10) * 0.4;
        }
        // 15% => 1.00 (standard), 30% => 0.45 (faster)
        return 1.0 - ((strength - 15) / 15) * 0.55;
    }

    function applyKenBurnsState() {
        if (!galleryElement) return;
        if (isKenBurnsEnabled) {
            galleryElement.classList.add('ken-burns-enabled');
        } else {
            galleryElement.classList.remove('ken-burns-enabled');
        }
        if (galleryElement.style && typeof galleryElement.style.setProperty === 'function') {
            galleryElement.style.setProperty('--kb-s', (kenBurnsStrength / 100).toFixed(3));
            galleryElement.style.setProperty('--kb-speed-factor', calcKenBurnsSpeedFactor(kenBurnsStrength).toFixed(3));
        }
    }

    function assignKenBurnsVariation(img, index) {
        const preset = ((Math.abs(index) * 3) + Math.floor(Math.random() * 4)) % 4;
        img.classList.add(`kb-preset-${preset}`);
        const duration = 12 + Math.floor(Math.random() * 9); // 12s - 20s
        const delay = -(Math.floor(Math.random() * 10)); // -0s to -9s so images start mid-motion
        if (img.style && typeof img.style.setProperty === 'function') {
            img.style.setProperty('--kb-duration', `${duration}s`);
            img.style.setProperty('--kb-delay', `${delay}s`);
        }
    }

    function setKenBurnsEnabled(enabled) {
        isKenBurnsEnabled = !!enabled;
        localStorage.setItem(STORAGE_KEY_KEN_BURNS, isKenBurnsEnabled ? 'true' : 'false');
        applyKenBurnsState();
    }

    function setKenBurnsStrength(strength) {
        kenBurnsStrength = clampKenBurnsStrength(strength);
        localStorage.setItem(STORAGE_KEY_KEN_BURNS_STRENGTH, String(kenBurnsStrength));
        applyKenBurnsState();
    }

    function init() {
        galleryElement = document.getElementById('gallery');
        speedIndicatorElement = document.getElementById('speed-indicator');

        // Initial values from localStorage
        columnCount = parseInt(localStorage.getItem(STORAGE_KEY_COLUMNS)) || 2;
        if (columnCount < 1) columnCount = 1;
        if (columnCount > 10) columnCount = 10;

        scrollSpeed = parseFloat(localStorage.getItem(STORAGE_KEY_SPEED)) || 0;
        isKenBurnsEnabled = localStorage.getItem(STORAGE_KEY_KEN_BURNS) === 'true';
        kenBurnsStrength = clampKenBurnsStrength(localStorage.getItem(STORAGE_KEY_KEN_BURNS_STRENGTH));
        applyKenBurnsState();
    }

    let currentOptions = {};

    function enter(imageUrls, startIndex = 0, options = {}) {
        if (isActive) {
            updateImagesAndReset(imageUrls, startIndex, options);
            return;
        }
        isActive = true;

        allImagesUrls = imageUrls;
        currentIndex = startIndex;
        currentStartIndex = startIndex;
        pendingImages = 0;
        currentOptions = options;

        // Restore speed if needed
        if (options.restoreSpeed !== false) {
            scrollSpeed = parseFloat(localStorage.getItem(STORAGE_KEY_SPEED)) || 0;
        }

        renderInitial();

        lastViewportWidth = window.innerWidth;
        lastViewportHeight = window.innerHeight;
        scrollAnchor = null;

        if (scrollSpeed !== 0) {
            startAutoScroll();
        }

        window.addEventListener('scroll', handleManualScroll, { passive: true });
        window.addEventListener('resize', handleResize, { passive: true });
        if (typeof document.addEventListener === 'function') {
            document.addEventListener('fullscreenchange', handleFullscreenChange);
        }
    }

    function updateImagesAndReset(imageUrls, startIndex = 0, options = {}) {
        allImagesUrls = imageUrls;
        currentIndex = startIndex;
        currentStartIndex = startIndex;
        pendingImages = 0;
        scrollAnchor = null;
        lastViewportWidth = window.innerWidth;
        lastViewportHeight = window.innerHeight;
        if (options) currentOptions = Object.assign(currentOptions, options);

        renderInitial();
        if (scrollSpeed !== 0) {
            startAutoScroll();
        }
    }

    function exit() {
        if (!isActive) return;
        isActive = false;

        stopAutoScroll();
        window.removeEventListener('scroll', handleManualScroll);
        window.removeEventListener('resize', handleResize);
        if (typeof document.removeEventListener === 'function') {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        }
        scrollAnchor = null;
        lastViewportWidth = 0;
        lastViewportHeight = 0;
        isAdjustingScroll = false;

        // Clear gallery
        galleryElement.innerHTML = '';
        columns = [];
        if (typeof window.updateCursorTooltipContent === 'function') {
            window.updateCursorTooltipContent(true);
        }
    }

    function renderInitial() {
        currentRenderId++;
        scrollAnchor = null;
        galleryElement.innerHTML = '';
        columns = [];
        if (typeof window.updateCursorTooltipContent === 'function') {
            window.updateCursorTooltipContent(true);
        }

        // Initialize columns
        for (let i = 0; i < columnCount; i++) {
            const col = document.createElement('div');
            col.className = 'gallery-col';
            columns.push(col);
            galleryElement.appendChild(col);
        }
        columnHeights = new Array(columnCount).fill(0);

        // Render first batch
        renderNextBatch(30, true);
    }

    function renderNextBatch(count = BATCH_SIZE, isInitial = false) {
        if (allImagesUrls.length === 0) return;
        if (currentIndex >= allImagesUrls.length) {
            // Should normally not happen if we loop but just a safety check
            currentIndex = 0;
        }

        const myRenderId = currentRenderId;
        const mode = localStorage.getItem('imageflow_display_mode') || 'gallery';
        const currentSort = mode === 'dual' ? localStorage.getItem('imageflow_dual_sort') : localStorage.getItem('imageflow_gallery_sort');
        const folderRandom = currentSort === 'folder-random';

        const batchImages = [];
        let tempIndex = currentIndex;

        for (let i = 0; i < count; i++) {
            if (tempIndex >= allImagesUrls.length) {
                if (folderRandom && typeof getFolderBounds === 'function') {
                    // Reached the end of the array, but since it's folder-random, it might mean the end of the folder is the end of the array. Wrap around!
                    const bounds = getFolderBounds(tempIndex - 1, allImagesUrls);
                    tempIndex = bounds.start;
                } else {
                    tempIndex = 0; // Wrap around for infinite loop scroll in normal/random modes
                }
            } else if (folderRandom && typeof getFolderBounds === 'function') {
               const bounds = getFolderBounds(currentIndex, allImagesUrls);
               if (tempIndex < bounds.start || tempIndex > bounds.end) {
                   // Hit folder boundary
                   tempIndex = bounds.start;
               }
            }

            const activeIndex = tempIndex;

            const wrapper = document.createElement('div');
            wrapper.className = 'image-wrapper';
            wrapper.dataset.index = activeIndex;

            const mediaUrl = allImagesUrls[activeIndex];
            const mediaInfo = typeof resolveMediaDisplay === 'function'
                ? resolveMediaDisplay(mediaUrl)
                : { isVideo: typeof isVideoUrl === 'function' ? isVideoUrl(mediaUrl) : false, renderAsVideo: typeof isVideoUrl === 'function' ? isVideoUrl(mediaUrl) : false, src: mediaUrl };
            const isVideo = mediaInfo.renderAsVideo;
            if (!isVideo) {
                wrapper.classList.add('ken-burns-img-wrapper');
            }
            const img = document.createElement(isVideo ? 'video' : 'img');
            img.dataset.index = activeIndex;
            if (!isVideo) {
                assignKenBurnsVariation(img, activeIndex);
            }
            if (isVideo) {
                img.muted = true;
                img.autoplay = true;
                img.loop = true;
                img.playsInline = true;
                img.addEventListener('mouseenter', () => {
                    img.controls = true;
                });
                img.addEventListener('mouseleave', () => {
                    if (img.seeking) {
                        const checkHide = () => {
                            if (!img.matches(':hover') && !img.seeking) {
                                img.controls = false;
                                img.removeEventListener('seeked', checkHide);
                            }
                        };
                        img.addEventListener('seeked', checkHide);
                    } else {
                        img.controls = false;
                    }
                });
            } else if (isInitial) {
                img.decoding = 'async';
            }
            wrapper.appendChild(img);

            if (typeof window.createBookmarkButton === 'function') {
                const btn = window.createBookmarkButton(mediaUrl);
                wrapper.appendChild(btn);
            }

            const obj = { wrapper, img, loaded: false, error: false };
            batchImages.push(obj);

            if (isVideo) {
                img.onloadedmetadata = () => {
                    obj.loaded = true;
                    processBatchQueue();
                };
                img.onerror = () => {
                    obj.loaded = true;
                    obj.error = true;
                    processBatchQueue();
                };
            } else {
                img.onload = () => {
                    obj.loaded = true;
                    processBatchQueue();
                };
                img.onerror = () => {
                    obj.loaded = true;
                    obj.error = true;
                    processBatchQueue();
                };
            }

            img.src = mediaInfo.src;
            if (!isVideo) {
                img.alt = typeof getFilename === 'function' ? getFilename(mediaUrl) : 'Image ' + (activeIndex + 1);
            }
            
            tempIndex++;
        }

        const totalInBatch = batchImages.length;
        if (totalInBatch === 0) return;
        
        pendingImages += totalInBatch;

        // バッチ内で順序通りにDOMへ追加していくためのポインタ
        let nextToPlace = 0;

        function processBatchQueue() {
            if (myRenderId !== currentRenderId) return;
            
            // ⚡ Bolt Optimization: Calculate column width outside the loop to avoid Layout Thrashing
            // Using galleryElement width if available, fallback to window.innerWidth
            const baseWidth = galleryElement ? galleryElement.offsetWidth : window.innerWidth;
            const colWidth = (columns[0] && columns[0].offsetWidth) || (baseWidth / columnCount);

            while (nextToPlace < totalInBatch && batchImages[nextToPlace].loaded) {
                const currentObj = batchImages[nextToPlace];
                if (!currentObj.error) {
                    const wrapper = currentObj.wrapper;
                    const img = currentObj.img;

                    let shortestIdx = 0;
                    let minH = columnHeights[0];

                    for (let j = 1; j < columnCount; j++) {
                        if (columnHeights[j] < minH) {
                            shortestIdx = j;
                            minH = columnHeights[j];
                        }
                    }

                    const shortestCol = columns[shortestIdx];
                    shortestCol.appendChild(wrapper);

                    const isVid = img.tagName === 'VIDEO';
                    const w = isVid ? img.videoWidth : img.naturalWidth;
                    const h = isVid ? img.videoHeight : img.naturalHeight;
                    const ratio = (w && h) ? (h / w) : 1;
                    columnHeights[shortestIdx] += (colWidth * ratio);

                    // DOMに追加されてからフェードインさせるため、少し遅延を入れる
                    setTimeout(() => {
                        img.classList.add('loaded');
                    }, 10);
                }
                pendingImages--;
                nextToPlace++;
            }

            if (nextToPlace > 0 && typeof window.updateCursorTooltipContent === 'function') {
                window.updateCursorTooltipContent(true);
            }
        }

        currentIndex = tempIndex;
    }

    function findCenterAnchorItem() {
        if (!galleryElement || columns.length === 0) return null;

        const viewportMiddle = window.innerHeight / 2;
        let closestImg = null;
        let minDistance = Infinity;

        for (let c = 0; c < columns.length; c++) {
            const wrappers = columns[c].children;
            if (!wrappers || wrappers.length === 0) continue;

            let low = 0;
            let high = wrappers.length - 1;

            while (low <= high) {
                const mid = (low + high) >> 1;
                const img = wrappers[mid];
                const rect = img.getBoundingClientRect();
                const distance = Math.abs((rect.top + rect.bottom) / 2 - viewportMiddle);

                if (distance < minDistance) {
                    minDistance = distance;
                    closestImg = img;
                }

                if (rect.top > viewportMiddle) {
                    high = mid - 1;
                } else if (rect.bottom < viewportMiddle) {
                    low = mid + 1;
                } else {
                    break;
                }
            }
        }

        return closestImg;
    }

    function captureScrollAnchor(force = false) {
        if (!isActive || isAdjustingScroll) return;
        if (!galleryElement || columns.length === 0) return;

        // ビューポートサイズが変わっている最中は古い位置を壊さないよう上書きしない
        if (!force && lastViewportWidth && lastViewportHeight &&
            (window.innerWidth !== lastViewportWidth || window.innerHeight !== lastViewportHeight)) {
            return;
        }

        if (window.scrollY <= 1) {
            scrollAnchor = { item: null, ratio: 0, atTop: true };
            lastViewportWidth = window.innerWidth;
            lastViewportHeight = window.innerHeight;
            return;
        }

        const anchorItem = findCenterAnchorItem();
        if (!anchorItem || typeof anchorItem.getBoundingClientRect !== 'function') return;

        const rect = anchorItem.getBoundingClientRect();
        if (rect.height <= 0) return;

        const viewCenterY = window.innerHeight / 2;
        const ratio = (viewCenterY - rect.top) / rect.height;
        scrollAnchor = { item: anchorItem, ratio, atTop: false };
        lastViewportWidth = window.innerWidth;
        lastViewportHeight = window.innerHeight;
    }

    function restoreScrollAnchor() {
        if (!isActive || !scrollAnchor) {
            lastViewportWidth = window.innerWidth;
            lastViewportHeight = window.innerHeight;
            return;
        }

        lastViewportWidth = window.innerWidth;
        lastViewportHeight = window.innerHeight;

        if (scrollAnchor.atTop || !scrollAnchor.item) return;
        if (galleryElement && typeof galleryElement.contains === 'function' && !galleryElement.contains(scrollAnchor.item)) {
            scrollAnchor = null;
            return;
        }
        if (typeof scrollAnchor.item.getBoundingClientRect !== 'function') return;

        const rect = scrollAnchor.item.getBoundingClientRect();
        if (rect.height <= 0) return;

        const viewCenterY = window.innerHeight / 2;
        const anchorCurrentY = rect.top + rect.height * scrollAnchor.ratio;
        const diffY = anchorCurrentY - viewCenterY;

        if (Math.abs(diffY) >= 0.5) {
            isAdjustingScroll = true;
            window.scrollBy({ top: diffY, left: 0, behavior: 'instant' });
            isAdjustingScroll = false;
        }
    }

    function scheduleScrollAnchorRestore() {
        if (!isActive) return;
        restoreScrollAnchor();
        requestAnimationFrame(() => {
            if (!isActive) return;
            restoreScrollAnchor();
            requestAnimationFrame(() => {
                if (!isActive) return;
                restoreScrollAnchor();
            });
        });
    }

    function handleResize() {
        if (!isActive) return;
        if (window.innerWidth !== lastViewportWidth || window.innerHeight !== lastViewportHeight) {
            scheduleScrollAnchorRestore();
        }
    }

    function handleFullscreenChange() {
        if (!isActive) return;
        scheduleScrollAnchorRestore();
    }

    let isManualScrollPending = false;

    function handleManualScroll() {
        if (!isActive) return;

        // ⚡ Bolt Optimization: Throttle expensive layout queries (scrollHeight, innerHeight, scrollY) on scroll events
        // Bound the checks to requestAnimationFrame to prevent layout thrashing and main thread blocking during fast scrolling
        if (!isManualScrollPending) {
            isManualScrollPending = true;
            requestAnimationFrame(() => {
                isManualScrollPending = false;
                if (!isActive) return;

                if (!isAdjustingScroll) {
                    captureScrollAnchor();
                }

                const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
                if (allImagesUrls.length > 0 && pendingImages < BATCH_SIZE && window.scrollY >= maxScroll - 2000) {
                    renderNextBatch(BATCH_SIZE);
                }
            });
        }
    }

    function startAutoScroll() {
        if (!isScrolling && scrollSpeed !== 0) {
            isScrolling = true;
            endDelayStartTime = 0;
            lastFrameTime = 0;
            accumulatedScroll = 0;
            requestAnimationFrame(autoScroll);
        }
    }

    function stopAutoScroll() {
        isScrolling = false;
    }

    function autoScroll(timestamp) {
        if (!isActive || !isScrolling || scrollSpeed === 0) {
            isScrolling = false;
            lastFrameTime = 0;
            accumulatedScroll = 0;
            return;
        }

        if (!timestamp) {
            requestAnimationFrame(autoScroll);
            return;
        }

        if (!lastFrameTime) {
            lastFrameTime = timestamp;
            requestAnimationFrame(autoScroll);
            return;
        }

        const delta = timestamp - lastFrameTime;
        lastFrameTime = timestamp;

        // Bounded delta to handle frame drops / tab switching cleanly
        const boundedDelta = Math.min(delta, 100);

        accumulatedScroll += boundedDelta * (scrollSpeed / 16.67);
        const scrollAmount = Math.trunc(accumulatedScroll);
        accumulatedScroll -= scrollAmount;

        // ⚡ Bolt Optimization: Batch DOM reads before DOM writes to prevent layout thrashing on every frame
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const currentScrollY = window.scrollY;

        if (scrollAmount !== 0) {
            window.scrollBy({ top: scrollAmount, left: 0, behavior: 'instant' });
        }

        if (allImagesUrls.length > 0 && pendingImages < BATCH_SIZE && currentScrollY >= maxScroll - 2000) {
            renderNextBatch(BATCH_SIZE);
        }

        if (currentScrollY <= 0 && scrollSpeed < 0) {
            scrollSpeed = 0;
            saveSpeed();
            updateSpeedIndicator();
        } else if (allImagesUrls.length > 0 && pendingImages === 0 && currentScrollY >= maxScroll - 1 && scrollSpeed > 0) {
            // リロードや先頭へのリセットは行わず、次のバッチを続けて表示する
            renderNextBatch(BATCH_SIZE);
        }
        endDelayStartTime = 0;

        if (scrollSpeed !== 0) {
            requestAnimationFrame(autoScroll);
        } else {
            isScrolling = false;
            updateSpeedIndicator();
        }
    }

    function changeScrollSpeed(delta) {
        if (isPaused) {
            isPaused = false;
            scrollSpeed = savedSpeedForPause;
        }

        scrollSpeed += delta;
        if (Math.abs(scrollSpeed) < 0.1) scrollSpeed = 0;

        saveSpeed();
        updateSpeedIndicator();

        if (scrollSpeed !== 0 && !isScrolling) {
            startAutoScroll();
        }
    }

    function stop() {
        isPaused = false;
        scrollSpeed = 0;
        saveSpeed();
        isScrolling = false;
        updateSpeedIndicator();
    }

    function togglePause() {
        if (!isPaused) {
            if (scrollSpeed !== 0) {
                savedSpeedForPause = scrollSpeed;
                scrollSpeed = 0;
                isPaused = true;
                updateSpeedIndicator();
            }
        } else {
            isPaused = false;
            scrollSpeed = savedSpeedForPause;
            saveSpeed();
            updateSpeedIndicator();
            if (scrollSpeed !== 0) {
                startAutoScroll();
            }
        }
    }

    function changeColumnCount(delta) {
        const newCount = columnCount + delta;
        if (newCount < 1 || newCount > 10) return;

        // 1. FIRST: 画像の現在位置とサイズを記録
        const imgPositions = new Map();
        let existingItems = [];
        columns.forEach(col => {
            Array.from(col.children).forEach(item => {
                existingItems.push(item);
                imgPositions.set(item, item.getBoundingClientRect());
            });
        });

        // Current scroll center image to anchor around
        const viewCenterY = window.innerHeight / 2;
        let anchorItem = null;
        let minDistance = Infinity;

        existingItems.forEach(item => {
            const rect = imgPositions.get(item);
            if (!rect) return;
            const distance = Math.abs((rect.top + rect.bottom) / 2 - viewCenterY);
            if (distance < minDistance) {
                minDistance = distance;
                anchorItem = item;
            }
        });
        
        // anchorItem の元々の画面内Y座標（中心ベースなど）
        const anchorOldCenterY = anchorItem ? (imgPositions.get(anchorItem).top + imgPositions.get(anchorItem).height / 2) : 0;

        columnCount = newCount;
        localStorage.setItem(STORAGE_KEY_COLUMNS, columnCount);

        existingItems.sort((a, b) => parseInt(a.dataset.index) - parseInt(b.dataset.index));

        // 2. DOMの再構築
        galleryElement.innerHTML = '';
        columns = [];
        columnHeights = new Array(columnCount).fill(0);

        for (let i = 0; i < columnCount; i++) {
            const col = document.createElement('div');
            col.className = 'gallery-col';
            columns.push(col);
            galleryElement.appendChild(col);
        }

        // ⚡ Bolt Optimization: Calculate column width outside the loop to avoid Layout Thrashing
        const baseWidth = galleryElement ? galleryElement.offsetWidth : window.innerWidth;
        const colWidth = (columns[0] && columns[0].offsetWidth) || (baseWidth / columnCount);

        existingItems.forEach(item => {
            const img = item.querySelector('img, video') || item;
            let shortestIdx = 0;
            let minH = columnHeights[0];
            for (let j = 1; j < columnCount; j++) {
                if (columnHeights[j] < minH) {
                    shortestIdx = j;
                    minH = columnHeights[j];
                }
            }

            const shortestCol = columns[shortestIdx];
            shortestCol.appendChild(item);

            const isVid = img.tagName === 'VIDEO';
            const w = isVid ? img.videoWidth : img.naturalWidth;
            const h = isVid ? img.videoHeight : img.naturalHeight;
            const ratio = (w && h) ? (h / w) : 1;
            columnHeights[shortestIdx] += (colWidth * ratio);
        });

        // 3. 一旦ブラウザにレイアウトを計算させる為に、アンカー画像の新しい位置に基づいてスクロール位置を復元する
        if (anchorItem) {
            const newAnchorRect = anchorItem.getBoundingClientRect();
            const newAnchorCenterY = newAnchorRect.top + newAnchorRect.height / 2;
            const diffY = newAnchorCenterY - anchorOldCenterY;
            isAdjustingScroll = true;
            window.scrollBy({ top: diffY, left: 0, behavior: 'instant' });
            isAdjustingScroll = false;
        }
        captureScrollAnchor(true);

        // 4. LAST, INVERT, PLAY: アニメーションの実行
        // ⚡ Bolt Optimization: Batch DOM reads (getBoundingClientRect) before applying animations (writes) to eliminate synchronous Layout Thrashing
        const newPositions = new Map();
        existingItems.forEach(item => {
            const img = item.querySelector('img') || item;
            newPositions.set(item, img.getBoundingClientRect());
        });

        existingItems.forEach(item => {
            const oldPos = imgPositions.get(item);
            if (!oldPos) return;

            const newPos = newPositions.get(item);
            if (newPos.width === 0 || newPos.height === 0 || oldPos.width === 0 || oldPos.height === 0) return;

            const deltaX = oldPos.left - newPos.left;
            const deltaY = oldPos.top - newPos.top;
            const scaleX = oldPos.width / newPos.width;
            const scaleY = oldPos.height / newPos.height;

            // 変化がない場合はスキップ
            if (Math.abs(deltaX) < 0.5 && Math.abs(deltaY) < 0.5 && Math.abs(scaleX - 1) < 0.01 && Math.abs(scaleY - 1) < 0.01) {
                return;
            }

            item.animate([
                {
                    transformOrigin: 'top left',
                    transform: `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`
                },
                {
                    transformOrigin: 'top left',
                    transform: 'none'
                }
            ], {
                duration: 400,
                easing: 'cubic-bezier(0.25, 1, 0.5, 1)'
            });
        });

        showIndicator(`Columns: ${columnCount}`);
    }

    function saveSpeed() {
        localStorage.setItem(STORAGE_KEY_SPEED, scrollSpeed);
    }

    function updateSpeedIndicator() {
        if (isPaused) {
            showIndicator(`Speed: || Paused`);
        } else {
            const direction = scrollSpeed > 0 ? '▼' : (scrollSpeed < 0 ? '▲' : '■');
            showIndicator(`Speed: ${direction} ${Math.abs(scrollSpeed).toFixed(1)}`);
        }
    }

    function showIndicator(text) {
        if (!speedIndicatorElement) return;
        speedIndicatorElement.textContent = text;
        speedIndicatorElement.style.opacity = '1';

        if (indicatorTimeout) clearTimeout(indicatorTimeout);
        indicatorTimeout = setTimeout(() => {
        }, 1500);
    }

    function setDirection(rtl) {
        isRightToLeft = !!rtl;
        if (galleryElement) {
            if (isRightToLeft) {
                galleryElement.classList.add('rtl');
            } else {
                galleryElement.classList.remove('rtl');
            }
        }
    }

    function toggleDirection() {
        isRightToLeft = !isRightToLeft;
        setDirection(isRightToLeft);
        return isRightToLeft;
    }

    return {
        init,
        enter,
        exit,
        changeScrollSpeed,
        stop,
        togglePause,
        changeColumnCount,
        updateImagesAndReset,
        setDirection,
        toggleDirection,
        setKenBurnsEnabled,
        setKenBurnsStrength,
        captureScrollAnchor,
        restoreScrollAnchor,
        get isActive() { return isActive; },
        get scrollSpeed() { return scrollSpeed; },
        get isPaused() { return isPaused; },
        get isRightToLeft() { return isRightToLeft; },
        get isKenBurnsEnabled() { return isKenBurnsEnabled; },
        get kenBurnsStrength() { return kenBurnsStrength; },
        // Used for mode transitions
        get currentIndex() {
            // ⚡ Bolt Optimization: Replace O(N) array allocation with a direct DOM query for wrappers
            const columns = galleryElement.querySelectorAll('.gallery-col');
            if (columns.length === 0) return currentStartIndex;

            const viewportMiddle = window.innerHeight / 2;
            let closestImg = null;
            let minDistance = Infinity;

            let minIdx = Infinity;
            let minIdxImg = null;

            for (let c = 0; c < columns.length; c++) {
                const wrappers = columns[c].children;
                if (wrappers.length === 0) continue;

                // The element with the lowest index in the gallery is always the first child of one of the columns
                const firstChild = wrappers[0];
                const firstIdx = parseInt(firstChild.dataset.index);
                if (firstIdx < minIdx) {
                    minIdx = firstIdx;
                    minIdxImg = firstChild;
                }

                // ⚡ Bolt Optimization: Replace O(N) linear scan of all images with O(log N) binary search per column
                // This prevents massive Layout Thrashing when calling getBoundingClientRect() on thousands of elements during scrolling/seek
                let low = 0;
                let high = wrappers.length - 1;

                while (low <= high) {
                    const mid = (low + high) >> 1;
                    const img = wrappers[mid];
                    const rect = img.getBoundingClientRect();
                    const distance = Math.abs((rect.top + rect.bottom) / 2 - viewportMiddle);

                    if (distance < minDistance) {
                        minDistance = distance;
                        closestImg = img;
                    }

                    if (rect.top > viewportMiddle) {
                        // Image is below the middle, we need to go higher up the page (lower index in children)
                        high = mid - 1;
                    } else if (rect.bottom < viewportMiddle) {
                        // Image is above the middle, we need to go lower down the page (higher index in children)
                        low = mid + 1;
                    } else {
                        // Image spans across the middle, this is as close as it gets
                        break;
                    }
                }
            }

            if (!closestImg && !minIdxImg) return currentStartIndex;

            if (minIdxImg) {
                const minIdxRect = minIdxImg.getBoundingClientRect();
                if (minIdxRect.top < viewportMiddle && minIdxRect.bottom > 0) {
                    return minIdx;
                }
            }

            return closestImg ? parseInt(closestImg.dataset.index) : 0;
        }
    };
})();

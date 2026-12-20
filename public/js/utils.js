/**
 * Utility functions for ImageFlow
 */

// ⚡ Bolt Optimization: Cache for getFolderPath to prevent redundant regex/URL parsing
const folderPathCache = new Map();

/**
 * Extracts the folder path from an image URL's 'path' parameter.
 * @param {string} url - The image URL.
 * @param {string} [base] - Optional base URL for parsing relative URLs.
 * @returns {string} The folder path or an empty string.
 */
function getFolderPath(url, base) {
    if (!url) return '';
    const cacheKey = base ? `${url}|${base}` : url;
    if (folderPathCache.has(cacheKey)) return folderPathCache.get(cacheKey);

    try {
        // ⚡ Bolt Optimization: Use fast regex parsing to avoid expensive new URL() constructor overhead in tight loops
        let pathStr = null;
        const match = /[?&]path=([^&#]*)/.exec(url);
        if (match) {
            // URLSearchParams converts '+' to space, simulate this before decoding
            pathStr = decodeURIComponent(match[1].replace(/\+/g, ' '));
        } else {
            const urlObj = new URL(url, base || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost'));
            pathStr = urlObj.searchParams.get('path');
        }

        if (!pathStr) {
            folderPathCache.set(cacheKey, '');
            return '';
        }

        let result = '';
        if (pathStr.includes('|')) {
            const parts = pathStr.split('|');
            const archivePath = parts[0];
            const innerPath = parts[1];
            if (innerPath) {
                const lastSlash = Math.max(innerPath.lastIndexOf('/'), innerPath.lastIndexOf('\\'));
                if (lastSlash >= 0) {
                    result = archivePath + '|' + innerPath.substring(0, lastSlash);
                } else {
                    result = archivePath;
                }
            } else {
                result = archivePath;
            }
        } else {
            const lastSlash = Math.max(pathStr.lastIndexOf('/'), pathStr.lastIndexOf('\\'));
            if (lastSlash >= 0) {
                result = pathStr.substring(0, lastSlash);
            } else {
                result = pathStr;
            }
        }

        // Limit cache size to prevent memory leaks (10k entries is plenty for typical usage)
        if (folderPathCache.size > 10000) folderPathCache.clear();
        folderPathCache.set(cacheKey, result);
        return result;
    } catch (e) {
        return '';
    }
}

// ⚡ Bolt Optimization: Cache for getFolderDisplayName to prevent redundant string allocations and regex/split operations in hot UI loops
const folderDisplayNameCache = new Map();

/**
 * Gets a display name for the folder from an image URL.
 * @param {string} url - The image URL.
 * @param {string} [base] - Optional base URL for parsing relative URLs.
 * @returns {string} The folder's display name.
 */
function getFolderDisplayName(url, base) {
    if (!url) return '不明なフォルダ';
    const cacheKey = base ? `${url}|${base}` : url;
    if (folderDisplayNameCache.has(cacheKey)) return folderDisplayNameCache.get(cacheKey);

    let result = '不明なフォルダ';
    let pathStr = getFolderPath(url, base);
    if (pathStr) {
        if (pathStr.includes('|')) {
            pathStr = pathStr.split('|')[1] || pathStr.split('|')[0];
        }
        const parts = pathStr.split(/[/\\]/);
        result = parts[parts.length - 1] || pathStr;
    }

    if (folderDisplayNameCache.size > 10000) folderDisplayNameCache.clear();
    folderDisplayNameCache.set(cacheKey, result);
    return result;
}

// ⚡ Bolt Optimization: Cache for getFilename to prevent redundant regex/URL parsing
const filenameCache = new Map();

/**
 * Gets the filename from an image URL.
 * @param {string} url - The image URL.
 * @param {string} [base] - Optional base URL for parsing relative URLs.
 * @returns {string} The filename.
 */
function getFilename(url, base) {
    if (!url) return '';
    const cacheKey = base ? `${url}|${base}` : url;
    if (filenameCache.has(cacheKey)) return filenameCache.get(cacheKey);

    try {
        // ⚡ Bolt Optimization: Use fast regex parsing to avoid expensive new URL() constructor overhead in tight loops
        let pathStr = null;
        const match = /[?&]path=([^&#]*)/.exec(url);
        if (match) {
            // URLSearchParams converts '+' to space, simulate this before decoding
            pathStr = decodeURIComponent(match[1].replace(/\+/g, ' '));
        }
        
        if (!pathStr) {
            const urlObj = new URL(url, base || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost'));
            pathStr = urlObj.searchParams.get('path');
            if (!pathStr) {
                pathStr = decodeURIComponent(urlObj.pathname);
            }
        }
        
        if (!pathStr) {
            filenameCache.set(cacheKey, '');
            return '';
        }

        let actualPath = pathStr;
        if (pathStr.includes('|')) {
            actualPath = pathStr.split('|')[1] || pathStr.split('|')[0];
        }

        let result = '';
        const lastSlash = Math.max(actualPath.lastIndexOf('/'), actualPath.lastIndexOf('\\'));
        if (lastSlash >= 0) {
            result = actualPath.substring(lastSlash + 1);
        } else {
            result = actualPath;
        }

        if (filenameCache.size > 10000) filenameCache.clear();
        filenameCache.set(cacheKey, result);
        return result;
    } catch (e) {
        return '';
    }
}

/**
 * Escapes HTML special characters in a string.
 * @param {string} str - The string to escape.
 * @returns {string} The escaped string.
 */
function escapeHTML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

let cachedFolderBoundsIndex = -1;
let cachedFolderBoundsResult = null;
let cachedFolderBoundsUrls = null;

/**
 * Calculates the start and end indices of the folder containing the image at globalIndex.
 * @param {number} globalIndex - The index of the image in the urls array.
 * @param {string[]} urls - The array of image URLs.
 * @returns {object} {start, end, total, relativeIndex}
 */
function getFolderBounds(globalIndex, urls) {
    if (!urls || urls.length === 0 || globalIndex < 0 || globalIndex >= urls.length) {
        return { start: 0, end: 0, total: 0, relativeIndex: 0 };
    }

    // ⚡ Bolt Optimization: Cache O(N) folder bounds calculation to prevent massive UI jank during seekbar updates or rapid navigation
    if (cachedFolderBoundsUrls === urls && cachedFolderBoundsResult &&
        globalIndex >= cachedFolderBoundsResult.start && globalIndex <= cachedFolderBoundsResult.end) {
        return {
            start: cachedFolderBoundsResult.start,
            end: cachedFolderBoundsResult.end,
            total: cachedFolderBoundsResult.total,
            relativeIndex: globalIndex - cachedFolderBoundsResult.start
        };
    }

    const currentFolder = getFolderPath(urls[globalIndex]);
    let start = globalIndex;
    while (start > 0 && getFolderPath(urls[start - 1]) === currentFolder) { start--; }
    let end = globalIndex;
    while (end + 1 < urls.length && getFolderPath(urls[end + 1]) === currentFolder) { end++; }

    const bounds = { start, end, total: end - start + 1, relativeIndex: globalIndex - start };

    cachedFolderBoundsUrls = urls;
    cachedFolderBoundsIndex = globalIndex;
    cachedFolderBoundsResult = { start: bounds.start, end: bounds.end, total: bounds.total };

    return bounds;
}

/**
 * Checks if a given media URL is a video.
 * @param {string} url - The media URL.
 * @returns {boolean}
 */
function isVideoUrl(url) {
    if (!url) return false;
    try {
        const match = /[?&]path=([^&#]*)/.exec(url);
        let pathStr = match ? decodeURIComponent(match[1].replace(/\+/g, ' ')) : url;
        if (pathStr.includes('|')) {
            pathStr = pathStr.split('|')[1] || pathStr.split('|')[0];
        }
        return pathStr.toLowerCase().endsWith('.mp4');
    } catch (e) {
        return false;
    }
}


/**
 * ⚡ Bolt Optimization: Creates a debounced function that delays invoking func until after wait milliseconds have elapsed
 * @param {Function} func - The function to debounce
 * @param {number} wait - The number of milliseconds to delay
 * @returns {Function} The debounced function
 */
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

/**
 * Determines whether a cursor position is within the seekbar hover trigger area.
 * @param {number} clientX - Mouse X coordinate.
 * @param {number} clientY - Mouse Y coordinate.
 * @param {number} viewportWidth - Window inner width.
 * @param {number} viewportHeight - Window inner height.
 * @param {Object} [options] - Options including enabled, area ('all' | 'center'), thresholdY.
 * @returns {boolean}
 */
function isCursorInSeekbarHoverArea(clientX, clientY, viewportWidth, viewportHeight, options = {}) {
    const {
        enabled = true,
        area = 'center',
        thresholdY = 90
    } = options;

    if (!enabled) return false;
    if (typeof clientX !== 'number' || typeof clientY !== 'number') return false;
    if (typeof viewportWidth !== 'number' || typeof viewportHeight !== 'number') return false;

    const distFromBottom = viewportHeight - clientY;
    if (distFromBottom < 0 || distFromBottom > thresholdY) {
        return false;
    }

    if (area === 'center') {
        const seekbarWidth = Math.min(viewportWidth * 0.7, 900);
        const marginX = 20;
        const leftBound = (viewportWidth - seekbarWidth) / 2 - marginX;
        const rightBound = (viewportWidth + seekbarWidth) / 2 + marginX;
        return clientX >= leftBound && clientX <= rightBound;
    }

    return clientX >= 0 && clientX <= viewportWidth;
}

/**
 * Checks whether an element is a text input (INPUT text-like, TEXTAREA, or contentEditable).
 * Returns false for non-text inputs such as range, checkbox, radio, button, etc.
 * @param {Element|Object|null} el - The element or mock element to check.
 * @returns {boolean}
 */
function isTextInputElement(el) {
    if (!el || typeof el !== 'object') return false;
    if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
    if (el.tagName === 'INPUT') {
        const type = (el.type || 'text').toLowerCase();
        const nonTextTypes = ['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'image', 'color'];
        return !nonTextTypes.includes(type);
    }
    return false;
}

const STORAGE_KEY_VIDEO_KEYFRAME = 'imageflow_video_as_keyframe';
const STORAGE_KEY_VIDEO_KEYFRAME_MODE = 'imageflow_video_keyframe_mode';

/**
 * Checks if video keyframe image mode is enabled in localStorage.
 * @returns {boolean}
 */
function isVideoKeyframeMode() {
    try {
        if (typeof window !== 'undefined' && window.imageflowVideoToolsAvailable === false) {
            return false;
        }
        if (typeof localStorage === 'undefined') return false;
        return localStorage.getItem(STORAGE_KEY_VIDEO_KEYFRAME) === 'true';
    } catch (e) {
        return false;
    }
}

/**
 * Gets the keyframe extraction order mode ('random' or 'sequential').
 * @returns {'random' | 'sequential'}
 */
function getVideoKeyframeOrderMode() {
    try {
        if (typeof localStorage === 'undefined') return 'random';
        return localStorage.getItem(STORAGE_KEY_VIDEO_KEYFRAME_MODE) === 'sequential' ? 'sequential' : 'random';
    } catch (e) {
        return 'random';
    }
}

/**
 * Converts a media URL (/image?path=...) to a keyframe image URL (/video-frame?path=...&mode=...&t=...).
 * @param {string} url - The original media URL.
 * @param {string|number} [seed] - Optional cache-busting token.
 * @param {'random' | 'sequential'} [orderMode] - Optional extraction order mode override.
 * @returns {string}
 */
function getVideoFrameUrl(url, seed, orderMode) {
    if (!url) return '';
    let frameUrl = url;
    if (/^\/image(?=\?|$)/.test(url)) {
        frameUrl = url.replace(/^\/image(?=\?|$)/, '/video-frame');
    } else {
        try {
            const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
            if (parsed.pathname === '/image') {
                parsed.pathname = '/video-frame';
                frameUrl = `${parsed.pathname}${parsed.search}`;
            }
        } catch (e) {
            return url;
        }
    }
    const mode = orderMode === 'sequential' || orderMode === 'random' ? orderMode : getVideoKeyframeOrderMode();
    const token = seed !== undefined ? String(seed) : `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const sep = frameUrl.includes('?') ? '&' : '?';
    return `${frameUrl}${sep}mode=${encodeURIComponent(mode)}&t=${encodeURIComponent(token)}`;
}

/**
 * Resolves how a media URL should be rendered based on the current video keyframe mode.
 * @param {string} url - The media URL.
 * @param {Object} [options] - Optional overrides ({ keyframeMode, orderMode, seed }).
 * @returns {{ isVideo: boolean, asKeyframe: boolean, renderAsVideo: boolean, src: string }}
 */
function resolveMediaDisplay(url, options = {}) {
    const isVideo = isVideoUrl(url);
    const keyframeMode = typeof options.keyframeMode === 'boolean' ? options.keyframeMode : isVideoKeyframeMode();
    const asKeyframe = isVideo && keyframeMode;
    const renderAsVideo = isVideo && !asKeyframe;
    const src = asKeyframe ? getVideoFrameUrl(url, options.seed, options.orderMode) : url;
    return { isVideo, asKeyframe, renderAsVideo, src };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getFolderPath, getFolderDisplayName, getFilename, escapeHTML, getFolderBounds, isVideoUrl, isVideoKeyframeMode, getVideoKeyframeOrderMode, getVideoFrameUrl, resolveMediaDisplay, STORAGE_KEY_VIDEO_KEYFRAME, STORAGE_KEY_VIDEO_KEYFRAME_MODE, debounce, isCursorInSeekbarHoverArea, isTextInputElement };
}


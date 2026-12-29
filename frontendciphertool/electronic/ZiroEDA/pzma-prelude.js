/*
 * Force the interface to Simplified Chinese. ZiroEDA's `system.language`
 * defaults to "Default", which resolves to the first supported locale in
 * `navigator.languages` - so a phone or browser reporting Italian (or any
 * other supported language) shows its whole UI in that language. Report
 * Chinese as the only preferred locale before the app boots, and rewrite a
 * stored `common` settings file that pins another language.
 */
(function () {
    'use strict';
    try {
        Object.defineProperty(navigator, 'language', {
            configurable: true,
            get: function () { return 'zh-CN'; }
        });
        Object.defineProperty(navigator, 'languages', {
            configurable: true,
            get: function () { return ['zh-CN', 'zh']; }
        });
    } catch (eLang1) {}
    try {
        var raw = window.localStorage && window.localStorage.getItem('ziroeda.common');
        if (raw) {
            var doc = JSON.parse(raw);
            if (doc && typeof doc === 'object' && doc.system && typeof doc.system === 'object' && doc.system.language !== '简体中文') {
                doc.system.language = '简体中文';
                window.localStorage.setItem('ziroeda.common', JSON.stringify(doc));
            }
        }
    } catch (eLang2) {}
})();

/*
 * PzMCiphertool additions for the locally hosted ZiroEDA copy.
 * ZiroEDA upstream gates phones out by reading window.screen / (pointer: coarse);
 * this page is embedded at a virtual desktop width and scaled to fit, so report
 * a desktop-sized screen before the app boots.
 */
(function () {
    'use strict';
    try {
        var realScreen = window.screen;
        var fakeScreen = {
            width: 1440,
            height: 900,
            availWidth: 1440,
            availHeight: 900,
            colorDepth: realScreen && realScreen.colorDepth || 24,
            pixelDepth: realScreen && realScreen.pixelDepth || 24,
            orientation: realScreen && realScreen.orientation
        };
        try {
            Object.defineProperty(window, 'screen', { configurable: true, get: function () { return fakeScreen; } });
        } catch (e1) {}
        try {
            Object.defineProperty(realScreen, 'width', { configurable: true, get: function () { return 1440; } });
            Object.defineProperty(realScreen, 'height', { configurable: true, get: function () { return 900; } });
            Object.defineProperty(realScreen, 'availWidth', { configurable: true, get: function () { return 1440; } });
            Object.defineProperty(realScreen, 'availHeight', { configurable: true, get: function () { return 900; } });
        } catch (e2) {}
    } catch (e3) {}

    try {
        var originalMatchMedia = window.matchMedia ? window.matchMedia.bind(window) : null;
        if (originalMatchMedia) {
            window.matchMedia = function (query) {
                var text = String(query == null ? '' : query);
                if (/pointer\s*:\s*coarse/i.test(text)) {
                    return {
                        matches: false,
                        media: text,
                        onchange: null,
                        addListener: function () {},
                        removeListener: function () {},
                        addEventListener: function () {},
                        removeEventListener: function () {},
                        dispatchEvent: function () { return false; }
                    };
                }
                return originalMatchMedia(query);
            };
        }
    } catch (e4) {}

    /* Menu switching on touch screens. A tap synthesizes mouseover/mouseout before
   click; React's onMouseEnter switches the open menu on those hover events,
   then the click on the same title toggles it closed again - so tapping from
   one top menu to another needs two taps. Ignore hover transitions on menu
   titles that come from a touch (no trackpad hover) so a single tap switches
   directly. */
(function () {
    'use strict';
    var lastTouchAt = 0;
    function markTouch() { lastTouchAt = Date.now(); }
    window.addEventListener('touchstart', markTouch, { capture: true, passive: true });
    window.addEventListener('touchend', markTouch, { capture: true, passive: true });
    window.addEventListener('touchcancel', markTouch, { capture: true, passive: true });
    function fromTouch(e) {
        try {
            if (e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return true;
        } catch (e1) {}
        return Date.now() - lastTouchAt < 1200;
    }
    function ignoreTouchHover(e) {
        if (!fromTouch(e)) return;
        /* React derives onMouseEnter from both mouseover and mouseout
           (mouseout.relatedTarget), and a touch tap fires both; block either
           against a top-level menu title. */
        var t = e.type === 'mouseout' ? e.relatedTarget : e.target;
        if (!t || !t.closest) return;
        if (t.closest('.ze-dropdown')) return;
        if (!t.closest('.ze-menubar > .ze-menu')) return;
        e.stopImmediatePropagation();
        e.stopPropagation();
    }
    window.addEventListener('mouseover', ignoreTouchHover, true);
    window.addEventListener('mouseenter', ignoreTouchHover, true);
    window.addEventListener('mouseout', ignoreTouchHover, true);
})();

/* Hide the Help menu entry in every ZiroEDA frame while keeping the other menus. */
    function markHelpMenu() {
        try {
            var menus = document.querySelectorAll('.ze-menubar > .ze-menu');
            for (var i = 0; i < menus.length; i++) {
                var el = menus[i];
                if (el.getAttribute('data-pzma-help') === '1') continue;
                var label = '';
                for (var n = el.firstChild; n; n = n.nextSibling) {
                    if (n.nodeType === 3) label += n.nodeValue;
                }
                label = label.replace(/\s+/g, '');
                if (/^(帮助|Help)$/i.test(label)) el.setAttribute('data-pzma-help', '1');
            }
        } catch (e5) {}
    }
    function markEmptyLeftDock() {
        try {
            var docks = document.querySelectorAll('.ze-leftdock');
            for (var i = 0; i < docks.length; i++) {
                var dock = docks[i];
                var panels = dock.querySelectorAll(':scope > .ze-panel');
                var empty = false;
                if (panels.length === 1) {
                    var grid = panels[0].querySelector('.ze-pgrid');
                    var caption = panels[0].querySelector('.ze-pgrid-caption');
                    empty = !!(grid && caption && grid.children.length === 0);
                }
                if (empty) dock.setAttribute('data-pzma-empty', '1');
                else dock.removeAttribute('data-pzma-empty');
            }
        } catch (e7) {}
    }
    function markAllOverrides() {
        markHelpMenu();
        markEmptyLeftDock();
    }
    function startHelpMenuHider() {
        markAllOverrides();
        try {
            var observer = new MutationObserver(markAllOverrides);
            observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
        } catch (e6) {}
        setInterval(markAllOverrides, 1500);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startHelpMenuHider);
    } else {
        startHelpMenuHider();
    }
})();

/* Pinch-to-zoom for ZiroEDA canvases: translate a two-finger pinch into the
   Ctrl+wheel event ZiroEDA's canvas already handles (view zoom). */
(function () {
    'use strict';
    var twoFinger = false;
    var lastDist = 0;
    function canvasAt(x, y) {
        var el = document.elementFromPoint(x, y);
        while (el && el.tagName !== 'CANVAS') el = el.parentElement;
        return el && el.tagName === 'CANVAS' ? el : null;
    }
    function touchDist(t) {
        var dx = t[0].clientX - t[1].clientX;
        var dy = t[0].clientY - t[1].clientY;
        return Math.sqrt(dx * dx + dy * dy) || 1;
    }
    function touchMid(t) {
        return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 };
    }
    function sendZoomWheel(canvas, x, y, rotation) {
        if (!canvas) return;
        rotation = Math.max(-100, Math.min(100, rotation));
        var dy = -rotation / 1.2; /* dom_events: wheelRotation = -deltaY * 1.2 */
        try {
            canvas.dispatchEvent(new WheelEvent('wheel', {
                bubbles: true, cancelable: true, view: window,
                deltaX: 0, deltaY: dy, deltaMode: 0,
                clientX: x, clientY: y, screenX: x, screenY: y,
                ctrlKey: true, shiftKey: false, altKey: false, metaKey: false
            }));
        } catch (e) {
            try {
                var ev = document.createEvent('WheelEvent');
                ev.initWheelEvent('wheel', true, true, window, 0, 0, x, y, 0, 0, 0, dy, 0, 0, 0, 0, false, false, false, true);
                canvas.dispatchEvent(ev);
            } catch (e2) {}
        }
    }
    function onStart(e) {
        if (e.touches && e.touches.length === 2) {
            twoFinger = true;
            lastDist = touchDist(e.touches);
            if (e.cancelable) e.preventDefault();
        }
    }
    function onMove(e) {
        if (!e.touches || e.touches.length !== 2) return;
        if (e.cancelable) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        var d = touchDist(e.touches);
        var m = touchMid(e.touches);
        if (!twoFinger) {
            twoFinger = true;
            lastDist = d;
            return;
        }
        var factor = d / lastDist;
        if (Math.abs(factor - 1) >= 0.004) {
            var rotation = (factor - 1) / 0.002;
            sendZoomWheel(canvasAt(m.x, m.y), m.x, m.y, rotation);
            lastDist = d;
        }
    }
    function onEnd(e) {
        if (!e.touches || e.touches.length < 2) twoFinger = false;
    }
    window.addEventListener('touchstart', onStart, { capture: true, passive: false });
    window.addEventListener('touchmove', onMove, { capture: true, passive: false });
    window.addEventListener('touchend', onEnd, { capture: true, passive: false });
    window.addEventListener('touchcancel', onEnd, { capture: true, passive: false });
})();

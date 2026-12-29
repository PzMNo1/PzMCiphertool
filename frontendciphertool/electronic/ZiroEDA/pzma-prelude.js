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
    function startHelpMenuHider() {
        markHelpMenu();
        try {
            var observer = new MutationObserver(markHelpMenu);
            observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
        } catch (e6) {}
        setInterval(markHelpMenu, 1500);
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startHelpMenuHider);
    } else {
        startHelpMenuHider();
    }
})();

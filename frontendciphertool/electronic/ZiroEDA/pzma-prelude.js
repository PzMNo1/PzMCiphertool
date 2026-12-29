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
})();

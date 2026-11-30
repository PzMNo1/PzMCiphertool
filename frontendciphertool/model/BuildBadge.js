/**
 * 在页面左下角显示当前前端构建版本，方便确认是否已经拿到新版本。
 */
(function () {
    'use strict';

    function addBadge() {
        if (document.getElementById('pzm-build-badge')) return;
        const build = window.CIPHERTOOL_BUILD || '20261130-19';
        const badge = document.createElement('div');
        badge.id = 'pzm-build-badge';
        badge.textContent = 'v' + build;
        document.body.appendChild(badge);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', addBadge, { once: true });
    } else {
        addBadge();
    }
})();

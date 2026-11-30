/**
 * 进入工程模式时先显示任务欢迎面板，不自动打开上一次的工程会话。
 * 只监听 body 的工程模式 class，由原有工程模式开关触发；刷新/首次加载不强制切换。
 */
(function () {
    'use strict';

    if (window.__PZM_ENGINEERING_WELCOME__) return;
    window.__PZM_ENGINEERING_WELCOME__ = true;

    let wasActive = document.body.classList.contains('pzm-engineering-mode');

    function onModeChange() {
        const active = document.body.classList.contains('pzm-engineering-mode');
        if (active && !wasActive) {
            window.setTimeout(() => {
                try {
                    window.historyManager?.clearCurrentChatId?.();
                    window.chatUI?.clearMessages?.();
                    window.chatUI?.syncWelcomeMode?.();
                } catch (error) {
                    // 欢迎面板失败不应阻断工程模式本身
                }
            }, 160);
        }
        wasActive = active;
    }

    if (typeof MutationObserver === 'function') {
        new MutationObserver(onModeChange).observe(document.body, {
            attributes: true,
            attributeFilter: ['class']
        });
    }
})();

/**
 * 进入工程模式时直接显示任务欢迎面板，不先打开上一次的工程会话。
 *
 * 原有工程模式开关在进入后会调用 loadModeChat() 打开上一次会话，造成对话窗口闪一下。
 * 这里在工程模式开启时先隐藏对话区、拦截这次历史项点击，再清空到欢迎面板，避免闪烁。
 */
(function () {
    'use strict';

    if (window.__PZM_ENGINEERING_WELCOME__) return;
    window.__PZM_ENGINEERING_WELCOME__ = true;

    let wasActive = document.body.classList.contains('pzm-engineering-mode');
    let suppressHistoryClickUntil = 0;

    const style = document.createElement('style');
    style.textContent = 'body.pzm-engineering-switching #chat-messages{visibility:hidden !important}';
    document.head.appendChild(style);

    document.addEventListener('click', event => {
        if (Date.now() > suppressHistoryClickUntil) return;
        const item = event.target.closest?.('#chat-history-list .history-item');
        if (!item) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
    }, true);

    function showWelcome() {
        try {
            window.historyManager?.clearCurrentChatId?.();
            window.chatUI?.clearMessages?.();
            window.chatUI?.syncWelcomeMode?.();
        } catch (error) {
            // 欢迎面板失败不应阻断工程模式本身
        }
    }

    function onModeChange() {
        const active = document.body.classList.contains('pzm-engineering-mode');
        if (active && !wasActive) {
            document.body.classList.add('pzm-engineering-switching');
            suppressHistoryClickUntil = Date.now() + 700;
            window.setTimeout(() => {
                showWelcome();
                window.requestAnimationFrame(() => {
                    document.body.classList.remove('pzm-engineering-switching');
                });
            }, 60);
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

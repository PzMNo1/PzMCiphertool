/**
 * 进入工程模式时在同一帧直接显示任务欢迎面板。
 *
 * 原有工程模式开关进入后会调用 loadModeChat() 打开上次会话。这里在工程模式开启时
 * 立即清空当前会话并显示欢迎面板，同时拦截这次自动历史点击，避免先闪对话或空白。
 */
(function () {
    'use strict';

    if (window.__PZM_ENGINEERING_WELCOME__) return;
    window.__PZM_ENGINEERING_WELCOME__ = true;

    let wasActive = document.body.classList.contains('pzm-engineering-mode');
    let suppressHistoryClickUntil = 0;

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
            document.querySelector('.chat-sidebar')?.classList.remove('active');
            document.getElementById('sidebar-toggle')?.classList.remove('active');
            window.agentPluginPanel?.refresh?.();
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
            suppressHistoryClickUntil = Date.now() + 400;
            showWelcome();
        } else if (!active && wasActive) {
            // 退出工程模式也回到普通模式欢迎面板，不自动打开上次账号历史。
            suppressHistoryClickUntil = Date.now() + 400;
            showWelcome();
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

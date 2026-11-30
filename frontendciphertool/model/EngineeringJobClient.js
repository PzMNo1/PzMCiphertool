/**
 * EngineeringJobClient - 工程模式站内任务入口。
 *
 * 工程任务在服务端 headless DSH 工作区执行，页面只负责提交、轮询进度和下载交付物。
 * 所有接口都要求站点登录态，后端按账号校验任务与文件归属；本文件不把任务或文件
 * 写入本地聊天历史，因此不同账号之间不会通过本面板看到彼此的任务。
 */
(function () {
    'use strict';

    if (window.__PZM_ENGINEERING_JOB_CLIENT__) return;
    window.__PZM_ENGINEERING_JOB_CLIENT__ = true;

    const STATE = {
        panel: null,
        jobId: '',
        job: null,
        seq: 0,
        contentVersion: -1,
        pollTimer: 0,
        elapsedTimer: 0,
        startedAt: 0,
        lastLogKey: '',
        submitting: false,
        open: false
    };

    const PHASE_LABELS = {
        queued: '排队中',
        planning: '正在规划',
        executing: '正在执行',
        delivering: '正在整理交付物',
        completed: '已完成',
        failed: '执行失败',
        cancelled: '已取消'
    };

    const TASK_TYPES = [
        { id: 'auto', label: '自动判断' },
        { id: 'ppt', label: 'PPT' },
        { id: 'docx', label: 'Word' },
        { id: 'xlsx', label: '表格' },
        { id: 'pdf', label: 'PDF' },
        { id: 'code', label: '代码/构建' },
        { id: 'web', label: '网页' }
    ];

    function apiBase() {
        try {
            const override = window.CIPHERTOOL_API_BASE || localStorage.getItem('CIPHERTOOL_API_BASE') || '';
            if (/^https?:\/\//i.test(override)) return String(override).replace(/\/+$/, '');
        } catch (error) {
            // ignore
        }
        return '';
    }

    function apiUrl(path) {
        return `${apiBase()}${path}`;
    }

    function authHeaders() {
        try {
            return window.CipherAuth?.getAuthHeaders?.() || {};
        } catch (error) {
            return {};
        }
    }

    function currentUser() {
        try {
            const user = window.CipherAuth?.getUser?.();
            return user && user.token ? user : null;
        } catch (error) {
            return null;
        }
    }

    function accountLabel(user) {
        if (!user) return '';
        return String(user.maskedPhone || user.phone || user.account || '已登录账号');
    }

    function accountKey(user) {
        if (!user) return 'guest';
        return String(user.phone || user.account || user.maskedPhone || 'account');
    }

    function storageKey() {
        return `pzm_engineering_job_v1_${accountKey(currentUser())}`;
    }

    function readStoredJobId() {
        try {
            return localStorage.getItem(storageKey()) || '';
        } catch (error) {
            return '';
        }
    }

    function storeJobId(jobId) {
        try {
            if (jobId) localStorage.setItem(storageKey(), jobId);
            else localStorage.removeItem(storageKey());
        } catch (error) {
            // ignore
        }
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatSize(size) {
        const value = Number(size) || 0;
        if (value < 1024) return `${value} B`;
        if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
        return `${(value / 1024 / 1024).toFixed(2)} MB`;
    }

    function formatElapsed(ms) {
        const seconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
        const minutes = Math.floor(seconds / 60);
        const rest = seconds % 60;
        return minutes ? `${minutes} 分 ${rest} 秒` : `${rest} 秒`;
    }

    function phaseLabel(phase) {
        return PHASE_LABELS[phase] || (phase ? `执行中（${phase}）` : '执行中');
    }

    function isTerminal(status) {
        return status === 'completed' || status === 'failed' || status === 'cancelled';
    }

    function createPanel() {
        const panel = document.createElement('div');
        panel.id = 'eng-job-panel';
        panel.className = 'eng-job-panel';
        panel.setAttribute('aria-hidden', 'true');
        panel.innerHTML = `
            <div class="eng-job-backdrop" data-eng-close></div>
            <section class="eng-job-card" role="dialog" aria-modal="true" aria-labelledby="eng-job-title">
                <header class="eng-job-head">
                    <div>
                        <div class="eng-job-kicker">PzM ENGINEERING</div>
                        <h2 id="eng-job-title">工程任务</h2>
                    </div>
                    <button type="button" class="eng-job-close" data-eng-close aria-label="关闭">×</button>
                </header>
                <div class="eng-job-auth" data-eng-auth></div>
                <div class="eng-job-form" data-eng-form>
                    <div class="eng-job-types" data-eng-types></div>
                    <label class="eng-job-label" for="eng-job-input">任务要求</label>
                    <textarea id="eng-job-input" data-eng-input maxlength="12000"
                        placeholder="例如：做一份 8 页的 PPT，主题是……；或：写一个可运行的 Python 小工具，附 README 和测试。"></textarea>
                    <div class="eng-job-form-foot">
                        <span class="eng-job-hint">任务在服务端执行，关闭网页也会继续；交付文件只属于当前账号。</span>
                        <button type="button" class="cyber-button eng-job-submit" data-eng-submit>
                            <span class="cyber-button__tag">开始执行</span>
                        </button>
                    </div>
                </div>
                <div class="eng-job-progress" data-eng-progress hidden>
                    <div class="eng-job-progress-top">
                        <span class="eng-job-phase" data-eng-phase>排队中</span>
                        <span class="eng-job-percent" data-eng-percent>0%</span>
                    </div>
                    <div class="eng-job-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-eng-track>
                        <span data-eng-bar></span>
                    </div>
                    <div class="eng-job-progress-meta">
                        <span data-eng-elapsed>0 秒</span>
                        <button type="button" class="eng-job-cancel" data-eng-cancel>取消任务</button>
                    </div>
                    <div class="eng-job-log" data-eng-log aria-live="polite"></div>
                </div>
                <div class="eng-job-result" data-eng-result hidden></div>
                <div class="eng-job-footer">
                    <span class="eng-job-foot-note" data-eng-foot>任务和交付物按账号隔离</span>
                    <button type="button" class="eng-job-secondary" data-eng-new hidden>新任务</button>
                </div>
            </section>
        `;
        document.body.appendChild(panel);
        return panel;
    }

    function ensurePanel() {
        if (STATE.panel) return STATE.panel;
        STATE.panel = createPanel();
        STATE.panel.addEventListener('click', event => {
            if (event.target.closest('[data-eng-close]')) closePanel();
            else if (event.target.closest('[data-eng-submit]')) submit();
            else if (event.target.closest('[data-eng-cancel]')) cancel();
            else if (event.target.closest('[data-eng-new]')) startNew();
            else if (event.target.closest('[data-eng-login]')) window.CipherAuth?.openModal?.();
        });
        const input = STATE.panel.querySelector('[data-eng-input]');
        input?.addEventListener('input', syncSubmitState);
        renderTypes();
        renderAuth();
        return STATE.panel;
    }

    function renderTypes() {
        const host = STATE.panel?.querySelector('[data-eng-types]');
        if (!host) return;
        host.innerHTML = TASK_TYPES.map((item, index) => `
            <button type="button" class="eng-job-type${index === 0 ? ' is-active' : ''}" data-eng-type="${item.id}">
                ${escapeHtml(item.label)}
            </button>
        `).join('');
        host.onclick = event => {
            const button = event.target.closest('[data-eng-type]');
            if (!button) return;
            host.querySelectorAll('[data-eng-type]').forEach(item => item.classList.toggle('is-active', item === button));
        };
    }

    function selectedType() {
        return STATE.panel?.querySelector('[data-eng-type].is-active')?.getAttribute('data-eng-type') || 'auto';
    }

    function renderAuth() {
        const host = STATE.panel?.querySelector('[data-eng-auth]');
        if (!host) return;
        const user = currentUser();
        const form = STATE.panel.querySelector('[data-eng-form]');
        const foot = STATE.panel.querySelector('[data-eng-foot]');
        if (user) {
            host.innerHTML = `<span class="eng-job-dot"></span> 当前账号：<strong>${escapeHtml(accountLabel(user))}</strong>
                <span class="eng-job-auth-note">任务与交付文件仅本账号可见</span>`;
            host.classList.remove('is-guest');
            if (form) form.classList.remove('is-locked');
            if (foot && !STATE.job) foot.textContent = '任务和交付物按账号隔离';
        } else {
            host.innerHTML = `<span class="eng-job-auth-note">登录后才能提交工程任务。</span>
                <button type="button" class="cyber-button eng-job-login" data-eng-login>
                    <span class="cyber-button__tag">登录 / 注册</span>
                </button>`;
            host.classList.add('is-guest');
            if (form) form.classList.add('is-locked');
        }
        syncSubmitState();
    }

    function syncSubmitState() {
        const button = STATE.panel?.querySelector('[data-eng-submit]');
        const input = STATE.panel?.querySelector('[data-eng-input]');
        if (!button) return;
        const hasText = Boolean(input?.value.trim());
        button.disabled = !currentUser() || !hasText || STATE.submitting || Boolean(STATE.job && !isTerminal(STATE.job.status));
    }

    function showPanel() {
        ensurePanel();
        STATE.panel.classList.add('is-open');
        STATE.panel.setAttribute('aria-hidden', 'false');
        STATE.open = true;
        renderAuth();
        if (currentUser()) refreshFromServer();
        else renderGuest();
        window.setTimeout(() => {
            if (currentUser()) STATE.panel.querySelector('[data-eng-input]')?.focus();
        }, 30);
    }

    function closePanel() {
        if (!STATE.panel) return;
        STATE.panel.classList.remove('is-open');
        STATE.panel.setAttribute('aria-hidden', 'true');
        STATE.open = false;
    }

    function renderGuest() {
        showEmptyResult('登录后可以在这里提交工程任务并查看进度。');
        const progress = STATE.panel?.querySelector('[data-eng-progress]');
        if (progress) progress.hidden = true;
    }

    function showEmptyResult(text) {
        const result = STATE.panel?.querySelector('[data-eng-result]');
        if (!result) return;
        result.hidden = false;
        result.innerHTML = `<div class="eng-job-empty">${escapeHtml(text)}</div>`;
    }

    function hideResult() {
        const result = STATE.panel?.querySelector('[data-eng-result]');
        if (result) {
            result.hidden = true;
            result.innerHTML = '';
        }
    }

    async function refreshFromServer() {
        if (!currentUser()) {
            renderGuest();
            return;
        }
        try {
            const response = await fetch(apiUrl('/api/agent-jobs/active'), {
                headers: { Accept: 'application/json', ...authHeaders() }
            });
            const payload = await response.json().catch(() => null);
            const list = Array.isArray(payload?.data) ? payload.data : [];
            const engineering = list.filter(item => item && item.kind === 'engineering');
            const stored = readStoredJobId();
            let target = engineering.find(item => item.id === stored);
            if (!target) target = engineering.find(item => item.status === 'running') || engineering[0];
            if (!target && stored) {
                const restored = await fetchJob(stored, { quiet: true });
                if (restored) target = restored;
            }
            if (target) {
                attachJob(target);
            } else {
                renderGuest();
                hideResult();
                showEmptyResult('还没有工程任务。输入任务要求后开始执行。');
            }
        } catch (error) {
            showEmptyResult('任务列表暂时不可用，请稍后再试。');
        }
    }

    async function fetchJob(jobId, options = {}) {
        const response = await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(jobId)}?after=0&contentVersion=-1&includeResult=1`), {
            headers: { Accept: 'application/json', ...authHeaders() }
        });
        if (!response.ok) return null;
        const payload = await response.json().catch(() => null);
        return payload?.data || null;
    }

    function attachJob(job) {
        if (!job || !job.id) return;
        const isNew = STATE.jobId !== job.id;
        STATE.jobId = job.id;
        STATE.job = job;
        STATE.seq = 0;
        STATE.contentVersion = -1;
        storeJobId(job.id);
        if (isNew) {
            STATE.lastLogKey = '';
            const log = STATE.panel?.querySelector('[data-eng-log]');
            if (log) log.innerHTML = '';
            STATE.startedAt = Number(job.createdAt) || Date.now();
        }
        renderJob(job);
        startElapsed();
        if (isTerminal(job.status)) {
            stopPolling();
            if (job.result) {
                renderResult(job);
            } else {
                // /active 只返回任务摘要；终态任务要再取一次完整快照，才能拿到交付文件。
                fetchJob(job.id).then(full => {
                    if (!full) return;
                    STATE.job = { ...STATE.job, ...full };
                    renderJob(STATE.job);
                    renderResult(STATE.job);
                }).catch(() => renderResult(job));
            }
        } else {
            startPolling();
        }
    }

    function renderJob(job) {
        const progress = STATE.panel?.querySelector('[data-eng-progress]');
        if (!progress) return;
        progress.hidden = false;
        const phase = progress.querySelector('[data-eng-phase]');
        const percent = progress.querySelector('[data-eng-percent]');
        const bar = progress.querySelector('[data-eng-bar]');
        const track = progress.querySelector('[data-eng-track]');
        const cancel = progress.querySelector('[data-eng-cancel]');
        const value = Math.max(0, Math.min(100, Number(job.progress) || 0));
        if (phase) phase.textContent = phaseLabel(job.phase || job.status);
        if (percent) percent.textContent = `${value}%`;
        if (bar) bar.style.width = `${value}%`;
        if (track) track.setAttribute('aria-valuenow', String(value));
        if (cancel) cancel.hidden = isTerminal(job.status);
        const form = STATE.panel?.querySelector('[data-eng-form]');
        if (form) form.classList.toggle('is-running', !isTerminal(job.status));
        syncSubmitState();
        const foot = STATE.panel?.querySelector('[data-eng-foot]');
        if (foot) {
            foot.textContent = isTerminal(job.status)
                ? '任务和交付物按账号隔离'
                : '任务在服务端执行，关闭网页也会继续';
        }
        const newButton = STATE.panel?.querySelector('[data-eng-new]');
        if (newButton) newButton.hidden = !isTerminal(job.status);
    }

    function sanitizeLog(value) {
        return String(value == null ? '' : value)
            .replace(/\/home\/[^\s]*?\/agent-jobs\/[A-Za-z0-9_]+(?:\/workspace)?/g, '工作区')
            .replace(/\[llm-deepseek-api-key\][^\n]*/g, '');
    }

    function appendEvents(events) {
        const log = STATE.panel?.querySelector('[data-eng-log]');
        if (!log || !Array.isArray(events) || !events.length) return;
        for (const event of events) {
            const key = `${event.seq}:${event.type}`;
            if (STATE.lastLogKey === key) continue;
            const line = document.createElement('div');
            line.className = `eng-job-log-line eng-job-log-${event.type || 'trace'}`;
            if (event.type === 'tool') {
                line.textContent = sanitizeLog(`工具 ${event.name || ''} ${event.arguments ? '· ' + event.arguments : ''}`);
            } else if (event.type === 'toolResult') {
                line.textContent = sanitizeLog(`${event.success === false ? '未完成' : '完成'} · ${event.summary || ''}`);
            } else if (event.type === 'trace') {
                line.textContent = sanitizeLog(event.message || '');
            } else if (event.type === 'stage') {
                line.textContent = sanitizeLog(event.label || event.stage || '');
            } else {
                continue;
            }
            log.appendChild(line);
        }
        while (log.childElementCount > 40) log.removeChild(log.firstElementChild);
        log.scrollTop = log.scrollHeight;
    }

    function startElapsed() {
        stopElapsed();
        const tick = () => {
            const elapsed = STATE.panel?.querySelector('[data-eng-elapsed]');
            if (elapsed && STATE.startedAt) elapsed.textContent = formatElapsed(Date.now() - STATE.startedAt);
        };
        tick();
        STATE.elapsedTimer = window.setInterval(tick, 1000);
    }

    function stopElapsed() {
        if (STATE.elapsedTimer) window.clearInterval(STATE.elapsedTimer);
        STATE.elapsedTimer = 0;
    }

    function startPolling() {
        stopPolling();
        const poll = async () => {
            if (!STATE.jobId || !currentUser()) return;
            try {
                const response = await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(STATE.jobId)}?after=${STATE.seq}&contentVersion=${STATE.contentVersion}&includeResult=1`), {
                    headers: { Accept: 'application/json', ...authHeaders() }
                });
                if (response.status === 401 || response.status === 403) {
                    stopPolling();
                    renderAuth();
                    return;
                }
                if (response.status === 404) {
                    stopPolling();
                    showEmptyResult('任务不存在或已过期。');
                    return;
                }
                const payload = await response.json().catch(() => null);
                const job = payload?.data;
                if (!job) return;
                STATE.job = { ...STATE.job, ...job };
                if (typeof job.seq === 'number') STATE.seq = job.seq;
                if (typeof job.contentVersion === 'number') STATE.contentVersion = job.contentVersion;
                renderJob(STATE.job);
                appendEvents(job.events);
                if (isTerminal(job.status)) {
                    stopPolling();
                    renderResult(job);
                }
            } catch (error) {
                // 临时网络错误继续下一轮
            }
        };
        poll();
        STATE.pollTimer = window.setInterval(poll, 1500);
    }

    function stopPolling() {
        if (STATE.pollTimer) window.clearInterval(STATE.pollTimer);
        STATE.pollTimer = 0;
    }

    function renderResult(job) {
        const result = STATE.panel?.querySelector('[data-eng-result]');
        if (!result) return;
        result.hidden = false;
        const content = job.status === 'completed'
            ? String(job.result?.content || job.content || '任务已完成。')
            : String(job.error || (job.status === 'cancelled' ? '任务已取消。' : '任务执行失败。'));
        const files = Array.isArray(job.result?.files) ? job.result.files : [];
        result.innerHTML = `
            <div class="eng-job-result-head">
                <span class="eng-job-result-status ${escapeHtml(job.status)}">${escapeHtml(phaseLabel(job.phase || job.status))}</span>
                <span class="eng-job-result-meta">${job.result?.elapsedMs ? formatElapsed(job.result.elapsedMs) : ''}</span>
            </div>
            <div class="eng-job-result-text">${escapeHtml(content)}</div>
            ${files.length ? `<div class="eng-job-files">
                <div class="eng-job-files-title">交付文件（${files.length}）</div>
                ${files.map(file => `
                    <button type="button" class="eng-job-file" data-eng-file="${escapeHtml(file.name)}">
                        <span class="eng-job-file-name">${escapeHtml(file.name)}</span>
                        <span class="eng-job-file-size">${formatSize(file.size)}</span>
                        <span class="eng-job-file-action">下载</span>
                    </button>
                `).join('')}
            </div>` : ''}
        `;
        result.onclick = event => {
            const file = event.target.closest('[data-eng-file]');
            if (file) download(file.getAttribute('data-eng-file'));
        };
    }

    async function download(name) {
        if (!STATE.jobId || !currentUser()) return;
        const target = STATE.panel?.querySelector(`[data-eng-file="${cssEscape(name)}"]`);
        if (target) target.classList.add('is-downloading');
        try {
            const response = await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(STATE.jobId)}/files/${encodeURIComponent(name)}`), {
                headers: authHeaders()
            });
            if (!response.ok) throw new Error('下载失败');
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = name;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        } catch (error) {
            showEmptyResult('文件下载失败，请稍后重试。');
        } finally {
            if (target) target.classList.remove('is-downloading');
        }
    }

    function cssEscape(value) {
        try {
            return window.CSS?.escape ? window.CSS.escape(value) : String(value).replace(/["\\]/g, '\\$&');
        } catch (error) {
            return String(value);
        }
    }

    async function submit() {
        const input = STATE.panel?.querySelector('[data-eng-input]');
        const text = input?.value.trim() || '';
        if (!currentUser()) {
            window.CipherAuth?.openModal?.();
            return;
        }
        if (!text || STATE.submitting) return;
        STATE.submitting = true;
        syncSubmitState();
        hideResult();
        try {
            const now = Date.now();
            const response = await fetch(apiUrl('/api/agent-jobs'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders() },
                body: JSON.stringify({
                    kind: 'engineering',
                    chatId: `eng_${now}`,
                    messageId: `eng_msg_${now}`,
                    payload: { userMessage: text, taskType: selectedType() }
                })
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || payload?.success === false) {
                throw new Error(payload?.message || `提交失败（${response.status}）`);
            }
            const job = payload?.data;
            if (!job?.id) throw new Error('提交接口没有返回任务 ID');
            if (input) input.value = '';
            attachJob(job);
        } catch (error) {
            showEmptyResult(`任务提交失败：${error.message || error}`);
        } finally {
            STATE.submitting = false;
            syncSubmitState();
        }
    }

    async function cancel() {
        if (!STATE.jobId || !currentUser()) return;
        const button = STATE.panel?.querySelector('[data-eng-cancel]');
        if (button) button.disabled = true;
        try {
            await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(STATE.jobId)}/cancel`), {
                method: 'POST',
                headers: authHeaders()
            });
        } catch (error) {
            // ignore
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function startNew() {
        if (STATE.jobId && currentUser()) {
            try {
                await fetch(apiUrl(`/api/agent-jobs/${encodeURIComponent(STATE.jobId)}/ack`), {
                    method: 'POST',
                    headers: authHeaders()
                });
            } catch (error) {
                // ignore
            }
        }
        stopPolling();
        stopElapsed();
        STATE.jobId = '';
        STATE.job = null;
        STATE.seq = 0;
        STATE.contentVersion = -1;
        storeJobId('');
        hideResult();
        const progress = STATE.panel?.querySelector('[data-eng-progress]');
        if (progress) progress.hidden = true;
        const log = STATE.panel?.querySelector('[data-eng-log]');
        if (log) log.innerHTML = '';
        const form = STATE.panel?.querySelector('[data-eng-form]');
        if (form) form.classList.remove('is-running');
        const newButton = STATE.panel?.querySelector('[data-eng-new]');
        if (newButton) newButton.hidden = true;
        STATE.panel?.querySelector('[data-eng-input]')?.focus();
        syncSubmitState();
    }

    function injectEntry() {
        if (document.getElementById('eng-job-open')) return;
        const actions = document.querySelector('#damoxing-content .input-actions')
            || document.querySelector('#damoxing-container .input-actions');
        if (!actions) return;
        const button = document.createElement('button');
        button.id = 'eng-job-open';
        button.type = 'button';
        button.className = 'cyber-button eng-job-open';
        button.title = '工程模式：提交 PPT / Word / 表格 / 代码等工程任务，登录后可用';
        button.innerHTML = '<span class="cyber-button__tag">工程任务</span>';
        button.addEventListener('click', showPanel);
        actions.insertBefore(button, actions.firstChild);
    }

    function boot() {
        injectEntry();
        if (document.getElementById('eng-job-open')) return;
        let attempts = 0;
        const timer = window.setInterval(() => {
            attempts += 1;
            injectEntry();
            if (document.getElementById('eng-job-open') || attempts > 40) window.clearInterval(timer);
        }, 500);
    }

    window.addEventListener('cipher-login-success', () => {
        renderAuth();
        if (STATE.open && currentUser() && !STATE.jobId) refreshFromServer();
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }

    window.EngineeringJobClient = {
        open: showPanel,
        close: closePanel
    };
})();

/**
 * 工程模式「查看状态」面板：显示当前登录账号下的工程工单（super-agent 工单视图）。
 * 每条工单聚合主控评估决策（新建/延续）、多次执行与当前状态；数据来自 /api/agent-jobs/tickets。
 * 后端尚未部署工单接口时自动退回 /api/agent-jobs/history 的任务列表。
 */
(function () {
    'use strict';
    if (window.__PZM_ENGINEERING_STATUS_PANEL__) return;
    window.__PZM_ENGINEERING_STATUS_PANEL__ = true;

    let root = null;
    let button = null;
    let timer = null;
    let requestSeq = 0;

    const ACTIVE = new Set(['queued', 'pending', 'running', 'executing', 'processing']);
    const DONE = new Set(['completed', 'success', 'succeeded']);
    const FAILED = new Set(['failed', 'error', 'cancelled', 'canceled', 'interrupted']);

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function statusLabel(status) {
        const value = String(status || '').toLowerCase();
        if (ACTIVE.has(value)) return '进行中';
        if (DONE.has(value)) return '已完成';
        if (FAILED.has(value)) return '失败';
        return value || '未知';
    }

    function statusClass(status) {
        const value = String(status || '').toLowerCase();
        if (ACTIVE.has(value)) return 'running';
        if (DONE.has(value)) return 'done';
        if (FAILED.has(value)) return 'failed';
        return '';
    }

    function formatTime(value) {
        const ts = Number(value);
        if (!ts) return '';
        const date = new Date(ts);
        if (Number.isNaN(date.getTime())) return '';
        const pad = n => String(n).padStart(2, '0');
        return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    function ticketState(ticket) {
        const status = String(ticket?.status || '').toLowerCase();
        const outcome = String(ticket?.lastOutcome || '').toLowerCase();
        if (status === 'running') return { kind: 'running', label: '进行中' };
        if (status === 'queued') return { kind: 'running', label: '排队中' };
        if (outcome === 'failed') return { kind: 'failed', label: '失败·可继续' };
        if (outcome === 'cancelled') return { kind: 'failed', label: '已取消·可继续' };
        return { kind: 'done', label: '待继续' };
    }

    function decisionLabel(action) {
        if (action === 'continue') return '延续';
        if (action === 'new') return '新建';
        return '';
    }

    function head(state) {
        return `<div class="agent-plugin-head">
            <strong>工程工单状态</strong>
            <span class="agent-plugin-count">${escapeHtml(state)}</span>
            <button class="agent-plugin-mini" type="button" data-action="close">关闭</button>
        </div>`;
    }

    function renderTickets(tickets, error) {
        if (!root) return;
        if (!window.CipherAuth?.getUser?.()?.token) {
            root.innerHTML = head('未登录') + '<div class="agent-plugin-section"><div class="agent-plugin-empty">登录后查看当前账号的工程工单。</div></div>';
            return;
        }
        if (error) {
            root.innerHTML = head('读取失败') + `<div class="agent-plugin-section"><div class="agent-plugin-empty">${escapeHtml(error)}</div></div>`;
            return;
        }
        const list = (Array.isArray(tickets) ? tickets : []).filter(ticket => ticket && ticket.kind === 'engineering-ticket');
        const running = list.filter(ticket => ACTIVE.has(String(ticket.status || '').toLowerCase())).length;
        const failed = list.filter(ticket => {
            const status = String(ticket.status || '').toLowerCase();
            const outcome = String(ticket.lastOutcome || '').toLowerCase();
            return status === 'waiting' && (outcome === 'failed' || outcome === 'cancelled');
        }).length;
        const waiting = Math.max(0, list.length - running - failed);
        const rows = list.slice(0, 30).map(ticket => {
            const state = ticketState(ticket);
            const decision = decisionLabel(ticket.lastDecision);
            const count = Number(ticket.assignmentCount) || 0;
            const metaParts = [];
            if (count) metaParts.push(`第 ${count} 次执行`);
            if (decision) metaParts.push(decision);
            if (state.kind === 'running' && Number(ticket.progress)) metaParts.push(`${Number(ticket.progress)}%`);
            metaParts.push(formatTime(ticket.updatedAt || ticket.createdAt));
            const meta = metaParts.filter(Boolean).join(' · ');
            const reason = String(ticket.lastDecisionReason || '').trim();
            return `<div class="engineering-status-row ${state.kind}" title="${escapeHtml(reason)}">
                <span class="engineering-status-dot"></span>
                <div class="engineering-status-main">
                    <b>${escapeHtml(ticket.title || ticket.lastPreview || '未命名工单')}</b>
                    <small>${escapeHtml(meta)}${state.kind === 'running' ? ` · ${escapeHtml(state.label)}` : ''}</small>
                    ${reason ? `<small class="engineering-status-reason">${escapeHtml(reason)}</small>` : ''}
                </div>
            </div>`;
        }).join('');
        root.innerHTML = head(`${running ? '运行中' : '空闲'}`) + `
            <div class="engineering-status-metrics">
                <div><span>进行中</span><b>${running}</b></div>
                <div><span>待继续</span><b>${waiting}</b></div>
                <div><span>失败/取消</span><b>${failed}</b></div>
                <div><span>总工单</span><b>${list.length}</b></div>
            </div>
            <div class="agent-plugin-section">
                <div class="agent-plugin-title">最近工单</div>
                <div class="engineering-status-list">${rows || '<div class="agent-plugin-empty">暂无工程工单</div>'}</div>
            </div>`;
    }

    function renderJobsFallback(jobs, error) {
        if (!root) return;
        if (!window.CipherAuth?.getUser?.()?.token) {
            root.innerHTML = head('未登录') + '<div class="agent-plugin-section"><div class="agent-plugin-empty">登录后查看当前账号的工程任务。</div></div>';
            return;
        }
        if (error) {
            root.innerHTML = head('读取失败') + `<div class="agent-plugin-section"><div class="agent-plugin-empty">${escapeHtml(error)}</div></div>`;
            return;
        }
        const engineering = (Array.isArray(jobs) ? jobs : []).filter(job => job && job.kind === 'engineering');
        const running = engineering.filter(job => ACTIVE.has(String(job.status || '').toLowerCase())).length;
        const completed = engineering.filter(job => DONE.has(String(job.status || '').toLowerCase())).length;
        const failed = engineering.filter(job => FAILED.has(String(job.status || '').toLowerCase())).length;
        const rows = engineering.slice(0, 30).map(job => {
            const status = job.status || '';
            return `<div class="engineering-status-row ${statusClass(status)}">
                <span class="engineering-status-dot"></span>
                <div class="engineering-status-main">
                    <b>${escapeHtml(job.promptPreview || '未命名任务')}</b>
                    <small>${formatTime(job.createdAt)} · ${escapeHtml(statusLabel(status))}${job.progress ? ` · ${Number(job.progress)}%` : ''}</small>
                </div>
            </div>`;
        }).join('');
        root.innerHTML = head(`${running ? '运行中' : '空闲'}`) + `
            <div class="engineering-status-metrics">
                <div><span>进行中</span><b>${running}</b></div>
                <div><span>已完成</span><b>${completed}</b></div>
                <div><span>失败/取消</span><b>${failed}</b></div>
                <div><span>总工单</span><b>${engineering.length}</b></div>
            </div>
            <div class="agent-plugin-section">
                <div class="agent-plugin-title">最近工单</div>
                <div class="engineering-status-list">${rows || '<div class="agent-plugin-empty">暂无工程任务</div>'}</div>
            </div>`;
    }

    async function refresh() {
        const seq = ++requestSeq;
        try {
            if (typeof window.AgentJobClient?.tickets !== 'function') {
                const list = await window.AgentJobClient?.history?.();
                if (seq !== requestSeq || !isOpen()) return;
                renderJobsFallback(list || [], '');
                return;
            }
            const tickets = await window.AgentJobClient.tickets();
            if (seq !== requestSeq || !isOpen()) return;
            renderTickets(tickets || [], '');
        } catch (error) {
            if (seq !== requestSeq || !isOpen()) return;
            try {
                const jobs = await window.AgentJobClient?.history?.();
                if (seq !== requestSeq || !isOpen()) return;
                renderJobsFallback(jobs || [], '');
            } catch (fallbackError) {
                renderTickets([], error?.message || '读取工程工单失败');
            }
        }
    }

    function isOpen() {
        return Boolean(root && root.classList.contains('open'));
    }

    function open() {
        if (!root) return;
        window.agentPluginPanel?.close?.();
        root.classList.add('open');
        root.setAttribute('aria-hidden', 'false');
        document.body.classList.add('pzm-status-panel-open');
        renderTickets([], '');
        refresh();
        if (timer) clearInterval(timer);
        timer = setInterval(refresh, 5000);
    }

    function close() {
        if (!root) return;
        root.classList.remove('open');
        root.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('pzm-status-panel-open');
        if (timer) clearInterval(timer);
        timer = null;
        requestSeq++;
    }

    function toggle() {
        if (isOpen()) close();
        else open();
    }

    function init() {
        root = document.getElementById('engineering-status-panel');
        button = document.getElementById('engineering-status-btn');
        if (!root || !button) return;
        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            toggle();
        });
        document.getElementById('agent-plugin-btn')?.addEventListener('click', () => close());
        document.addEventListener('click', event => {
            if (!isOpen()) return;
            if (root.contains(event.target) || button.contains(event.target)) return;
            close();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && isOpen()) close();
        });
        root.addEventListener('click', event => {
            if (event.target.closest('[data-action="close"]')) close();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();

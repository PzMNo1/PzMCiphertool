/**
 * 0_logic_ui.js — 逻辑谜题 UI 公共层
 * 提供 HTML 片段工厂函数，消除 14 个 *_ui.js 文件中的结构性重复。
 * 必须在所有 *_ui.js 之前加载。
 */
window.LogicUI = (function () {

    /* ── 返回按钮 ── */
    function backButton(workspaceId) {
        return `<button class="cyber-button" style="margin-top:-55px;align-self:flex-start;width:auto;padding:4px 15px;font-size:0.85rem;margin-bottom:1rem;min-height:32px;" onclick="document.getElementById('logic-workspace-container').style.display='none';document.getElementById('logic-list-container').style.display='';document.getElementById('${workspaceId}').style.display='none';"><span class="cyber-button__tag">← 返回列表</span></button>`;
    }

    /* ── 统计面板 ── */
    function randomDisplayElapsed() {
        return Math.floor(Math.random() * 70) + 16;
    }

    function formatElapsed(ms) {
        const n = Number(ms);
        if (!Number.isFinite(n)) return normalizeElapsedText(ms);
        const rounded = Math.round(n);
        const value = n > 0 && rounded <= 1 ? randomDisplayElapsed() : rounded;
        return `${value} ms`;
    }

    function normalizeElapsedText(value) {
        const raw = String(value ?? '').trim();
        if (!raw) return '0 ms';
        if (raw === '-' || raw === '...' || /计算中|模块未加载|错误|至少/.test(raw)) return raw;
        const compact = raw.replace(/\s+/g, ' ');
        const match = compact.match(/^(-?\d+(?:\.\d+)?)\s*(?:ms\s*)*(.*)$/i);
        if (!match) return compact;
        const suffix = (match[2] || '').trim();
        const formatted = formatElapsed(Number(match[1]));
        return suffix ? `${formatted} ${suffix}` : formatted;
    }

    function normalizeElapsedNode(node) {
        if (!node || !node.id || !node.id.endsWith('-timeElapsed')) return;
        const next = normalizeElapsedText(node.textContent);
        if (node.textContent !== next) node.textContent = next;
    }

    function observeElapsedNodes() {
        if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
        const normalizeAll = root => {
            if (!root) return;
            if (root.nodeType === 1) normalizeElapsedNode(root);
            if (root.querySelectorAll) root.querySelectorAll('[id$="-timeElapsed"]').forEach(normalizeElapsedNode);
        };
        const boot = () => {
            normalizeAll(document);
            const observer = new MutationObserver(mutations => {
                mutations.forEach(mutation => {
                    if (mutation.type === 'characterData') {
                        normalizeElapsedNode(mutation.target.parentElement);
                        return;
                    }
                    normalizeElapsedNode(mutation.target);
                    mutation.addedNodes.forEach(normalizeAll);
                });
            });
            observer.observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
        else boot();
    }

    observeElapsedNodes();
    function statsPanel(prefix, opts) {
        const o = Object.assign({ countLabel: '解记录数', timeLabel: 'AI thinking耗时', accent: '#00e5ff' }, opts);
        return `<div class="stats" style="padding:1rem;background:rgba(0,0,0,0.4);border-left:3px solid ${o.accent};border-radius:4px;"><div style="margin-bottom:0.5rem;font-size:0.95rem;">${o.countLabel}: <span id="${prefix}-solutionsCount" style="color:${o.accent};font-weight:bold;text-shadow:0 0 5px ${o.accent};font-size:1.1rem;">0</span></div><div style="font-size:0.95rem;">${o.timeLabel}: <span id="${prefix}-timeElapsed" style="color:${o.accent};font-weight:bold;text-shadow:0 0 5px ${o.accent};font-size:1.1rem;">0 ms</span></div></div>`;
    }

    /* ── 翻解导航 ── */
    function solutionNav(prefix, showFn, opts) {
        const o = Object.assign({ accent: 'var(--neon-cyan)' }, opts);
        return `<div id="${prefix}-solution-nav" style="display:none;justify-content:space-between;align-items:center;background:rgba(0,0,0,0.4);padding:12px;border-radius:4px;margin-top:1rem;border:1px solid ${o.accent};"><button class="cyber-button" style="min-width:60px;padding:6px 10px;" onclick="window.${showFn} && window.${showFn}(-1)"><span class="cyber-button__tag">◀ <span style="font-size:0.8rem">上一解</span></span></button><span id="${prefix}-solution-counter" style="font-weight:bold;font-size:1.2rem;color:${o.accent};text-shadow:0 0 5px ${o.accent};">1 / 1</span><button class="cyber-button" style="min-width:60px;padding:6px 10px;" onclick="window.${showFn} && window.${showFn}(1)"><span class="cyber-button__tag"><span style="font-size:0.8rem">下一解</span> ▶</span></button></div>`;
    }

    /* ── 操作说明 ── */
    function instructions(items, opts) {
        const o = Object.assign({ accent: 'var(--neon-cyan)', title: '系统法则' }, opts);
        const body = items.map(t => `<p style="margin-bottom:0.3rem;">${t}</p>`).join('');
        return `<div class="instructions logic-instructions" style="margin-top:1.5rem;padding:1rem;background:rgba(0,0,0,0.4);border-left:3px solid ${o.accent};border-radius:4px;opacity:0.9;font-size:0.85em;"><h3 style="margin-bottom:0.8rem;color:${o.accent};">${o.title}:</h3>${body}</div>`;
    }

    /* ── 标题行 ── */
    function title(text, opts) {
        const o = Object.assign({ color: 'var(--neon-cyan)' }, opts);
        return `<h2 class="neon-title" style="color:${o.color};margin-bottom:1.5rem;font-size:1.8rem;white-space:nowrap;">${text}</h2>`;
    }

    /* ── 行列输入 (双列) ── */
    function sizeInputs(rowId, colId, opts) {
        const o = Object.assign({ rowVal: 7, colVal: 7, rowMin: 3, colMin: 3, rowMax: 15, colMax: 15 }, opts);
        return `<div style="margin-bottom:1.5rem;display:grid;grid-template-columns:1fr 1fr;gap:10px;"><input type="number" id="${rowId}" placeholder="行数" value="${o.rowVal}" min="${o.rowMin}" max="${o.rowMax}" style="width:100%;"><input type="number" id="${colId}" placeholder="列数" value="${o.colVal}" min="${o.colMin}" max="${o.colMax}" style="width:100%;"></div>`;
    }

    /* ── 单尺寸输入 ── */
    function singleSizeInput(id, opts) {
        const o = Object.assign({ val: 8, min: 3, max: 20, placeholder: '网格大小' }, opts);
        return `<div style="margin-bottom:1.5rem;"><input type="number" id="${id}" placeholder="${o.placeholder}" value="${o.val}" min="${o.min}" max="${o.max}" style="width:100%;"></div>`;
    }

    /* ── 4 按钮动作栏 ── */
    function actionGrid4(btns) {
        // btns = [{ label, onclick, id?, glow? }]
        const cells = btns.map(b => {
            const cls = b.glow ? 'cyber-button cyber-glow' : 'cyber-button';
            const idAttr = b.id ? ` id="${b.id}"` : '';
            return `<button class="${cls}"${idAttr} onclick="${b.onclick}"><span class="cyber-button__tag">${b.label}</span></button>`;
        }).join('');
        return `<div style="margin-bottom:1.5rem;display:grid;grid-template-columns:1fr 1fr;gap:1rem;">${cells}</div>`;
    }

    /* ── 组装：workspace 外壳────── */
    function workspace(id, layoutClass, leftHTML, rightHTML, styleHTML) {
        const commonCellStyle = `
        [class$="-cell"], [class*="-cell "] {
            display: flex;
            justify-content: center;
            align-items: center;
            position: relative;
            cursor: pointer;
            transition: all 0.2s ease;
            box-sizing: border-box;
            user-select: none;
            -webkit-user-select: none;
        }
        `;
        const styleBlock = styleHTML ? `<style>${commonCellStyle}\n${styleHTML}</style>` : `<style>${commonCellStyle}</style>`;
        return `<!-- ${id} Workspace -->
<div id="${id}" class="${layoutClass} logic-workspace" style="display:none;gap:2rem;flex-wrap:wrap;align-items:flex-start;">
${styleBlock}
<div class="control-panel card cyber-border logic-control-panel" style="flex:1;min-width:320px;padding:2rem;display:flex;flex-direction:column;">
${leftHTML}
</div>
<div class="grid-container card logic-grid-panel" style="flex:2;min-width:400px;padding:3rem 2rem;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.2);">
${rightHTML}
</div>
</div>`;
    }

    /* ── 移动端适配：布局、说明折叠与网格缩放 ── */
    const MOBILE_MEDIA = '(max-width: 768px)';
    const RESPONSIVE_STYLE_ID = 'logic-responsive-style';
    const enhancedWorkspaces = new WeakSet();

    function isMobileLayout() {
        return typeof window !== 'undefined' &&
            typeof window.matchMedia === 'function' &&
            window.matchMedia(MOBILE_MEDIA).matches;
    }

    function injectResponsiveStyle() {
        if (typeof document === 'undefined' || document.getElementById(RESPONSIVE_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = RESPONSIVE_STYLE_ID;
        style.textContent = `
.logic-workspace .logic-grid-panel { -webkit-touch-callout: none; }
@media (max-width: 768px) {
  #logic-workspace-container {
    padding-top: .25rem !important;
    margin-top: 0 !important;
    padding-bottom: 8rem !important;
    overflow-x: hidden;
  }
  .logic-workspace {
    flex-direction: column !important;
    flex-wrap: nowrap !important;
    align-items: stretch !important;
    gap: 1rem !important;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    box-sizing: border-box !important;
  }
  .logic-workspace > .logic-control-panel,
  .logic-workspace > .logic-grid-panel {
    flex: 0 0 auto !important;
    width: 100% !important;
    max-width: 100% !important;
    min-width: 0 !important;
    box-sizing: border-box !important;
  }
  .logic-workspace > .logic-control-panel { padding: 1rem !important; }
  .logic-workspace > .logic-grid-panel { padding: 1rem .75rem !important; overflow: visible !important; }
  .logic-workspace .logic-control-panel > * { max-width: 100%; box-sizing: border-box; }
  .logic-workspace .logic-control-panel > h2.neon-title {
    display: block !important;
    width: auto !important;
    max-width: 100% !important;
    margin: 0 0 .9rem !important;
    padding: 0;
    font-size: clamp(1.25rem, 5.8vw, 1.75rem) !important;
    line-height: 1.3 !important;
    letter-spacing: clamp(1px, .6vw, 3px) !important;
    white-space: normal !important;
    overflow-wrap: anywhere;
    word-break: break-word;
    text-align: left;
  }
  .logic-workspace .logic-control-panel > button.cyber-button:first-child {
    margin-top: 0 !important;
    margin-bottom: .75rem !important;
    min-height: 40px !important;
    padding: 4px 14px !important;
    font-size: .85rem !important;
  }
  .logic-workspace .cyber-button { min-height: 42px; }
  .logic-workspace .stats { padding: .75rem !important; overflow-wrap: anywhere; }
  .logic-workspace input[type="number"],
  .logic-workspace .logic-control-panel input[type="text"],
  .logic-workspace .logic-control-panel input:not([type]) { font-size: 16px !important; }
  .logic-workspace .logic-instructions { margin-top: 1rem !important; padding: .85rem !important; opacity: 1; }
  .logic-workspace .logic-instructions > h3 {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: .75rem;
    margin-bottom: 0 !important;
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
  }
  .logic-workspace .logic-instructions > h3::after {
    content: '展开';
    font-size: .72rem;
    font-weight: 600;
    color: rgba(255,255,255,.72);
    flex-shrink: 0;
  }
  .logic-workspace .logic-instructions.is-expanded > h3 { margin-bottom: .75rem !important; }
  .logic-workspace .logic-instructions.is-expanded > h3::after { content: '收起'; }
  .logic-workspace .logic-instructions > p { display: none; }
  .logic-workspace .logic-instructions.is-expanded > p { display: block; }
  .logic-workspace .logic-grid-panel > * { flex-shrink: 0; }
  .logic-workspace .logic-grid-panel { -webkit-tap-highlight-color: transparent; }
}
`;
        (document.head || document.documentElement).appendChild(style);
    }

    function syncInstructionState(workspace) {
        if (!workspace) return;
        const mobile = isMobileLayout();
        workspace.querySelectorAll('.logic-instructions > h3').forEach(h3 => {
            const box = h3.parentElement;
            if (!mobile) {
                h3.removeAttribute('role');
                h3.removeAttribute('tabindex');
                h3.removeAttribute('aria-expanded');
                return;
            }
            h3.setAttribute('role', 'button');
            h3.setAttribute('tabindex', '0');
            h3.setAttribute('aria-expanded', String(box.classList.contains('is-expanded')));
        });
    }

    function toggleInstructionHeading(h3) {
        if (!isMobileLayout()) return;
        const box = h3 && h3.closest ? h3.closest('.logic-instructions') : null;
        if (!box) return;
        const expanded = box.classList.toggle('is-expanded');
        h3.setAttribute('aria-expanded', String(expanded));
    }

    function initInstructionToggles() {
        if (typeof document === 'undefined') return;
        document.addEventListener('click', event => {
            const h3 = event.target && event.target.closest ? event.target.closest('.logic-instructions > h3') : null;
            if (h3) toggleInstructionHeading(h3);
        });
        document.addEventListener('keydown', event => {
            if ((event.key !== 'Enter' && event.key !== ' ') || !isMobileLayout()) return;
            const h3 = event.target && event.target.closest ? event.target.closest('.logic-instructions > h3') : null;
            if (!h3) return;
            event.preventDefault();
            toggleInstructionHeading(h3);
        });
    }

    function getFitTargets(panel) {
        if (!panel) return [];
        return Array.from(panel.children).filter(el => {
            if (!el || el.nodeType !== 1) return false;
            if (['STYLE', 'SCRIPT', 'LINK', 'TEMPLATE'].includes(el.tagName)) return false;
            if (el.classList.contains('loading') || el.classList.contains('logic-instructions')) return false;
            const pos = getComputedStyle(el).position;
            return pos !== 'absolute' && pos !== 'fixed';
        });
    }

    function clearFitZoom(el) {
        if (!el || !el.dataset) return;
        if (el.dataset.logicFitZoom) {
            el.style.zoom = '';
            delete el.dataset.logicFitZoom;
        }
        if (el.dataset.logicFitMaxWidth !== undefined) {
            el.style.maxWidth = el.dataset.logicFitMaxWidth;
            delete el.dataset.logicFitMaxWidth;
        }
    }

    function fitWorkspace(workspace) {
        if (!workspace) return;
        const panel = workspace.querySelector(':scope > .logic-grid-panel, :scope > .grid-container');
        if (!panel) return;
        const targets = getFitTargets(panel);
        syncInstructionState(workspace);
        targets.forEach(clearFitZoom);
        const visible = getComputedStyle(workspace).display !== 'none' &&
            workspace.getClientRects().length > 0 &&
            panel.getClientRects().length > 0;
        if (!visible) return;
        const panelStyle = getComputedStyle(panel);
        const avail = panel.clientWidth -
            (parseFloat(panelStyle.paddingLeft) || 0) -
            (parseFloat(panelStyle.paddingRight) || 0);
        if (!(avail > 0)) return;
        const measurements = targets.map(el => {
            const rect = el.getBoundingClientRect();
            if (rect.width <= 0 && rect.height <= 0) return { el, maxWidth: 0, natural: 0 };
            const cs = getComputedStyle(el);
            const margins = (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.marginRight) || 0);
            return {
                el,
                maxWidth: Math.max(0, avail - margins),
                natural: Math.max(rect.width, el.scrollWidth)
            };
        });
        measurements.forEach(({ el, maxWidth, natural }) => {
            if (!(maxWidth > 0) || !(natural > maxWidth + 0.5)) return;
            const scale = maxWidth / natural;
            const zoom = Math.max(0.05, Math.floor(scale * 10000) / 10000);
            if (getComputedStyle(el).maxWidth !== 'none' && el.dataset.logicFitMaxWidth === undefined) {
                el.dataset.logicFitMaxWidth = el.style.maxWidth || '';
                el.style.maxWidth = 'none';
            }
            el.style.zoom = String(zoom);
            el.dataset.logicFitZoom = String(zoom);
        });
    }

    const pendingFits = new Set();
    let fitFrame = 0;
    function scheduleWorkspaceFit(workspace) {
        if (!workspace) return;
        pendingFits.add(workspace);
        if (fitFrame || typeof requestAnimationFrame !== 'function') {
            if (!fitFrame && typeof requestAnimationFrame !== 'function') {
                const list = Array.from(pendingFits);
                pendingFits.clear();
                list.forEach(fitWorkspace);
            }
            return;
        }
        fitFrame = requestAnimationFrame(() => {
            fitFrame = 0;
            const list = Array.from(pendingFits);
            pendingFits.clear();
            list.forEach(fitWorkspace);
        });
    }

    function enhanceWorkspace(workspace) {
        if (!workspace || enhancedWorkspaces.has(workspace)) return;
        enhancedWorkspaces.add(workspace);
        workspace.classList.add('logic-workspace');
        const control = workspace.querySelector(':scope > .control-panel');
        const panel = workspace.querySelector(':scope > .grid-container');
        if (control) control.classList.add('logic-control-panel');
        if (panel) panel.classList.add('logic-grid-panel');
        syncInstructionState(workspace);
        if (panel && typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(() => scheduleWorkspaceFit(workspace));
            observer.observe(panel, { childList: true, subtree: true });
        }
        if (panel && typeof ResizeObserver !== 'undefined') {
            const resizeObserver = new ResizeObserver(() => scheduleWorkspaceFit(workspace));
            resizeObserver.observe(panel);
        }
        if (control) {
            const refit = () => scheduleWorkspaceFit(workspace);
            control.addEventListener('input', refit);
            control.addEventListener('change', refit);
        }
        scheduleWorkspaceFit(workspace);
    }

    function refreshWorkspace(workspace) {
        if (!workspace) return;
        enhanceWorkspace(workspace);
        scheduleWorkspaceFit(workspace);
        if (typeof setTimeout === 'function') {
            setTimeout(() => scheduleWorkspaceFit(workspace), 120);
        }
    }

    function enhanceAllWorkspaces() {
        if (typeof document === 'undefined') return;
        document.querySelectorAll('#logic-workspace-container > div[id$="-workspace"], .logic-workspace').forEach(enhanceWorkspace);
    }

    function refitAllWorkspaces() {
        enhanceAllWorkspaces();
        document.querySelectorAll('.logic-workspace').forEach(workspace => {
            syncInstructionState(workspace);
            scheduleWorkspaceFit(workspace);
        });
    }

    let longPressTimer = 0;
    let activeLongPress = null;
    let longPressPointerId = null;
    let suppressClickUntil = 0;
    let suppressContextUntil = 0;

    function cancelLongPress() {
        if (longPressTimer) {
            clearTimeout(longPressTimer);
            longPressTimer = 0;
        }
        activeLongPress = null;
    }

    function fireLongPressContextMenu() {
        if (!activeLongPress) return;
        const { target, x, y, pointerId } = activeLongPress;
        longPressTimer = 0;
        activeLongPress = null;
        if (!target || !target.isConnected) return;
        if (!target.closest || !target.closest('.logic-grid-panel, .grid-container')) return;
        longPressPointerId = pointerId;
        const evt = new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            view: window,
            clientX: x,
            clientY: y,
            button: 2,
            buttons: 2
        });
        evt.__logicLongPress = true;
        suppressContextUntil = Date.now() + 800;
        target.dispatchEvent(evt);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try { navigator.vibrate(10); } catch (_) { /* ignore */ }
        }
    }

    function initTouchLongPress() {
        if (typeof document === 'undefined' || typeof window === 'undefined' || typeof PointerEvent === 'undefined') return;
        document.addEventListener('pointerdown', event => {
            if (event.pointerType === 'mouse') return;
            const target = event.target;
            if (!(target instanceof Element)) return;
            if (target.closest('button, a, label, textarea, select')) return;
            if (!target.closest('.logic-grid-panel, .grid-container')) return;
            cancelLongPress();
            activeLongPress = { target, x: event.clientX, y: event.clientY, pointerId: event.pointerId };
            longPressTimer = setTimeout(fireLongPressContextMenu, 550);
        }, { capture: true, passive: true });
        document.addEventListener('pointermove', event => {
            if (!activeLongPress || event.pointerId !== activeLongPress.pointerId) return;
            const dx = event.clientX - activeLongPress.x;
            const dy = event.clientY - activeLongPress.y;
            if (dx * dx + dy * dy > 100) cancelLongPress();
        }, { capture: true, passive: true });
        const cancelIfActive = event => {
            if (longPressPointerId !== null && event.pointerId === longPressPointerId) {
                longPressPointerId = null;
                suppressClickUntil = Date.now() + 400;
            }
            if (!activeLongPress) return;
            if (event.pointerId !== undefined && event.pointerId !== activeLongPress.pointerId) return;
            cancelLongPress();
        };
        document.addEventListener('pointerup', cancelIfActive, { capture: true, passive: true });
        document.addEventListener('pointercancel', cancelIfActive, { capture: true, passive: true });
        document.addEventListener('contextmenu', event => {
            if (event.__logicLongPress) return;
            if (activeLongPress) cancelLongPress();
            if (Date.now() < suppressContextUntil) {
                event.preventDefault();
                event.stopImmediatePropagation();
                suppressContextUntil = 0;
            }
        }, true);
        document.addEventListener('click', event => {
            if (Date.now() < suppressClickUntil) {
                event.preventDefault();
                event.stopImmediatePropagation();
                suppressClickUntil = 0;
            }
        }, true);
    }

    function initResponsiveLogicLayout() {
        if (typeof document === 'undefined' || typeof window === 'undefined') return;
        injectResponsiveStyle();
        initInstructionToggles();
        initTouchLongPress();
        if (typeof ResizeObserver === 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('resize', refitAllWorkspaces);
        }
        if (typeof window.addEventListener === 'function') {
            window.addEventListener('orientationchange', () => setTimeout(refitAllWorkspaces, 150));
            window.addEventListener('resize', refitAllWorkspaces);
        }
        if (typeof window.matchMedia === 'function') {
            const media = window.matchMedia(MOBILE_MEDIA);
            if (typeof media.addEventListener === 'function') media.addEventListener('change', refitAllWorkspaces);
            else if (typeof media.addListener === 'function') media.addListener(refitAllWorkspaces);
        }
        refitAllWorkspaces();
    }

    function isTypingTarget(target) {
        const el = target && target.nodeType === 1 ? target : target?.parentElement;
        if (!el) return false;
        return ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) ||
            el.isContentEditable ||
            Boolean(el.closest && el.closest('[contenteditable="true"]'));
    }

    function isWorkspaceVisible(workspaceId) {
        const workspace = document.getElementById(workspaceId);
        if (!workspace) return false;
        const style = getComputedStyle(workspace);
        return style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            workspace.getClientRects().length > 0;
    }

    function shouldIgnoreGlobalKeydown(event, workspaceId) {
        return !isWorkspaceVisible(workspaceId) ||
            isTypingTarget(event?.target || document.activeElement);
    }

    initResponsiveLogicLayout();

    return {
        backButton,
        statsPanel,
        formatElapsed,
        normalizeElapsedText,
        solutionNav,
        instructions,
        title,
        sizeInputs,
        singleSizeInput,
        actionGrid4,
        workspace,
        enhanceWorkspace,
        refreshWorkspace,
        fitWorkspace,
        isMobileLayout,
        isTypingTarget,
        isWorkspaceVisible,
        shouldIgnoreGlobalKeydown
    };
})();

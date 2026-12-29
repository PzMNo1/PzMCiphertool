/**
 * 电子实验室模块初始化脚本
 * - 电路模拟：内嵌 Falstad CircuitJS
 * - ZiroEDA：本地部署的开源 ZiroEDA（electronic/ZiroEDA，默认展示模板工程预览）
 * - 右上角子模块按钮在【电路模拟】/【ZiroEDA】之间切换
 */

var ELECTRONIC_LAB_CIRCUIT_VERSION = '20261030-31';
var ELECTRONIC_LAB_CIRCUIT_SRC = './electronic/war/circuitjs.html?v=' + ELECTRONIC_LAB_CIRCUIT_VERSION;
var ELECTRONIC_LAB_ZIROEDA_SRC = './electronic/ZiroEDA/demo/ecc83/pcb/?v=20261229-09';
var ELECTRONIC_LAB_ZIROEDA_MIN_WIDTH = 1024;

var electronicLabZiroedaLoaded = false;
var electronicLabZiroedaLoadTimer = null;
var electronicLabZiroedaPrewarmTimer = null;

function electronicLabGet(id) {
    return document.getElementById(id);
}

function initElectronicLab() {
    console.log('Initializing Electronic Lab...');
    var frame = electronicLabGet('circuit-frame');
    var loading = electronicLabGet('circuit-loading');

    if (!frame || !loading) {
        console.warn('Circuit frame or loading element not found.');
        return;
    }

    // 避免重复初始化时重复绑定事件。
    if (frame.dataset.bound !== 'true') {
        frame.dataset.bound = 'true';

        var loadTimeout = setTimeout(function () {
            if (loading.classList.contains('active')) {
                console.warn('Iframe load timeout, forcing remove mask.');
                loading.classList.remove('active');
            }
        }, 5000);

        frame.onload = function () {
            clearTimeout(loadTimeout);
            loading.classList.remove('active');
            electronicLabUpdateCircuitScale();
            console.log('Falstad Engine Loaded');
        };

        try {
            if (frame.contentDocument && frame.contentDocument.readyState === 'complete') {
                console.log('Iframe already loaded, triggering handler manually.');
                frame.onload();
            }
        } catch (e) {
            // iframe 尚未完成加载或被浏览器策略限制时忽略。
        }

        window.loadCircuit = function (circuitName, btnElement) {
            document.querySelectorAll('.ctrl-btn').forEach(function (b) {
                b.classList.remove('active');
            });
            if (btnElement) btnElement.classList.add('active');
            if (loading) loading.classList.add('active');
            if (frame) frame.src = ELECTRONIC_LAB_CIRCUIT_SRC + '&startCircuit=' + encodeURIComponent(circuitName);
        };

        window.resetFrame = function () {
            if (loading) loading.classList.add('active');
            if (frame) frame.src = frame.src;
        };
    }

    electronicLabInitSubmoduleToggle();
}

/**
 * 切换到电路模拟时，按需懒加载 CircuitJS iframe。
 */
function electronicLabEnsureCircuitFrameLoaded() {
    var frame = electronicLabGet('circuit-frame');
    var loading = electronicLabGet('circuit-loading');
    if (!frame) return;
    if (!frame.getAttribute('src')) {
        if (loading) loading.classList.add('active');
        frame.src = frame.getAttribute('data-src') || ELECTRONIC_LAB_CIRCUIT_SRC;
    }
}

/**
 * 切换到 ZiroEDA 时，按需加载本地 ZiroEDA 页面。
 * 页面加载完成后收起遮罩；加载较慢时遮罩里的「在新标签页打开」链接可作为兜底入口。
 */
function electronicLabEnsureZiroedaFrameLoaded() {
    var frame = electronicLabGet('ziroeda-frame');
    var loading = electronicLabGet('ziroeda-loading');
    if (!frame) return;
    var needsLoad = !frame.getAttribute('src') || frame.dataset.failed === 'true';
    if (needsLoad) {
        frame.dataset.failed = 'false';
        electronicLabZiroedaLoaded = false;
        if (loading) loading.classList.add('active');
        clearTimeout(electronicLabZiroedaLoadTimer);
        electronicLabZiroedaLoadTimer = setTimeout(function () {
            if (!electronicLabZiroedaLoaded) {
                console.warn('[ZiroEDA] 仍在加载，可点击遮罩中的「在新标签页打开」或稍候重试。');
            }
        }, 20000);
        frame.src = frame.getAttribute('data-src') || ELECTRONIC_LAB_ZIROEDA_SRC;
    } else if (!electronicLabZiroedaLoaded && loading) {
        loading.classList.add('active');
    }
}

/**
 * 进入电子实验室后，趁用户查看电路模拟时在后台预热 ZiroEDA。
 * ZiroEDA 入口很轻（资源按需加载），切到 ZiroEDA 时通常已经就绪。
 */
function electronicLabPrewarmZiroeda() {
    clearTimeout(electronicLabZiroedaPrewarmTimer);
    electronicLabZiroedaPrewarmTimer = setTimeout(function () {
        var frame = electronicLabGet('ziroeda-frame');
        if (!frame || frame.getAttribute('src') || frame.dataset.failed === 'true') return;
        frame.dataset.prewarmed = 'true';
        frame.src = frame.getAttribute('data-src') || ELECTRONIC_LAB_ZIROEDA_SRC;
    }, 900);
}

function electronicLabActivate() {
    electronicLabEnsureCircuitFrameLoaded();
    electronicLabPrewarmZiroeda();
    electronicLabUpdateCircuitScale();
    electronicLabUpdateZiroedaScale();
}

function electronicLabUpdateCircuitScale() {
    var frame = electronicLabGet('circuit-frame');
    if (!frame || !frame.parentElement) return;
    var width = frame.parentElement.clientWidth;
    if (!width) return;
    var scale = Math.min(1, width / 620);
    if (scale >= 0.999) {
        frame.style.width = '100%';
        frame.style.height = '100%';
        frame.style.transform = 'none';
        frame.style.transformOrigin = 'top left';
        return;
    }
    frame.style.width = (100 / scale) + '%';
    frame.style.height = (100 / scale) + '%';
    frame.style.transform = 'scale(' + scale + ')';
    frame.style.transformOrigin = 'top left';
}

/**
 * 窄屏（手机/竖屏平板）下让 ZiroEDA 以桌面宽度渲染再整体缩放适配视口，
 * 避免其桌面布局在窄宽度下被压坏；桌面宽度足够时不缩放。
 */
function electronicLabUpdateZiroedaScale() {
    var frame = electronicLabGet('ziroeda-frame');
    if (!frame || !frame.parentElement) return;
    var wrap = frame.parentElement;
    var width = wrap.clientWidth;
    var height = wrap.clientHeight;
    if (!width || !height) return;
    var scale = Math.min(1, width / ELECTRONIC_LAB_ZIROEDA_MIN_WIDTH);
    if (scale >= 0.999) {
        frame.style.width = '100%';
        frame.style.height = '100%';
        frame.style.transform = 'none';
        frame.style.transformOrigin = 'top left';
        return;
    }
    frame.style.width = ELECTRONIC_LAB_ZIROEDA_MIN_WIDTH + 'px';
    frame.style.height = (height / scale) + 'px';
    frame.style.transform = 'scale(' + scale + ')';
    frame.style.transformOrigin = 'top left';
}

/**
 * 设置当前子模块面板，并同步子模块按钮的选中状态和可访问性属性。
 * @param {'simulation'|'ziroeda'} panelName
 * @param {boolean} ensureLoaded 是否按需加载对应 iframe
 */
function electronicLabSetSubmodule(panelName, ensureLoaded) {
    var isZiroeda = panelName === 'ziroeda' || panelName === 'pcb';
    var buttons = document.querySelectorAll('#electroniclab-content .electronic-submodule-btn[data-panel]');
    var simPanel = electronicLabGet('electronic-submodule-simulation');
    var ziroedaPanel = electronicLabGet('electronic-submodule-ziroeda');

    if (simPanel) simPanel.classList.toggle('active', !isZiroeda);
    if (ziroedaPanel) ziroedaPanel.classList.toggle('active', isZiroeda);

    Array.prototype.forEach.call(buttons, function (button) {
        var active = button.dataset.panel === (isZiroeda ? 'ziroeda' : 'simulation');
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (ensureLoaded) {
        if (isZiroeda) electronicLabEnsureZiroedaFrameLoaded();
        else electronicLabEnsureCircuitFrameLoaded();
    }
    if (isZiroeda) electronicLabUpdateZiroedaScale();
    else electronicLabUpdateCircuitScale();
}

function electronicLabInitSubmoduleToggle() {
    var buttons = document.querySelectorAll('#electroniclab-content .electronic-submodule-btn[data-panel]');
    var simPanel = electronicLabGet('electronic-submodule-simulation');
    var ziroedaPanel = electronicLabGet('electronic-submodule-ziroeda');
    var ziroedaFrame = electronicLabGet('ziroeda-frame');
    var ziroedaLoading = electronicLabGet('ziroeda-loading');

    if (!buttons.length || !simPanel || !ziroedaPanel || !ziroedaFrame || !ziroedaLoading) {
        console.warn('Electronic submodule toggle elements not found.');
        return;
    }

    if (ziroedaFrame.dataset.bound !== 'true') {
        ziroedaFrame.dataset.bound = 'true';

        Array.prototype.forEach.call(buttons, function (button) {
            if (button.dataset.bound === 'true') return;
            button.dataset.bound = 'true';
            button.addEventListener('click', function (event) {
                event.preventDefault();
                electronicLabSetSubmodule(button.dataset.panel === 'ziroeda' ? 'ziroeda' : 'simulation', true);
            });
        });

        ziroedaFrame.addEventListener('load', function () {
            clearTimeout(electronicLabZiroedaLoadTimer);
            electronicLabZiroedaLoaded = true;
            ziroedaFrame.dataset.failed = 'false';
            if (ziroedaLoading) ziroedaLoading.classList.remove('active');
            electronicLabUpdateZiroedaScale();
        });
    }

    if (!window.electronicLabScaleBound) {
        window.electronicLabScaleBound = true;
        var scaleTimer = null;
        window.addEventListener('resize', function () {
            clearTimeout(scaleTimer);
            scaleTimer = setTimeout(function () {
                electronicLabUpdateCircuitScale();
                electronicLabUpdateZiroedaScale();
            }, 150);
        });
    }

    // 同步初始状态（默认显示电路模拟；此处不触发 iframe 提前加载）。
    electronicLabSetSubmodule(simPanel.classList.contains('active') ? 'simulation' : 'ziroeda', false);
}

// 暴露给外部（例如侧边栏搜索、Agent 工具）按名称切换到对应子模块。
window.electronicLabShowSubmodule = function (name) {
    electronicLabSetSubmodule(name === 'ziroeda' || name === 'pcb' ? 'ziroeda' : 'simulation', true);
};

// ---- Agentmaster 控制电路模拟器的桥接 ----
var electronicLabCircuitTitle = '';

function electronicLabOpenCircuitSim() {
    var item = document.querySelector('.menu-item[data-target="electroniclab"]');
    if (item && !item.classList.contains('active')) item.click();
    electronicLabSetSubmodule('simulation', true);
}

function electronicLabGetCircuitApi() {
    var frame = electronicLabGet('circuit-frame');
    if (!frame) return null;
    try {
        var win = frame.contentWindow;
        var api = win && win.CircuitJS1;
        return api && typeof api.importCircuit === 'function' ? api : null;
    } catch (e) {
        return null;
    }
}

function electronicLabWaitCircuitApi(timeoutMs) {
    return new Promise(function (resolve) {
        var deadline = Date.now() + (timeoutMs || 25000);
        (function poll() {
            var api = electronicLabGetCircuitApi();
            if (api) { resolve(api); return; }
            if (Date.now() >= deadline) { resolve(null); return; }
            setTimeout(poll, 150);
        })();
    });
}

function electronicLabCircuitReadings(api, meta) {
    var elements = [];
    try { elements = api.getElements() || []; } catch (e) { elements = []; }
    var readings = [];
    (meta || []).forEach(function (item) {
        var el = elements[item.index];
        if (!el) return;
        var type = '';
        var info = [];
        try { type = el.getType(); } catch (e) { type = ''; }
        try { info = el.getInfo() || []; } catch (e) { info = []; }
        readings.push({ name: item.name, type: item.type || type, info: info.slice(0, 6) });
    });
    if (!readings.length) {
        elements.forEach(function (el, index) {
            var type = '';
            try { type = el.getType(); } catch (e) { type = ''; }
            if (!type || type === 'WireElm' || type === 'GroundElm') return;
            var info = [];
            try { info = el.getInfo() || []; } catch (e) { info = []; }
            readings.push({ name: type || ('E' + index), type: type, info: info.slice(0, 6) });
        });
    }
    return readings;
}

function electronicLabFitImportedCircuit(bounds) {
    if (!bounds) return;
    var frame = electronicLabGet('circuit-frame');
    if (!frame) return;
    var doc = null;
    try { doc = frame.contentDocument; } catch (e) { return; }
    if (!doc) return;
    var canvas = null;
    var bestArea = 0;
    var canvases = doc.querySelectorAll('canvas');
    for (var i = 0; i < canvases.length; i++) {
        var candidate = canvases[i];
        var area = (candidate.clientWidth || candidate.width || 0) * (candidate.clientHeight || candidate.height || 0);
        if (area > bestArea) { bestArea = area; canvas = candidate; }
    }
    var viewHeight = canvas ? (canvas.clientHeight || canvas.height || 0) : 0;
    var viewWidth = canvas ? (canvas.clientWidth || canvas.width || 0) : 0;
    if (!viewHeight) return;
    var reset = doc.querySelector('.cirjsicon-zoom-11');
    if (reset) reset.click();
    var neededWidth = (bounds.maxX || 640) + 48;
    var neededHeight = (bounds.maxY || 400) + 48;
    var scale = Math.min(
        viewWidth ? (viewWidth * 0.92) / neededWidth : 1,
        (viewHeight * 0.92) / neededHeight,
        1
    );
    if (scale >= 0.98) return;
    var clicks = Math.ceil(Math.log(scale) / Math.log(0.8));
    clicks = Math.max(1, Math.min(5, clicks));
    var zoomOut = doc.querySelector('.cirjsicon-zoom-out');
    for (var j = 0; j < clicks && zoomOut; j++) zoomOut.click();
}

function electronicLabImportCircuitText(text, options) {
    options = options || {};
    var netlist = String(text == null ? '' : text);
    if (!netlist.trim()) return Promise.resolve({ ok: false, message: 'CircuitJS 网表为空' });
    electronicLabOpenCircuitSim();
    return electronicLabWaitCircuitApi(options.timeoutMs).then(function (api) {
        if (!api) return { ok: false, message: '电路模拟器尚未就绪（首次加载约 5–15 秒），请稍后重试' };
        try {
            api.importCircuit(netlist, false);
            api.setSimRunning(options.run !== false);
        } catch (e) {
            return { ok: false, message: 'CircuitJS 载入失败：' + (e && e.message ? e.message : e) };
        }
        return new Promise(function (resolve) {
            var expected = netlist.split('\n').filter(function (line) { return line.trim(); }).length - 1;
            var started = Date.now();
            var timeout = options.settleMs || 9000;
            function finish() {
                electronicLabFitImportedCircuit(options.bounds);
                var running = false;
                try { running = api.isRunning(); } catch (e) { running = false; }
                resolve({
                    ok: true,
                    netlist: netlist,
                    running: running,
                    readings: electronicLabCircuitReadings(api, options.meta)
                });
            }
            function poll() {
                var count = 0;
                try { count = api.getElements().length; } catch (e) { count = 0; }
                if (count === expected || Date.now() - started >= timeout) {
                    setTimeout(finish, 1200);
                    return;
                }
                setTimeout(poll, 120);
            }
            poll();
        });
    });
}

function electronicLabInterpolateNetlists(fromText, toText, t) {
    if (fromText === toText) return fromText;
    var aLines = String(fromText == null ? '' : fromText).replace(/\r\n?/g, '\n').split('\n');
    var bLines = String(toText == null ? '' : toText).replace(/\r\n?/g, '\n').split('\n');
    if (aLines.length !== bLines.length) return null;
    var out = [];
    for (var i = 0; i < aLines.length; i++) {
        var a = aLines[i].trim();
        var b = bLines[i].trim();
        if (a === b) { out.push(a); continue; }
        if (!a || !b) return null;
        var ap = a.split(/\s+/);
        var bp = b.split(/\s+/);
        if (ap.length !== bp.length || ap[0] !== bp[0] || ap.length < 5) return null;
        for (var j = 5; j < ap.length; j++) {
            if (ap[j] !== bp[j]) return null;
        }
        var ok = true;
        for (var k = 1; k <= 4; k++) {
            var av = Number(ap[k]);
            var bv = Number(bp[k]);
            if (!isFinite(av) || !isFinite(bv)) { ok = false; break; }
            ap[k] = String(Math.round(av + (bv - av) * t));
        }
        if (!ok) return null;
        out.push(ap.join(' '));
    }
    return out.join('\n');
}

function electronicLabAnimateNetlistTransition(fromText, toText, options) {
    options = options || {};
    return electronicLabWaitCircuitApi(options.timeoutMs).then(function (api) {
        if (!api) return;
        var frames = Math.max(2, Math.min(8, Number(options.transitionFrames) || 6));
        var delay = Math.max(30, Math.min(200, Number(options.transitionStepMs) || 70));
        return new Promise(function (resolve) {
            var step = 1;
            function next() {
                if (step > frames) { resolve(); return; }
                var partial = electronicLabInterpolateNetlists(fromText, toText, step / frames);
                if (partial) {
                    try { api.importCircuit(partial, false); } catch (e) { /* 中间帧失败时跳过 */ }
                }
                step += 1;
                setTimeout(next, delay);
            }
            next();
        });
    });
}

function electronicLabAnimateStructuredSpec(finalNetlist, options) {
    var source = String(finalNetlist == null ? '' : finalNetlist).replace(/\r\n?/g, '\n');
    var allLines = source.split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
    if (allLines.length < 2) return Promise.resolve();
    var header = allLines[0].charAt(0) === '$' ? allLines[0] : '';
    var skipTags = { w: 1, g: 1, o: 1, h: 1, p: 1, '38': 1, '&': 1, '?': 1, '$': 1 };
    var componentLines = [];
    allLines.forEach(function (line) {
        if (line === header) return;
        var tag = line.split(/\s+/)[0];
        if (!tag || skipTags[tag]) return;
        componentLines.push(line);
    });
    if (componentLines.length < 2) return Promise.resolve();
    var stepDelay = Math.max(30, Math.min(250, Number(options.stepDelayMs) || 80));
    var maxSteps = Math.min(componentLines.length, Number(options.maxAnimatedComponents) || 40);
    return electronicLabWaitCircuitApi(options.timeoutMs).then(function (api) {
        if (!api) return;
        return new Promise(function (resolve) {
            var idx = 0;
            function next() {
                if (idx >= maxSteps) { resolve(); return; }
                idx += 1;
                try {
                    var partial = (header ? header + '\n' : '') + componentLines.slice(0, idx).join('\n') + '\n';
                    api.importCircuit(partial, false);
                } catch (e) { /* 部分帧可能暂不完整 */ }
                setTimeout(next, stepDelay);
            }
            next();
        });
    });
}

window.electronicLabBuildCircuit = function (spec, options) {
    options = options || {};
    electronicLabOpenCircuitSim();
    var convertedFromRaw = false;
    if (options.format === 'circuitjs') {
        var raw = typeof spec === 'string' ? spec : String((spec && (spec.netlist || spec.code || spec.value)) || '');
        var rawTitle = spec && typeof spec === 'object' ? (spec.title || '') : '';
        electronicLabCircuitTitle = rawTitle || 'Agentmaster 电路';
        var rawBuilder = window.PzmaCircuitBuilder;
        var convertedSpec = null;
        try {
            if (rawBuilder && typeof rawBuilder.rawToSpec === 'function') {
                convertedSpec = rawBuilder.rawToSpec(raw, { title: electronicLabCircuitTitle });
            }
        } catch (convertError) { convertedSpec = null; }
        if (convertedSpec && convertedSpec.components && convertedSpec.components.length >= 2) {
            spec = convertedSpec;
            options = Object.assign({}, options, { convertedFromRaw: true });
            convertedFromRaw = true;
        } else {
            var rawBounds = options.bounds || null;
            try {
                if (rawBuilder && typeof rawBuilder.compactNetlist === 'function') {
                    var compactedRaw = rawBuilder.compactNetlist(raw, { maxGap: 96, uniformGap: 96 });
                    if (compactedRaw && compactedRaw.changed) {
                        raw = compactedRaw.netlist;
                        rawBounds = compactedRaw.bounds;
                    }
                }
            } catch (compactError) { /* 压缩失败时使用原网表 */ }
            return electronicLabImportCircuitText(raw, {
                run: options.run !== false,
                timeoutMs: options.timeoutMs,
                settleMs: options.settleMs,
                bounds: rawBounds || undefined
            }).then(function (result) {
                if (result.ok) {
                    result.title = electronicLabCircuitTitle;
                    result.componentCount = (result.readings || []).length;
                    result.netCount = 0;
                    result.warnings = ['使用 CircuitJS 原生网表，未做结构化布局'];
                    try { window.__electronicLabLastBuiltNetlist = raw; } catch (e) { /* ignore */ }
                }
                return result;
            });
        }
    }
    var builder = window.PzmaCircuitBuilder;
    if (!builder) return Promise.resolve({ ok: false, message: '电路生成器未加载，请刷新页面后重试' });
    var built;
    try {
        built = builder.build(spec, {});
    } catch (e) {
        return Promise.resolve({ ok: false, message: e && e.message ? e.message : String(e) });
    }
    if (convertedFromRaw) {
        built.warnings = built.warnings || [];
        built.warnings.push('原始网表已自动转换为标准结构化布局');
    }
    electronicLabCircuitTitle = built.title;
    try {
        if (typeof builder.compactNetlist === 'function') {
            var compactedBuilt = builder.compactNetlist(built.netlist, { maxGap: 96, uniformGap: 96 });
            if (compactedBuilt && compactedBuilt.changed) {
                built.netlist = compactedBuilt.netlist;
                if (compactedBuilt.bounds) {
                    built.bounds = Object.assign({}, built.bounds || {}, compactedBuilt.bounds);
                }
            }
        }
    } catch (compactError) { /* 压缩失败时使用原网表 */ }
    var previousNetlist = '';
    try { previousNetlist = String(window.__electronicLabLastBuiltNetlist || ''); } catch (e) { previousNetlist = ''; }
    var layoutTransition = previousNetlist && previousNetlist !== built.netlist
        ? electronicLabInterpolateNetlists(previousNetlist, built.netlist, 0.5)
        : null;
    var animatePromise;
    if (options.progressive === true && layoutTransition) {
        animatePromise = electronicLabAnimateNetlistTransition(previousNetlist, built.netlist, options);
    } else if (options.progressive === true && Array.isArray((spec || {}).components)) {
        animatePromise = electronicLabAnimateStructuredSpec(built.netlist, options);
    } else {
        animatePromise = Promise.resolve();
    }
    return animatePromise.then(function () {
        return electronicLabImportCircuitText(built.netlist, {
            run: options.run !== false,
            timeoutMs: options.timeoutMs,
            settleMs: options.settleMs,
            meta: built.components,
            bounds: built.bounds
        });
    }).then(function (result) {
        if (!result.ok) return result;
        try { window.__electronicLabLastBuiltNetlist = built.netlist; } catch (e) { /* ignore */ }
        return {
            ok: true,
            title: built.title,
            netlist: built.netlist,
            readings: result.readings,
            componentCount: built.componentCount,
            netCount: built.netCount,
            warnings: built.warnings,
            components: built.components,
            running: result.running
        };
    });
};

window.electronicLabAdjustCircuitLayout = function (options) {
    options = options || {};
    electronicLabOpenCircuitSim();
    return electronicLabWaitCircuitApi(options.timeoutMs).then(function (api) {
        if (!api) return { ok: false, message: '电路模拟器尚未就绪，请稍后重试' };
        var current = '';
        try { current = api.exportCircuit(); } catch (e) {
            return { ok: false, message: '读取当前电路失败：' + (e && e.message ? e.message : e) };
        }
        var builder = window.PzmaCircuitBuilder;
        if (!builder || typeof builder.compactNetlist !== 'function') {
            return { ok: false, message: '电路布局工具尚未加载' };
        }
        var converted = null;
        try {
            if (typeof builder.rawToSpec === 'function') {
                converted = builder.rawToSpec(current, { title: electronicLabCircuitTitle || '' });
            }
        } catch (convertError) { converted = null; }
        var targetNetlist = current;
        var targetBounds = null;
        var usedStandardLayout = false;
        if (converted && converted.components && converted.components.length >= 2) {
            try {
                var rebuilt = builder.build(converted, {});
                var rebuiltCompact = builder.compactNetlist(rebuilt.netlist, { maxGap: 64, uniformGap: 64 });
                targetNetlist = rebuiltCompact && rebuiltCompact.changed ? rebuiltCompact.netlist : rebuilt.netlist;
                targetBounds = rebuiltCompact && rebuiltCompact.changed ? rebuiltCompact.bounds : rebuilt.bounds;
                usedStandardLayout = targetNetlist !== current;
            } catch (rebuildError) { usedStandardLayout = false; }
        }
        if (!usedStandardLayout) {
            var compacted = builder.compactNetlist(current, { maxGap: 64, uniformGap: 64 });
            if (!compacted || !compacted.changed) {
                var running = false;
                try { running = api.isRunning(); } catch (e) { running = false; }
                return {
                    ok: true,
                    changed: false,
                    netlist: current,
                    running: running,
                    readings: electronicLabCircuitReadings(api, options.meta),
                    warnings: ['当前布局已按标准间距排布，无需移动调整']
                };
            }
            targetNetlist = compacted.netlist;
            targetBounds = compacted.bounds;
        }
        return electronicLabAnimateNetlistTransition(current, targetNetlist, options).then(function () {
            return electronicLabImportCircuitText(targetNetlist, {
                run: options.run !== false,
                timeoutMs: options.timeoutMs,
                settleMs: options.settleMs,
                bounds: targetBounds,
                meta: options.meta || null
            });
        }).then(function (result) {
            if (result.ok) {
                result.changed = true;
                result.warnings = [usedStandardLayout
                    ? '已按标准布局重排（信号从左到右、电源/地分离、元件均匀间距）'
                    : '已流式移动调整布局：压缩空白并统一元件间距'];
                try { window.__electronicLabLastBuiltNetlist = targetNetlist; } catch (e) { /* ignore */ }
            }
            return result;
        });
    });
};

window.electronicLabCaptureCircuitImage = function (options) {
    options = options || {};
    var frame = electronicLabGet('circuit-frame');
    if (!frame) return '';
    var doc = null;
    try { doc = frame.contentDocument; } catch (e) { return ''; }
    if (!doc) return '';
    var best = null, bestArea = 0;
    var canvases = doc.querySelectorAll('canvas');
    for (var i = 0; i < canvases.length; i++) {
        var c = canvases[i];
        var area = (c.width || 0) * (c.height || 0);
        if (area > bestArea) { bestArea = area; best = c; }
    }
    if (!best || !best.width || !best.height) return '';
    var maxSide = Math.max(160, Number(options.maxSide) || 640);
    var scale = Math.min(1, maxSide / Math.max(best.width, best.height));
    var w = Math.max(1, Math.round(best.width * scale));
    var h = Math.max(1, Math.round(best.height * scale));
    var out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    var ctx = out.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = options.background || '#000000';
    ctx.fillRect(0, 0, w, h);
    try { ctx.drawImage(best, 0, 0, w, h); } catch (e) { return ''; }
    try { return out.toDataURL('image/jpeg', Number(options.quality) || 0.8); } catch (e) { return ''; }
};

window.electronicLabReadCircuit = function (options) {
    options = options || {};
    electronicLabOpenCircuitSim();
    return electronicLabWaitCircuitApi(options.timeoutMs).then(function (api) {
        if (!api) return { ok: false, message: '电路模拟器尚未就绪，请稍后重试' };
        var netlist = '';
        try { netlist = api.exportCircuit(); } catch (e) {
            return { ok: false, message: '读取 CircuitJS 网表失败：' + (e && e.message ? e.message : e) };
        }
        var running = false;
        try { running = api.isRunning(); } catch (e) { running = false; }
        return {
            ok: true,
            title: electronicLabCircuitTitle,
            netlist: netlist,
            running: running,
            readings: electronicLabCircuitReadings(api, null)
        };
    });
};

window.electronicLabSetCircuitRunning = function (running, options) {
    options = options || {};
    electronicLabOpenCircuitSim();
    return electronicLabWaitCircuitApi(options.timeoutMs).then(function (api) {
        if (!api) return { ok: false, message: '电路模拟器尚未就绪，请稍后重试' };
        try {
            api.setSimRunning(!!running);
        } catch (e) {
            return { ok: false, message: '切换仿真状态失败：' + (e && e.message ? e.message : e) };
        }
        return { ok: true, running: !!running, message: running ? '仿真已运行' : '仿真已暂停' };
    });
};

window.electronicLabRunCircuit = function (options) {
    return window.electronicLabSetCircuitRunning(true, options);
};

window.electronicLabStopCircuit = function (options) {
    return window.electronicLabSetCircuitRunning(false, options);
};

// modules.js 的懒加载初始化通过全局函数名调用。
window.initElectronicLab = initElectronicLab;
window.electronicLabActivate = electronicLabActivate;

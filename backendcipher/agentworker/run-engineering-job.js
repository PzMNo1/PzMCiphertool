#!/usr/bin/env node
/**
 * 工程模式后台执行器（单任务进程）。
 *
 * 站点 /api/agent-jobs 收到 kind=engineering 的任务后，把任务目录交给本脚本。
 * 本进程为每个任务准备独立工作区，调用 headless DSH 在该工作区内执行，并把
 * DSH 的 JSON 事件流翻译成站内进度快照（state.json）。最终产物（如有）只从工作区的
 * deliverables/ 收集，复制到任务目录的 deliverables/，供站点按账号鉴权下载。
 *
 * 进程契约：
 *   argv[2]                      任务目录
 *   <jobDir>/payload.json        { userMessage, taskType, messages? }
 *   <jobDir>/state.json          本进程持续写出的快照（Java 只读）
 *   <jobDir>/workspace/          该任务独占的工作区（DSH cwd）
 *   <jobDir>/deliverables/       对外交付文件（Java 只读）
 *   <jobDir>/cancel              出现即中止
 *   <jobDir>/worker.log          stdout/stderr 落盘
 *
 * 环境变量：
 *   ENGINEERING_DSH_BIN          headless DSH 入口（lib/bin.js）
 *   ENGINEERING_DSH_HOME         只读的 DSH_HOME（含 profiles/headless）
 *   ENGINEERING_VENV_BIN         工程 Python 环境 bin（python-pptx/word/excel）
 *   DEEPSEEK_API_KEY             模型密钥（只传给 DSH，不写盘）
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const JOB_DIR = process.argv[2];
if (!JOB_DIR) {
    console.error('usage: node run-engineering-job.js <jobDir>');
    process.exit(2);
}

// 每个工程模式对话一份持久工作区、持久 DSH HOME 与 DSH 会话；job 目录只存本轮的
// 状态、日志和交付文件。未提供 ENGINEERING_CHAT_DIR 时退回单任务目录，保持兼容。
const CHAT_DIR = path.resolve(process.env.ENGINEERING_CHAT_DIR || path.join(JOB_DIR, 'chat'));
const WORKSPACE = path.join(CHAT_DIR, 'workspace');
const WORKSPACE_DELIVERABLES = path.join(WORKSPACE, 'deliverables');
const OUTPUT_DELIVERABLES = path.join(JOB_DIR, 'deliverables');
const CHAT_HOME = path.join(CHAT_DIR, 'home');
const SESSION_FILE = path.join(CHAT_DIR, 'session-id');
const JOB_TMP = path.join(JOB_DIR, 'tmp');
const STATE_FILE = path.join(JOB_DIR, 'state.json');
const CANCEL_FILE = path.join(JOB_DIR, 'cancel');
const PAYLOAD_FILE = path.join(JOB_DIR, 'payload.json');

const AGENTWORKER_DIR = __dirname;
const BACKEND_ROOT = path.dirname(AGENTWORKER_DIR);

// application.yml 的默认值是相对 backendcipher 的路径，而 Java 以 agent-jobs 目录
// 作为本进程的 cwd 启动；相对路径必须固定按 backendcipher 解析，不能跟随 cwd，
// 否则换一个启动目录就找不到 dsh / headless profile / venv。
function resolveRuntimePath(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(BACKEND_ROOT, raw);
}

const DSH_BIN = resolveRuntimePath(process.env.ENGINEERING_DSH_BIN);
const DSH_HOME = resolveRuntimePath(process.env.ENGINEERING_DSH_HOME);
const VENV_BIN = resolveRuntimePath(process.env.ENGINEERING_VENV_BIN);
const PROFILE_PATCH = resolveRuntimePath(process.env.ENGINEERING_PROFILE_PATCH);
const MAX_MEMORY_MB = Math.max(512, Number(process.env.ENGINEERING_MAX_MEMORY_MB) || 2600);
const MAX_EVENTS = 300;
const MAX_CONTENT_CHARS = 120000;

const startedAt = new Date().toISOString();
const state = {
    version: 'agent-job-state-v1',
    status: 'running',
    phase: 'queued',
    seq: 0,
    contentVersion: 0,
    content: '',
    events: [],
    result: null,
    error: '',
    startedAt,
    updatedAt: startedAt
};
let stateDirty = true;
let lastStateWrite = 0;
let finalWritten = false;
let cancelled = false;
let memoryExceeded = false;
let child = null;
let childClosed = false;
let stderrTail = '';
let usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
let toolCount = 0;
let lastProgress = 2;
let sessionEventSeen = false;
let sessionMissingError = false;
let freshSessionRetryUsed = false;
let referenceImageFiles = [];
let referenceFileFiles = [];

function nowIso() {
    return new Date().toISOString();
}

function ensureDir(dir) {
    fs.mkdirSync(dir, { recursive: true });
}

function atomicWrite(file, text) {
    const tmp = `${file}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, text, { mode: 0o600 });
    fs.renameSync(tmp, file);
}

function flushState() {
    if (!stateDirty) return;
    state.updatedAt = nowIso();
    try {
        atomicWrite(STATE_FILE, JSON.stringify(state));
        stateDirty = false;
        lastStateWrite = Date.now();
    } catch (error) {
        console.error('state write failed:', error && error.message);
    }
}

function scheduleStateWrite(force) {
    stateDirty = true;
    const now = Date.now();
    if (!force && now - lastStateWrite < 700) return;
    flushState();
}

function addEvent(type, data, options = {}) {
    state.seq += 1;
    const event = Object.assign({ seq: state.seq, type, at: nowIso() }, data || {});
    state.events.push(event);
    if (state.events.length > MAX_EVENTS) {
        state.events.splice(0, state.events.length - MAX_EVENTS);
    }
    if (options.phase) state.phase = options.phase;
    if (options.progress !== undefined) setProgress(options.progress);
    scheduleStateWrite(Boolean(options.force));
    return event;
}

function setPhase(phase) {
    if (phase && state.phase !== phase) {
        state.phase = phase;
        scheduleStateWrite(true);
    }
}

function setProgress(value) {
    const next = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
    if (next !== lastProgress) {
        lastProgress = next;
        state.progress = next;
        scheduleStateWrite(false);
    }
}

function setContent(text) {
    const content = String(text || '');
    if (!content || content === state.content) return;
    state.content = content.length > MAX_CONTENT_CHARS
        ? content.slice(content.length - MAX_CONTENT_CHARS)
        : content;
    state.contentVersion += 1;
    scheduleStateWrite(false);
}

function finish(status, result, error) {
    if (finalWritten) return;
    finalWritten = true;
    state.status = status;
    if (status === 'completed') {
        state.phase = 'completed';
        state.progress = 100;
    } else if (status === 'cancelled') {
        state.phase = 'cancelled';
    } else {
        state.phase = 'failed';
    }
    if (result) {
        state.result = result;
        if (typeof result.content === 'string' && result.content) {
            state.content = result.content;
            state.contentVersion += 1;
        }
    }
    if (error) state.error = String(error).slice(0, 4000);
    state.updatedAt = nowIso();
    flushState();
    try {
        fs.rmSync(PAYLOAD_FILE, { force: true });
    } catch (error) {
        // ignore
    }
    try {
        fs.rmSync(CANCEL_FILE, { force: true });
    } catch (error) {
        // ignore
    }
}

/* ------------------------------------------------------------------ */
/* 工作区与 DSH HOME                                                   */
/* ------------------------------------------------------------------ */

function prepareWorkspace() {
    ensureDir(WORKSPACE);
    ensureDir(WORKSPACE_DELIVERABLES);
    ensureDir(OUTPUT_DELIVERABLES);
    ensureDir(CHAT_HOME);
    ensureDir(JOB_TMP);
    const profiles = path.join(CHAT_HOME, 'profiles');
    ensureDir(profiles);
    const headless = path.join(profiles, 'headless');
    if (!fs.existsSync(headless)) {
        if (!DSH_HOME) throw new Error('ENGINEERING_DSH_HOME 未配置');
        const source = path.join(DSH_HOME, 'profiles', 'headless');
        if (!fs.existsSync(source)) throw new Error(`找不到 headless profile: ${source}`);
        // 每个对话首次使用时复制一份 profile，后续轮次复用同一 DSH_HOME 与会话。
        fs.cpSync(source, headless, { recursive: true });
    }
    if (!DSH_BIN || !fs.existsSync(DSH_BIN)) throw new Error(`headless DSH 未安装或路径不可用: ${DSH_BIN || '(未配置)'}`);
}

function normalizeSessionId(value) {
    const id = String(value || '').trim();
    return /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/.test(id) ? id : '';
}

function readChatSessionId() {
    try {
        return normalizeSessionId(fs.readFileSync(SESSION_FILE, 'utf8'));
    } catch (error) {
        return '';
    }
}

let chatSessionId = '';

function rememberSessionId(value) {
    const id = normalizeSessionId(value);
    if (!id || id === chatSessionId) return;
    chatSessionId = id;
    try {
        atomicWrite(SESSION_FILE, id);
    } catch (error) {
        addEvent('trace', { level: 'warn', message: `保存工程会话 ID 失败: ${error.message}` }, { force: true });
    }
}

function forgetChatSessionId() {
    chatSessionId = '';
    try {
        fs.rmSync(SESSION_FILE, { force: true });
    } catch (error) {
        // ignore
    }
}

function sanitizedEnv() {
    const env = {
        PATH: [
            VENV_BIN,
            path.dirname(process.execPath),
            '/usr/local/bin',
            '/usr/bin',
            '/bin'
        ].filter(Boolean).join(':'),
        HOME: CHAT_HOME,
        TMPDIR: JOB_TMP,
        LANG: 'C.UTF-8',
        LC_ALL: 'C.UTF-8',
        TZ: 'Asia/Hong_Kong',
        DSH_HOME: CHAT_HOME,
        DSH_PERMISSION_MODE: 'workspace-write',
        NODE_OPTIONS: '--max-old-space-size=768',
        PIP_NO_INDEX: '1',
        PIP_DISABLE_PIP_VERSION_CHECK: '1',
        PYTHONUNBUFFERED: '1',
        PYTHONDONTWRITEBYTECODE: '1'
    };
    const key = process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY || '';
    if (key) env.DEEPSEEK_API_KEY = key;
    if (process.env.DEEPSEEK_BASE_URL) env.DEEPSEEK_BASE_URL = process.env.DEEPSEEK_BASE_URL;
    if (process.env.ENGINEERING_MODEL) env.DEEPSEEK_MODEL = process.env.ENGINEERING_MODEL;
    return env;
}

/* ------------------------------------------------------------------ */
/* 任务描述                                                            */
/* ------------------------------------------------------------------ */

function buildPrompt(payload, resuming) {
    const userMessage = String(payload.userMessage || '').trim();
    const attachmentContext = String(payload.attachmentContext || '').trim().slice(0, 6000);
    const isGroupTask = String(payload.source || '') === 'wechat_group';
    const isolatedTask = Boolean(payload.freshRequest) || isGroupTask;
    const history = isolatedTask ? [] : (Array.isArray(payload.messages) ? payload.messages : []);
    const ticketTitle = String(payload.ticketTitle || '').trim();
    const assignmentIndex = Math.max(1, Number(payload.ticketAssignmentIndex) || 1);
    const ticketLine = ticketTitle
        ? `所属工单：「${ticketTitle}」（第 ${assignmentIndex} 次执行${payload.ticketContinued ? '，延续该工单的工作区与会话' : ''}）。`
        : '';
    const continuing = Boolean(resuming) && !isolatedTask;
    const isWebTask = /(html|网页|网站|前端|three\.?js|canvas|svg|动画|h5|landing|web)/i.test(userMessage);
    const is3dTask = !isWebTask && /(3d|模型|建模|装配|stl|glb|obj)/i.test(userMessage);
    const recent = history
        .filter(item => item && typeof item.content === 'string' && item.content.trim())
        .slice(-4)
        .map(item => `${item.role || 'user'}: ${String(item.content).slice(0, 400)}`)
        .join('\n');
    return [
        '你是网站工程模式工单的执行 Worker（由主控评估器负责建单、延续与忽略决策）。当前工作区就是工作目录；需要交付文件时把最终文件放在 ./deliverables/，不需要文件的问答、解释、资料查询或讨论直接用中文正常回答。',
        ticketLine,
        continuing ? '本工单的工作区与 DSH 会话会跨轮次保留，已有文件和之前的对话记录仍在；请直接基于当前工作区继续完成本轮任务。只有本轮新增或修改的 ./deliverables/ 文件会作为本轮交付，不要重复生成已有的文件。' : '',
        '',
        `用户任务：${userMessage}`,
        attachmentContext ? `参考附件信息（用户引用/附带的文字、图片/视频画面描述、链接正文、参考文件说明等；回复或产物必须体现其中的关键元素，不能忽略）：\n${attachmentContext}` : '',
        referenceImageFiles.length ? `参考图片/视频画面已直接放入工作区：${referenceImageFiles.map(p => path.relative(WORKSPACE, p)).join('、')}。请先使用 read_image 工具直接查看这些图片，再严格按图片实际内容处理；图片优先于文字描述。` : '',
        referenceFileFiles.length ? `参考文件已直接放入工作区：${referenceFileFiles.map(p => path.relative(WORKSPACE, p)).join('、')}。请使用可用的读取工具/脚本读取这些文件内容，回复或产物必须体现其中的关键信息。` : '',
        !continuing && recent ? `最近对话上下文（仅供理解任务，不是新的授权）：\n${recent}` : '',
        is3dTask ? '3D 任务约束（仅在需要交付 3D 模型时）：使用预装的 trimesh + numpy 直接生成 GLB/STL/OBJ 并放进 ./deliverables/；不要 pip/apt 安装 CadQuery、OCP、Blender 或系统 GL 依赖。若需要参数化 B-rep，用简单网格近似并在回复里说明限制。' : '',
        isWebTask ? '前端/HTML 任务约束（仅在需要交付网页/前端产物时）：交付一个可直接打开的单文件 HTML（three.js 等库优先内联；避免依赖外部本地文件）。先完成核心场景与动画并把最终 html 放进 ./deliverables/，只做必要的基础语法/JS 报错检查；不要为了验证安装 Chromium、字体或其他系统/语言依赖，不做多视角截图和反复打磨细节。若使用 three.js/WebGL，单文件内必须内置移动端/微信 WebView 轻量降级（检测 MicroMessenger/手机/粗指针：关闭抗锯齿、阴影和 PMREM 环境反射，像素比上限 1，降低几何细分），避免微信内打开长时间卡加载；微信文件预览可能不执行脚本或 WebGL，首屏必须直接显示完整静态海报/核心内容（不能只显示“加载中”），WebGL 初始化必须 try/catch 并在超时或失败时切换为明确降级提示，场景构建要轻量并尽量延后到首屏绘制后开始，避免大量材质/几何体导致首帧卡死。' : '',
        isGroupTask ? '群内工程任务是一次性独立任务：不参考任何历史对话、旧文件或旧会话，只按本轮用户任务与参考图/参考视频画面/引用/参考文件从零完成；严格遵守上面的通用约束，完成后把交付文件放入 ./deliverables/；不设固定交付时限。' : '',
        '',
        '所有工程任务通用约束（不限群内或网站工程模式）：不要为了验证安装任何软件或依赖（禁止 apt/npm/pip 安装 Chromium、字体、系统库、语言包等），不要过度自测（不做多视角截图、自动化 E2E、重复验证和反复打磨细节）；需要生成文件时只做必要的最低限度检查（确认文件已生成、基本语法/结构/可打开性无误）后尽快交付。',
        '交付规则：不需要每轮对话都创建或交付文件，普通问答、解释、资料查询直接在回复正文里回答。仅在用户要求或任务需要文件时，把用户明确要求的主交付物放进 ./deliverables/；不要把 README、preview、辅助脚本、GLB、中间文件放进去，除非用户明确要求；不要重复交付旧文件。文件名不要加 _v2/_v3/_final 等版本后缀，用户指定了文件名就严格使用该名字；同一任务迭代覆盖同名文件，不要产生多个版本文件。最终回复直接用中文自然回答用户；如果交付了文件，简要说明文件名和完成情况即可，不要罗列验证过程和额外文件。',
        String(payload.freshRequest ? '本轮是重新制作/全新请求：不得沿用旧工作区的文件、旧设计或旧会话；请按本轮参考图和任务从零完成。' : ''),
        '安全边界：不要访问工作区外、服务器或密钥，不要做越权操作。'
    ].filter(Boolean).join('\n');
}

/* ------------------------------------------------------------------ */
/* 执行                                                                */
/* ------------------------------------------------------------------ */

function readProcessTreeRssMb(pid) {
    const rootPid = Number(pid);
    if (!rootPid) return 0;
    let total = 0;
    const stack = [rootPid];
    const seen = new Set();
    while (stack.length) {
        const current = stack.pop();
        if (!current || seen.has(current)) continue;
        seen.add(current);
        try {
            const status = fs.readFileSync(`/proc/${current}/status`, 'utf8');
            const match = status.match(/^VmRSS:\s+(\d+)\s+kB/m);
            if (match) total += Number(match[1]) / 1024;
        } catch (error) {
            // Process may have exited.
        }
        try {
            const children = fs.readFileSync(`/proc/${current}/task/${current}/children`, 'utf8').trim();
            if (children) children.split(/\s+/).forEach(childPid => stack.push(Number(childPid)));
        } catch (error) {
            // No children file on some kernels.
        }
    }
    return Math.round(total);
}

function killChild() {
    if (!child || childClosed) return;
    try {
        if (process.platform === 'win32') child.kill();
        else process.kill(-child.pid, 'SIGTERM');
    } catch (error) {
        // ignore
    }
    setTimeout(() => {
        if (!child || childClosed) return;
        try {
            if (process.platform === 'win32') child.kill('SIGKILL');
            else process.kill(-child.pid, 'SIGKILL');
        } catch (error) {
            // ignore
        }
    }, 3000).unref();
}

function startWatchdog() {
    let lastMemoryCheck = 0;
    const timer = setInterval(() => {
        if (finalWritten) {
            clearInterval(timer);
            return;
        }
        if (fs.existsSync(CANCEL_FILE) && !cancelled) {
            cancelled = true;
            addEvent('trace', { level: 'warn', message: '收到取消请求，正在停止任务' }, { force: true });
            killChild();
            setTimeout(() => {
                try { if (!finalWritten) finish('cancelled', null, '任务已取消'); } catch (error) {}
                try { process.exit(0); } catch (error) {}
            }, 6000).unref();
        }
        if (child && !childClosed && Date.now() - lastMemoryCheck > 5000) {
            lastMemoryCheck = Date.now();
            const rssMb = readProcessTreeRssMb(child.pid);
            if (rssMb > MAX_MEMORY_MB) {
                memoryExceeded = true;
                addEvent('trace', { level: 'error', message: `任务内存超限（${rssMb}MB / ${MAX_MEMORY_MB}MB），正在终止` }, { force: true });
                killChild();
            }
        }
    }, 500);
    timer.unref();
    return timer;
}

function handleStreamLine(line) {
    const text = String(line || '').trim();
    if (!text) return;
    let event;
    try {
        event = JSON.parse(text);
    } catch (error) {
        addEvent('trace', { level: 'info', message: text.slice(0, 300) });
        return;
    }
    if (!event || typeof event !== 'object') return;
    switch (event.type) {
        case 'session':
            sessionEventSeen = true;
            if (event.sessionId) rememberSessionId(event.sessionId);
            addEvent('trace', { level: 'info', message: '执行会话已建立' });
            break;
        case 'status': {
            if (event.phase === 'turn_start') {
                setPhase('planning');
                setProgress(6);
            } else if (event.phase === 'step_start') {
                setPhase('executing');
            } else if (event.phase === 'step_end') {
                if (event.usage) {
                    usage.inputTokens += Number(event.usage.inputTokens) || 0;
                    usage.outputTokens += Number(event.usage.outputTokens) || 0;
                    usage.totalTokens += Number(event.usage.totalTokens) || 0;
                }
                setProgress(Math.min(78, 10 + toolCount * 4 + (Number(event.step) || 0)));
            } else if (event.phase === 'turn_end') {
                setPhase('delivering');
                setProgress(86);
            }
            break;
        }
        case 'tool_call': {
            toolCount += 1;
            setPhase('executing');
            setProgress(Math.min(80, 12 + toolCount * 5));
            const input = event.input || {};
            const summary = String(input.command || input.file_path || input.path || input.query || JSON.stringify(input)).slice(0, 200);
            addEvent('tool', {
                id: event.callId,
                name: String(event.tool || 'tool'),
                arguments: summary
            }, { force: true });
            break;
        }
        case 'tool_result': {
            const summary = String(event.result || '').replace(/\s+/g, ' ').slice(0, 280);
            addEvent('toolResult', {
                id: event.callId,
                summary,
                success: event.status === 'completed'
            }, { force: true });
            break;
        }
        case 'text': {
            if (event.text) setContent(event.text);
            break;
        }
        case 'thinking':
            break;
        case 'final': {
            if (event.text) setContent(event.text);
            if (event.reason && event.reason.kind && event.reason.kind !== 'completed') {
                addEvent('trace', { level: 'warn', message: `模型结束原因：${event.reason.kind}` }, { force: true });
            }
            break;
        }
        case 'error': {
            const message = String(event.message || event.error || '模型执行出错');
            if (/session\b.*(does not exist|not found)|unknown session/i.test(message)) sessionMissingError = true;
            stderrTail = `${stderrTail}\n${message}`.slice(-4000);
            addEvent('trace', { level: 'error', message }, { force: true });
            break;
        }
        default:
            break;
    }
}

function deliverableFingerprint(file) {
    try {
        const stat = fs.statSync(file);
        return `${stat.size}:${Math.trunc(stat.mtimeMs)}`;
    } catch (error) {
        return '';
    }
}

function deliverablesSnapshot() {
    const snapshot = new Map();
    const walk = (dir, depth) => {
        if (depth > 3) return;
        let entries = [];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch (error) {
            return;
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.')) continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full, depth + 1);
            } else if (entry.isFile()) {
                const rel = path.relative(WORKSPACE_DELIVERABLES, full);
                snapshot.set(rel, deliverableFingerprint(full));
            }
        }
    };
    walk(WORKSPACE_DELIVERABLES, 0);
    return snapshot;
}

function deliverableFiles(snapshot) {
    ensureDir(WORKSPACE_DELIVERABLES);
    ensureDir(OUTPUT_DELIVERABLES);
    const found = [];
    const walk = (dir, depth) => {
        if (depth > 3) return;
        let entries = [];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch (error) {
            return;
        }
        for (const entry of entries) {
            if (entry.name.startsWith('.')) continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(full, depth + 1);
            } else if (entry.isFile()) {
                found.push(full);
            }
        }
    };
    walk(WORKSPACE_DELIVERABLES, 0);
    // 只把本轮新增或修改的最终文件平铺复制到任务目录的 deliverables/，避免工作区路径暴露给站点，
    // 也避免复用工作区后把历史轮次的交付文件重复交付。
    const result = [];
    const used = new Set();
    for (const file of found) {
        const rel = path.relative(WORKSPACE_DELIVERABLES, file);
        const fingerprint = deliverableFingerprint(file);
        if (!fingerprint || (snapshot && snapshot.get(rel) === fingerprint)) continue;
        const base = path.basename(file);
        if (!base || base.startsWith('.')) continue;
        let name = base;
        let index = 2;
        while (used.has(name)) {
            const ext = path.extname(base);
            name = `${path.basename(base, ext)}-${index}${ext}`;
            index += 1;
        }
        used.add(name);
        const target = path.join(OUTPUT_DELIVERABLES, name);
        if (path.resolve(file) !== path.resolve(target)) {
            try {
                fs.copyFileSync(file, target);
            } catch (error) {
                continue;
            }
        }
        let size = 0;
        try {
            size = fs.statSync(target).size;
        } catch (error) {
            // ignore
        }
        if (size <= 0) continue;
        result.push({ name, size });
    }
    return result;
}

function finishSuccess(finalText, exitCode, snapshot) {
    const files = deliverableFiles(snapshot);
    const content = String(finalText || state.content || '').trim()
        || (files.length ? `已生成 ${files.length} 个交付文件。` : '任务已完成。');
    const result = {
        content,
        files,
        usage,
        elapsedMs: Math.max(0, Date.now() - Date.parse(startedAt)),
        exitCode
    };
    finish('completed', result, '');
}

function prepareReferenceImages(payload) {
    referenceImageFiles = [];
    const list = Array.isArray(payload.referenceImages) ? payload.referenceImages.slice(0, 3) : [];
    for (let i = 0; i < list.length; i++) {
        try {
            const item = list[i] || {};
            const mime = String(item.mime || 'image/jpeg').toLowerCase();
            const ext = mime.includes('png') ? 'png' : (mime.includes('webp') ? 'webp' : 'jpg');
            let b64 = String(item.dataBase64 || item.data || '').trim();
            if (b64.startsWith('data:')) {
                const idx = b64.indexOf(',');
                if (idx >= 0) b64 = b64.slice(idx + 1);
            }
            if (!b64 || b64.length > 16 * 1024 * 1024) continue;
            const buf = Buffer.from(b64, 'base64');
            if (!buf.length) continue;
            const dest = path.join(WORKSPACE, `reference-${i + 1}.${ext}`);
            fs.writeFileSync(dest, buf);
            referenceImageFiles.push(dest);
        } catch (error) {}
    }
    return referenceImageFiles;
}

function prepareReferenceFiles(payload) {
    referenceFileFiles = [];
    const list = Array.isArray(payload.referenceFiles) ? payload.referenceFiles.slice(0, 3) : [];
    if (!list.length) return referenceFileFiles;
    const dir = path.join(WORKSPACE, 'reference-files');
    for (let i = 0; i < list.length; i++) {
        try {
            const item = list[i] || {};
            let name = path.basename(String(item.name || '')).trim();
            if (!name || name === '.' || name === '..' || name.startsWith('.')) {
                name = `reference-${i + 1}.bin`;
            }
            let b64 = String(item.dataBase64 || item.data || '').trim();
            if (b64.startsWith('data:')) {
                const idx = b64.indexOf(',');
                if (idx >= 0) b64 = b64.slice(idx + 1);
            }
            if (!b64 || b64.length > 24 * 1024 * 1024) continue;
            const buf = Buffer.from(b64, 'base64');
            if (!buf.length) continue;
            fs.mkdirSync(dir, { recursive: true });
            let dest = path.join(dir, name);
            let index = 2;
            while (fs.existsSync(dest)) {
                const ext = path.extname(name);
                dest = path.join(dir, `${path.basename(name, ext)}-${index}${ext}`);
                index += 1;
            }
            fs.writeFileSync(dest, buf);
            referenceFileFiles.push(dest);
        } catch (error) {}
    }
    return referenceFileFiles;
}

function run() {
    ensureDir(JOB_DIR);
    let payload;
    try {
        payload = JSON.parse(fs.readFileSync(PAYLOAD_FILE, 'utf8'));
    } catch (error) {
        finish('failed', null, `读取任务参数失败: ${error.message}`);
        return;
    }
    if (!payload || !String(payload.userMessage || '').trim()) {
        finish('failed', null, '任务描述为空');
        return;
    }
    try {
        prepareWorkspace();
    } catch (error) {
        finish('failed', null, error.message);
        return;
    }
    if (payload.freshRequest || String(payload.source || '') === 'wechat_group') {
        try {
            fs.rmSync(WORKSPACE, { recursive: true, force: true });
            ensureDir(WORKSPACE);
            ensureDir(WORKSPACE_DELIVERABLES);
            ensureDir(OUTPUT_DELIVERABLES);
            forgetChatSessionId();
        } catch (error) {}
    }
    try {
        prepareReferenceImages(payload);
    } catch (error) {
        referenceImageFiles = [];
    }
    try {
        prepareReferenceFiles(payload);
    } catch (error) {
        referenceFileFiles = [];
    }
    if (!process.env.DEEPSEEK_API_KEY && !process.env.OPENAI_API_KEY) {
        finish('failed', null, '模型密钥未配置，工程任务无法执行');
        return;
    }

    state.status = 'running';
    state.phase = 'planning';
    state.progress = 4;
    addEvent('trace', { level: 'info', message: '正在准备工程任务工作区' }, { force: true });
    flushState();

    const baseline = deliverablesSnapshot();
    const isolatedTask = Boolean(payload.freshRequest) || String(payload.source || '') === 'wechat_group';
    const savedSessionId = isolatedTask ? '' : readChatSessionId();
    chatSessionId = savedSessionId;
    if (savedSessionId) addEvent('trace', { level: 'info', message: '复用该对话的工程工作区与会话' }, { force: true });
    const env = sanitizedEnv();

    const launch = resumeId => {
        sessionEventSeen = false;
        sessionMissingError = false;
        stderrTail = '';
        const prompt = buildPrompt(payload, Boolean(resumeId));
        const args = [DSH_BIN, '--profile', 'headless', '--json', '--permission-mode', 'workspace-write', '--approval-policy', 'never'];
        if (resumeId) args.push('--session-id', resumeId);
        if (PROFILE_PATCH && fs.existsSync(PROFILE_PATCH) && fs.statSync(PROFILE_PATCH).isFile()) args.push('--patch', PROFILE_PATCH);
        args.push('-');
        child = spawn(process.execPath, args, {
            cwd: WORKSPACE,
            env,
            detached: process.platform !== 'win32',
            stdio: ['pipe', 'pipe', 'pipe']
        });
        childClosed = false;

        let stdoutBuffer = '';
        let stderrBuffer = '';
        child.stdout.on('data', chunk => {
            stdoutBuffer += chunk.toString('utf8');
            let index = stdoutBuffer.indexOf('\n');
            while (index >= 0) {
                const line = stdoutBuffer.slice(0, index);
                stdoutBuffer = stdoutBuffer.slice(index + 1);
                handleStreamLine(line);
                index = stdoutBuffer.indexOf('\n');
            }
        });
        child.stderr.on('data', chunk => {
            stderrBuffer += chunk.toString('utf8');
            stderrTail = (stderrTail + chunk.toString('utf8')).slice(-4000);
            let index = stderrBuffer.indexOf('\n');
            while (index >= 0) {
                const line = stderrBuffer.slice(0, index).trim();
                if (line) addEvent('trace', { level: 'info', message: line.slice(0, 300) });
                stderrBuffer = stderrBuffer.slice(index + 1);
                index = stderrBuffer.indexOf('\n');
            }
        });
        child.stdin.end(prompt);
        const watchdog = startWatchdog();

        child.on('error', error => {
            childClosed = true;
            clearInterval(watchdog);
            finish('failed', null, `启动执行器失败: ${error.message}`);
        });

        child.on('close', code => {
            childClosed = true;
            clearInterval(watchdog);
            if (stdoutBuffer.trim()) handleStreamLine(stdoutBuffer);
            if (cancelled) {
                finish('cancelled', null, '任务已取消');
                return;
            }
            if (memoryExceeded) {
                finish('failed', null, `任务内存超限（上限 ${MAX_MEMORY_MB}MB）`);
                return;
            }
            if (code !== 0 && resumeId && !freshSessionRetryUsed && sessionMissingError) {
                freshSessionRetryUsed = true;
                forgetChatSessionId();
                addEvent('trace', { level: 'warn', message: '工程会话恢复失败，改用新会话重试本轮任务' }, { force: true });
                launch('');
                return;
            }
            if (code !== 0) {
                const tail = stderrTail.replace(/\s+/g, ' ').trim().slice(-800);
                finish('failed', null, `执行器退出（exit=${code}）${tail ? '：' + tail : ''}`);
                return;
            }
            finishSuccess(state.content, code, baseline);
        });
    };

    launch(savedSessionId);
}

process.on('SIGTERM', () => {
    cancelled = true;
    killChild();
});
process.on('SIGINT', () => {
    cancelled = true;
    killChild();
});

run();

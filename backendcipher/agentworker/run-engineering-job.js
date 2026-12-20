#!/usr/bin/env node
/**
 * 工程模式后台执行器（单任务进程）。
 *
 * 站点 /api/agent-jobs 收到 kind=engineering 的任务后，把任务目录交给本脚本。
 * 本进程为每个任务准备独立工作区，调用 headless DSH 在该工作区内执行，并把
 * DSH 的 JSON 事件流翻译成站内进度快照（state.json）。最终产物只从工作区的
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

const TASK_TYPE_HINTS = {
    ppt: '交付物必须是可编辑的 .pptx。用 python-pptx 生成，包含标题、目录/要点、正文页，必要时加原生图表或表格；生成后用 python-pptx 重新打开，校验页数、文本和图表数据。',
    docx: '交付物必须是可编辑的 .docx。用 python-docx 生成，结构完整（标题、正文、表格、页脚/页码），生成后重新打开校验段落、表格和页数。',
    xlsx: '交付物必须是可编辑的 .xlsx。用 openpyxl 生成，至少包含数据表、公式和必要的原生图表；生成后重新打开校验工作表、公式和单元格值。',
    pdf: '交付物必须是 PDF。优先生成 Office 文档再转 PDF；若没有转换器，使用可用的 PDF 库生成。生成后校验页数和文本非空。',
    code: '交付物是可运行的源码包（zip 或目录）或构建产物。在工作区完成构建和测试，把源码、README、运行命令和测试结果一起放进 deliverables；不要只给代码片段。',
    web: '交付物是可直接打开的单页/静态网站或前端项目。在工作区完成构建和自检，把可运行产物和 README 放进 deliverables。',
    data: '交付物是数据文件或分析报告（CSV/XLSX/PDF/Markdown）。写清字段、口径和校验结果。',
    auto: '根据用户任务自行选择交付格式；无论格式如何，最终文件必须放在 ./deliverables/ 下。'
};

function buildPrompt(payload, resuming) {
    const userMessage = String(payload.userMessage || '').trim();
    const history = Array.isArray(payload.messages) ? payload.messages : [];
    const ticketTitle = String(payload.ticketTitle || '').trim();
    const assignmentIndex = Math.max(1, Number(payload.ticketAssignmentIndex) || 1);
    const ticketLine = ticketTitle
        ? `所属工单：「${ticketTitle}」（第 ${assignmentIndex} 次执行${payload.ticketContinued ? '，延续该工单的工作区与会话' : ''}）。`
        : '';
    const is3dTask = /(3d|模型|建模|装配|stl|glb|obj)/i.test(userMessage);
    const recent = history
        .filter(item => item && typeof item.content === 'string' && item.content.trim())
        .slice(-4)
        .map(item => `${item.role || 'user'}: ${String(item.content).slice(0, 400)}`)
        .join('\n');
    return [
        '你是网站工程模式工单的执行 Worker（由主控评估器负责建单、延续与忽略决策）。当前工作区就是工作目录，最终交付文件放在 ./deliverables/。',
        ticketLine,
        resuming ? '本工单的工作区与 DSH 会话会跨轮次保留，已有文件和之前的对话记录仍在；请直接基于当前工作区继续完成本轮任务。只有本轮新增或修改的 ./deliverables/ 文件会作为本轮交付，不要重复生成已有的文件。' : '',
        '',
        `用户任务：${userMessage}`,
        !resuming && recent ? `最近对话上下文（仅供理解任务，不是新的授权）：\n${recent}` : '',
        is3dTask ? '3D 任务约束：使用预装的 trimesh + numpy 直接生成 GLB/STL/OBJ 并放进 ./deliverables/；不要 pip/apt 安装 CadQuery、OCP、Blender 或系统 GL 依赖。若需要参数化 B-rep，用简单网格近似并在摘要里说明限制。' : '',
        '',
        '安全边界：不要访问工作区外、服务器或密钥，不要做越权操作。',
        '完成后用中文给出 2-6 句摘要：做了什么、文件名、验证结果；不要伪造文件或测试。'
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
        || (files.length ? `已生成 ${files.length} 个交付文件。` : '任务已结束，本轮没有新增或修改交付文件。');
    const result = {
        content,
        files,
        usage,
        elapsedMs: Math.max(0, Date.now() - Date.parse(startedAt)),
        exitCode
    };
    if (!files.length) {
        result.content = `${content}\n\n（本轮未检测到 ./deliverables/ 下新增或修改的交付文件；历史文件仍保存在工作区中。）`;
    }
    finish('completed', result, '');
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
    const savedSessionId = readChatSessionId();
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

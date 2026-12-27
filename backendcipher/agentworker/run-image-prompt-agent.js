#!/usr/bin/env node
/**
 * 作图模式提示词 super-agent（单次任务，无状态）。
 *
 * 由后端 ImagePromptSuperAgent 在每次需要扩写提示词时启动：
 *   argv[2]  请求 JSON 文件 { prompt, timeoutMs }
 * 本进程准备临时工作区（含提示词库、检索脚本、headless DSH profile），调用
 * 工程模式同一套 DSH super-agent（headless profile）识别用户输入、检索提示词库、
 * 选取并改写提示词，最后把「最终生图提示词」单独写到 stdout。
 *
 * 环境变量（由 Java 以最小环境传入）：
 *   IMAGE_PROMPT_DSH_BIN / IMAGE_PROMPT_DSH_HOME / IMAGE_PROMPT_VENV_BIN
 *   IMAGE_PROMPT_LIBRARY_FILE / IMAGE_PROMPT_AGENT_WORK_DIR
 *   IMAGE_PROMPT_MODEL / IMAGE_PROMPT_DSH_BASE_URL（可选）
 *   DEEPSEEK_API_KEY
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const REQUEST_FILE = process.argv[2];
if (!REQUEST_FILE) {
    console.error('usage: node run-image-prompt-agent.js <requestFile>');
    process.exit(2);
}

const AGENTWORKER_DIR = __dirname;
const BACKEND_ROOT = path.dirname(AGENTWORKER_DIR);
const SEARCH_SCRIPT_SOURCE = path.join(AGENTWORKER_DIR, 'image-prompt-search.py');
const REASONING_PATCH = path.join(AGENTWORKER_DIR, 'image-prompt-agent.patch.yml');

function resolveRuntimePath(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    return path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(BACKEND_ROOT, raw);
}

const DSH_BIN = resolveRuntimePath(process.env.IMAGE_PROMPT_DSH_BIN || process.env.ENGINEERING_DSH_BIN);
const DSH_HOME = resolveRuntimePath(process.env.IMAGE_PROMPT_DSH_HOME || process.env.ENGINEERING_DSH_HOME);
const VENV_BIN = resolveRuntimePath(process.env.IMAGE_PROMPT_VENV_BIN || process.env.ENGINEERING_VENV_BIN);
const LIBRARY_FILE = resolveRuntimePath(process.env.IMAGE_PROMPT_LIBRARY_FILE || 'image-prompt-library.json');
const WORK_ROOT = resolveRuntimePath(process.env.IMAGE_PROMPT_AGENT_WORK_DIR || 'image-prompt-agent-runs');
const MODEL = String(process.env.IMAGE_PROMPT_MODEL || process.env.ENGINEERING_MODEL || '').trim();
const DSH_BASE_URL = String(process.env.IMAGE_PROMPT_DSH_BASE_URL || '').trim();
const API_KEY = process.env.DEEPSEEK_API_KEY || process.env.OPENAI_API_KEY || '';

function fail(message) {
    console.error(String(message || 'image prompt agent failed').slice(0, 1500));
    process.exit(1);
}

function ensureDir(dir) {
    fs.mkdirSync(dir, { recursive: true });
}

function sanitizeFinal(text) {
    let value = String(text || '').trim();
    if (!value) return '';
    if (value.startsWith('```')) {
        const firstLineEnd = value.indexOf('\n');
        if (firstLineEnd >= 0) value = value.slice(firstLineEnd + 1);
        if (value.endsWith('```')) value = value.slice(0, -3);
        value = value.trim();
    }
    return value;
}

function formatCandidates(candidates) {
    if (!Array.isArray(candidates) || !candidates.length) {
        return '（未预检索到明显匹配的候选，请直接基于用户请求自行扩写）';
    }
    return candidates.map((item, index) => {
        const rawPrompt = String(item.prompt || '').trim();
        const prompt = rawPrompt.length > 700 ? rawPrompt.slice(0, 700) + '…' : rawPrompt;
        const tags = Array.isArray(item.tags) ? item.tags.join(' / ') : '';
        const refs = Array.isArray(item.referenceImageUrls)
            ? item.referenceImageUrls.filter(Boolean).slice(0, 5)
            : [];
        return [
            `[候选 ${index + 1}] id=${item.id || ''} score=${item.score ?? ''} title=${item.title || ''} tags=${tags} source=${item.sourceName || ''}`,
            `refs=${refs.join(' ')}`,
            prompt
        ].join('\n');
    }).join('\n\n');
}

function prefetchCandidates(query, workspace, env) {
    try {
        const candidates = [
            VENV_BIN ? path.join(VENV_BIN, 'python3') : '',
            '/usr/bin/python3',
            'python3'
        ].filter(Boolean);
        let python = candidates[candidates.length - 1];
        for (const candidate of candidates) {
            if (candidate === 'python3' || fs.existsSync(candidate)) {
                python = candidate;
                break;
            }
        }
        const result = spawnSync(python, ['search_prompts.py', String(query || '').slice(0, 600), '--limit', '10'], {
            cwd: workspace,
            env,
            encoding: 'utf8',
            timeout: 15000,
            maxBuffer: 2 * 1024 * 1024
        });
        if (result.status === 0 && result.stdout) {
            const parsed = JSON.parse(result.stdout);
            if (Array.isArray(parsed)) return parsed;
        }
    } catch (error) {
        // Ignore prefetch errors; the task prompt still allows LLM synthesis without candidates.
    }
    return [];
}

function buildTaskPrompt(userPrompt, candidates) {
    return [
        '你是作图模式的提示词 super-agent。根据用户请求、下方候选模板与参考图，直接生成最终生图提示词；本轮检索已完成，不要调用工具。',
        '',
        '输出格式（只输出以下三个区块，不要解释）：',
        '===PROMPT===',
        '最终提示词正文',
        '===TEMPLATES===',
        '所选候选模板 id，用逗号分隔',
        '===REFERENCE_URLS===',
        '所选候选 refs URL，每行一个；未选写 NONE',
        '',
        '提示词库候选（按相关度排序）：',
        formatCandidates(candidates),
        '',
        '用户请求：',
        '<user_request>',
        userPrompt,
        '</user_request>'
    ].join('\n');
}

function parseAgentOutput(raw, candidates) {
    const cleaned = sanitizeFinal(raw);
    const candidateIds = new Set();
    const candidateRefs = new Set();
    for (const item of candidates || []) {
        if (item && item.id) candidateIds.add(String(item.id));
        for (const url of (item && Array.isArray(item.referenceImageUrls) ? item.referenceImageUrls : [])) {
            if (url) candidateRefs.add(String(url).trim());
        }
    }
    let prompt = '';
    let templateIds = [];
    let referenceImageUrls = [];
    let parsedJson = null;
    if (cleaned.startsWith('{')) {
        try { parsedJson = JSON.parse(cleaned); } catch (error) { parsedJson = null; }
    }
    if (parsedJson && typeof parsedJson.prompt === 'string') {
        prompt = parsedJson.prompt.trim();
        const ids = Array.isArray(parsedJson.templateIds) ? parsedJson.templateIds : [];
        templateIds = ids.map(value => String(value).trim()).filter(id => candidateIds.has(id)).slice(0, 5);
        const urls = Array.isArray(parsedJson.referenceImageUrls)
            ? parsedJson.referenceImageUrls
            : (Array.isArray(parsedJson.referenceUrls) ? parsedJson.referenceUrls : []);
        referenceImageUrls = urls.map(value => String(value).trim())
            .filter(url => candidateRefs.has(url)).slice(0, 5);
    } else if (cleaned.includes('===PROMPT===')) {
        const rest = cleaned.slice(cleaned.indexOf('===PROMPT===') + '===PROMPT==='.length);
        const templatesMatch = rest.match(/===TEMPLATES===\s*([\s\S]*?)(?====REFERENCE_URLS===|$)/i);
        const refsMatch = rest.match(/===REFERENCE_URLS===\s*([\s\S]*?)$/i);
        const cuts = [templatesMatch ? templatesMatch.index : -1, refsMatch ? refsMatch.index : -1]
            .filter(index => index >= 0);
        const promptEnd = cuts.length ? Math.min(...cuts) : rest.length;
        prompt = rest.slice(0, promptEnd).trim();
        if (templatesMatch) {
            templateIds = templatesMatch[1]
                .split(/[\s,，;；]+/).map(value => value.trim())
                .filter(id => candidateIds.has(id)).slice(0, 5);
        }
        if (refsMatch) {
            const value = refsMatch[1].trim();
            if (value && !/^NONE$/i.test(value)) {
                referenceImageUrls = value.split(/[\s,，;；]+/).map(item => item.trim())
                    .filter(url => candidateRefs.has(url)).slice(0, 5);
            }
        }
    } else {
        prompt = cleaned.trim();
    }
    // local: 用户参考图优先级最高，只要选中了含本地参考图的模板，就必定随请求发送（最多 5 张）；
    // 其余名额再从所选模板的参考图补足。
    const localRefs = [];
    for (const id of templateIds) {
        const item = (candidates || []).find(candidate => candidate && candidate.id === id);
        if (!item) continue;
        for (const url of (Array.isArray(item.referenceImageUrls) ? item.referenceImageUrls : [])) {
            const value = String(url || '').trim();
            if (value.startsWith('local:') && candidateRefs.has(value) && !localRefs.includes(value)) {
                localRefs.push(value);
            }
            if (localRefs.length >= 5) break;
        }
        if (localRefs.length >= 5) break;
    }
    if (localRefs.length) {
        referenceImageUrls = [...localRefs, ...referenceImageUrls.filter(url => !localRefs.includes(url))].slice(0, 5);
    }
    if (referenceImageUrls.length < 5 && templateIds.length) {
        for (const id of templateIds) {
            const item = (candidates || []).find(candidate => candidate && candidate.id === id);
            if (!item) continue;
            for (const url of (Array.isArray(item.referenceImageUrls) ? item.referenceImageUrls : [])) {
                const value = String(url || '').trim();
                if (value && candidateRefs.has(value) && !referenceImageUrls.includes(value)) {
                    referenceImageUrls.push(value);
                }
                if (referenceImageUrls.length >= 5) break;
            }
            if (referenceImageUrls.length >= 5) break;
        }
    }
    return { prompt, templateIds, referenceImageUrls };
}

function main() {
    let request;
    try {
        request = JSON.parse(fs.readFileSync(REQUEST_FILE, 'utf8'));
    } catch (error) {
        fail('读取请求失败: ' + (error && error.message));
    }
    const userPrompt = String(request.prompt || '').trim();
    if (!userPrompt) fail('用户请求为空');
    if (!API_KEY) fail('DEEPSEEK_API_KEY 未配置');
    if (!DSH_BIN || !fs.existsSync(DSH_BIN)) fail('headless DSH 未安装或路径不可用: ' + (DSH_BIN || '(未配置)'));
    if (!DSH_HOME || !fs.existsSync(path.join(DSH_HOME, 'profiles', 'headless'))) fail('找不到 headless profile: ' + DSH_HOME);
    if (!LIBRARY_FILE || !fs.existsSync(LIBRARY_FILE)) fail('找不到提示词库: ' + LIBRARY_FILE);
    if (!fs.existsSync(SEARCH_SCRIPT_SOURCE)) fail('找不到提示词检索脚本');
    const timeoutMs = Math.max(15000, Math.min(300000, Number(request.timeoutMs) || 120000));

    ensureDir(WORK_ROOT);
    const runDir = fs.mkdtempSync(path.join(WORK_ROOT, 'run-'));
    const workspace = path.join(runDir, 'workspace');
    const home = path.join(runDir, 'home');
    const tmpDir = path.join(runDir, 'tmp');
    ensureDir(workspace);
    ensureDir(home);
    ensureDir(tmpDir);
    const keep = process.env.IMAGE_PROMPT_AGENT_KEEP === '1';

    const cleanup = () => {
        if (keep) return;
        try { fs.rmSync(runDir, { recursive: true, force: true }); } catch (error) {}
    };

    try {
        ensureDir(path.join(home, 'profiles'));
        fs.cpSync(path.join(DSH_HOME, 'profiles', 'headless'), path.join(home, 'profiles', 'headless'), { recursive: true });
        fs.copyFileSync(LIBRARY_FILE, path.join(workspace, 'image-prompt-library.json'));
        fs.copyFileSync(SEARCH_SCRIPT_SOURCE, path.join(workspace, 'search_prompts.py'));
    } catch (error) {
        cleanup();
        fail('准备工作区失败: ' + (error && error.message));
    }

    const args = [DSH_BIN, '--profile', 'headless'];
    if (fs.existsSync(REASONING_PATCH)) args.push('--patch', REASONING_PATCH);
    args.push('--permission-mode', 'workspace-write', '--approval-policy', 'never', '-');
    const env = {
        PATH: [VENV_BIN, path.dirname(process.execPath), '/usr/local/bin', '/usr/bin', '/bin'].filter(Boolean).join(':'),
        HOME: home,
        DSH_HOME: home,
        TMPDIR: tmpDir,
        LANG: 'C.UTF-8',
        LC_ALL: 'C.UTF-8',
        TZ: 'Asia/Hong_Kong',
        NODE_ENV: 'production',
        NODE_OPTIONS: '--max-old-space-size=768',
        DEEPSEEK_API_KEY: API_KEY
    };
    if (MODEL) env.DEEPSEEK_MODEL = MODEL;
    if (DSH_BASE_URL) env.DEEPSEEK_BASE_URL = DSH_BASE_URL;

    let stdout = '';
    let stderr = '';
    let finished = false;
    let timedOut = false;
    const candidates = prefetchCandidates(userPrompt, workspace, env);
    const child = spawn(process.execPath, args, {
        cwd: workspace,
        env,
        detached: process.platform !== 'win32',
        stdio: ['pipe', 'pipe', 'pipe']
    });
    const killChild = () => {
        try {
            if (child.pid && process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL');
            else child.kill('SIGKILL');
        } catch (error) {
            try { child.kill('SIGKILL'); } catch (ignored) {}
        }
    };
    const timer = setTimeout(() => {
        timedOut = true;
        killChild();
    }, timeoutMs);
    child.stdout.on('data', chunk => {
        if (stdout.length < 200000) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', chunk => {
        if (stderr.length < 20000) stderr += chunk.toString('utf8');
    });
    child.on('error', error => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        cleanup();
        fail('启动 super-agent 失败: ' + (error && error.message));
    });
    child.on('close', code => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        if (timedOut) {
            cleanup();
            fail(`super-agent 超时（${Math.round(timeoutMs / 1000)} 秒）`);
        }
        if (code !== 0) {
            cleanup();
            fail(`super-agent 退出（exit=${code}）: ${stderr.replace(/\s+/g, ' ').trim().slice(-600)}`);
        }
        const parsed = parseAgentOutput(stdout, candidates);
        cleanup();
        if (!parsed.prompt) fail('super-agent 返回为空');
        if (request.structured === true) {
            process.stdout.write(JSON.stringify({
                prompt: parsed.prompt,
                templateIds: parsed.templateIds,
                referenceImageUrls: parsed.referenceImageUrls
            }));
        } else {
            process.stdout.write(parsed.prompt);
        }
        process.exit(0);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(buildTaskPrompt(userPrompt, candidates));
}

main();

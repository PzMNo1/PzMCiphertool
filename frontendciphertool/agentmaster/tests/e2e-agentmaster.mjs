/**
 * Agentmaster circuit E2E regression suite.
 *
 * Run from a machine with Playwright installed:
 *   PLAYWRIGHT_ROOT=/path/to/project-with-playwright-core \
 *   CHROMIUM_PATH=/path/to/chrome-headless-shell \
 *   LIVE_URL=https://www.paomian233.com/ \
 *   node frontendciphertool/agentmaster/tests/e2e-agentmaster.mjs
 *
 * The chat API is mocked with deterministic SSE streams so the suite tests the
 * real page, real tool execution, real CircuitJS import and real DOM behavior.
 */
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(process.env.PLAYWRIGHT_ROOT ? path.join(process.env.PLAYWRIGHT_ROOT, 'package.json') : import.meta.url);
const { chromium } = require('playwright-core');
const builder = require(path.resolve(here, '../../electronic/circuit_builder.js'));

const LIVE_URL = process.env.LIVE_URL || 'https://www.paomian233.com/';
const CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/srv/wxbot/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell';

function sse(delta, done = false) {
  let out = `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`;
  if (done) out += 'data: [DONE]\n\n';
  return out;
}
function toolCall(id, args) {
  return sse({ tool_calls: [{ index: 0, id, type: 'function', function: { name: 'ui_action', arguments: JSON.stringify(args) } }] })
    + sse({}, true);
}
function finalText(text) {
  return sse({ content: text }) + sse({}, true);
}

async function newPage(browser, handlers = [], options = {}) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  if (options.initScript) await page.addInitScript(options.initScript);
  let callCount = 0;
  if (handlers.length) {
    await page.route('**/api/chat/completions', async route => {
      const idx = Math.min(callCount, handlers.length - 1);
      const handler = handlers[idx];
      callCount += 1;
      const body = typeof handler === 'function' ? await handler(callCount) : handler;
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache' },
        body
      });
    });
  }
  await page.goto(LIVE_URL + '?e2e=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2500);
  await page.evaluate(() => {
    try {
      window.CipherAuth.getUser = () => ({ id: 'e2e', name: 'e2e' });
      window.CipherAuth.getAuthHeaders = () => ({});
    } catch (error) { /* ignore */ }
  });
  return { context, page, errors, getCallCount: () => callCount };
}

async function send(page, text) {
  const orb = page.locator('#agent-orb').first();
  if (await orb.count() && await orb.isVisible()) await orb.click();
  await page.waitForTimeout(250);
  await page.locator('#agent-textarea').fill(text);
  await page.locator('#agent-textarea').press('Enter');
}
async function waitForHistory(page, text, timeout = 30000) {
  await page.waitForFunction(expected => (document.querySelector('#agent-chat-history')?.textContent || '').includes(expected), text, { timeout }).catch(() => {});
}
async function historyText(page) {
  return page.evaluate(() => document.querySelector('#agent-chat-history')?.textContent || '');
}
async function openCircuitLab(page) {
  await page.evaluate(() => document.querySelector('.menu-item[data-target="electroniclab"]')?.click());
  await page.waitForTimeout(2500);
}

const results = [];
async function run(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log('PASS', name);
  } catch (error) {
    results.push({ name, ok: false, error: error?.message || String(error) });
    console.log('FAIL', name, '::', error?.message || String(error));
  }
}

const browser = await chromium.launch({
  executablePath: CHROMIUM_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']
});

try {
  await run('versioned assets load', async () => {
    const { context, page, errors } = await newPage(browser);
    const info = await page.evaluate(() => ({
      version: window.CIPHERTOOL_ASSET_VERSION,
      scripts: [...document.scripts].map(script => script.src).filter(Boolean)
    }));
    assert.ok(info.version, 'missing CIPHERTOOL_ASSET_VERSION');
    assert.ok(info.scripts.some(src => src.includes('/agentmaster/agentmaster.js?v=' + info.version)), 'agentmaster.js not version-matched');
    assert.ok(info.scripts.some(src => src.includes('/modules.js?v=' + info.version)), 'modules.js not version-matched');
    assert.deepEqual(errors.slice(0, 3), []);
    await context.close();
  });

  await run('standard block loop: circuit_blocks → build_circuit block → preview → final', async () => {
    const { context, page, errors, getCallCount } = await newPage(browser, [
      toolCall('c1', { action: 'circuit_blocks', query: 'led' }),
      toolCall('c2', { action: 'build_circuit', block: 'led_indicator' }),
      toolCall('c3', { action: 'circuit_preview' }),
      finalText('标准块搭建并预览完成。')
    ]);
    await send(page, '用电路模拟搭一个LED指示灯电路');
    await waitForHistory(page, '标准块搭建并预览完成。');
    const history = await historyText(page);
    assert.ok(history.includes('led_indicator'), 'circuit_blocks result missing led_indicator');
    assert.ok(history.includes('LED 指示灯电路'), 'selected block was not built');
    assert.ok(history.includes('仿真已运行'), 'simulation did not run');
    assert.ok(history.includes('ASCII 电路预览'), 'circuit_preview result missing');
    assert.equal(getCallCount(), 4, 'expected 4 model steps');
    assert.deepEqual(errors.slice(0, 3), []);
    await context.close();
  });

  await run('second-turn follow-up builds a new circuit through tools', async () => {
    const { context, page, errors, getCallCount } = await newPage(browser, [
      toolCall('c1', { action: 'build_circuit', block: 'led_indicator' }),
      finalText('第一次搭建完成。'),
      toolCall('c2', { action: 'build_circuit', block: 'led_array_3' }),
      finalText('第二次复杂化完成。')
    ]);
    await send(page, '搭一个LED指示灯电路');
    await waitForHistory(page, '第一次搭建完成。');
    await send(page, '再复杂一点');
    await waitForHistory(page, '第二次复杂化完成。');
    const history = await historyText(page);
    assert.ok(history.includes('LED 指示灯电路'));
    assert.ok(history.includes('三路 LED 指示灯阵列'), 'follow-up did not build the second block');
    assert.ok(history.includes('仿真已运行'));
    assert.equal(getCallCount(), 4, 'expected 4 model steps over two turns');
    assert.deepEqual(errors.slice(0, 3), []);
    await context.close();
  });

  await run('fenced structured JSON in reply auto-executes build_circuit', async () => {
    const spec = {
      title: '自动解析代码块电路',
      components: [
        { type: 'dc_source', name: 'V1', from: 'VCC', to: 'GND', value: '5V' },
        { type: 'resistor', name: 'R1', from: 'VCC', to: 'N1', value: '1k' },
        { type: 'led', name: 'D1', from: 'N1', to: 'GND', value: 'green' }
      ]
    };
    const reply = '```json\n' + JSON.stringify(spec) + '\n```';
    const { context, page, errors } = await newPage(browser, [finalText(reply), finalText('代码块已自动执行。')]);
    await send(page, '搭一个5V LED电路');
    await waitForHistory(page, '代码块已自动执行。');
    const history = await historyText(page);
    assert.ok(history.includes('自动解析代码块电路'), 'fenced circuit JSON was not executed');
    assert.ok(history.includes('仿真已运行'));
    assert.deepEqual(errors.slice(0, 3), []);
    await context.close();
  });

  await run('raw whitespace compaction and structured LED/overlap auto-fix', async () => {
    const { context, page, errors } = await newPage(browser);
    await openCircuitLab(page);
    const raw = `$ 1 5.0E-6 10.0 50 5.0 50
v 64 96 64 160 0 0 1000 5 0
r 800 96 864 96 0 1000
w 64 96 800 96 0
162 900 96 900 160 2 green 1 1 0 0
w 900 96 900 160 0
w 64 160 64 1100 0
w 64 1100 900 1100 0
w 900 160 900 1100 0
g 900 1100 900 1132 0`;
    const rawResult = await page.evaluate(async net => {
      const r = await window.electronicLabBuildCircuit(net, { format: 'circuitjs', run: true });
      await new Promise(resolve => setTimeout(resolve, 700));
      const read = await window.electronicLabReadCircuit();
      let maxX = 0;
      (r?.netlist || '').split('\n').forEach(line => {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 5) {
          [parts[1], parts[3]].forEach(value => {
            const n = Number(value);
            if (Number.isFinite(n)) maxX = Math.max(maxX, n);
          });
        }
      });
      return { ok: r?.ok, running: read?.running, readings: (read?.readings || []).length, maxX };
    }, raw);
    assert.equal(rawResult.ok, true);
    assert.equal(rawResult.running, true);
    assert.ok(rawResult.readings >= 3);
    assert.ok(rawResult.maxX < 600, 'whitespace compaction did not shrink layout: maxX=' + rawResult.maxX);
    const fixed = await page.evaluate(async () => {
      const spec = {
        title: 'LED color overlap',
        components: [
          { type: 'dc_source', name: 'V1', from: 'VCC', to: 'GND', value: '5V', x: 64, y: 128, orientation: 'vertical' },
          { type: 'resistor', name: 'R1', from: 'VCC', to: 'N1', value: '1k', x: 192, y: 96, orientation: 'horizontal' },
          { type: 'led', name: 'D1', from: 'N1', to: 'GND', value: 'green', x: 192, y: 96, orientation: 'vertical' }
        ]
      };
      const r = await window.electronicLabBuildCircuit(spec, { run: true });
      await new Promise(resolve => setTimeout(resolve, 500));
      const read = await window.electronicLabReadCircuit();
      return { ok: r?.ok, running: read?.running, readings: (read?.readings || []).length, warnings: r?.warnings || [] };
    });
    assert.equal(fixed.ok, true);
    assert.equal(fixed.running, true);
    assert.ok(fixed.readings >= 3);
    assert.ok(fixed.warnings.some(item => item.includes('已自动调整重叠元件位置')), 'overlap auto-fix warning missing');
    assert.deepEqual(errors.slice(0, 3), []);
    await context.close();
  });

  await run('idle watchdog allows active streaming and aborts stalled stream', async () => {
    const active = await newPage(browser, [], {
      initScript: () => {
        window.AGENTMASTER_REQUEST_TIMEOUT_MS = 800;
        const originalFetch = window.fetch.bind(window);
        window.fetch = (url, options) => {
          if (!String(url).includes('/api/chat/completions')) return originalFetch(url, options);
          const encoder = new TextEncoder();
          const stream = new ReadableStream({
            start(controller) {
              let i = 0;
              const timer = setInterval(() => {
                controller.enqueue(encoder.encode('data: ' + JSON.stringify({ choices: [{ delta: { reasoning_content: '思考 ' + (i++) } }] }) + '\n\n'));
                if (i === 9) {
                  clearInterval(timer);
                  controller.enqueue(encoder.encode('data: ' + JSON.stringify({ choices: [{ delta: { content: '活跃流完成' } }] }) + '\n\n'));
                  controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                  controller.close();
                }
              }, 200);
            }
          });
          return Promise.resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
        };
      }
    });
    await send(active.page, '测试活跃流');
    await waitForHistory(active.page, '活跃流完成');
    let activeHistory = await historyText(active.page);
    assert.ok(activeHistory.includes('活跃流完成'), 'active stream was wrongly cancelled');
    await active.context.close();

    const stalled = await newPage(browser, [], {
      initScript: () => {
        window.AGENTMASTER_REQUEST_TIMEOUT_MS = 800;
        const originalFetch = window.fetch.bind(window);
        window.fetch = (url, options) => {
          if (!String(url).includes('/api/chat/completions')) return originalFetch(url, options);
          const encoder = new TextEncoder();
          const stream = new ReadableStream({
            start(controller) {
              controller.enqueue(encoder.encode('data: ' + JSON.stringify({ choices: [{ delta: { reasoning_content: '开头后卡住' } }] }) + '\n\n'));
            }
          });
          return Promise.resolve(new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
        };
      }
    });
    await send(stalled.page, '测试卡死流');
    await stalled.page.waitForFunction(() => !document.querySelector('.agent-loading')
      && /Timeout|模型请求超时/.test(document.querySelector('#agent-chat-history')?.innerText || ''), { timeout: 6000 }).catch(() => {});
    const stalledHistory = await historyText(stalled.page);
    const loading = await stalled.page.evaluate(() => Boolean(document.querySelector('.agent-loading')));
    assert.ok(stalledHistory.includes('Timeout') || stalledHistory.includes('模型请求超时'), 'stalled stream did not time out');
    assert.equal(loading, false, 'loading indicator remained after timeout');
    await stalled.context.close();
  });

  await run('template block import still compacts and runs', async () => {
    const { context, page, errors } = await newPage(browser);
    await openCircuitLab(page);
    const result = await page.evaluate(async () => {
      const netlist = await fetch('./electronic/war/circuitjs1/circuits/555square.txt').then(res => res.text());
      const r = await window.electronicLabBuildCircuit({ netlist, title: '555-compact' }, { format: 'circuitjs', run: true, settleMs: 3500 });
      const read = await window.electronicLabReadCircuit();
      return { ok: r?.ok, running: read?.running, readings: (read?.readings || []).length };
    });
    assert.equal(result.ok, true);
    assert.equal(result.running, true);
    assert.ok(result.readings >= 3);
    assert.deepEqual(errors.slice(0, 3), []);
    await context.close();
  });
} finally {
  await browser.close();
}

const failed = results.filter(result => !result.ok);
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, results }, null, 2));
if (failed.length) process.exit(1);

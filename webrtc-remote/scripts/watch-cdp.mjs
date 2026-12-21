#!/usr/bin/env node
// Talk to the headless watch controller through Chrome DevTools Protocol.
//   node watch-cdp.mjs shot /path/out.png [--full]
//   node watch-cdp.mjs eval "document.querySelector('#netPill').textContent"
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const candidates = [
  path.join(here, 'node_modules', 'ws'),
  path.join(here, '..', 'node_modules', 'ws'),
  '/srv/wxbot/workspace/webrtc-remote/node_modules/ws',
  '/srv/wxbot/sa-home/state/superagent/work/direct-webrtc-control-810f695255aa/repo/webrtc-remote/server/node_modules/ws',
];
let WebSocket;
for (const c of candidates) {
  try { WebSocket = require(c); break; } catch (e) { /* next */ }
}
if (!WebSocket) { console.error('ws module not found'); process.exit(1); }

const port = process.env.CDP_PORT || 9333;
const [cmd, arg, flag] = process.argv.slice(2);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const target = targets.find((t) => t.type === 'page' && t.url.includes('/remote/')) || targets.find((t) => t.type === 'page');
if (!target) { console.error('no page target'); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });
let seq = 0;
const pending = new Map();
ws.on('message', (data) => {
  const m = JSON.parse(data.toString());
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
function send(method, params) {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
}

let exitCode = 0;
if (cmd === 'shot') {
  const out = arg || '/tmp/phone-screen.png';
  const params = { format: 'png' };
  if (flag === '--full') params.captureBeyondViewport = true;
  const r = await send('Page.captureScreenshot', params);
  if (!r.result || !r.result.data) {
    console.error('screenshot failed', JSON.stringify(r).slice(0, 300));
    exitCode = 1;
  } else {
    fs.writeFileSync(out, Buffer.from(r.result.data, 'base64'));
    console.log(out);
  }
} else if (cmd === 'eval') {
  const r = await send('Runtime.evaluate', { expression: arg || '1', returnByValue: true, awaitPromise: true });
  if (r.result && r.result.result) {
    console.log(typeof r.result.result.value === 'string' ? r.result.result.value : JSON.stringify(r.result.result.value));
  } else {
    console.error(JSON.stringify(r).slice(0, 300));
    exitCode = 1;
  }
} else {
  console.error('usage: watch-cdp.mjs shot <out.png> | eval <expression>');
  exitCode = 2;
}
ws.close();
process.exit(exitCode);

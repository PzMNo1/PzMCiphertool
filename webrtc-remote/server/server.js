#!/usr/bin/env node
'use strict';
/*
 * webrtc-remote: self-hosted WebRTC signaling + static web controller server.
 *
 * Architecture
 * ------------
 *   browser (controller) --WSS--> this server <--WSS-- Android phone app
 *   browser (controller) <===== WebRTC video + DataChannel (P2P, TURN fallback) =====> phone
 *
 * Only tiny SDP/ICE/control-signaling messages pass through this server. The
 * screen video and touch/key/text commands use WebRTC directly between the
 * controller and the phone; when NAT traversal fails, a self-hosted coturn
 * relay (configured in config.json) is used as fallback.
 *
 * The public HTTP surface is intentionally small:
 *   GET /            web controller (static files from webDir)
 *   GET /app.apk?k=  Android sender APK (requires the access token)
 *   GET /healthz     liveness probe (no sensitive data)
 *   WS  /ws          signaling (first message must be {"type":"auth",...})
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const VERSION = '1.0.0';
const AUTH_TIMEOUT_MS = 10000;
const HEARTBEAT_MS = 25000;

function argValue(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1];
  const prefix = '--' + name + '=';
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const configPath = path.resolve(
  process.env.WEBRTC_REMOTE_CONFIG || argValue('config', path.join(__dirname, 'config.json'))
);
const configDir = path.dirname(configPath);
let config;
try {
  config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
} catch (err) {
  console.error(`[fatal] cannot read config ${configPath}: ${err.message}`);
  process.exit(1);
}

const HOST = process.env.WEBRTC_REMOTE_HOST || argValue('host', config.host || '127.0.0.1');
const PORT = Number(process.env.WEBRTC_REMOTE_PORT || argValue('port', config.port || 8100));
const DEV = Boolean(config.dev) || process.argv.includes('--dev');
const TOKEN = String(config.token || '');
if (TOKEN.length < 16 || TOKEN.startsWith('REPLACE_WITH')) {
  console.error('[fatal] config.token must be a random token of at least 16 chars');
  process.exit(1);
}
const ROOM = String(config.room || 'phone');
const WEB_DIR = path.resolve(configDir, config.webDir || 'web');
const APK_PATH = config.apkPath ? path.resolve(configDir, config.apkPath) : null;
const TEST_DIR = path.resolve(__dirname, '..', 'test');

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

function safeEqual(a, b) {
  // Hash first so both buffers have the same length and comparison time.
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function randomId() {
  return crypto.randomBytes(6).toString('hex');
}

/* ------------------------------------------------------------------ */
/* ICE configuration                                                    */
/* ------------------------------------------------------------------ */

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function buildIceServers() {
  const servers = Array.isArray(config.iceServers) ? clone(config.iceServers) : [];
  const t = config.turn;
  if (t && t.enabled && t.host && t.secret && !String(t.secret).startsWith('REPLACE_WITH')) {
    const ttl = Math.max(60, Number(t.ttlSec) || 86400);
    const expiry = Math.floor(Date.now() / 1000) + ttl;
    const username = `${expiry}:remote`;
    const credential = crypto
      .createHmac('sha1', String(t.secret))
      .update(username)
      .digest('base64');
    const urls = [
      `turn:${t.host}:${Number(t.port) || 3478}?transport=udp`,
      `turn:${t.host}:${Number(t.port) || 3478}?transport=tcp`,
    ];
    servers.push({ urls, username, credential });
  }
  return servers;
}

/* ------------------------------------------------------------------ */
/* Room state + WebSocket signaling                                     */
/* ------------------------------------------------------------------ */

const room = {
  phone: null, // ws
  web: null, // ws (one active controller, newest wins)
  device: null, // {name, w, h, rot, ts}
};

const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024, perMessageDeflate: false });

function sendJson(ws, obj) {
  if (!ws || ws.readyState !== 1) return false;
  try {
    ws.send(JSON.stringify(obj));
    return true;
  } catch (err) {
    log('send failed', err.message);
    return false;
  }
}

function peerOf(ws) {
  if (!ws || !ws.meta || !ws.meta.authed) return null;
  return ws.meta.role === 'phone' ? room.web : room.phone;
}

function handleAuth(ws, msg) {
  if (ws.meta.authed) return;
  if (typeof msg.token !== 'string' || !safeEqual(msg.token, TOKEN)) {
    sendJson(ws, { type: 'error', code: 'unauthorized', message: '访问码不正确' });
    ws.close(4003, 'unauthorized');
    return;
  }
  const role = msg.role === 'phone' ? 'phone' : msg.role === 'web' ? 'web' : null;
  if (!role) {
    sendJson(ws, { type: 'error', code: 'bad-role', message: 'role must be phone or web' });
    ws.close(4004, 'bad-role');
    return;
  }
  const previous = room[role];
  if (previous && previous !== ws) {
    sendJson(previous, {
      type: 'error',
      code: 'replaced',
      message: '已在其他地方登录，本连接被替换',
    });
    previous.meta.replaced = true;
    try {
      previous.close(4001, 'replaced');
    } catch (err) {
      /* ignore */
    }
  }
  ws.meta.authed = true;
  ws.meta.role = role;
  ws.meta.id = randomId();
  room[role] = ws;
  log(`auth ok role=${role} id=${ws.meta.id} controller=${!!room.web} phone=${!!room.phone}`);

  const welcome = {
    type: 'welcome',
    role,
    room: ROOM,
    version: VERSION,
    iceServers: buildIceServers(),
    peers: { phone: !!room.phone && room.phone.meta.authed, web: !!room.web && room.web.meta.authed },
  };
  if (role === 'web') welcome.device = room.device;
  sendJson(ws, welcome);

  if (role === 'web') {
    if (room.phone && room.phone.meta.authed) {
      sendJson(room.phone, { type: 'controller-joined', controller: ws.meta.id });
    }
  } else if (role === 'phone') {
    if (room.web && room.web.meta.authed) {
      sendJson(room.web, { type: 'phone-online', device: room.device });
      sendJson(ws, { type: 'controller-joined', controller: room.web.meta.id });
    }
  }
}

function sanitizeDevice(device) {
  if (!device || typeof device !== 'object') return null;
  const name = typeof device.name === 'string' ? device.name.slice(0, 80) : '';
  const w = Number(device.w) > 0 && Number(device.w) < 100000 ? Math.round(Number(device.w)) : 0;
  const h = Number(device.h) > 0 && Number(device.h) < 100000 ? Math.round(Number(device.h)) : 0;
  const rot = [0, 90, 180, 270].includes(Number(device.rot)) ? Number(device.rot) : 0;
  const app = typeof device.app === 'string' ? device.app.slice(0, 40) : '';
  return { name, w, h, rot, app, ts: Date.now() };
}

wss.on('connection', (ws) => {
  ws.meta = { authed: false, role: null, replaced: false, isAlive: true, id: null };
  ws.on('pong', () => {
    ws.meta.isAlive = true;
  });
  const authTimer = setTimeout(() => {
    if (!ws.meta.authed) {
      sendJson(ws, { type: 'error', code: 'auth-timeout' });
      ws.close(4008, 'auth-timeout');
    }
  }, AUTH_TIMEOUT_MS);

  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    let msg;
    try {
      msg = JSON.parse(data.toString('utf8'));
    } catch (err) {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

    if (!ws.meta.authed) {
      if (msg.type === 'auth') {
        clearTimeout(authTimer);
        handleAuth(ws, msg);
      }
      return;
    }

    switch (msg.type) {
      case 'signal': {
        if (!msg.data || typeof msg.data !== 'object') return;
        const peer = peerOf(ws);
        if (peer && peer.meta.authed) {
          sendJson(peer, { type: 'signal', from: ws.meta.role, data: msg.data });
        }
        break;
      }
      case 'request-offer': {
        const peer = peerOf(ws);
        if (peer && peer.meta.authed) {
          sendJson(peer, { type: 'request-offer', from: ws.meta.role });
        }
        break;
      }
      case 'info': {
        if (ws.meta.role !== 'phone') return;
        const device = sanitizeDevice(msg.device);
        if (!device) return;
        room.device = device;
        sendJson(room.web, { type: 'device', device });
        break;
      }
      case 'ping': {
        sendJson(ws, { type: 'pong', t: msg.t });
        break;
      }
      default:
        break;
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimer);
    const meta = ws.meta || {};
    if (!meta.role || room[meta.role] !== ws) return;
    room[meta.role] = null;
    log(`disconnect role=${meta.role} id=${meta.id} replaced=${!!meta.replaced}`);
    if (meta.role === 'phone') {
      room.device = null;
      sendJson(room.web, { type: 'phone-offline' });
    } else {
      sendJson(room.phone, { type: 'controller-left' });
    }
  });

  ws.on('error', (err) => {
    log('ws error', err.message);
  });
});

setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.meta && ws.meta.isAlive === false) {
      try {
        ws.terminate();
      } catch (err) {
        /* ignore */
      }
      return;
    }
    if (ws.meta) ws.meta.isAlive = false;
    try {
      ws.ping();
    } catch (err) {
      /* ignore */
    }
  });
}, HEARTBEAT_MS).unref();

/* ------------------------------------------------------------------ */
/* HTTP: static controller, APK download, status                        */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'SAMEORIGIN',
};

const HTML_CSP =
  "default-src 'self'; " +
  "script-src 'self'; " +
  "style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: blob:; " +
  "media-src 'self' blob: mediastream:; " +
  "connect-src 'self' ws: wss:; " +
  "frame-ancestors 'self'; base-uri 'none'; form-action 'self'";

function writeHeaders(res, status, headers) {
  res.writeHead(status, Object.assign({}, SECURITY_HEADERS, headers));
}

function sendText(res, status, text, contentType) {
  writeHeaders(res, status, {
    'Content-Type': contentType || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

function requestToken(req, url) {
  const q = url.searchParams.get('k') || url.searchParams.get('token') || '';
  if (q) return q;
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7);
  return '';
}

function serveStatic(req, res, baseDir, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath);
  } catch (err) {
    return sendText(res, 400, 'bad path');
  }
  if (rel.includes('\0')) return sendText(res, 400, 'bad path');
  if (rel === '/' || rel === '') rel = '/index.html';
  const resolved = path.resolve(baseDir, '.' + rel);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    return sendText(res, 403, 'forbidden');
  }
  let stat;
  try {
    stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      const idx = path.join(resolved, 'index.html');
      stat = fs.statSync(idx);
      return sendFile(req, res, idx, stat, baseDir);
    }
  } catch (err) {
    return sendText(res, 404, 'not found');
  }
  return sendFile(req, res, resolved, stat, baseDir);
}

function sendFile(req, res, file, stat, baseDir) {
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Last-Modified': stat.mtime.toUTCString(),
  };
  if (ext === '.html') {
    headers['Cache-Control'] = 'no-cache';
    headers['Content-Security-Policy'] = HTML_CSP;
  } else if (ext === '.js' || ext === '.css') {
    headers['Cache-Control'] = 'no-cache';
  } else {
    headers['Cache-Control'] = 'public, max-age=3600';
  }
  if (path.basename(file) === 'phone-sim.html') {
    // Test harness page: allow its inline styles/script under CSP if used in dev.
    headers['Content-Security-Policy'] =
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; media-src 'self' blob: mediastream:; img-src 'self' data: blob:";
  }
  writeHeaders(res, 200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(file);
  stream.on('error', () => {
    try {
      res.destroy();
    } catch (err) {
      /* ignore */
    }
  });
  stream.pipe(res);
}

function serveApk(req, res, url) {
  if (!APK_PATH) return sendText(res, 404, 'apk not configured');
  if (!safeEqual(requestToken(req, url), TOKEN)) return sendText(res, 403, 'bad token');
  let stat;
  try {
    stat = fs.statSync(APK_PATH);
  } catch (err) {
    return sendText(res, 404, 'apk not found');
  }
  writeHeaders(res, 200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Length': stat.size,
    'Content-Disposition': 'attachment; filename="remote-phone.apk"',
    'Cache-Control': 'no-store',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(APK_PATH);
  stream.on('error', () => {
    try {
      res.destroy();
    } catch (err) {
      /* ignore */
    }
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  const started = Date.now();
  const method = req.method || 'GET';
  const rawUrl = req.url || '/';
  let url;
  try {
    url = new URL(rawUrl, 'http://localhost');
  } catch (err) {
    return sendText(res, 400, 'bad request');
  }
  const pathname = url.pathname;
  res.on('finish', () => {
    if (pathname !== '/healthz') {
      log(`${method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
    }
  });

  if (method !== 'GET' && method !== 'HEAD') {
    writeHeaders(res, 405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('method not allowed');
    return;
  }

  if (pathname === '/healthz') {
    const body = JSON.stringify({
      ok: true,
      version: VERSION,
      phoneOnline: !!(room.phone && room.phone.meta.authed),
      controllerOnline: !!(room.web && room.web.meta.authed),
    });
    return sendText(res, 200, body, 'application/json; charset=utf-8');
  }

  if (pathname === '/api/status') {
    if (!safeEqual(requestToken(req, url), TOKEN)) return sendText(res, 403, 'bad token');
    let apk = null;
    if (APK_PATH) {
      try {
        const st = fs.statSync(APK_PATH);
        apk = { bytes: st.size, mtime: st.mtime.toISOString() };
      } catch (err) {
        /* apk missing */
      }
    }
    const body = JSON.stringify({
      ok: true,
      version: VERSION,
      room: ROOM,
      phoneOnline: !!(room.phone && room.phone.meta.authed),
      controllerOnline: !!(room.web && room.web.meta.authed),
      device: room.device,
      apk,
    });
    return sendText(res, 200, body, 'application/json; charset=utf-8');
  }

  if (pathname === '/app.apk') {
    return serveApk(req, res, url);
  }

  if (DEV && pathname.startsWith('/__test/')) {
    return serveStatic(req, res, TEST_DIR, pathname.slice('/__test'.length));
  }

  return serveStatic(req, res, WEB_DIR, pathname);
});

server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch (err) {
    socket.destroy();
    return;
  }
  if (pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

server.on('clientError', (err, socket) => {
  try {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  } catch (e) {
    socket.destroy();
  }
});

server.listen(PORT, HOST, () => {
  log(`webrtc-remote v${VERSION} listening on http://${HOST}:${PORT} (dev=${DEV})`);
  log(`config=${configPath} webDir=${WEB_DIR} apk=${APK_PATH || '(none)'}`);
  log(`ice: ${buildIceServers().map((s) => [].concat(s.urls).join('+')).join(' | ')}`);
});

function shutdown(signal) {
  log('shutting down:', signal);
  wss.clients.forEach((ws) => {
    try {
      ws.close(1001, 'server shutting down');
    } catch (err) {
      /* ignore */
    }
  });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

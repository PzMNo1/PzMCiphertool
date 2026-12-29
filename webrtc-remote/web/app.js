(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'webrtc-remote-token';

  const el = {
    video: $('video'),
    videoWrap: $('videoWrap'),
    touchLayer: $('touchLayer'),
    placeholder: $('placeholder'),
    phTitle: $('phTitle'),
    phText: $('phText'),
    phSteps: $('phSteps'),
    phApk: $('phApk'),
    phRetry: $('phRetry'),
    netPill: $('netPill'),
    latPill: $('latPill'),
    authGate: $('authGate'),
    authForm: $('authForm'),
    authToken: $('authToken'),
    authError: $('authError'),
    sheet: $('sheet'),
    sheetBackdrop: $('sheetBackdrop'),
    btnSettings: $('btnSettings'),
    btnCloseSheet: $('btnCloseSheet'),
    btnFullscreen: $('btnFullscreen'),
    btnReconnect: $('btnReconnect'),
    btnChangeToken: $('btnChangeToken'),
    btnForget: $('btnForget'),
    setNet: $('setNet'),
    setRtt: $('setRtt'),
    setRes: $('setRes'),
    setFps: $('setFps'),
    setBitrate: $('setBitrate'),
    setLoss: $('setLoss'),
    setCodec: $('setCodec'),
    setDevice: $('setDevice'),
    setServer: $('setServer'),
    setToken: $('setToken'),
    setApk: $('setApk'),
    textForm: $('textForm'),
    textInput: $('textInput'),
    toast: $('toast'),
  };

  const state = {
    token: '',
    ws: null,
    wsOpen: false,
    wsRetry: 0,
    wsTimer: null,
    manualClose: false,
    welcomed: false,
    iceServers: [],
    pc: null,
    dc: null,
    dcReady: false,
    pendingIce: [],
    phoneOnline: false,
    device: null,
    view: '',
    watch: false,
    watchTimer: null,
    recoverTimer: null,
    recoverCount: 0,
    statsTimer: null,
    prevStats: null,
    net: 'unknown',
    rttMs: null,
    wakeLock: null,
    toastTimer: null,
  };

  /* ------------------------------------------------------------------ */
  /* helpers                                                              */
  /* ------------------------------------------------------------------ */

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function round4(v) {
    return Math.round(v * 10000) / 10000;
  }

  function loadToken() {
    try {
      return localStorage.getItem(STORAGE_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function saveToken(token) {
    try {
      localStorage.setItem(STORAGE_KEY, token);
    } catch (e) {
      /* ignore private mode */
    }
  }

  function clearToken() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  function takeHashParams() {
    const hash = location.hash || '';
    const out = { token: '', watch: false };
    const m = hash.match(/(?:^#|&)(?:k|key|token)=([^&]+)/);
    if (m) {
      try {
        out.token = decodeURIComponent(m[1]);
      } catch (e) {
        out.token = m[1];
      }
    }
    out.watch = /(?:^#|&)watch=1(?:&|$)/.test(hash);
    if (hash) {
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch (e) {
        /* ignore */
      }
    }
    return out;
  }

  function basePath() {
    let p = location.pathname;
    if (!p.endsWith('/')) p = p.replace(/[^/]*$/, '') || '/';
    return p;
  }

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return proto + '//' + location.host + basePath() + 'ws';
  }

  function apkHref() {
    return basePath() + 'app.apk?k=' + encodeURIComponent(state.token);
  }

  function maskToken(token) {
    if (!token) return '--';
    if (token.length <= 10) return token;
    return token.slice(0, 4) + '…' + token.slice(-4);
  }

  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1800);
  }

  function updateApkLinks() {
    const has = Boolean(state.token);
    if (has) {
      const href = apkHref();
      el.phApk.href = href;
      el.setApk.href = href;
    }
    el.setToken.textContent = maskToken(state.token);
  }

  function updateDevice() {
    const d = state.device;
    if (!d || (!d.name && !d.w)) {
      el.setDevice.textContent = '--';
      return;
    }
    const size = d.w && d.h ? ' · ' + d.w + '×' + d.h : '';
    el.setDevice.textContent = (d.name || 'Android 手机') + size;
  }

  function setPills(netText, netCls, latText, latCls) {
    el.netPill.textContent = netText;
    el.netPill.className = 'pill ' + netCls;
    el.latPill.textContent = latText;
    el.latPill.className = 'pill ' + (latCls || 'muted');
    el.setNet.textContent = netText;
    el.setRtt.textContent = latText;
  }

  /* ------------------------------------------------------------------ */
  /* views                                                                */
  /* ------------------------------------------------------------------ */

  function setView(view, detail) {
    state.view = view;
    const live = view === 'live';
    el.videoWrap.classList.toggle('live', live);
    el.btnFullscreen.classList.toggle('hidden', !live);
    el.phSteps.classList.add('hidden');
    el.phApk.classList.add('hidden');
    el.phRetry.classList.add('hidden');

    switch (view) {
      case 'connecting':
        el.phTitle.textContent = '正在连接…';
        el.phText.textContent = '正在连接信令服务器';
        setPills('连接中', 'info', '-- ms', 'muted');
        break;
      case 'offline':
        el.phTitle.textContent = '连接已断开';
        el.phText.textContent = (detail && detail.text) || '与服务器的连接已断开，正在重试…';
        el.phRetry.textContent = '立即重连';
        el.phRetry.classList.remove('hidden');
        setPills('未连接', 'bad', '-- ms', 'muted');
        break;
      case 'replaced':
        el.phTitle.textContent = state.watch ? '等待其他控制端释放' : '已在其他页面接管';
        el.phText.textContent = state.watch
          ? '监控模式：另一个页面正在使用控制端；等它关闭后会自动恢复连接。'
          : '当前访问码正在另一个页面使用控制端，本页面已停止连接。';
        el.phRetry.textContent = '重新接管';
        el.phRetry.classList.remove('hidden');
        setPills('已断开', 'muted', '-- ms', 'muted');
        startWatchPoll();
        break;
      case 'waiting-phone':
        el.phTitle.textContent = '等待手机端连接';
        el.phText.textContent = '在手机上安装并打开「手机远控」App，授予权限后点击「开始远控」，连接成功后这里会自动出现画面。';
        el.phSteps.classList.remove('hidden');
        el.phApk.classList.toggle('hidden', !state.token);
        setPills('等待手机', 'muted', '-- ms', 'muted');
        break;
      case 'phone-online':
        el.phTitle.textContent = '手机端已在线';
        el.phText.textContent = '正在协商 WebRTC 线路并等待画面…';
        setPills('协商中', 'info', '-- ms', 'muted');
        break;
      case 'media':
        el.phTitle.textContent = '正在建立连接…';
        el.phText.textContent = '优先尝试 P2P 直连，直连失败时自动切换自建 TURN 中转。';
        setPills('连接中', 'info', '-- ms', 'muted');
        break;
      case 'live':
        setPills('已连接', 'info', '-- ms', 'muted');
        break;
      default:
        break;
    }

    if (live) acquireWakeLock();
    else releaseWakeLock();

    updateApkLinks();
  }

  function showGate(message) {
    el.authGate.classList.remove('hidden');
    el.authError.textContent = message || '';
    el.authToken.value = '';
    setTimeout(() => {
      try {
        el.authToken.focus();
      } catch (e) {
        /* ignore */
      }
    }, 60);
  }

  function hideGate() {
    el.authGate.classList.add('hidden');
    el.authError.textContent = '';
  }

  /* ------------------------------------------------------------------ */
  /* wake lock                                                            */
  /* ------------------------------------------------------------------ */

  async function acquireWakeLock() {
    if (!('wakeLock' in navigator) || state.wakeLock) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      state.wakeLock = lock;
      lock.addEventListener('release', () => {
        if (state.wakeLock === lock) state.wakeLock = null;
      });
    } catch (e) {
      /* ignore */
    }
  }

  async function releaseWakeLock() {
    const lock = state.wakeLock;
    state.wakeLock = null;
    if (!lock) return;
    try {
      await lock.release();
    } catch (e) {
      /* ignore */
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.view === 'live') acquireWakeLock();
  });

  /* ------------------------------------------------------------------ */
  /* websocket signaling                                                  */
  /* ------------------------------------------------------------------ */

  function sendWs(obj) {
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return false;
    try {
      state.ws.send(JSON.stringify(obj));
      return true;
    } catch (e) {
      return false;
    }
  }

  function sendSignal(data) {
    return sendWs({ type: 'signal', data });
  }

  function stopWatchPoll() {
    if (state.watchTimer) clearInterval(state.watchTimer);
    state.watchTimer = null;
  }

  // Watch mode (server-side monitor page): when another controller takes over,
  // yield to it and automatically retake the connection once it closes.
  function startWatchPoll() {
    if (!state.watch || !state.token) return;
    stopWatchPoll();
    state.watchTimer = setInterval(() => {
      if (state.view !== 'replaced' || state.ws) return;
      fetch(basePath() + 'api/status?k=' + encodeURIComponent(state.token), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && d.ok && !d.controllerOnline && state.view === 'replaced' && !state.ws) {
            stopWatchPoll();
            state.wsRetry = 0;
            connect();
          }
        })
        .catch(() => {});
    }, 5000);
  }

  function connect() {
    clearTimeout(state.wsTimer);
    stopWatchPoll();
    state.manualClose = false;
    closePc();
    setView('connecting');
    if (state.ws) {
      const old = state.ws;
      state.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onclose = null;
      old.onerror = null;
      try {
        old.close();
      } catch (e) {
        /* ignore */
      }
    }
    let ws;
    try {
      ws = new WebSocket(wsUrl());
    } catch (e) {
      scheduleReconnect();
      return;
    }
    state.ws = ws;
    state.wsOpen = false;
    state.welcomed = false;

    ws.onopen = () => {
      if (state.ws !== ws) return;
      state.wsOpen = true;
      ws.send(JSON.stringify({ type: 'auth', role: 'web', token: state.token }));
    };
    ws.onmessage = (ev) => {
      if (state.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (msg && typeof msg.type === 'string') handleMessage(msg);
    };
    ws.onerror = () => {};
    ws.onclose = (ev) => {
      if (state.ws !== ws) return;
      state.ws = null;
      state.wsOpen = false;
      closePc();
      if (ev.code === 4001) {
        setView('replaced');
        return;
      }
      if (ev.code === 4003) {
        handleUnauthorized('访问码不正确，请重新输入');
        return;
      }
      if (state.manualClose) return;
      scheduleReconnect();
    };
  }

  function scheduleReconnect() {
    state.wsRetry = Math.min(state.wsRetry + 1, 6);
    const delay = Math.min(5000, Math.round(500 * Math.pow(1.6, state.wsRetry - 1)));
    setView('offline', { text: `与服务器的连接已断开，${Math.ceil(delay / 1000)} 秒后重试…` });
    clearTimeout(state.wsTimer);
    state.wsTimer = setTimeout(connect, delay);
  }

  function handleUnauthorized(message) {
    state.manualClose = true;
    clearTimeout(state.wsTimer);
    clearToken();
    state.token = '';
    state.wsOpen = false;
    if (state.ws) {
      const old = state.ws;
      state.ws = null;
      old.onclose = null;
      old.onmessage = null;
      try {
        old.close();
      } catch (e) {
        /* ignore */
      }
    }
    closePc();
    closeSheet();
    setView('waiting-phone');
    setPills('未连接', 'muted', '-- ms', 'muted');
    showGate(message || '访问码不正确，请重新输入');
  }

  function handleMessage(msg) {
    switch (msg.type) {
      case 'welcome': {
        state.welcomed = true;
        state.wsRetry = 0;
        state.iceServers = Array.isArray(msg.iceServers) ? msg.iceServers : [];
        state.phoneOnline = Boolean(msg.peers && msg.peers.phone);
        state.device = msg.device || null;
        state.recoverCount = 0;
        updateDevice();
        setView(state.phoneOnline ? 'phone-online' : 'waiting-phone');
        break;
      }
      case 'phone-online': {
        state.phoneOnline = true;
        if (msg.device) state.device = msg.device;
        updateDevice();
        if (state.view !== 'live' && state.view !== 'media') setView('phone-online');
        break;
      }
      case 'phone-offline': {
        state.phoneOnline = false;
        state.device = null;
        updateDevice();
        closePc();
        if (!state.manualClose) setView('waiting-phone');
        break;
      }
      case 'device': {
        state.device = msg.device || null;
        updateDevice();
        break;
      }
      case 'signal': {
        const data = msg.data || {};
        if (data.type === 'offer') handleOffer(data.sdp);
        else if (data.type === 'ice') handleRemoteIce(data.candidate);
        break;
      }
      case 'error': {
        if (msg.code === 'unauthorized') handleUnauthorized(msg.message || '访问码不正确');
        else if (msg.code === 'replaced') {
          state.manualClose = true;
          setView('replaced');
        } else toast(msg.message || '服务器返回错误');
        break;
      }
      default:
        break;
    }
  }

  /* ------------------------------------------------------------------ */
  /* WebRTC                                                               */
  /* ------------------------------------------------------------------ */

  function clearRecover() {
    clearTimeout(state.recoverTimer);
    state.recoverTimer = null;
  }

  function scheduleRecover(delay) {
    if (state.manualClose) return;
    clearRecover();
    state.recoverCount = Math.min(state.recoverCount + 1, 5);
    const wait = delay || Math.min(6000, 800 * state.recoverCount);
    state.recoverTimer = setTimeout(() => {
      if (!state.wsOpen || !state.phoneOnline) return;
      if (state.view === 'live') return;
      sendWs({ type: 'request-offer' });
    }, wait);
  }

  async function handleOffer(sdp) {
    if (typeof sdp !== 'string' || !sdp) return;
    closePc(false);
    setView('media');
    state.recoverCount = 0;
    clearRecover();

    const pc = new RTCPeerConnection({
      iceServers: state.iceServers,
      bundlePolicy: 'max-bundle',
    });
    state.pc = pc;
    state.pendingIce = [];

    pc.onicecandidate = (e) => {
      if (state.pc !== pc) return;
      if (e.candidate) {
        const c = e.candidate.toJSON ? e.candidate.toJSON() : e.candidate;
        sendSignal({ type: 'ice', candidate: c });
      }
    };
    pc.ondatachannel = (e) => {
      if (state.pc === pc) bindDataChannel(e.channel);
    };
    pc.ontrack = (e) => {
      if (state.pc !== pc) return;
      const stream = (e.streams && e.streams[0]) || new MediaStream([e.track]);
      if (el.video.srcObject !== stream) el.video.srcObject = stream;
      const p = el.video.play();
      if (p && p.catch) p.catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (state.pc !== pc) return;
      const s = pc.connectionState;
      if (s === 'connected') {
        clearRecover();
        if (state.view !== 'live') {
          setView('live');
          startStats();
        }
      } else if (s === 'disconnected') {
        scheduleRecover(3500);
      } else if (s === 'failed') {
        scheduleRecover(900);
      }
    };

    try {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      const queued = state.pendingIce.splice(0);
      for (const c of queued) {
        try {
          await pc.addIceCandidate(c);
        } catch (e) {
          /* ignore individual candidate errors */
        }
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendSignal({ type: 'answer', sdp: pc.localDescription.sdp });
    } catch (err) {
      if (state.pc === pc) {
        toast('建立 WebRTC 连接失败：' + (err && err.message ? err.message : '未知错误'));
        scheduleRecover(1500);
      }
    }
  }

  function handleRemoteIce(candidate) {
    if (!candidate) return;
    const pc = state.pc;
    if (!pc) return;
    if (pc.remoteDescription && pc.remoteDescription.type) {
      pc.addIceCandidate(candidate).catch(() => {});
    } else {
      state.pendingIce.push(candidate);
    }
  }

  function closePc(updateView) {
    clearRecover();
    stopStats();
    state.dcReady = false;
    if (state.dc) {
      state.dc.onopen = null;
      state.dc.onclose = null;
      state.dc.onmessage = null;
      state.dc.onerror = null;
      try {
        state.dc.close();
      } catch (e) {
        /* ignore */
      }
      state.dc = null;
    }
    if (state.pc) {
      const pc = state.pc;
      state.pc = null;
      pc.onicecandidate = null;
      pc.ondatachannel = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.oniceconnectionstatechange = null;
      try {
        pc.close();
      } catch (e) {
        /* ignore */
      }
    }
    state.pendingIce = [];
    state.streaming = false;
    try {
      el.video.pause();
    } catch (e) {
      /* ignore */
    }
    el.video.srcObject = null;
    if (updateView !== false) {
      el.videoWrap.classList.remove('live');
      el.btnFullscreen.classList.add('hidden');
      releaseWakeLock();
    }
  }

  /* ------------------------------------------------------------------ */
  /* data channel + input                                                 */
  /* ------------------------------------------------------------------ */

  function bindDataChannel(ch) {
    state.dc = ch;
    state.dcReady = false;
    ch.binaryType = 'arraybuffer';
    ch.onopen = () => {
      if (state.dc === ch) state.dcReady = true;
    };
    ch.onclose = () => {
      if (state.dc === ch) state.dcReady = false;
    };
    ch.onerror = () => {};
    ch.onmessage = (ev) => {
      let m;
      try {
        m = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'toast' && typeof m.text === 'string') toast(m.text);
    };
  }

  function sendCtl(obj) {
    const dc = state.dc;
    if (!dc || dc.readyState !== 'open') return false;
    try {
      dc.send(JSON.stringify(obj));
      return true;
    } catch (e) {
      return false;
    }
  }

  function ripple(px, py) {
    const d = document.createElement('div');
    d.className = 'ripple';
    d.style.left = px + 'px';
    d.style.top = py + 'px';
    el.videoWrap.appendChild(d);
    setTimeout(() => {
      if (d.parentNode) d.parentNode.removeChild(d);
    }, 460);
  }

  const touch = {
    active: false,
    pointerId: null,
    x: 0,
    y: 0,
    pendingMove: false,
    raf: 0,
  };

  function locatePoint(ev) {
    const rect = el.videoWrap.getBoundingClientRect();
    const vw = el.video.videoWidth;
    const vh = el.video.videoHeight;
    if (!vw || !vh) return null;
    const scale = Math.min(rect.width / vw, rect.height / vh);
    const cw = vw * scale;
    const ch = vh * scale;
    if (cw <= 0 || ch <= 0) return null;
    const offX = (rect.width - cw) / 2;
    const offY = (rect.height - ch) / 2;
    const localX = ev.clientX - rect.left - offX;
    const localY = ev.clientY - rect.top - offY;
    const inBox = localX >= -4 && localX <= cw + 4 && localY >= -4 && localY <= ch + 4;
    const cx = clamp(localX, 0, cw);
    const cy = clamp(localY, 0, ch);
    return {
      x: cx / cw,
      y: cy / ch,
      px: offX + cx,
      py: offY + cy,
      inBox,
    };
  }

  function endTouch(ev, cancelled) {
    if (!touch.active || ev.pointerId !== touch.pointerId) return;
    const p = locatePoint(ev);
    if (touch.raf) cancelAnimationFrame(touch.raf);
    touch.raf = 0;
    touch.pendingMove = false;
    touch.active = false;
    touch.pointerId = null;
    try {
      el.touchLayer.releasePointerCapture(ev.pointerId);
    } catch (e) {
      /* ignore */
    }
    sendCtl({
      t: 'touch',
      a: cancelled ? 'cancel' : 'up',
      x: round4(p ? p.x : touch.x),
      y: round4(p ? p.y : touch.y),
    });
  }

  el.touchLayer.addEventListener('pointerdown', (ev) => {
    if (state.view !== 'live' || !state.dcReady || touch.active) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const p = locatePoint(ev);
    if (!p) return;
    ev.preventDefault();
    if (!p.inBox) return;
    try {
      el.touchLayer.setPointerCapture(ev.pointerId);
    } catch (e) {
      /* ignore */
    }
    touch.active = true;
    touch.pointerId = ev.pointerId;
    touch.x = p.x;
    touch.y = p.y;
    touch.pendingMove = false;
    ripple(p.px, p.py);
    sendCtl({ t: 'touch', a: 'down', x: round4(p.x), y: round4(p.y) });
  });

  el.touchLayer.addEventListener('pointermove', (ev) => {
    if (!touch.active || ev.pointerId !== touch.pointerId) return;
    ev.preventDefault();
    const p = locatePoint(ev);
    if (!p) return;
    touch.x = p.x;
    touch.y = p.y;
    if (!touch.pendingMove) {
      touch.pendingMove = true;
      touch.raf = requestAnimationFrame(() => {
        touch.raf = 0;
        touch.pendingMove = false;
        if (!touch.active) return;
        sendCtl({ t: 'touch', a: 'move', x: round4(touch.x), y: round4(touch.y) });
      });
    }
  });

  el.touchLayer.addEventListener('pointerup', (ev) => endTouch(ev, false));
  el.touchLayer.addEventListener('pointercancel', (ev) => endTouch(ev, true));
  el.touchLayer.addEventListener('contextmenu', (ev) => ev.preventDefault());
  el.touchLayer.addEventListener('dragstart', (ev) => ev.preventDefault());

  window.addEventListener('blur', () => {
    if (!touch.active) return;
    if (touch.raf) cancelAnimationFrame(touch.raf);
    touch.raf = 0;
    touch.active = false;
    touch.pendingMove = false;
    sendCtl({ t: 'touch', a: 'cancel', x: round4(touch.x), y: round4(touch.y) });
  });

  /* ------------------------------------------------------------------ */
  /* stats                                                                */
  /* ------------------------------------------------------------------ */

  function startStats() {
    stopStats();
    state.prevStats = null;
    state.statsTimer = setInterval(collectStats, 1000);
    collectStats();
  }

  function stopStats() {
    if (state.statsTimer) clearInterval(state.statsTimer);
    state.statsTimer = null;
    state.prevStats = null;
  }

  async function collectStats() {
    const pc = state.pc;
    if (!pc || state.view !== 'live') return;
    let report;
    try {
      report = await pc.getStats();
    } catch (e) {
      return;
    }
    if (state.pc !== pc) return;

    let pair = null;
    let inbound = null;
    let remoteInbound = null;
    let selectedId = null;
    report.forEach((r) => {
      if (r.type === 'transport' && r.selectedCandidatePairId) selectedId = r.selectedCandidatePairId;
      if (r.type === 'inbound-rtp' && (r.kind === 'video' || r.mediaType === 'video')) inbound = r;
      if (r.type === 'remote-inbound-rtp' && (r.kind === 'video' || r.mediaType === 'video')) remoteInbound = r;
    });
    if (selectedId) pair = report.get(selectedId) || null;
    if (!pair) {
      report.forEach((r) => {
        if (r.type === 'candidate-pair' && r.state === 'succeeded' && r.nominated) pair = r;
      });
    }

    let net = 'unknown';
    if (pair) {
      const local = report.get(pair.localCandidateId);
      const remote = report.get(pair.remoteCandidateId);
      const lt = local && local.candidateType;
      const rt = remote && remote.candidateType;
      if (lt || rt) net = lt === 'relay' || rt === 'relay' ? 'relay' : 'p2p';
    }
    let rttMs = null;
    if (pair && typeof pair.currentRoundTripTime === 'number') {
      rttMs = Math.round(pair.currentRoundTripTime * 1000);
    } else if (remoteInbound && typeof remoteInbound.roundTripTime === 'number') {
      rttMs = Math.round(remoteInbound.roundTripTime * 1000);
    }

    const now = performance.now();
    let bitrateMbps = null;
    let fps = null;
    let w = 0;
    let h = 0;
    let lossPct = null;
    let codec = '';
    if (inbound) {
      w = inbound.frameWidth || 0;
      h = inbound.frameHeight || 0;
      if (typeof inbound.framesPerSecond === 'number') fps = Math.round(inbound.framesPerSecond);
      const lost = inbound.packetsLost || 0;
      const recv = inbound.packetsReceived || 0;
      if (lost + recv > 0) lossPct = Math.round((lost / (lost + recv)) * 1000) / 10;
      if (inbound.codecId) {
        const c = report.get(inbound.codecId);
        if (c && c.mimeType) codec = String(c.mimeType).replace('video/', '');
      }
      const prev = state.prevStats;
      if (prev && inbound.bytesReceived >= prev.bytes && now > prev.t) {
        bitrateMbps = ((inbound.bytesReceived - prev.bytes) * 8) / ((now - prev.t) / 1000) / 1e6;
        if (fps == null && typeof inbound.framesDecoded === 'number') {
          fps = Math.round(((inbound.framesDecoded - prev.frames) * 1000) / (now - prev.t));
        }
      }
      state.prevStats = {
        bytes: inbound.bytesReceived || 0,
        frames: inbound.framesDecoded || 0,
        t: now,
      };
    }

    state.net = net;
    state.rttMs = rttMs;
    const latText = rttMs != null ? rttMs + ' ms' : '-- ms';
    const latCls = rttMs != null && rttMs > 150 ? 'warn' : net === 'relay' ? 'warn' : 'ok';
    if (net === 'p2p') setPills('直连 P2P', 'ok', latText, latCls);
    else if (net === 'relay') setPills('中转 TURN', 'warn', latText, latCls);
    else setPills('已连接', 'info', latText, 'muted');

    el.setRes.textContent = w && h ? w + ' × ' + h : '--';
    el.setFps.textContent = fps != null ? fps + ' fps' : '--';
    el.setBitrate.textContent = bitrateMbps != null ? bitrateMbps.toFixed(2) + ' Mbps' : '--';
    el.setLoss.textContent = lossPct != null ? lossPct + '%' : '--';
    el.setCodec.textContent = codec || '--';
  }

  /* ------------------------------------------------------------------ */
  /* sheet + UI wiring                                                    */
  /* ------------------------------------------------------------------ */

  function openSheet() {
    el.setServer.textContent = wsUrl();
    updateDevice();
    updateApkLinks();
    el.sheet.classList.remove('hidden');
    el.sheetBackdrop.classList.remove('hidden');
  }

  function closeSheet() {
    el.sheet.classList.add('hidden');
    el.sheetBackdrop.classList.add('hidden');
  }

  function bindUi() {
    el.authForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const token = el.authToken.value.trim();
      if (!token) {
        el.authError.textContent = '请输入访问码';
        return;
      }
      state.token = token;
      saveToken(token);
      state.wsRetry = 0;
      hideGate();
      updateApkLinks();
      connect();
    });

    el.btnSettings.addEventListener('click', openSheet);
    el.btnCloseSheet.addEventListener('click', closeSheet);
    el.sheetBackdrop.addEventListener('click', closeSheet);

    el.btnReconnect.addEventListener('click', () => {
      closeSheet();
      state.wsRetry = 0;
      connect();
    });

    el.btnChangeToken.addEventListener('click', () => {
      closeSheet();
      state.manualClose = true;
      clearTimeout(state.wsTimer);
      clearToken();
      state.token = '';
      if (state.ws) {
        const old = state.ws;
        state.ws = null;
        old.onopen = null;
        old.onmessage = null;
        old.onclose = null;
        try {
          old.close();
        } catch (e) {
          /* ignore */
        }
      }
      closePc();
      setView('waiting-phone');
      setPills('未连接', 'muted', '-- ms', 'muted');
      showGate('');
    });

    el.btnForget.addEventListener('click', () => {
      closeSheet();
      handleForget();
    });

    el.phRetry.addEventListener('click', () => {
      state.wsRetry = 0;
      connect();
    });

    el.btnFullscreen.addEventListener('click', async () => {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch (e) {
        toast('当前浏览器不支持全屏');
      }
    });
    document.addEventListener('fullscreenchange', () => {
      el.btnFullscreen.title = document.fullscreenElement ? '退出全屏' : '全屏';
    });

    document.querySelectorAll('.key-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-key');
        const msg = key === 'wake' ? { t: 'wake' } : { t: 'key', key };
        if (!sendCtl(msg)) toast('尚未连接手机画面');
      });
    });

    el.textForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const text = el.textInput.value;
      if (!text) return;
      if (!sendCtl({ t: 'text', text })) {
        toast('尚未连接手机画面');
        return;
      }
      el.textInput.value = '';
      el.textInput.blur();
      toast('已发送文字');
    });
  }

  function handleForget() {
    state.manualClose = true;
    clearTimeout(state.wsTimer);
    clearToken();
    state.token = '';
    if (state.ws) {
      const old = state.ws;
      state.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onclose = null;
      try {
        old.close();
      } catch (e) {
        /* ignore */
      }
    }
    closePc();
    setView('waiting-phone');
    setPills('未连接', 'muted', '-- ms', 'muted');
    showGate('');
  }

  function init() {
    bindUi();
    const hp = takeHashParams();
    if (hp.watch) state.watch = true;
    if (hp.token) saveToken(hp.token);
    state.token = hp.token || loadToken();
    updateApkLinks();
    el.setServer.textContent = wsUrl();
    if (!state.token) {
      setView('waiting-phone');
      showGate('');
      return;
    }
    connect();
  }

  init();
})();

(function () {
  'use strict';

  const printable = s => {
    if (!s) return 0;
    const chars = [...s];
    const good = chars.filter(c => /[\x20-\x7e\u4e00-\u9fff]/.test(c)).length;
    return good / chars.length;
  };

  const clampInt = (value, fallback, min, max) => {
    const n = parseInt(value, 10);
    return Math.max(min, Math.min(max, Number.isFinite(n) ? n : fallback));
  };

  const previewText = (s, maxLen = 600) => {
    const text = String(s == null ? '' : s);
    const chars = [...text];
    if (chars.length <= maxLen) return text;
    return chars.slice(0, maxLen).join('') + `\n…（已截断，共 ${chars.length} 字符）`;
  };

  const toBytes = (text, mode) => {
    if (mode === 'hex') {
      const h = String(text || '').replace(/[^0-9a-fA-F]/g, '');
      if (h.length % 2) return [];
      const out = [];
      for (let i = 0; i < h.length; i += 2) out.push(parseInt(h.slice(i, i + 2), 16));
      return out;
    }
    if (mode === 'base64') {
      try { return [...Uint8Array.from(atob(String(text || '').trim()), c => c.charCodeAt(0))]; }
      catch { return []; }
    }
    return [...new TextEncoder().encode(String(text || ''))];
  };

  const fromBytes = bytes => {
    try { return new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes)); }
    catch { return ''; }
  };

  const decodeUtf8Strict = bytes => {
    if (!bytes || !bytes.length) return null;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)); }
    catch { return null; }
  };

  const bytesToAscii = (bytes, start = 0, len = bytes.length - start) => {
    const end = Math.min(bytes.length, start + len);
    let out = '';
    for (let i = start; i < end; i += 4096) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(end, i + 4096)));
    }
    return out;
  };

  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const xorWith = (bytes, key) => bytes.map((b, i) => b ^ key[i % key.length]);

  /* --------------------------------------------------------------------------
   * 可读性评分：自动解码、XOR/Vigenère 自动求解共用
   * ------------------------------------------------------------------------ */

  const COMMON_WORDS = new Set(('the and that have for not with you this but his from they say her she will one all would there their what so up out if about who get which go me when make can like time no just him know take into your some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us is to of in it on at by an be as he we or was were has had do does did been are').split(' '));
  const COMMON_BIGRAMS = ['th', 'he', 'in', 'er', 'an', 're', 'on', 'at', 'en', 'nd', 'ti', 'es', 'or', 'te', 'of', 'ed', 'is', 'it', 'al', 'ar', 'st', 'to', 'nt', 'ng', 'se', 'ha', 'as', 'ou', 'io', 'le', 've', 'co', 'me', 'de', 'hi', 'ri', 'ro', 'ic', 'ne', 'ea', 'ra', 'ce', 'li', 'ch', 'll', 'be', 'ma', 'si', 'om', 'ur'];

  function textQuality(s) {
    if (!s) return null;
    const chars = [...String(s)];
    if (chars.length < 2) return null;
    let good = 0, bad = 0, letters = 0, cjk = 0;
    for (const ch of chars) {
      const cp = ch.codePointAt(0);
      if (cp === 0xfffd) { bad++; continue; }
      if (ch === '\n' || ch === '\r' || ch === '\t') { good++; continue; }
      if (cp < 0x20 || cp === 0x7f) { bad++; continue; }
      if (cp <= 0x7e) {
        good++;
        if ((cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122)) letters++;
      } else if ((cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf) ||
                 (cp >= 0x3000 && cp <= 0x303f) || (cp >= 0xff00 && cp <= 0xffef)) {
        good++;
        cjk++;
      } else if (/[\p{L}\p{N}\p{P}\p{S}]/u.test(ch)) {
        good++;
      } else {
        bad++;
      }
    }
    const n = chars.length;
    const ratio = good / n;
    if (bad > Math.max(1, Math.floor(n * 0.02)) || ratio < 0.82) return null;

    let score = ratio * 1.5;
    if (cjk / n > 0.25) {
      score += 1.2;
    } else if (letters / n > 0.35) {
      const lower = String(s).toLowerCase();
      const words = lower.match(/[a-z]{2,}/g) || [];
      let common = 0, longWords = 0;
      for (const w of words) {
        if (w.length > 2) longWords++;
        if (COMMON_WORDS.has(w)) common++;
      }
      if (longWords) score += Math.min(1.5, (common / longWords) * 3.5);
      let bg = 0;
      for (const b of COMMON_BIGRAMS) if (lower.includes(b)) bg++;
      score += Math.min(1.2, bg / 18);
      const knownFlag = s.match(/(?:flag|ctf|answer|token|secret|key)\{[A-Za-z0-9_@!?+\-=/.,:; ]{1,200}\}/i);
      if (knownFlag) {
        score += 7 * Math.max(0.2, Math.min(1, knownFlag[0].length / n));
      } else {
        const genericFlag = s.match(/[a-z0-9_]{2,30}\{[A-Za-z0-9_@!?+\-=/.,:; ]{1,200}\}/i);
        if (genericFlag) score += 1.8 * Math.max(0.2, Math.min(1, genericFlag[0].length / n));
      }
      if (/\b(?:the|and|that|with|this|from|have|your|flag)\b/i.test(s)) score += 0.4;
      if (/"[\w-]+"\s*:/.test(s)) score += 1.2;
    }
    if (n < 6) score -= 0.5;
    score -= bad * 1.5;
    const repeatedRuns = (String(s).match(/(.)\1{3,}/g) || []).length;
    if (repeatedRuns) score -= Math.min(1.5, repeatedRuns * 0.15);
    return { ratio, score };
  }

  /* --------------------------------------------------------------------------
   * XOR 工具
   * ------------------------------------------------------------------------ */

  function buildByteScore() {
    const flagPunctuation = '{}_-';
    const punctuation = '[]()!?.,:;\'"-+/=@#$%^&*<>|~`\\';
    const table = new Float32Array(256);
    for (let b = 0; b < 256; b++) {
      if (b === 32) table[b] = 2.8;
      else if ((b >= 65 && b <= 90) || (b >= 97 && b <= 122)) table[b] = 2.8;
      else if (b >= 48 && b <= 57) table[b] = 1.6;
      else if (flagPunctuation.includes(String.fromCharCode(b))) table[b] = 1.2;
      else if (punctuation.includes(String.fromCharCode(b))) table[b] = 0.4;
      else if (b === 9 || b === 10 || b === 13) table[b] = 0.3;
      else if (b >= 32 && b <= 126) table[b] = 0.4;
      else if (b >= 128) table[b] = -1.5;
      else table[b] = -7.0;
    }
    return table;
  }
  const BYTE_SCORE = buildByteScore();

  function bestSingleByteXor(counts) {
    let bestKey = 0, bestScore = -Infinity;
    for (let k = 0; k < 256; k++) {
      let score = 0;
      for (let b = 0; b < 256; b++) {
        const c = counts[b];
        if (c) score += c * BYTE_SCORE[b ^ k];
      }
      if (score > bestScore) { bestScore = score; bestKey = k; }
    }
    return { key: bestKey, score: bestScore };
  }

  function autoXor(bytes, maxLen) {
    const sample = bytes.slice(0, Math.min(bytes.length, 4096));
    if (sample.length < 2) return '自动求解: 输入太短';
    const limit = Math.min(clampInt(maxLen, 32, 1, 64), sample.length - 1);
    const keyMap = new Map();
    const addKey = key => {
      if (!key || !key.length || key.length > sample.length) return;
      const k = hex(key);
      if (!keyMap.has(k)) keyMap.set(k, key.slice());
    };

    // 1) 常见明文开头（flag 题最常见）反推不超过前缀长度的密钥
    const prefixes = ['flag{', 'FLAG{', 'ctf{', 'CTF{', 'The ', 'the ', 'This', 'this'];
    for (const prefix of prefixes) {
      const pb = [...new TextEncoder().encode(prefix)];
      const maxL = Math.min(limit, pb.length, sample.length);
      for (let len = 1; len <= maxL; len++) {
        const key = new Uint8Array(len);
        for (let i = 0; i < len; i++) key[i] = sample[i] ^ pb[i];
        addKey(key);
      }
    }

    // 2) 所有单字节密钥直接按整段明文评分
    for (let k = 0; k < 256; k++) addKey(new Uint8Array([k]));

    // 3) 每个候选长度的逐列最优密钥
    const rows = [];
    for (let len = 1; len <= limit; len++) {
      const columns = Array.from({ length: len }, () => new Uint32Array(256));
      for (let i = 0; i < sample.length; i++) columns[i % len][sample[i]]++;
      let icSum = 0, icCols = 0;
      for (const col of columns) {
        let total = 0, sum = 0;
        for (let b = 0; b < 256; b++) {
          const c = col[b];
          if (c) { total += c; sum += c * (c - 1); }
        }
        if (total >= 2) { icSum += sum / (total * (total - 1)); icCols++; }
      }
      let dist = 0, count = 0;
      for (let i = 0; i + 2 * len <= sample.length; i += len) {
        for (let j = 0; j < len; j++) {
          let x = sample[i + j] ^ sample[i + len + j];
          while (x) { dist += x & 1; x >>= 1; }
        }
        count += len;
      }
      rows.push({
        len,
        columns,
        avgHamming: count ? dist / count : 999,
        ic: icCols ? icSum / icCols : 0
      });
    }
    const byIc = rows.slice().sort((a, b) => b.ic - a.ic || a.len - b.len).slice(0, 8);
    const byHamming = rows.slice().sort((a, b) => a.avgHamming - b.avgHamming || a.len - b.len).slice(0, 4);
    const pick = new Map();
    byIc.concat(byHamming).forEach(r => { if (!pick.has(r.len)) pick.set(r.len, r); });
    for (const row of pick.values()) {
      const key = new Uint8Array(row.len);
      for (let c = 0; c < row.len; c++) key[c] = bestSingleByteXor(row.columns[c]).key;
      addKey(key);
    }

    const candidates = [];
    for (const [keyHex, key] of keyMap) {
      const text = decodeUtf8Strict(xorWith(sample, key));
      if (!text) continue;
      const q = textQuality(text);
      if (!q) continue;
      candidates.push({
        len: key.length,
        keyHex,
        keyText: [...key].every(b => b >= 32 && b <= 126) ? String.fromCharCode(...key) : '',
        text,
        quality: q.score,
        rankScore: q.score - 0.12 * key.length
      });
    }
    candidates.sort((a, b) => b.rankScore - a.rankScore || a.len - b.len);

    const unique = [];
    const seenPlain = new Set();
    for (const c of candidates) {
      if (seenPlain.has(c.text)) continue;
      seenPlain.add(c.text);
      unique.push(c);
      if (unique.length >= 4) break;
    }
    if (!unique.length) {
      return '自动求解（重复密钥）\n未找到可读明文；可增大最大密钥长度，或改用单字节枚举/crib 模式。';
    }
    const lines = [
      '自动求解（重复密钥）',
      `分析字节数: ${sample.length}${bytes.length > sample.length ? '（输入较长，按前 4096 字节分析）' : ''}`
    ];
    if (sample.length < 32) lines.push('提示: 密文较短，自动求解可能不稳定，可结合 crib 模式验证。');
    unique.forEach((c, i) => {
      const keyLabel = c.keyText ? `Key=${c.keyText} (${c.keyHex})` : `Key=${c.keyHex}`;
      lines.push('');
      lines.push(`#${i + 1} 长度 ${c.len} · ${keyLabel} · 评分 ${c.rankScore.toFixed(2)}`);
      lines.push(`明文: ${previewText(c.text, 600)}`);
    });
    return lines.join('\n');
  }

  function xorTool(text, mode, key, maxLen, crib, inputMode) {
    const bytes = toBytes(text, inputMode);
    if (!bytes.length) return '请输入 hex / base64 / 文本';

    if (mode === 'auto') return autoXor(bytes, maxLen);

    if (mode === 'single') {
      const out = [];
      for (let k = 0; k < 256; k++) {
        const plain = fromBytes(bytes.map(b => b ^ k));
        if (printable(plain) >= 0.9) out.push(`Key=${k.toString(16).padStart(2, '0')}: ${plain}`);
        if (out.length >= 64) break;
      }
      return out.length ? out.join('\n') : '没有可打印结果';
    }

    if (mode === 'repeat') {
      const kb = toBytes(key || '', /^[0-9a-fA-F\s]+$/.test(key || '') ? 'hex' : 'text');
      if (!kb.length) return '请输入重复密钥（hex 或文本）';
      const plain = fromBytes(xorWith(bytes, kb));
      return `Key=${hex(kb)}\n明文: ${plain}\nHex: ${hex(xorWith(bytes, kb))}`;
    }

    if (mode === 'keylen') {
      const limit = Math.max(1, Math.min(64, parseInt(maxLen, 10) || 32));
      const rows = [];
      for (let len = 1; len <= limit && len + 1 < bytes.length; len += 1) {
        let dist = 0, count = 0;
        for (let i = 0; i + 2 * len <= bytes.length; i += len) {
          for (let j = 0; j < len; j++) {
            const x = bytes[i + j] ^ bytes[i + len + j];
            let bits = 0;
            for (let b = 0; b < 8; b++) bits += (x >> b) & 1;
            dist += bits;
          }
          count += len;
        }
        rows.push({ len, avg: count ? dist / count : 999 });
      }
      rows.sort((a, b) => a.avg - b.avg);
      return rows.slice(0, 8).map(r => `长度 ${r.len}: 平均汉明距离 ${r.avg.toFixed(3)}`).join('\n');
    }

    if (mode === 'crib') {
      const c = String(crib || '');
      if (!c) return '请输入 crib';
      const cb = [...new TextEncoder().encode(c)];
      const out = [];
      for (let i = 0; i + cb.length <= bytes.length; i++) {
        const k = cb.map((b, j) => bytes[i + j] ^ b);
        const kt = fromBytes(k);
        if (printable(kt) >= 0.9) out.push(`位置 ${i}: key=${hex(k)} (${kt})`);
        if (out.length >= 40) break;
      }
      return out.length ? out.join('\n') : '没有可打印的 crib 位置';
    }

    if (mode === 'many') {
      const lines = String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) return '请每行输入一段密文';
      const out = [];
      for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) {
          const a = toBytes(lines[i], inputMode), b = toBytes(lines[j], inputMode);
          if (!a.length || !b.length) continue;
          const n = Math.min(a.length, b.length);
          const x = a.slice(0, n).map((v, k) => v ^ b[k]);
          out.push(`${i + 1}^${j + 1}: ${fromBytes(x)}`);
        }
      }
      return out.join('\n');
    }

    return '未知模式';
  }

  /* --------------------------------------------------------------------------
   * 频率分析 / Vigenère 分析
   * ------------------------------------------------------------------------ */

  function frequency(text) {
    const letters = (String(text || '').toUpperCase().match(/[A-Z]/g) || []).join('');
    const n = letters.length;
    if (!n) return '没有字母';
    const count = {};
    for (const c of letters) count[c] = (count[c] || 0) + 1;
    const rows = Object.entries(count).sort((a, b) => b[1] - a[1]);
    const ic = n > 1 ? rows.reduce((s, [, v]) => s + v * (v - 1), 0) / (n * (n - 1)) : 0;
    const bigrams = {}, trigrams = {};
    for (let i = 0; i < letters.length - 1; i++) bigrams[letters.slice(i, i + 2)] = (bigrams[letters.slice(i, i + 2)] || 0) + 1;
    for (let i = 0; i < letters.length - 2; i++) trigrams[letters.slice(i, i + 3)] = (trigrams[letters.slice(i, i + 3)] || 0) + 1;
    const top = (obj, k) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, k).map(([s, v]) => `${s}:${v}`).join(' ');
    return [
      `字母数: ${n}`,
      `频率: ${rows.map(([c, v]) => `${c}:${v}(${(v * 100 / n).toFixed(1)}%)`).join(' ')}`,
      `IC: ${ic.toFixed(4)}`,
      `Friedman 估计密钥长度: ${ic > 0.038 ? ((0.027 * n) / ((n - 1) * ic - 0.038 * n + 0.065)).toFixed(2) : '-'}`,
      `常见双字母: ${top(bigrams, 10)}`,
      `常见三字母: ${top(trigrams, 10)}`
    ].join('\n');
  }

  const EN_FREQ = [0.08167, 0.01492, 0.02782, 0.04253, 0.12702, 0.02228, 0.02015, 0.06094, 0.06966, 0.00153, 0.00772, 0.04025, 0.02406, 0.06749, 0.07507, 0.01929, 0.00095, 0.05987, 0.06327, 0.09056, 0.02758, 0.00978, 0.02360, 0.00150, 0.01974, 0.00074];

  function vigenereDecrypt(text, key) {
    const shifts = [...String(key || '').toUpperCase()].filter(c => /[A-Z]/.test(c)).map(c => c.charCodeAt(0) - 65);
    if (!shifts.length) return '';
    let ki = 0, out = '';
    for (const ch of String(text || '')) {
      if (/[A-Za-z]/.test(ch)) {
        const base = ch <= 'Z' ? 65 : 97;
        const value = (ch.charCodeAt(0) - base - shifts[ki % shifts.length] + 26) % 26;
        out += String.fromCharCode(base + value);
        ki++;
      } else {
        out += ch;
      }
    }
    return out;
  }

  function recoverVigenereKey(letters, len) {
    const columns = Array.from({ length: len }, () => new Array(26).fill(0));
    for (let i = 0; i < letters.length; i++) columns[i % len][letters.charCodeAt(i) - 65]++;
    let key = '';
    for (let c = 0; c < len; c++) {
      const counts = columns[c];
      const total = counts.reduce((a, b) => a + b, 0);
      let bestShift = 0, bestChi = Infinity;
      for (let shift = 0; shift < 26; shift++) {
        let chi = 0;
        for (let j = 0; j < 26; j++) {
          const expected = EN_FREQ[j] * total;
          const observed = counts[(j + shift) % 26];
          chi += (observed - expected) * (observed - expected) / expected;
        }
        if (chi < bestChi) { bestChi = chi; bestShift = shift; }
      }
      key += String.fromCharCode(65 + bestShift);
    }
    return key;
  }

  function vigenereAnalyze(text, maxLen, key) {
    const letters = (String(text || '').toUpperCase().match(/[A-Z]/g) || []).join('');
    if (!letters) return '没有字母';
    const limit = Math.max(1, Math.min(30, parseInt(maxLen, 10) || 20));
    const rows = [];
    for (let len = 1; len <= limit; len++) {
      let sum = 0, cols = 0;
      for (let i = 0; i < len; i++) {
        let col = '';
        for (let j = i; j < letters.length; j += len) col += letters[j];
        const n = col.length;
        if (n < 2) continue;
        const count = {};
        for (const c of col) count[c] = (count[c] || 0) + 1;
        sum += Object.values(count).reduce((s, v) => s + v * (v - 1), 0) / (n * (n - 1));
        cols++;
      }
      if (cols) rows.push({ len, ic: sum / cols });
    }
    rows.sort((a, b) => b.ic - a.ic);

    const repeats = new Map();
    for (let len = 3; len <= 5; len++) {
      for (let i = 0; i + len <= letters.length; i++) {
        const s = letters.slice(i, i + len);
        if (!repeats.has(s)) repeats.set(s, []);
        repeats.get(s).push(i);
      }
    }
    const dists = [];
    for (const pos of repeats.values()) {
      for (let i = 1; i < pos.length; i++) dists.push(pos[i] - pos[i - 1]);
    }
    const kasiski = [];
    for (let len = 2; len <= limit; len++) {
      const hits = dists.filter(d => d % len === 0).length;
      if (hits) kasiski.push({ len, hits });
    }
    kasiski.sort((a, b) => b.hits - a.hits || a.len - b.len);

    const out = [
      `IC 候选长度: ${rows.slice(0, 8).map(r => `${r.len}(${r.ic.toFixed(4)})`).join(' ')}`,
      `Kasiski 候选长度: ${kasiski.slice(0, 8).map(r => `${r.len}(${r.hits})`).join(' ')}`
    ];

    if (letters.length >= 12) {
      if (letters.length < 120) out.push('提示: 密文字母少于 120，密钥恢复与评分可能不稳定，请结合 IC/Kasiski 结果判断。');
      const lengths = [];
      const addLen = len => {
        if (len >= 1 && len <= limit && letters.length / len >= 3 && !lengths.includes(len)) lengths.push(len);
      };
      rows.slice(0, 6).forEach(r => addLen(r.len));
      kasiski.slice(0, 4).forEach(r => addLen(r.len));
      for (let len = 1; len <= Math.min(6, limit); len++) addLen(len);
      lengths.sort((a, b) => a - b);

      const candidates = [];
      const seenKeys = new Set();
      const seenPlains = new Set();
      for (const len of lengths.slice(0, 10)) {
        const recovered = recoverVigenereKey(letters, len);
        if (seenKeys.has(recovered)) continue;
        seenKeys.add(recovered);
        const plain = vigenereDecrypt(text, recovered);
        if (seenPlains.has(plain)) continue;
        seenPlains.add(plain);
        const q = textQuality(plain);
        if (!q) continue;
        candidates.push({ key: recovered, plain, quality: q.score, rankScore: q.score - 0.12 * len });
      }
      candidates.sort((a, b) => b.rankScore - a.rankScore);
      if (candidates.length) {
        out.push('');
        out.push('自动恢复候选:');
        candidates.slice(0, 3).forEach((c, i) => {
          out.push(`#${i + 1} 密钥 ${c.key} · 评分 ${c.rankScore.toFixed(2)}`);
          out.push(`解密: ${previewText(c.plain, 300)}`);
        });
      } else {
        out.push('');
        out.push('自动恢复: 未找到可读候选（文本可能过短或不是英文）');
      }
    } else if (letters.length > 0) {
      out.push('文本过短，未做自动密钥恢复。');
    }

    if (key) out.push('', `按密钥解密: ${vigenereDecrypt(text, key)}`);
    return out.join('\n');
  }

  function transpositionBrute(text, max) {
    const limit = Math.max(2, Math.min(20, parseInt(max, 10) || 10));
    const clean = String(text || '').replace(/\s+/g, '');
    if (!clean) return '';
    const out = [];
    for (let r = 2; r <= limit; r++) {
      out.push(`Rail ${r}: ${RailFence.d(clean, r)}`);
      out.push(`W-Rail ${r}: ${WShapeRailFenceCipher.d(clean, r)}`);
      out.push(`Columnar ${r}: ${ColumnarRailCipher.d(clean, r)}`);
    }
    return out.join('\n');
  }

  /* --------------------------------------------------------------------------
   * 索引 / 取词
   * ------------------------------------------------------------------------ */

  function indexExtract(text, mode, n, regex) {
    const source = String(text || '');
    const lines = source.split(/\r?\n/).filter(l => l.length);
    if (!lines.length) return '';
    const nth = Math.max(1, parseInt(n, 10) || 1);
    const wordsOf = line => line.trim().split(/\s+/).filter(Boolean);

    if (mode === 'first') return lines.map(l => [...l][0] || '').join('');
    if (mode === 'last') return lines.map(l => [...l].pop() || '').join('');
    if (mode === 'nth') return lines.map(l => [...l][nth - 1] || '').join('');
    if (mode === 'diagonal') return lines.map((l, i) => [...l][i] || '').join('');
    if (mode === 'antiDiagonal') return lines.map((l, i) => [...l][[...l].length - 1 - i] || '').join('');
    if (mode === 'snake') return lines.map((l, i) => i % 2 ? [...l].reverse().join('') : l).join('');
    if (mode === 'spiral') {
      const grid = lines.map(l => [...l]);
      const out = [];
      let top = 0, bottom = grid.length - 1, left = 0, right = Math.max(...grid.map(l => l.length)) - 1;
      while (top <= bottom && left <= right) {
        for (let i = left; i <= right; i++) if (grid[top][i] != null) out.push(grid[top][i]);
        top++;
        for (let i = top; i <= bottom; i++) if (grid[i][right] != null) out.push(grid[i][right]);
        right--;
        if (top <= bottom) {
          for (let i = right; i >= left; i--) if (grid[bottom][i] != null) out.push(grid[bottom][i]);
          bottom--;
        }
        if (left <= right) {
          for (let i = bottom; i >= top; i--) if (grid[i][left] != null) out.push(grid[i][left]);
          left++;
        }
      }
      return out.join('');
    }
    if (mode === 'wordLength') return lines.map(l => wordsOf(l).map(w => [...w].length).join('-')).join(' ');
    if (mode === 'sort') return lines.slice().sort((a, b) => a.localeCompare(b)).join('\n');
    if (mode === 'dedup') return [...new Set([...source])].join('');
    if (mode === 'reverse') return [...source].reverse().join('');

    if (mode === 'wordFirst' || mode === 'wordLast' || mode === 'wordNth') {
      const words = lines.flatMap(wordsOf);
      return words.map(w => {
        const chars = [...w];
        if (mode === 'wordFirst') return chars[0] || '';
        if (mode === 'wordLast') return chars[chars.length - 1] || '';
        return chars[nth - 1] || '';
      }).join('');
    }
    if (mode === 'column') return lines.map(l => [...l][nth - 1] || '').join('');
    if (mode === 'regex') {
      const pattern = String(regex || '').trim();
      if (!pattern) return '请输入正则表达式（例如 [A-Z] 或 flag\\{(.*?)\\}）';
      let re;
      try { re = new RegExp(pattern, 'g'); }
      catch (err) { return `正则表达式无效: ${err.message}`; }
      const matches = [];
      for (const m of source.matchAll(re)) {
        if (m[0] === '') continue;
        const value = m.length > 1 && m[1] !== undefined ? m[1] : m[0];
        if (value !== undefined && value !== '') matches.push(value);
      }
      return matches.length ? matches.join('') : '没有匹配';
    }
    if (mode === 'sortLengthAsc' || mode === 'sortLengthDesc') {
      const dir = mode === 'sortLengthAsc' ? 1 : -1;
      return lines.map((line, i) => ({ line, i, len: [...line].length }))
        .sort((a, b) => (a.len - b.len) * dir || a.i - b.i)
        .map(item => item.line).join('\n');
    }
    return '';
  }

  /* --------------------------------------------------------------------------
   * 自动解码 2.0：多层递归 + 可读性评分 + 操作链
   * ------------------------------------------------------------------------ */

  function tryBase64(s) {
    let t = String(s).replace(/\s+/g, '');
    if (t.length < 4 || !/^[A-Za-z0-9+/_=-]+$/.test(t)) return null;
    t = t.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    if (!t.length || t.length % 4 === 1) return null;
    t += '='.repeat((4 - t.length % 4) % 4);
    try {
      const raw = atob(t);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      return decodeUtf8Strict(bytes);
    } catch { return null; }
  }

  function tryBase32(s) {
    let t = String(s).replace(/\s+/g, '').toUpperCase().replace(/=+$/, '');
    if (t.length < 4 || !/^[A-Z2-7]+$/.test(t)) return null;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = 0, value = 0;
    const bytes = [];
    for (const ch of t) {
      value = (value << 5) | alphabet.indexOf(ch);
      bits += 5;
      if (bits >= 8) { bits -= 8; bytes.push((value >> bits) & 0xff); }
    }
    return decodeUtf8Strict(bytes);
  }

  function tryHex(s) {
    const trimmed = String(s).trim().replace(/^0x/i, '').replace(/[\s:_-]/g, '');
    if (trimmed.length < 4 || trimmed.length % 2 || !/^[0-9a-fA-F]+$/.test(trimmed)) return null;
    const bytes = new Uint8Array(trimmed.length / 2);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    return decodeUtf8Strict(bytes);
  }

  function isBaseCipherError(out) {
    return typeof out !== 'string' || !out || /^(无效|不支持|编码错误|解码错误|Error)/.test(out);
  }

  function tryBaseN(s, type) {
    let t = String(s);
    if (!t) return null;
    if (type === 'base100') {
      t = t.trim();
      if (!t || !/[\u{1F600}-\u{1F7FF}]/u.test(t)) return null;
    } else if (type === 'base45') {
      // Base45 的字母表本身就包含空格，不能把空格当分隔符删掉
      t = t.replace(/[\r\n]+/g, '');
      if (!t) return null;
    } else {
      t = t.replace(/\s+/g, '');
    }
    if (type === 'base58') {
      if (t.length < 4 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(t)) return null;
    } else if (type === 'base45') {
      t = t.toUpperCase();
      if (t.length < 3 || t.length % 3 === 1 || !/^[0-9A-Z $%*+\-./:]+$/.test(t)) return null;
    } else if (type === 'base85') {
      if (t.length > 4000 || t.length < 5 || t.length % 5 === 1 || /[^\x21-\x75]/.test(t)) return null;
    } else if (type === 'base91') {
      if (t.length > 4000 || t.length < 4 || /[^\x21-\x7e]/.test(t)) return null;
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,./:;<=>?@[]^_`{|}~"';
      let v = -1, b = 0, n = 0;
      const out = [];
      for (const ch of t) {
        const c = alphabet.indexOf(ch);
        if (c < 0) continue;
        if (v < 0) v = c;
        else {
          v += c * 91;
          b |= v << n;
          n += (v & 8191) > 88 ? 13 : 14;
          while (n > 7) { out.push(b & 0xff); b >>= 8; n -= 8; }
          v = -1;
        }
      }
      if (v > -1) out.push((b | (v << n)) & 0xff);
      return decodeUtf8Strict(out);
    }
    if (typeof baseCipher === 'undefined') return null;
    try {
      const out = baseCipher.d(t, type);
      if (isBaseCipherError(out)) return null;
      return out;
    } catch { return null; }
  }

  function tryUrl(s) {
    const t = String(s);
    if (!/%[0-9a-fA-F]{2}/.test(t)) return null;
    try { return decodeURIComponent(t); } catch { return null; }
  }

  function tryHtml(s) {
    const t = String(s);
    if (!/&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/.test(t)) return null;
    if (typeof WebEncodingCipher !== 'undefined' && typeof WebEncodingCipher.htmlD === 'function') {
      try { return WebEncodingCipher.htmlD(t); } catch { /* fall through */ }
    }
    return t.replace(/&#(x?)([0-9a-fA-F]+);/g, (m, x, body) => {
      const cp = parseInt(body, x ? 16 : 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    });
  }

  function tryUnicodeEscape(s) {
    const t = String(s);
    if (!/\\u(?:\{[0-9a-fA-F]+\}|[0-9a-fA-F]{4})/.test(t)) return null;
    return t.replace(/\\u(?:\{([0-9a-fA-F]+)\}|([0-9a-fA-F]{4}))/g, (m, braced, short) => {
      const cp = parseInt(braced || short, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    });
  }

  function tryHexEscape(s) {
    const t = String(s);
    if (!/\\x[0-9a-fA-F]{2}/.test(t)) return null;
    const bytes = [];
    const re = /\\x([0-9a-fA-F]{2})|\\(.)|([^\\]+)/g;
    let m;
    while ((m = re.exec(t))) {
      if (m[1]) bytes.push(parseInt(m[1], 16));
      else if (m[2]) bytes.push(...new TextEncoder().encode(m[2]));
      else if (m[3]) bytes.push(...new TextEncoder().encode(m[3]));
    }
    return decodeUtf8Strict(bytes);
  }

  function tryQuotedPrintable(s) {
    const t = String(s);
    if (!/=[0-9A-Fa-f]{2}/.test(t)) return null;
    if (typeof WebEncodingCipher !== 'undefined' && typeof WebEncodingCipher.qpD === 'function') {
      try { return WebEncodingCipher.qpD(t); } catch { /* fall through */ }
    }
    const bytes = [];
    const clean = t.replace(/=\r?\n/g, '');
    for (let i = 0; i < clean.length; i++) {
      if (clean[i] === '=' && /^[0-9a-fA-F]{2}$/.test(clean.slice(i + 1, i + 3))) {
        bytes.push(parseInt(clean.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(...new TextEncoder().encode(clean[i]));
      }
    }
    return decodeUtf8Strict(bytes);
  }

  function tryRot13(s) {
    return [...String(s)].map(c => {
      if (c >= 'a' && c <= 'z') return String.fromCharCode((c.charCodeAt(0) - 97 + 13) % 26 + 97);
      if (c >= 'A' && c <= 'Z') return String.fromCharCode((c.charCodeAt(0) - 65 + 13) % 26 + 65);
      return c;
    }).join('');
  }

  function tryRot47(s) {
    return [...String(s)].map(c => {
      const cp = c.charCodeAt(0);
      return cp >= 33 && cp <= 126 ? String.fromCharCode(33 + ((cp - 33 + 47) % 94)) : c;
    }).join('');
  }

  function tryJwt(s) {
    const parts = String(s).trim().split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1]) return null;
    const decodeSegment = seg => {
      let t = seg.replace(/-/g, '+').replace(/_/g, '/');
      while (t.length % 4) t += '=';
      const raw = atob(t);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      return decodeUtf8Strict(bytes);
    };
    try {
      const header = JSON.parse(decodeSegment(parts[0]));
      const payload = JSON.parse(decodeSegment(parts[1]));
      if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') return null;
      return `JWT Header:\n${JSON.stringify(header, null, 2)}\n\nJWT Payload:\n${JSON.stringify(payload, null, 2)}`;
    } catch { return null; }
  }

  function tryMorse(s) {
    const t = String(s).trim();
    if (!/^[.\-xX/_\s|]+$/.test(t) || !/[.\-]/.test(t)) return null;
    if (typeof MorseCode === 'undefined' || typeof MorseCode.d !== 'function') return null;
    try {
      const out = MorseCode.d(t);
      return /^(无效|不支持|错误|请输入|没有)/.test(out) ? null : out;
    } catch { return null; }
  }

  function tryBacon(s) {
    const t = String(s).trim();
    if (!/^[abAB\s]+$/.test(t)) return null;
    if (t.replace(/\s/g, '').length % 5 !== 0) return null;
    if (typeof BaconCipher === 'undefined' || typeof BaconCipher.d !== 'function') return null;
    try {
      const out = BaconCipher.d(t);
      return /^(无效|不支持|错误|请输入|没有)/.test(out) ? null : out;
    } catch { return null; }
  }

  function tryBinary(s) {
    const t = String(s).replace(/\s+/g, '');
    if (t.length < 8 || !/^[01]+$/.test(t)) return null;
    const bytes = [];
    for (let i = 0; i + 8 <= t.length; i += 8) bytes.push(parseInt(t.slice(i, i + 8), 2));
    return decodeUtf8Strict(bytes);
  }

  function tryDecimal(s) {
    const t = String(s).trim();
    if (!/^[\d\s,;]+$/.test(t)) return null;
    const parts = t.split(/[\s,;]+/).filter(Boolean);
    if (parts.length < 2) return null;
    const bytes = [];
    for (const part of parts) {
      if (!/^\d{1,3}$/.test(part)) return null;
      const value = parseInt(part, 10);
      if (value < 0 || value > 255) return null;
      bytes.push(value);
    }
    return decodeUtf8Strict(bytes);
  }

  function autoDecode(text, maxDepth = 4) {
    const raw = String(text || '').trim();
    if (!raw) return '';
    const depthLimit = clampInt(maxDepth, 4, 1, 5);
    const MAX_INPUT = 20000;
    const start = raw.length > MAX_INPUT ? raw.slice(0, MAX_INPUT) : raw;
    const ops = [
      ['Base64', tryBase64],
      ['Base32', tryBase32],
      ['Hex', tryHex],
      ['Base58', s => tryBaseN(s, 'base58')],
      ['Base45', s => tryBaseN(s, 'base45')],
      ['Base85', s => tryBaseN(s, 'base85')],
      ['Base91', s => tryBaseN(s, 'base91')],
      ['Base100', s => tryBaseN(s, 'base100')],
      ['URL', tryUrl],
      ['HTML', tryHtml],
      ['Unicode', tryUnicodeEscape],
      ['\\x 转义', tryHexEscape],
      ['Quoted-Printable', tryQuotedPrintable],
      ['JWT', tryJwt],
      ['Morse', tryMorse],
      ['Bacon', tryBacon],
      ['Binary', tryBinary],
      ['Decimal', tryDecimal],
      ['ROT13', tryRot13],
      ['ROT47', tryRot47],
      ['Reverse', s => [...String(s)].reverse().join('')]
    ];

    const queue = [{ text: start, chain: [], depth: 0 }];
    const expandedTexts = new Set([start]);
    const candidates = new Map();
    let expanded = 0;

    while (queue.length && expanded < 260) {
      const cur = queue.shift();
      expanded++;
      for (const [name, fn] of ops) {
        let out = null;
        try { out = fn(cur.text); } catch (err) { out = null; }
        if (typeof out !== 'string' || !out || out === cur.text || out === start) continue;
        if (out.length > 30000) out = out.slice(0, 30000);
        const q = textQuality(out);
        if (!q) continue;
        const chain = cur.chain.concat(name);
        const score = q.score - 0.08 * chain.length;
        const prev = candidates.get(out);
        if (!prev || score > prev.score) {
          candidates.set(out, { text: out, chain, score, quality: q.score });
        }
        if (cur.depth + 1 < depthLimit && out.length <= MAX_INPUT && q.score >= 0.9 && !expandedTexts.has(out)) {
          expandedTexts.add(out);
          queue.push({ text: out, chain, depth: cur.depth + 1 });
        }
      }
    }

    const list = Array.from(candidates.values()).sort((a, b) =>
      b.score - a.score || a.chain.length - b.chain.length || a.text.length - b.text.length
    );
    if (!list.length) return '没有识别出可解码的结果';

    const top = list.slice(0, 10);
    const lines = [`自动解码候选（按可信度排序，最多显示 ${top.length} 条）${raw.length > MAX_INPUT ? `\n输入较长，仅分析前 ${MAX_INPUT} 字符` : ''}`];
    top.forEach((c, i) => {
      lines.push('');
      lines.push(`[${i + 1}] ${c.chain.join(' → ')} · 评分 ${c.score.toFixed(2)}`);
      lines.push(previewText(c.text, 600));
    });
    return lines.join('\n');
  }

  function mige(text) {
    const lines = String(text || '').split(/\r?\n/);
    const s = String(text || '');
    if (!s.trim()) return '';
    const items = [
      ['秋千格', [...s].reverse().join('')],
      ['卷帘格', lines.slice().reverse().join(' ')],
      ['梨花格', [...s].filter((_, i) => i % 2 === 0).join('')],
      ['白头格', lines.map(l => l.slice(1)).join(' ')],
      ['粉底格', lines.map(l => l.slice(0, -1)).join(' ')],
      ['素心格', lines.map(l => {
        const a = [...l];
        if (a.length < 3) return l;
        a.splice(Math.floor(a.length / 2), 1);
        return a.join('');
      }).join(' ')],
      ['徐妃格', [...s].filter((_, i) => i % 2 === 1).join('')],
      ['求凰格', lines.map((l, i) => i % 2 ? [...l].reverse().join('') : l).join(' ')],
      ['遥对格', `${[...(lines[0] || '')].pop() || ''} ${[...(lines[lines.length - 1] || '')][0] || ''}`],
      ['骊珠格', `${lines[0] || ''}${[...(lines[lines.length - 1] || '')].pop() || ''}`],
      ['只履格', lines[lines.length - 1] || ''],
      ['脱帽格', (lines[0] || '').slice(1)]
    ];
    return items.map(([name, value]) => `${name}: ${value}`).join('\n');
  }

  /* --------------------------------------------------------------------------
   * 文件 / 容器检查
   * ------------------------------------------------------------------------ */

  function readU16BE(bytes, off) { return (bytes[off] << 8) | bytes[off + 1]; }
  function readU16LE(bytes, off) { return bytes[off] | (bytes[off + 1] << 8); }
  function readU32LE(bytes, off) {
    return (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0;
  }
  function readU32BE(bytes, off) {
    return ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
  }
  function startsWithBytes(bytes, sig, offset = 0) {
    if (bytes.length < offset + sig.length) return false;
    for (let i = 0; i < sig.length; i++) if (bytes[offset + i] !== sig[i]) return false;
    return true;
  }
  function findLastSequence(bytes, seq) {
    for (let i = bytes.length - seq.length; i >= 0; i--) {
      let ok = true;
      for (let j = 0; j < seq.length; j++) if (bytes[i + j] !== seq[j]) { ok = false; break; }
      if (ok) return i;
    }
    return -1;
  }
  function formatSize(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(2)} MB`;
  }
  function shannonEntropy(bytes) {
    const n = bytes.length;
    if (!n) return 0;
    const counts = new Uint32Array(256);
    for (let i = 0; i < n; i++) counts[bytes[i]]++;
    let h = 0;
    for (let i = 0; i < 256; i++) {
      if (!counts[i]) continue;
      const p = counts[i] / n;
      h -= p * Math.log2(p);
    }
    return h;
  }
  function hexDump(bytes, limit) {
    const n = Math.min(bytes.length, limit);
    const lines = [];
    for (let off = 0; off < n; off += 16) {
      const row = bytes.subarray(off, Math.min(n, off + 16));
      const h = Array.from(row, b => b.toString(16).padStart(2, '0')).join(' ').padEnd(47, ' ');
      const a = Array.from(row, b => b >= 32 && b <= 126 ? String.fromCharCode(b) : '.').join('');
      lines.push(`${off.toString(16).padStart(8, '0')}  ${h}  |${a}|`);
    }
    return lines.join('\n');
  }
  function extractAsciiStrings(bytes, minLen, limit = 80) {
    const result = [];
    const seen = new Set();
    const add = (s, maxLen = 160) => {
      const text = s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
      if (text.length < minLen || seen.has(text)) return;
      seen.add(text);
      result.push(text);
    };
    let cur = '';
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b >= 0x20 && b <= 0x7e) cur += String.fromCharCode(b);
      else {
        if (cur.length >= minLen) add(cur);
        cur = '';
        if (result.length >= limit) return result;
      }
    }
    if (cur.length >= minLen) add(cur);
    if (result.length < limit) {
      for (let off = 0; off <= 1 && result.length < limit; off++) {
        let run = '';
        for (let i = off; i + 1 < bytes.length; i += 2) {
          if (bytes[i + 1] === 0 && bytes[i] >= 0x20 && bytes[i] <= 0x7e) {
            run += String.fromCharCode(bytes[i]);
          } else {
            if (run.length >= minLen) add(run);
            run = '';
            if (result.length >= limit) break;
          }
        }
        if (run.length >= minLen) add(run);
      }
    }
    return result;
  }
  function textSniff(bytes) {
    const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
    if (!sample.length || sample.includes(0)) return null;
    try {
      const s = new TextDecoder('utf-8', { fatal: true }).decode(sample);
      const chars = [...s];
      let good = 0;
      for (const ch of chars) {
        const cp = ch.codePointAt(0);
        if (cp >= 32 || cp === 9 || cp === 10 || cp === 13) good++;
      }
      return good / chars.length >= 0.9 ? s : null;
    } catch { return null; }
  }

  function parsePngInfo(bytes) {
    const info = [];
    const chunks = [];
    const texts = [];
    let off = 8;
    let chunkCount = 0;
    let trailingOffset = null;
    while (off + 12 <= bytes.length) {
      const len = readU32BE(bytes, off);
      const type = bytesToAscii(bytes, off + 4, 4);
      if (!/^[A-Za-z]{4}$/.test(type)) break;
      const dataStart = off + 8;
      const dataEnd = dataStart + len;
      if (dataEnd + 4 > bytes.length) {
        info.push(`${type} 块声明长度 ${len} 超出文件范围，解析停止`);
        break;
      }
      chunkCount++;
      if (chunks.length < 14) chunks.push(`${type}(${len})`);
      if (type === 'IHDR' && len >= 13) {
        info.push(`尺寸: ${readU32BE(bytes, dataStart)}×${readU32BE(bytes, dataStart + 4)} · 位深 ${bytes[dataStart + 8]} · 颜色类型 ${bytes[dataStart + 9]}`);
      } else if (type === 'tEXt') {
        const data = bytes.subarray(dataStart, dataEnd);
        const z = data.indexOf(0);
        const key = z >= 0 ? bytesToAscii(data, 0, z) : '';
        const value = z >= 0 ? bytesToAscii(data, z + 1, data.length - z - 1) : bytesToAscii(data);
        if (texts.length < 12) texts.push(`tEXt ${key}: ${value.length > 200 ? value.slice(0, 200) + '…' : value}`);
      } else if (type === 'zTXt' || type === 'iTXt') {
        const data = bytes.subarray(dataStart, dataEnd);
        const z = data.indexOf(0);
        const key = z >= 0 ? bytesToAscii(data, 0, z) : '';
        if (texts.length < 12) texts.push(`${type} ${key}: [文本块，${data.length} 字节]`);
      }
      off = dataEnd + 4;
      if (type === 'IEND') { trailingOffset = off; break; }
    }
    return { info, chunks, chunkCount, texts, trailingOffset };
  }

  function parseJpegInfo(bytes) {
    const info = [];
    const comments = [];
    let off = 2;
    let trailingOffset = null;
    const sofMarkers = new Set([0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF]);
    while (off + 3 < bytes.length) {
      if (bytes[off] !== 0xFF) { off++; continue; }
      let marker = bytes[off + 1];
      while (marker === 0xFF && off + 2 < bytes.length) { off++; marker = bytes[off + 1]; }
      if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { off += 2; continue; }
      if (marker === 0xD9 || marker === 0xDA) break;
      if (off + 3 >= bytes.length) break;
      const len = readU16BE(bytes, off + 2);
      if (len < 2 || off + 2 + len > bytes.length) break;
      const dataStart = off + 4;
      const dataEnd = off + 2 + len;
      if (sofMarkers.has(marker) && dataEnd - dataStart >= 5) {
        info.push(`尺寸: ${readU16BE(bytes, dataStart + 3)}×${readU16BE(bytes, dataStart + 1)} · 分量 ${bytes[dataStart + 5] || '?'}`);
      } else if (marker === 0xFE) {
        if (comments.length < 8) comments.push(bytesToAscii(bytes, dataStart, dataEnd - dataStart).replace(/\0+$/, '').slice(0, 300));
      } else if (marker === 0xE1 && dataEnd - dataStart > 6 && bytesToAscii(bytes, dataStart, 4) === 'Exif') {
        info.push('含 EXIF (APP1)');
      } else if (marker === 0xE0 && dataEnd - dataStart > 5 && bytesToAscii(bytes, dataStart, 4) === 'JFIF') {
        info.push('含 JFIF (APP0)');
      }
      off = dataEnd;
    }
    const eoi = findLastSequence(bytes, [0xFF, 0xD9]);
    if (eoi >= 0) trailingOffset = eoi + 2;
    return { info, comments, trailingOffset };
  }

  function parseGifInfo(bytes) {
    if (bytes.length < 10) return { info: [], trailingOffset: null };
    const version = bytesToAscii(bytes, 0, 6);
    const w = readU16LE(bytes, 6), h = readU16LE(bytes, 8);
    return { info: [`版本 ${version} · 尺寸 ${w}×${h}`], trailingOffset: null };
  }

  function parseZipInfo(bytes) {
    const eocdSig = [0x50, 0x4B, 0x05, 0x06];
    let eocd = -1;
    const minStart = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minStart; i--) {
      if (startsWithBytes(bytes, eocdSig, i)) {
        const commentLen = readU16LE(bytes, i + 20);
        if (i + 22 + commentLen <= bytes.length) { eocd = i; break; }
      }
    }
    if (eocd < 0) return { info: ['未找到 ZIP 中央目录结束记录'], entries: [], trailingOffset: null };
    const total = readU16LE(bytes, eocd + 10);
    const cdOffset = readU32LE(bytes, eocd + 16);
    const commentLen = readU16LE(bytes, eocd + 20);
    const comment = bytesToAscii(bytes, eocd + 22, commentLen);
    const entries = [];
    let p = cdOffset;
    for (let i = 0; i < total && p + 46 <= bytes.length && entries.length < 60; i++) {
      if (readU32LE(bytes, p) !== 0x02014b50) break;
      const flags = readU16LE(bytes, p + 8);
      const method = readU16LE(bytes, p + 10);
      const compSize = readU32LE(bytes, p + 20);
      const uncompSize = readU32LE(bytes, p + 24);
      const nameLen = readU16LE(bytes, p + 28);
      const extraLen = readU16LE(bytes, p + 30);
      const fileCommentLen = readU16LE(bytes, p + 32);
      const nameStart = p + 46;
      if (nameStart + nameLen + extraLen + fileCommentLen > bytes.length) break;
      let name = '';
      try {
        name = new TextDecoder('utf-8', { fatal: (flags & 0x800) !== 0 }).decode(bytes.subarray(nameStart, nameStart + nameLen));
      } catch {
        name = bytesToAscii(bytes, nameStart, nameLen);
      }
      entries.push({ name, method, compSize, uncompSize });
      p = nameStart + nameLen + extraLen + fileCommentLen;
    }
    const trailingOffset = eocd + 22 + commentLen <= bytes.length ? eocd + 22 + commentLen : null;
    return {
      info: [`条目 ${total}${total === 0xffff ? '（可能是 ZIP64，当前仅解析常规目录）' : ''}${comment ? ` · 注释: ${comment.slice(0, 120)}` : ''}`],
      entries,
      trailingOffset
    };
  }

  function detectFileType(bytes) {
    const b = bytes;
    if (startsWithBytes(b, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return { type: 'PNG', label: 'PNG 图片' };
    if (startsWithBytes(b, [0xFF, 0xD8, 0xFF])) return { type: 'JPEG', label: 'JPEG 图片' };
    if (startsWithBytes(b, [0x47, 0x49, 0x46, 0x38])) return { type: 'GIF', label: 'GIF 图片' };
    if (startsWithBytes(b, [0x50, 0x4B, 0x03, 0x04]) || startsWithBytes(b, [0x50, 0x4B, 0x05, 0x06]) || startsWithBytes(b, [0x50, 0x4B, 0x07, 0x08])) return { type: 'ZIP', label: 'ZIP 容器' };
    if (startsWithBytes(b, [0x25, 0x50, 0x44, 0x46, 0x2D])) return { type: 'PDF', label: 'PDF 文档' };
    if (startsWithBytes(b, [0x1F, 0x8B])) return { type: 'GZIP', label: 'gzip 压缩数据' };
    if (startsWithBytes(b, [0x42, 0x5A, 0x68])) return { type: 'BZIP2', label: 'bzip2 压缩数据' };
    if (startsWithBytes(b, [0xFD, 0x37, 0x7A, 0x58, 0x5A, 0x00])) return { type: 'XZ', label: 'xz 压缩数据' };
    if (startsWithBytes(b, [0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C])) return { type: '7Z', label: '7-Zip 压缩包' };
    if (startsWithBytes(b, [0x52, 0x61, 0x72, 0x21, 0x1A, 0x07])) return { type: 'RAR', label: 'RAR 压缩包' };
    if (startsWithBytes(b, [0x42, 0x4D])) return { type: 'BMP', label: 'BMP 图片' };
    if (startsWithBytes(b, [0x52, 0x49, 0x46, 0x46])) {
      const sub = bytesToAscii(b, 8, 4);
      if (sub === 'WAVE') return { type: 'WAV', label: 'WAV 音频' };
      if (sub === 'AVI ') return { type: 'AVI', label: 'AVI 视频' };
      if (sub === 'WEBP') return { type: 'WEBP', label: 'WebP 图片' };
    }
    if (startsWithBytes(b, [0x4F, 0x67, 0x67, 0x53])) return { type: 'OGG', label: 'Ogg 容器' };
    if (startsWithBytes(b, [0x66, 0x4C, 0x61, 0x43])) return { type: 'FLAC', label: 'FLAC 音频' };
    if (startsWithBytes(b, [0x49, 0x44, 0x33])) return { type: 'MP3', label: 'MP3 音频' };
    if (startsWithBytes(b, [0x7F, 0x45, 0x4C, 0x46])) return { type: 'ELF', label: 'ELF 可执行文件' };
    if (startsWithBytes(b, [0x4D, 0x5A])) return { type: 'PE', label: 'PE / DOS 可执行文件（猜测）' };
    if (startsWithBytes(b, [0x53, 0x51, 0x4C, 0x69, 0x74, 0x65, 0x20, 0x66, 0x6F, 0x72, 0x6D, 0x61, 0x74, 0x20, 0x33, 0x00])) return { type: 'SQLITE', label: 'SQLite 数据库' };
    if (startsWithBytes(b, [0xCA, 0xFE, 0xBA, 0xBE])) return { type: 'CLASS', label: 'Java class / Mach-O fat（猜测）' };
    if (bytesToAscii(b, 257, 5) === 'ustar') return { type: 'TAR', label: 'TAR 归档' };
    const sniff = textSniff(b);
    if (sniff) {
      const trimmed = sniff.replace(/^\uFEFF/, '').trimStart();
      if (/^<!doctype html|^<html[\s>]/i.test(trimmed)) return { type: 'HTML', label: 'HTML 文本' };
      if (/^<\?xml[\s>]/i.test(trimmed)) return { type: 'XML', label: 'XML 文本' };
      if (/^[\[{]/.test(trimmed)) {
        const whole = b.length <= 2 * 1024 * 1024 ? decodeUtf8Strict(b) : null;
        if (whole) { try { JSON.parse(whole); return { type: 'JSON', label: 'JSON 文本' }; } catch { /* not json */ } }
      }
      return { type: 'TEXT', label: '纯文本' };
    }
    return { type: 'UNKNOWN', label: '未识别类型' };
  }

  function formatTrailing(bytes, offset, label) {
    if (offset == null || offset >= bytes.length) return [];
    const extra = bytes.subarray(offset);
    const lines = [`${label}: ${extra.length} 字节 @ 0x${offset.toString(16)}`];
    lines.push(`  开头: ${hex(extra.slice(0, 64))}${extra.length > 64 ? ' …' : ''}`);
    const ascii = bytesToAscii(extra, 0, Math.min(extra.length, 80)).replace(/[^\x20-\x7e]/g, '.');
    lines.push(`  ASCII: ${ascii}${extra.length > 80 ? ' …' : ''}`);
    return lines;
  }

  function inspectFileBytes(bytes, name, options = {}) {
    if (!bytes || !bytes.length) return '文件为空';
    const originalSize = Number.isFinite(options.originalSize) ? options.originalSize : bytes.length;
    const stringsMin = clampInt(options.stringsMin, 4, 3, 16);
    const hexLimit = clampInt(options.hexLimit, 256, 16, 4096);
    const typeInfo = detectFileType(bytes);
    let label = typeInfo.label;
    let details = [];
    const infoLines = [];

    if (typeInfo.type === 'PNG') {
      const png = parsePngInfo(bytes);
      details = png.info;
      if (png.chunkCount) {
        details.push(`块(${png.chunkCount}): ${png.chunks.join(' ')}${png.chunkCount > png.chunks.length ? ' …' : ''}`);
      }
      if (png.texts.length) details.push(...png.texts);
      infoLines.push(...formatTrailing(bytes, png.trailingOffset, '尾部数据（IEND 后）'));
    } else if (typeInfo.type === 'JPEG') {
      const jpg = parseJpegInfo(bytes);
      details = jpg.info;
      if (jpg.comments.length) details.push(...jpg.comments.map(c => `COM: ${c}`));
      infoLines.push(...formatTrailing(bytes, jpg.trailingOffset, '尾部数据（EOI 后）'));
    } else if (typeInfo.type === 'GIF') {
      const gif = parseGifInfo(bytes);
      details = gif.info;
    } else if (typeInfo.type === 'ZIP') {
      const zip = parseZipInfo(bytes);
      details = zip.info;
      const names = zip.entries.map(e => `${e.name} [${e.method === 0 ? 'store' : e.method === 8 ? 'deflate' : `method ${e.method}`}, ${e.compSize}→${e.uncompSize} B]`);
      if (names.length) details.push(`条目列表:`, ...names.map(n => `  ${n}`), ...(zip.entries.length < totalZipEntries(bytes) ? ['  …'] : []));
      if (zip.entries.some(e => e.name === 'word/document.xml')) label = 'DOCX 文档（ZIP 容器）';
      else if (zip.entries.some(e => e.name === 'xl/workbook.xml')) label = 'XLSX 表格（ZIP 容器）';
      else if (zip.entries.some(e => e.name === 'ppt/presentation.xml')) label = 'PPTX 演示（ZIP 容器）';
      else if (zip.entries.some(e => e.name === 'AndroidManifest.xml')) label = 'APK / JAR（ZIP 容器）';
      infoLines.push(...formatTrailing(bytes, zip.trailingOffset, '尾部数据（EOCD 后）'));
    } else if (typeInfo.type === 'PDF') {
      const version = bytesToAscii(bytes, 5, 8).match(/^\d\.\d/);
      details.push(`PDF 版本: ${version ? version[0] : '未知'}`);
      const eof = findLastSequence(bytes, [0x25, 0x25, 0x45, 0x4F, 0x46]);
      if (eof >= 0) infoLines.push(...formatTrailing(bytes, eof + 5, '尾部数据（%%EOF 后）'));
    } else if (typeInfo.type === 'GZIP') {
      details.push('gzip 文件，可在分析区用外部工具解压；当前仅识别文件头');
    }

    const lines = [
      `文件: ${name || '未命名'}`,
      `大小: ${formatSize(originalSize)}（${originalSize} 字节）${originalSize > bytes.length ? ` · 仅分析前 ${bytes.length} 字节` : ''}`,
      `类型: ${label} · 开头字节: ${hex(bytes.slice(0, 16))}`
    ];
    if (details.length) lines.push(...details);
    lines.push(...infoLines);

    const entropy = shannonEntropy(bytes);
    const entropyHint = entropy >= 7.5 ? '高（可能已加密/压缩/随机）' : entropy >= 5 ? '中高' : '较低';
    lines.push(`熵: ${entropy.toFixed(3)} / 8.00 · ${entropyHint}`);

    lines.push('');
    lines.push(`Hex 预览（前 ${Math.min(bytes.length, hexLimit)} 字节${bytes.length > hexLimit ? `，共 ${bytes.length} 字节` : ''}）:`);
    lines.push(hexDump(bytes, hexLimit));

    const strings = extractAsciiStrings(bytes, stringsMin, 60);
    lines.push('');
    lines.push(`Strings（最短 ${stringsMin} 字符，最多 60 条）:`);
    if (strings.length) lines.push(...strings);
    else lines.push('（无）');

    return lines.join('\n');
  }

  function totalZipEntries(bytes) {
    const sig = [0x50, 0x4B, 0x05, 0x06];
    const minStart = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minStart; i--) {
      if (startsWithBytes(bytes, sig, i)) return readU16LE(bytes, i + 10);
    }
    return 0;
  }

  /* --------------------------------------------------------------------------
   * 图片处理（保留原有变换，扩展 LSB 提取参数）
   * ------------------------------------------------------------------------ */

  function rotate(canvas, deg) {
    const { width, height } = canvas;
    const out = document.createElement('canvas');
    const ctx = out.getContext('2d');
    if (deg === 90 || deg === 270) { out.width = height; out.height = width; }
    else { out.width = width; out.height = height; }
    ctx.save();
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(canvas, -width / 2, -height / 2);
    ctx.restore();
    return out;
  }

  function flip(canvas, dir) {
    const { width, height } = canvas;
    const out = document.createElement('canvas');
    out.width = width; out.height = height;
    const ctx = out.getContext('2d');
    ctx.save();
    if (dir === 'h') { ctx.scale(-1, 1); ctx.drawImage(canvas, -width, 0); }
    else { ctx.scale(1, -1); ctx.drawImage(canvas, 0, -height); }
    ctx.restore();
    return out;
  }

  function mapPixels(canvas, fn) {
    const { width, height } = canvas;
    const out = document.createElement('canvas');
    out.width = width; out.height = height;
    const ctx = out.getContext('2d');
    const imageData = canvas.getContext('2d').getImageData(0, 0, width, height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = fn(data[i], data[i + 1], data[i + 2], data[i + 3]);
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
    }
    ctx.putImageData(imageData, 0, 0);
    return out;
  }

  const clamp255 = v => Math.max(0, Math.min(255, Math.round(v)));

  function channelImage(canvas, ch) {
    const idx = { r: 0, g: 1, b: 2, a: 3 }[ch];
    return mapPixels(canvas, (r, g, b, a) => {
      const arr = [r, g, b, a];
      const v = arr[idx];
      if (idx === 3) return [v, v, v, 255];
      const out = [0, 0, 0, a];
      out[idx] = v;
      return out;
    });
  }

  function channelDiff(canvas, ch1, ch2, gain) {
    const i1 = { r: 0, g: 1, b: 2 }[ch1], i2 = { r: 0, g: 1, b: 2 }[ch2];
    return mapPixels(canvas, (r, g, b, a) => {
      const arr = [r, g, b];
      const d = clamp255((arr[i1] - arr[i2]) * gain + 128);
      return [d, d, d, a];
    });
  }

  function bitPlane(canvas, bit) {
    return mapPixels(canvas, (r, g, b, a) => {
      const f = v => ((v >> bit) & 1) * 255;
      return [f(r), f(g), f(b), a];
    });
  }

  function extractLsbFromImageData(data, width, height, options = {}) {
    const source = options.source === 'rgb' || options.source === 'rgba' ? options.source : 'single';
    const channel = clampInt(options.channel, 0, 0, 3);
    const bitStart = clampInt(options.bit, 0, 0, 7);
    const widthBits = Math.min(clampInt(options.widthBits, 1, 1, 4), 8 - bitStart);
    const order = options.order === 'lsb' ? 'lsb' : 'msb';
    const scan = options.scan === 'col' ? 'col' : 'row';
    const maxChars = clampInt(options.maxChars, 2048, 1, 65536);
    const stopAtNul = options.stopAtNul !== false;
    const channels = source === 'rgb' ? [0, 1, 2] : source === 'rgba' ? [0, 1, 2, 3] : [channel];
    const maxBytes = maxChars * 4;
    const bytes = [];
    let cur = 0, bitCount = 0;
    let truncated = false, nulStopped = false;
    const pixelCount = width * height;

    outer:
    for (let n = 0; n < pixelCount; n++) {
      const x = scan === 'col' ? Math.floor(n / height) : n % width;
      const y = scan === 'col' ? n % height : Math.floor(n / width);
      const off = (y * width + x) * 4;
      for (const ch of channels) {
        const value = data[off + ch];
        for (let k = 0; k < widthBits; k++) {
          const bit = (value >> (bitStart + k)) & 1;
          if (order === 'msb') { cur = (cur << 1) | bit; bitCount++; }
          else { cur |= bit << bitCount; bitCount++; }
          if (bitCount === 8) {
            const byte = cur & 0xff;
            cur = 0;
            bitCount = 0;
            if (stopAtNul && byte === 0) { nulStopped = true; break outer; }
            bytes.push(byte);
            if (bytes.length >= maxBytes) { truncated = true; break outer; }
          }
        }
      }
    }
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(bytes));
    const chars = [...decoded];
    if (chars.length > maxChars) {
      truncated = true;
      return { text: chars.slice(0, maxChars).join(''), truncated: true, bytes: bytes.length };
    }
    return {
      text: decoded,
      truncated: truncated && !nulStopped,
      bytes: bytes.length
    };
  }

  function extractLsbText(canvas, channel = 0, bit = 0, options = {}) {
    const { width, height } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const result = extractLsbFromImageData(data, width, height, Object.assign({}, options, { channel, bit }));
    return result.text;
  }

  window.AnalyzeTools = {
    xorTool, frequency, vigenereAnalyze, transpositionBrute, indexExtract,
    autoDecode, mige, rotate, flip, mapPixels, channelImage, channelDiff, bitPlane,
    extractLsbText, extractLsbFromImageData, inspectFileBytes, textQuality
  };
})();

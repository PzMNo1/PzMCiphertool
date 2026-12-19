(function () {
  'use strict';

  const SECTION = 'fenxiqu';
  const AT = window.AnalyzeTools;

  if (!AT) {
    console.error('AnalyzeTools not loaded');
    return;
  }

  const mainInput = () => document.querySelector('#fenxiqu #mainInput')?.value || '';
  const param = (id, fallback = '') => document.getElementById(id)?.value ?? fallback;
  const paramInt = (id, fallback) => {
    const n = parseInt(param(id, ''), 10);
    return Number.isFinite(n) ? n : fallback;
  };
  const setResult = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text == null ? '' : String(text);
  };

  window.registerCard({
    id: 'analyzeXor',
    badge: 'XOR 工具',
    section: SECTION,
    needsMainInput: true,
    resultId: 'xorResult',
    listens: ['xorMode', 'xorKey', 'xorMaxLen', 'xorCrib', 'xorInputMode'],
    compute() {
      if (!mainInput().trim()) { setResult('xorResult', ''); return; }
      setResult('xorResult', AT.xorTool(
        mainInput(),
        param('xorMode', 'auto'),
        param('xorKey', ''),
        paramInt('xorMaxLen', 32),
        param('xorCrib', ''),
        param('xorInputMode', 'text')
      ));
    }
  });

  window.registerCard({
    id: 'analyzeFrequency',
    badge: '频率分析',
    section: SECTION,
    needsMainInput: true,
    resultId: 'freqResult',
    listens: [],
    compute() {
      if (!mainInput().trim()) { setResult('freqResult', ''); return; }
      setResult('freqResult', AT.frequency(mainInput()));
    }
  });

  window.registerCard({
    id: 'analyzeVigenere',
    badge: 'Vigenère 分析',
    section: SECTION,
    needsMainInput: true,
    resultId: 'vigResult',
    listens: ['vigMaxLen', 'vigKey'],
    compute() {
      if (!mainInput().trim()) { setResult('vigResult', ''); return; }
      setResult('vigResult', AT.vigenereAnalyze(mainInput(), paramInt('vigMaxLen', 20), param('vigKey', '')));
    }
  });

  window.registerCard({
    id: 'analyzeTransposition',
    badge: '换位爆破',
    section: SECTION,
    needsMainInput: true,
    resultId: 'transResult',
    listens: ['transMax'],
    compute() {
      if (!mainInput().trim()) { setResult('transResult', ''); return; }
      setResult('transResult', AT.transpositionBrute(mainInput(), paramInt('transMax', 10)));
    }
  });

  window.registerCard({
    id: 'analyzeIndex',
    badge: '索引提取',
    section: SECTION,
    needsMainInput: true,
    resultId: 'indexResult',
    listens: ['indexMode', 'indexN', 'indexRegex'],
    compute() {
      if (!mainInput().trim()) { setResult('indexResult', ''); return; }
      setResult('indexResult', AT.indexExtract(
        mainInput(),
        param('indexMode', 'first'),
        paramInt('indexN', 1),
        param('indexRegex', '')
      ));
    }
  });

  window.registerCard({
    id: 'analyzeAuto',
    badge: '自动解码链',
    section: SECTION,
    needsMainInput: true,
    resultId: 'autoResult',
    listens: ['autoDepth'],
    compute() {
      if (!mainInput().trim()) { setResult('autoResult', ''); return; }
      setResult('autoResult', AT.autoDecode(mainInput(), paramInt('autoDepth', 4)));
    }
  });

  window.registerCard({
    id: 'analyzeMige',
    badge: '谜格',
    section: SECTION,
    needsMainInput: true,
    resultId: 'migeResult',
    listens: [],
    compute() {
      if (!mainInput().trim()) { setResult('migeResult', ''); return; }
      setResult('migeResult', AT.mige(mainInput()));
    }
  });

  let fileToken = 0;
  let fileCacheKey = '';
  window.registerCard({
    id: 'analyzeFile',
    badge: '文件检查',
    section: SECTION,
    needsMainInput: false,
    resultId: 'fileResult',
    listens: ['anaFileInput', 'anaFileStringsMin', 'anaFileHexBytes'],
    compute() {
      const fileInput = document.getElementById('anaFileInput');
      const resultEl = document.getElementById('fileResult');
      const file = fileInput?.files?.[0];
      if (!file) {
        fileToken++;
        fileCacheKey = '';
        if (resultEl) resultEl.textContent = '尚未选择文件。文件只在浏览器本地读取，不会上传。';
        return;
      }
      const stringsMin = Math.max(3, Math.min(16, paramInt('anaFileStringsMin', 4) || 4));
      const hexLimit = Math.max(16, Math.min(4096, paramInt('anaFileHexBytes', 256) || 256));
      const cacheKey = [file.name, file.size, file.lastModified, stringsMin, hexLimit].join('|');
      if (cacheKey === fileCacheKey) return;
      fileCacheKey = cacheKey;
      const token = ++fileToken;
      if (resultEl) resultEl.textContent = '正在本地分析文件…';
      const READ_LIMIT = 4 * 1024 * 1024;
      const blob = file.size > READ_LIMIT ? file.slice(0, READ_LIMIT) : file;
      const reader = new FileReader();
      reader.onload = () => {
        if (token !== fileToken) return;
        try {
          const bytes = new Uint8Array(reader.result);
          const text = AT.inspectFileBytes(bytes, file.name, {
            originalSize: file.size,
            stringsMin,
            hexLimit
          });
          if (resultEl) resultEl.textContent = text;
        } catch (err) {
          fileCacheKey = '';
          if (resultEl) resultEl.textContent = '文件分析失败: ' + (err && err.message ? err.message : err);
        }
      };
      reader.onerror = () => {
        if (token !== fileToken) return;
        fileCacheKey = '';
        if (resultEl) resultEl.textContent = '读取文件失败';
      };
      reader.readAsArrayBuffer(blob);
    }
  });

  let imageToken = 0;
  window.registerCard({
    id: 'analyzeImage',
    badge: '图片隐写',
    section: SECTION,
    needsMainInput: false,
    resultId: 'imgResult',
    listens: [
      'imgFile', 'imgOp', 'imgGain', 'imgLsbChannel', 'imgLsbBit',
      'imgLsbSource', 'imgLsbOrder', 'imgLsbScan', 'imgLsbWidth', 'imgLsbMax'
    ],
    compute() {
      const fileInput = document.getElementById('imgFile');
      const outputEl = document.getElementById('imgOutput');
      const infoEl = document.getElementById('imgInfo');
      const resultEl = document.getElementById('imgResult');
      if (!fileInput || !fileInput.files || !fileInput.files[0]) {
        if (outputEl) outputEl.innerHTML = '';
        if (infoEl) infoEl.textContent = '尚未载入图片';
        if (resultEl) resultEl.textContent = '';
        return;
      }

      const file = fileInput.files[0];
      const operation = param('imgOp', 'reset');
      const gain = paramInt('imgGain', 4);
      const channel = Math.max(0, Math.min(3, paramInt('imgLsbChannel', 0)));
      const bit = Math.max(0, Math.min(7, paramInt('imgLsbBit', 0)));
      const source = param('imgLsbSource', 'single');
      const order = param('imgLsbOrder', 'msb') === 'lsb' ? 'lsb' : 'msb';
      const scan = param('imgLsbScan', 'row') === 'col' ? 'col' : 'row';
      const widthBits = Math.max(1, Math.min(4, 8 - bit, paramInt('imgLsbWidth', 1)));
      const maxChars = Math.max(1, Math.min(65536, paramInt('imgLsbMax', 2048) || 2048));
      const token = ++imageToken;
      const reader = new FileReader();

      reader.onload = e => {
        if (token !== imageToken) return;
        const img = new Image();
        img.onload = () => {
          if (token !== imageToken) return;
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          canvas.getContext('2d').drawImage(img, 0, 0);
          if (infoEl) infoEl.textContent = `已载入：${file.name}（${img.width}×${img.height}）`;

          let resultCanvas = canvas;
          switch (operation) {
            case 'rot90': resultCanvas = AT.rotate(canvas, 90); break;
            case 'rot180': resultCanvas = AT.rotate(canvas, 180); break;
            case 'rot270': resultCanvas = AT.rotate(canvas, 270); break;
            case 'fliph': resultCanvas = AT.flip(canvas, 'h'); break;
            case 'flipv': resultCanvas = AT.flip(canvas, 'v'); break;
            case 'invert': resultCanvas = AT.mapPixels(canvas, (r, g, b, a) => [255 - r, 255 - g, 255 - b, a]); break;
            case 'gray': resultCanvas = AT.mapPixels(canvas, (r, g, b, a) => {
              const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
              return [y, y, y, a];
            }); break;
            case 'boost': resultCanvas = AT.mapPixels(canvas, (r, g, b, a) => {
              const f = v => Math.max(0, Math.min(255, Math.round((v - 128) * 1.8 + 128)));
              return [f(r), f(g), f(b), a];
            }); break;
            case 'chR': resultCanvas = AT.channelImage(canvas, 'r'); break;
            case 'chG': resultCanvas = AT.channelImage(canvas, 'g'); break;
            case 'chB': resultCanvas = AT.channelImage(canvas, 'b'); break;
            case 'chA': resultCanvas = AT.channelImage(canvas, 'a'); break;
            case 'diffRG': resultCanvas = AT.channelDiff(canvas, 'r', 'g', gain); break;
            case 'diffRB': resultCanvas = AT.channelDiff(canvas, 'r', 'b', gain); break;
            case 'diffGB': resultCanvas = AT.channelDiff(canvas, 'g', 'b', gain); break;
            case 'bit0': case 'bit1': case 'bit2': case 'bit3':
            case 'bit4': case 'bit5': case 'bit6': case 'bit7':
              resultCanvas = AT.bitPlane(canvas, parseInt(operation.slice(3), 10));
              break;
            default: resultCanvas = canvas;
          }

          if (outputEl) {
            outputEl.innerHTML = '';
            outputEl.appendChild(resultCanvas);
          }
          if (resultEl) {
            try {
              const imageData = canvas.getContext('2d').getImageData(0, 0, img.width, img.height);
              const res = AT.extractLsbFromImageData(imageData.data, img.width, img.height, {
                source, channel, bit, widthBits, order, scan, maxChars, stopAtNul: true
              });
              const channelNames = ['R', 'G', 'B', 'A'];
              const sourceLabel = source === 'rgb' ? 'RGB 依序' : source === 'rgba' ? 'RGBA 依序' : `通道 ${channel}（${channelNames[channel] || '?'}）`;
              const desc = `${sourceLabel}，起始位 ${bit}，位宽 ${widthBits}，${order === 'lsb' ? '低位优先' : '高位优先'}，${scan === 'col' ? '按列' : '按行'}`;
              const note = res.truncated ? `\n…（达到最大字符数 ${maxChars}，提取可能未完成）` : '';
              resultEl.textContent = `LSB 提取（${desc}）：\n${res.text || '（未提取到文本）'}${note}`;
            } catch (err) {
              resultEl.textContent = 'LSB 提取失败: ' + (err && err.message ? err.message : err);
            }
          }
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    }
  });

  console.log('✓ 分析区 9 张卡片已注册');
})();

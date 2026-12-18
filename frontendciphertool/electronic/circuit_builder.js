/**
 * PzMAgentool 电路生成器
 * 把 Agentmaster 下发的结构化电路描述转换为 CircuitJS(Falstad) 原生网表。
 * 纯函数，无 DOM 依赖，可在浏览器与 Node 中直接调用。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PzmaCircuitBuilder = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var ROW_Y = 224;
  var COMP_W = 64;
  var COMP_GAP = 112;
  var START_X = 96;
  var RAIL_GAP = 32;
  var RAIL_OFFSET = 48;
  var HEADER = '$ 1 5.0E-6 10.0 50 5.0 50';

  var TYPES = {
    dc_source: { tag: 'v', source: true, default: 5, kind: 'voltage' },
    ac_source: { tag: 'v', source: true, wave: 1, default: 5, kind: 'voltage' },
    square_source: { tag: 'v', source: true, wave: 2, default: 5, kind: 'voltage' },
    triangle_source: { tag: 'v', source: true, wave: 3, default: 5, kind: 'voltage' },
    sawtooth_source: { tag: 'v', source: true, wave: 4, default: 5, kind: 'voltage' },
    resistor: { tag: 'r', default: 1000, kind: 'resistance' },
    capacitor: { tag: 'c', default: 1e-6, kind: 'capacitance' },
    inductor: { tag: 'l', default: 1e-3, kind: 'inductance' },
    diode: { tag: 'd', polar: true, default: 0, kind: 'none' },
    led: { tag: '162', polar: true, default: 0, kind: 'none' },
    switch: { tag: '159', default: 0, kind: 'none' },
    current_source: { tag: 'i', default: 0.01, kind: 'current' },
    wire: { tag: 'w', default: 0, kind: 'none' },
    ground: { tag: 'g', ground: true, default: 0, kind: 'none' }
  };

  var TYPE_ALIASES = {
    dc: 'dc_source', v: 'dc_source', voltage: 'dc_source', battery: 'dc_source', vcc: 'dc_source',
    dc_voltage: 'dc_source', voltage_source: 'dc_source', dcsource: 'dc_source', vsource: 'dc_source',
    dcvoltagesource: 'dc_source', dc_source_2: 'dc_source',
    ac: 'ac_source', sine: 'ac_source', sine_source: 'ac_source', ac_voltage: 'ac_source', ac_source_2: 'ac_source',
    acsource: 'ac_source', acvoltagesource: 'ac_source', sinewave: 'ac_source', sine_wave: 'ac_source',
    square: 'square_source', squarewave: 'square_source', square_wave: 'square_source',
    triangle: 'triangle_source', triangle_wave: 'triangle_source', trianglewave: 'triangle_source', triwave: 'triangle_source',
    sawtooth: 'sawtooth_source', saw: 'sawtooth_source', sawtoothwave: 'sawtooth_source', saw_wave: 'sawtooth_source',
    r: 'resistor', res: 'resistor', resistance: 'resistor', resistors: 'resistor',
    c: 'capacitor', cap: 'capacitor', capacitors: 'capacitor',
    l: 'inductor', ind: 'inductor', coil: 'inductor', inductors: 'inductor',
    d: 'diode', diodes: 'diode',
    led: 'led', light_emitting_diode: 'led', lamp: 'led', leds: 'led',
    sw: 'switch', switch_spst: 'switch', breaker: 'switch', switches: 'switch',
    i: 'current_source', current: 'current_source', isource: 'current_source', csource: 'current_source', currentsource: 'current_source',
    g: 'ground', gnd: 'ground', earth: 'ground', vss: 'ground',
    w: 'wire', line: 'wire', jumper: 'wire'
  };

  var NET_KEYS = ['from', 'to', 'a', 'b', 'p', 'n', 'positive', 'negative', 'anode', 'cathode', 'net'];

  function pick(obj, keys) {
    for (var i = 0; i < keys.length; i++) {
      if (obj[keys[i]] !== undefined && obj[keys[i]] !== null && obj[keys[i]] !== '') return obj[keys[i]];
    }
    return undefined;
  }

  function normalizeType(raw) {
    var type = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!type) return '';
    if (TYPES[type]) return type;
    return TYPE_ALIASES[type] || type;
  }

  function parseValue(raw, fallback) {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw === 'number') return isFinite(raw) ? raw : fallback;
    var text = String(raw).trim().replace(/\s+/g, '');
    if (!text) return fallback;
    var fraction = text.match(/^(\d+(?:\.\d+)?)\s*([kKmM])\s*(\d+)$/);
    if (fraction) {
      var base = parseFloat(fraction[1] + '.' + fraction[3]);
      var mult = fraction[2] === 'k' || fraction[2] === 'K' ? 1e3 : fraction[2] === 'm' ? 1e-3 : 1e6;
      return base * mult;
    }
    var match = text.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-ZµμΩ]*)$/);
    if (!match) {
      match = text.match(/([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([a-zA-ZµμΩ]*)/);
    }
    if (!match) return fallback;
    var number = parseFloat(match[1]);
    if (!isFinite(number)) return fallback;
    var suffix = match[2] || '';
    if (!suffix) return number;
    if (/^(meg|mega)/i.test(suffix)) return number * 1e6;
    if (/^(mil)/i.test(suffix)) return number * 25.4e-6;
    var unit = suffix.charAt(0);
    var scale = {
      p: 1e-12, n: 1e-9, u: 1e-6, 'µ': 1e-6, 'μ': 1e-6,
      m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12
    };
    if (scale[unit] === undefined) return number;
    return number * scale[unit];
  }

  function parseFrequencyFromText(raw) {
    var match = String(raw == null ? '' : raw).match(/([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(k|K|M|m)?\s*Hz/i);
    if (!match) return null;
    var value = parseFloat(match[1]);
    if (!isFinite(value)) return null;
    var unit = match[2] || '';
    var scale = unit === 'k' || unit === 'K' ? 1e3 : unit === 'M' ? 1e6 : unit === 'm' ? 1e-3 : 1;
    return value * scale;
  }

  function numberText(value, fallback) {
    var n = typeof value === 'number' ? value : parseFloat(value);
    if (!isFinite(n)) n = fallback;
    if (n !== 0 && Math.abs(n) < 1e-12) return n.toExponential(6);
    if (n !== 0 && Math.abs(n) >= 1e12) return n.toExponential(6);
    return String(n);
  }

  function uniqueSorted(values) {
    var seen = Object.create(null);
    var result = [];
    values.slice().sort(function (a, b) { return a - b; }).forEach(function (value) {
      var key = String(value);
      if (seen[key]) return;
      seen[key] = true;
      result.push(value);
    });
    return result;
  }

  function componentName(comp, index, type) {
    var raw = comp && (comp.name || comp.id || comp.label);
    if (raw !== undefined && String(raw).trim()) return String(raw).trim();
    var prefix = {
      resistor: 'R', capacitor: 'C', inductor: 'L', dc_source: 'V', ac_source: 'V',
      square_source: 'V', triangle_source: 'V', sawtooth_source: 'V', diode: 'D',
      led: 'D', switch: 'SW', current_source: 'I', wire: 'W', ground: 'GND'
    }[type] || 'X';
    return prefix + (index + 1);
  }

  function normalizeSpec(spec) {
    if (!spec || typeof spec !== 'object') throw new Error('电路描述为空，请提供 {title, components}');
    var list = Array.isArray(spec) ? spec : (spec.components || spec.elements || spec.parts);
    if (!Array.isArray(list) || !list.length) throw new Error('电路至少需要 1 个元件（components）');
    return {
      title: String((Array.isArray(spec) ? '' : spec.title) || spec.name || 'Agentmaster 电路').trim().slice(0, 80),
      components: list
    };
  }

  function finiteNumber(value) {
    if (value === undefined || value === null || value === '') return null;
    var num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  function normalizeComponent(raw, index) {
    if (!raw || typeof raw !== 'object') throw new Error('第 ' + (index + 1) + ' 个元件格式无效');
    var type = normalizeType(pick(raw, ['type', 'kind', 'element', 'elm']));
    if (!type) throw new Error('第 ' + (index + 1) + ' 个元件缺少 type');
    var def = TYPES[type];
    if (!def) throw new Error('不支持的元件类型 "' + type + '"，可用类型：' + Object.keys(TYPES).join(', '));
    var name = componentName(raw, index, type);
    if (def.ground) {
      var net = pick(raw, ['from', 'net', 'to', 'a', 'b', 'name']);
      if (!net) throw new Error(name + '（ground）缺少 net/from');
      return { type: type, name: name, from: String(net).trim(), to: null, closed: true };
    }
    var from = pick(raw, ['from', 'positive', 'anode', 'a', 'p']);
    var to = pick(raw, ['to', 'negative', 'cathode', 'b', 'n']);
    if ((from === undefined || to === undefined) && Array.isArray(raw.nets)) {
      from = raw.nets[0]; to = raw.nets[1];
    }
    if (from === undefined || from === null || String(from).trim() === '') throw new Error(name + ' 缺少 from 网络');
    if (to === undefined || to === null || String(to).trim() === '') throw new Error(name + ' 缺少 to 网络');
    from = String(from).trim();
    to = String(to).trim();
    if (from === to) throw new Error(name + ' 的 from 与 to 是同一个网络 "' + from + '"，会短路');
    var valueRaw = pick(raw, ['value', 'resistance', 'ohms', 'capacitance', 'inductance', 'voltage', 'current', 'amps', 'amplitude']);
    var switchState = null;
    if (type === 'switch') {
      var stateSource = raw.state !== undefined ? raw.state : (raw.closed !== undefined ? raw.closed : valueRaw);
      if (stateSource !== undefined && stateSource !== null && String(stateSource).trim() !== '') {
        var stateText = String(stateSource).trim().toLowerCase();
        if (stateSource === true || /^(closed|close|on|true|1|yes|闭合|导通)$/.test(stateText)) {
          switchState = true;
        } else if (stateSource === false || /^(open|off|false|0|no|断开|关闭)$/.test(stateText)) {
          switchState = false;
        } else {
          throw new Error(name + ' 的开关状态 "' + stateSource + '" 无法解析（请用 state:"closed" 或 state:"open"）');
        }
      }
    }
    var frequencyRaw = pick(raw, ['frequency', 'freq', 'hz']);
    var frequency = parseValue(frequencyRaw, null);
    if (frequency === null && def.wave !== undefined && valueRaw !== undefined) {
      frequency = parseFrequencyFromText(valueRaw);
    }
    if (frequency === null) frequency = 1000;
    var voltageRaw = valueRaw;
    if (def.wave !== undefined && typeof valueRaw === 'string') {
      var stripped = valueRaw.replace(/([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(k|K|M|m)?\s*Hz/i, '').trim();
      voltageRaw = stripped || def.default;
    }
    var value = type === 'switch' ? 0 : parseValue(voltageRaw, def.default);
    var ledColor = null;
    if (type === 'led') {
      var colorRaw = pick(raw, ['color', 'colour', 'ledColor', 'led_color']);
      if (colorRaw === undefined && typeof valueRaw === 'string' && parseValue(valueRaw, null) === null) colorRaw = valueRaw;
      var colorText = String(colorRaw == null ? '' : colorRaw).trim().toLowerCase().replace(/\s+/g, '');
      var colorMap = {
        red: 'red', '红': 'red', '红色': 'red', green: 'green', '绿': 'green', '绿色': 'green',
        blue: 'blue', '蓝': 'blue', '蓝色': 'blue', yellow: 'yellow', '黄': 'yellow', '黄色': 'yellow',
        white: 'white', '白': 'white', '白色': 'white', orange: 'orange', '橙': 'orange', '橙色': 'orange',
        purple: 'purple', '紫': 'purple', '紫色': 'purple', pink: 'pink', '粉': 'pink', '粉色': 'pink',
        cyan: 'cyan', '青': 'cyan', '青色': 'cyan', default: 'default', '默认': 'default'
      };
      ledColor = colorMap[colorText] || 'default';
    }
    if (type !== 'switch' && type !== 'led' && type !== 'diode' && type !== 'wire' && valueRaw !== undefined && parseValue(voltageRaw, null) === null) {
      throw new Error(name + ' 的数值 "' + valueRaw + '" 无法解析（可用 1k / 4.7k / 100nF / 5V / 5V 1kHz）');
    }
    if (['resistor', 'capacitor', 'inductor'].indexOf(type) >= 0 && value <= 0) {
      throw new Error(name + ' 的数值必须大于 0');
    }
    var closed = switchState !== null ? switchState : (raw.closed !== false && raw.state !== 'open');
    var layoutX = finiteNumber(pick(raw, ['x', 'cx', 'centerX', 'px']));
    var layoutY = finiteNumber(pick(raw, ['y', 'cy', 'centerY', 'py']));
    if (layoutX === null || layoutY === null) { layoutX = null; layoutY = null; }
    var orientationRaw = pick(raw, ['orientation', 'orient', 'direction', 'rotate', 'rotation']);
    var orientation = null;
    if (orientationRaw !== undefined && orientationRaw !== null && orientationRaw !== '') {
      var ot = String(orientationRaw).trim().toLowerCase();
      if (/^(v|vertical|vert|90|270|竖|竖向|垂直)$/.test(ot)) orientation = 'vertical';
      else if (/^(h|horizontal|horiz|0|180|横|横向|水平)$/.test(ot)) orientation = 'horizontal';
    }
    return {
      type: type, name: name, from: from, to: to, value: value,
      frequency: frequency, closed: closed, networkCount: 2,
      color: ledColor,
      x: layoutX, y: layoutY, orientation: orientation
    };
  }

  function chooseGroundNet(nets, components, warnings) {
    var explicit = components.filter(function (c) { return c.type === 'ground'; })[0];
    if (explicit) return explicit.from;
    var named = nets.filter(function (n) { return /^(gnd|ground|vss|0|地|接地)$/i.test(n); })[0];
    if (named) { warnings.push('未声明接地元件，已自动将 "' + named + '" 接地'); return named; }
    var source = components.filter(function (c) { return TYPES[c.type].source; })[0];
    if (source && source.to) { warnings.push('未声明接地元件，已自动将电源负极 "' + source.to + '" 接地'); return source.to; }
    var counts = Object.create(null);
    components.forEach(function (c) {
      if (c.from) counts[c.from] = (counts[c.from] || 0) + 1;
      if (c.to) counts[c.to] = (counts[c.to] || 0) + 1;
    });
    var best = nets[0];
    nets.forEach(function (net) { if ((counts[net] || 0) > (counts[best] || 0)) best = net; });
    warnings.push('未声明接地元件，已自动将 "' + best + '" 接地');
    return best;
  }

  function componentParams(comp, warnings) {
    var def = TYPES[comp.type];
    if (def.source) {
      var wave = def.wave === undefined ? 0 : def.wave;
      return '0 ' + wave + ' ' + numberText(comp.frequency, 1000) + ' ' + numberText(comp.value, def.default) + ' 0';
    }
    if (comp.type === 'resistor') return '0 ' + numberText(comp.value, def.default);
    if (comp.type === 'capacitor') return '0 ' + numberText(comp.value, def.default) + ' 0';
    if (comp.type === 'inductor') return '0 ' + numberText(comp.value, def.default) + ' 0';
    if (comp.type === 'diode') return '0';
    if (comp.type === 'led') return '2 ' + (comp.color || 'default') + ' 1 1 0 0';
    if (comp.type === 'switch') {
      if (!comp.closed) warnings.push(comp.name + ' 当前为断开状态');
      return (comp.closed ? '1' : '0') + ' 20 10000000000 2.5';
    }
    if (comp.type === 'current_source') return '0 ' + numberText(comp.value, def.default);
    return '0';
  }

  function branchLayout(components, groundNet, warnings) {
    var sources = components.filter(function (c) { return TYPES[c.type].source; });
    if (sources.length !== 1) return null;
    var source = sources[0];
    if (source.to !== groundNet) return null;
    var branches = components.filter(function (c) { return c !== source; });
    if (branches.length < 2) return null;
    var edges = Object.create(null);
    branches.forEach(function (comp) {
      if (!edges[comp.from]) edges[comp.from] = [];
      if (!edges[comp.to]) edges[comp.to] = [];
      edges[comp.from].push({ comp: comp, next: comp.to });
      edges[comp.to].push({ comp: comp, next: comp.from });
    });
    var paths = [];
    function dfs(net, visited, path) {
      if (paths.length >= 12) return;
      if (net === groundNet) { paths.push(path.slice()); return; }
      var list = edges[net] || [];
      for (var i = 0; i < list.length; i++) {
        var edge = list[i];
        var edgeId = branches.indexOf(edge.comp);
        if (visited[edgeId]) continue;
        visited[edgeId] = true;
        path.push({ comp: edge.comp, topNet: net, bottomNet: edge.next });
        dfs(edge.next, visited, path);
        path.pop();
        visited[edgeId] = false;
      }
    }
    dfs(source.from, Object.create(null), []);
    if (paths.length < 2) return null;
    var counts = Object.create(null);
    paths.forEach(function (path) {
      path.forEach(function (step) { counts[branches.indexOf(step.comp)] = (counts[branches.indexOf(step.comp)] || 0) + 1; });
    });
    for (var b = 0; b < branches.length; b++) {
      if (counts[b] !== 1) return null;
    }
    var maxLength = paths.reduce(function (max, path) { return Math.max(max, path.length); }, 0);
    if (maxLength > 5) return null;

    var TOP_Y = 64;
    var SOURCE_X = 64;
    var HOT_RAIL_X = 160;
    var BRANCH_START_X = 224;
    var COL_GAP = 144;
    var BRANCH_COMP_W = 64;
    var ROW_STEP = 112;
    var FIRST_ROW_Y = 144;
    var BOTTOM_LOOP_GAP = 96;
    var SOURCE_H = 64;
    var lastRowY = FIRST_ROW_Y + (paths.length - 1) * ROW_STEP;
    var bottomLoopY = lastRowY + BOTTOM_LOOP_GAP;
    var groundRailX = BRANCH_START_X + (maxLength - 1) * COL_GAP + BRANCH_COMP_W + 48;
    var body = [];
    var meta = [];
    var hotRailTaps = [TOP_Y];
    var groundRailTaps = [bottomLoopY];

    var sourceBottomY = TOP_Y + SOURCE_H;
    body.push(TYPES[source.type].tag + ' ' + SOURCE_X + ' ' + TOP_Y + ' ' + SOURCE_X + ' ' + sourceBottomY + ' ' + componentParams(source, warnings));
    meta.push({ name: source.name, type: source.type, from: source.from, to: source.to, value: source.value, index: body.length - 1 });
    body.push('w ' + SOURCE_X + ' ' + TOP_Y + ' ' + HOT_RAIL_X + ' ' + TOP_Y + ' 0');
    body.push('w ' + SOURCE_X + ' ' + sourceBottomY + ' ' + SOURCE_X + ' ' + bottomLoopY + ' 0');
    body.push('w ' + SOURCE_X + ' ' + bottomLoopY + ' ' + groundRailX + ' ' + bottomLoopY + ' 0');

    paths.forEach(function (path, rowIndex) {
      var y = FIRST_ROW_Y + rowIndex * ROW_STEP;
      hotRailTaps.push(y);
      groundRailTaps.push(y);
      var prevRightX = HOT_RAIL_X;
      path.forEach(function (step, colIndex) {
        var comp = step.comp;
        var def = TYPES[comp.type];
        var x = BRANCH_START_X + colIndex * COL_GAP;
        var rightX = x + BRANCH_COMP_W;
        var params = componentParams(comp, warnings);
        var line;
        if (def.polar) {
          line = step.topNet === comp.to
            ? def.tag + ' ' + x + ' ' + y + ' ' + rightX + ' ' + y + ' ' + params
            : def.tag + ' ' + rightX + ' ' + y + ' ' + x + ' ' + y + ' ' + params;
        } else {
          line = def.tag + ' ' + x + ' ' + y + ' ' + rightX + ' ' + y + ' ' + params;
        }
        body.push(line);
        meta.push({ name: comp.name, type: comp.type, from: comp.from, to: comp.to, value: comp.value, index: body.length - 1 });
        body.push('w ' + prevRightX + ' ' + y + ' ' + x + ' ' + y + ' 0');
        prevRightX = rightX;
      });
      body.push('w ' + prevRightX + ' ' + y + ' ' + groundRailX + ' ' + y + ' 0');
    });

    function railSegmentsVertical(x, taps) {
      var values = uniqueSorted(taps);
      for (var i = 0; i < values.length - 1; i++) {
        if (values[i] === values[i + 1]) continue;
        body.push('w ' + x + ' ' + values[i] + ' ' + x + ' ' + values[i + 1] + ' 0');
      }
    }
    railSegmentsVertical(HOT_RAIL_X, hotRailTaps);
    railSegmentsVertical(groundRailX, groundRailTaps);
    body.push('g ' + groundRailX + ' ' + bottomLoopY + ' ' + groundRailX + ' ' + (bottomLoopY + 32) + ' 0');

    return {
      body: body,
      meta: meta,
      bounds: { maxX: groundRailX + 48, maxY: bottomLoopY + 64, busCount: null, orientation: 'vertical-rails' }
    };
  }

  function findUnpowered(components, groundNet) {
    var sources = components.filter(function (comp) { return TYPES[comp.type].source; });
    var others = components.filter(function (comp) { return !TYPES[comp.type].source; });
    if (!others.length) return [];
    var sourceNets = sources.map(function (comp) { return comp.from; });
    function reachable(adjacency, roots) {
      var seen = Object.create(null);
      var queue = roots.slice();
      while (queue.length) {
        var net = queue.shift();
        if (net === undefined || seen[net]) continue;
        seen[net] = true;
        (adjacency[net] || []).forEach(function (next) {
          if (!seen[next]) queue.push(next);
        });
      }
      return seen;
    }
    return others.filter(function (candidate) {
      var adjacency = Object.create(null);
      others.forEach(function (comp) {
        if (comp === candidate) return;
        if (!adjacency[comp.from]) adjacency[comp.from] = [];
        if (!adjacency[comp.to]) adjacency[comp.to] = [];
        adjacency[comp.from].push(comp.to);
        adjacency[comp.to].push(comp.from);
      });
      var fromSource = reachable(adjacency, sourceNets);
      var fromGround = reachable(adjacency, [groundNet]);
      var forward = fromSource[candidate.from] && fromGround[candidate.to];
      var backward = fromSource[candidate.to] && fromGround[candidate.from];
      return !forward && !backward;
    });
  }



  function routeNetsWithTrunks(body, nets, netTerminals, groundNet, anchors) {
    function key(x, y) { return x + ',' + y; }
    var occupiedVertices = Object.create(null);
    var occupiedSegments = [];
    var netIds = Object.create(null);
    nets.forEach(function (net, idx) { netIds[net] = idx; });
    nets.forEach(function (net) {
      (netTerminals[net] || []).forEach(function (pt) {
        var k = key(pt.x, pt.y);
        if (occupiedVertices[k] !== undefined && occupiedVertices[k] !== net) {
          throw new Error('布线失败：不同网络的端点坐标重合于 (' + pt.x + ',' + pt.y + ')');
        }
        occupiedVertices[k] = net;
      });
    });
    var wireLines = [];
    var maxUsedX = 0;
    var maxUsedY = 0;
    var offsets = [0, 16, -16, 32, -32, 48, -48, 64, -64, 80, -80, 96, -96, 112, -112, 128, -128, 160, -160, 192, -192, 224, -224, 256, -256, 320, -320, 384, -384];
    function overlap1D(a1, a2, b1, b2) {
      return Math.max(Math.min(a1, a2), Math.min(b1, b2)) < Math.min(Math.max(a1, a2), Math.max(b1, b2));
    }
    function pointOnSegmentInterior(x, y, seg) {
      if (seg.y1 === seg.y2 && y === seg.y1) return x > Math.min(seg.x1, seg.x2) && x < Math.max(seg.x1, seg.x2);
      if (seg.x1 === seg.x2 && x === seg.x1) return y > Math.min(seg.y1, seg.y2) && y < Math.max(seg.y1, seg.y2);
      return false;
    }
    for (var ni = 0; ni < nets.length; ni++) {
      var net = nets[ni];
      var rawTerms = netTerminals[net] || [];
      var seen = Object.create(null);
      var terminals = [];
      rawTerms.forEach(function (pt) {
        var k = key(pt.x, pt.y);
        if (seen[k]) return;
        seen[k] = true;
        terminals.push({ x: pt.x, y: pt.y });
      });
      if (terminals.length < 2) continue;
      var xs = terminals.map(function (pt) { return pt.x; });
      var ys = terminals.map(function (pt) { return pt.y; });
      var minTx = Math.min.apply(null, xs), maxTx = Math.max.apply(null, xs);
      var minTy = Math.min.apply(null, ys), maxTy = Math.max.apply(null, ys);
      var anchor = anchors && anchors[net];
      var baseX = anchor ? anchor.x : Math.round((minTx + maxTx) / 32) * 16;
      var baseY = anchor ? anchor.y : Math.round((minTy + maxTy) / 32) * 16;
      var horizontalTrunk = (maxTx - minTx) >= (maxTy - minTy);
      var foundSegs = null, foundTrunk = null, foundEnds = null;
      for (var oi = 0; oi < offsets.length && !foundSegs; oi++) {
        var off = offsets[oi];
        var segs = [];
        var ends = [];
        function addSeg(x1, y1, x2, y2) {
          if (x1 === x2 && y1 === y2) return;
          segs.push({ x1: x1, y1: y1, x2: x2, y2: y2 });
          ends.push({ x: x1, y: y1 }, { x: x2, y: y2 });
        }
        if (horizontalTrunk) {
          var trunkY = baseY + off;
          var groupsByX = Object.create(null);
          terminals.forEach(function (pt) {
            if (!groupsByX[pt.x]) groupsByX[pt.x] = [];
            groupsByX[pt.x].push(pt.y);
          });
          Object.keys(groupsByX).forEach(function (xKey) {
            var x = Number(xKey);
            var values = uniqueSorted(groupsByX[xKey].concat([trunkY]));
            for (var i = 0; i < values.length - 1; i++) addSeg(x, values[i], x, values[i + 1]);
          });
          var tapXs = uniqueSorted(xs);
          for (var j = 0; j < tapXs.length - 1; j++) addSeg(tapXs[j], trunkY, tapXs[j + 1], trunkY);
        } else {
          var trunkX = baseX + off;
          var groupsByY = Object.create(null);
          terminals.forEach(function (pt) {
            if (!groupsByY[pt.y]) groupsByY[pt.y] = [];
            groupsByY[pt.y].push(pt.x);
          });
          Object.keys(groupsByY).forEach(function (yKey) {
            var y = Number(yKey);
            var values = uniqueSorted(groupsByY[yKey].concat([trunkX]));
            for (var i = 0; i < values.length - 1; i++) addSeg(values[i], y, values[i + 1], y);
          });
          var tapYs = uniqueSorted(ys);
          for (var j = 0; j < tapYs.length - 1; j++) addSeg(trunkX, tapYs[j], trunkX, tapYs[j + 1]);
        }
        var ok = true;
        for (var ei = 0; ei < ends.length && ok; ei++) {
          var ep = ends[ei];
          var vOwner = occupiedVertices[key(ep.x, ep.y)];
          if (vOwner !== undefined && vOwner !== net) { ok = false; break; }
        }
        // Collinear overlap without shared endpoints is electrically separate in CircuitJS;
        // allow it as a last-resort aesthetic trade-off to keep trunks straight.

        if (ok) {
          foundSegs = segs;
          foundTrunk = horizontalTrunk ? { y: trunkY } : { x: trunkX };
          foundEnds = ends;
          break;
        }
      }
      if (!foundSegs) return null;
      foundSegs.forEach(function (seg) {
        wireLines.push('w ' + seg.x1 + ' ' + seg.y1 + ' ' + seg.x2 + ' ' + seg.y2 + ' 0');
        occupiedSegments.push({ x1: seg.x1, y1: seg.y1, x2: seg.x2, y2: seg.y2, net: net });
        maxUsedX = Math.max(maxUsedX, seg.x1, seg.x2);
        maxUsedY = Math.max(maxUsedY, seg.y1, seg.y2);
      });
      foundEnds.forEach(function (ep) {
        if (occupiedVertices[key(ep.x, ep.y)] === undefined) occupiedVertices[key(ep.x, ep.y)] = net;
      });
    }
    wireLines.forEach(function (line) { body.push(line); });
    return { maxX: maxUsedX, maxY: maxUsedY };
  }

  function routeNetsWithGrid(body, nets, netTerminals, componentSegments, groundNet) {
    var GRID = 8;
    var allPoints = [];
    nets.forEach(function (net) {
      (netTerminals[net] || []).forEach(function (pt) { allPoints.push(pt); });
    });
    (componentSegments || []).forEach(function (seg) {
      allPoints.push(seg[0], seg[1]);
    });
    if (!allPoints.length) return { maxX: 0, maxY: 0 };
    var minTx = Math.min.apply(null, allPoints.map(function (pt) { return pt.x; }));
    var maxTx = Math.max.apply(null, allPoints.map(function (pt) { return pt.x; }));
    var minTy = Math.min.apply(null, allPoints.map(function (pt) { return pt.y; }));
    var maxTy = Math.max.apply(null, allPoints.map(function (pt) { return pt.y; }));
    var margin = 96;
    var minX = Math.floor((minTx - margin) / GRID) * GRID;
    var minY = Math.floor((minTy - margin) / GRID) * GRID;
    var maxX = Math.ceil((maxTx + margin) / GRID) * GRID;
    var maxY = Math.ceil((maxTy + margin) / GRID) * GRID;
    var W = Math.round((maxX - minX) / GRID) + 1;
    var H = Math.round((maxY - minY) / GRID) + 1;
    var size = W * H;
    function nodeIndex(pt) {
      return Math.round((pt.y - minY) / GRID) * W + Math.round((pt.x - minX) / GRID);
    }
    function nodeXY(idx) {
      return { x: minX + (idx % W) * GRID, y: minY + Math.floor(idx / W) * GRID };
    }
    function edgeKey(a, b) {
      return a < b ? a + ':' + b : b + ':' + a;
    }
    function routeAttempt(blockBodies) {
      var blockedVertex = new Int32Array(size);
      blockedVertex.fill(-1);
      var bodyBlocked = new Uint8Array(size);
      var edgeOwner = new Map();
      var netIds = Object.create(null);
      nets.forEach(function (net, idx) { netIds[net] = idx; });
      // claim terminals
      nets.forEach(function (net) {
        var ni = netIds[net];
        (netTerminals[net] || []).forEach(function (pt) {
          var idx = nodeIndex(pt);
          if (blockedVertex[idx] >= 0 && blockedVertex[idx] !== ni) {
            throw new Error('布线失败：不同网络的端点坐标重合于 (' + pt.x + ',' + pt.y + ')');
          }
          blockedVertex[idx] = ni;
        });
      });
      // block component interiors
      if (blockBodies && componentSegments) {
        componentSegments.forEach(function (seg) {
          var a = seg[0], b = seg[1];
          var gx1 = Math.round((a.x - minX) / GRID);
          var gy1 = Math.round((a.y - minY) / GRID);
          var gx2 = Math.round((b.x - minX) / GRID);
          var gy2 = Math.round((b.y - minY) / GRID);
          var dx = Math.sign(gx2 - gx1);
          var dy = Math.sign(gy2 - gy1);
          var steps = Math.max(Math.abs(gx2 - gx1), Math.abs(gy2 - gy1));
          for (var st = 1; st < steps; st++) {
            var ix = gx1 + dx * st;
            var iy = gy1 + dy * st;
            if (ix < 0 || ix >= W || iy < 0 || iy >= H) continue;
            bodyBlocked[iy * W + ix] = 1;
          }
        });
      }
      var wires = [];
      var maxUsedX = maxTx;
      var maxUsedY = maxTy;
      var queue = new Int32Array(size);
      var parent = new Int32Array(size);
      var visited = new Uint8Array(size);
      for (var netCursor = 0; netCursor < nets.length; netCursor++) {
        var net = nets[netCursor];
        var ni = netIds[net];
        var terminals = [];
        var seenTerm = Object.create(null);
        (netTerminals[net] || []).forEach(function (pt) {
          var idx = nodeIndex(pt);
          if (seenTerm[idx]) return;
          seenTerm[idx] = true;
          terminals.push(idx);
        });
        if (terminals.length < 2) continue;
        var tree = new Set([terminals[0]]);
        var netEdges = new Set();
        var adjacency = new Map();
        function addEdge(a, b) {
          var ek = edgeKey(a, b);
          if (netEdges.has(ek)) return;
          netEdges.add(ek);
          if (!adjacency.has(a)) adjacency.set(a, new Set());
          if (!adjacency.has(b)) adjacency.set(b, new Set());
          adjacency.get(a).add(b);
          adjacency.get(b).add(a);
        }
        for (var ti = 1; ti < terminals.length; ti++) {
          var target = terminals[ti];
          if (tree.has(target)) continue;
          visited.fill(0);
          parent.fill(-1);
          var head = 0, tail = 0;
          tree.forEach(function (idx) {
            if (visited[idx]) return;
            visited[idx] = 1;
            parent[idx] = -2;
            queue[tail++] = idx;
          });
          var found = false;
          while (head < tail) {
            var cur = queue[head++];
            if (cur === target) { found = true; break; }
            var cx = cur % W;
            var cy = Math.floor(cur / W);
            var nbs = [];
            if (cx > 0) nbs.push(cur - 1);
            if (cx < W - 1) nbs.push(cur + 1);
            if (cy > 0) nbs.push(cur - W);
            if (cy < H - 1) nbs.push(cur + W);
            for (var nbi = 0; nbi < nbs.length; nbi++) {
              var nb = nbs[nbi];
              if (visited[nb]) continue;
              if (bodyBlocked[nb]) continue;
              var foreignVertex = blockedVertex[nb];
              if (foreignVertex >= 0 && foreignVertex !== ni) continue;
              var ek = edgeKey(cur, nb);
              var usedBy = edgeOwner.get(ek);
              if (usedBy !== undefined && usedBy !== ni) continue;
              visited[nb] = 1;
              parent[nb] = cur;
              queue[tail++] = nb;
            }
          }
          if (!found) {
            var pt = nodeXY(target);
            throw new Error('布线失败：网络 "' + net + '" 在 (' + pt.x + ',' + pt.y + ') 附近无法连通');
          }
          var pathNodes = [];
          var walk = target;
          while (walk !== -2 && walk !== -1) {
            pathNodes.push(walk);
            if (parent[walk] === -2) break;
            walk = parent[walk];
          }
          pathNodes.reverse();
          for (var pi = 0; pi < pathNodes.length; pi++) {
            var node = pathNodes[pi];
            tree.add(node);
            if (pi > 0) addEdge(pathNodes[pi - 1], node);
            var xy = nodeXY(node);
            maxUsedX = Math.max(maxUsedX, xy.x);
            maxUsedY = Math.max(maxUsedY, xy.y);
          }
        }
        if (!adjacency.size) continue;
        var important = new Set(terminals);
        adjacency.forEach(function (nbrs, node) {
          var deg = nbrs.size;
          if (deg !== 2) { important.add(node); return; }
          var arr = Array.from(nbrs);
          var a = nodeXY(arr[0]);
          var b = nodeXY(arr[1]);
          var c = nodeXY(node);
          var collinear = (a.x === c.x && b.x === c.x) || (a.y === c.y && b.y === c.y);
          if (!collinear) important.add(node);
        });
        important.forEach(function (node) {
          if (blockedVertex[node] === -1 || blockedVertex[node] === ni) blockedVertex[node] = ni;
        });
        netEdges.forEach(function (ek) {
          var parts = ek.split(':');
          var a = Number(parts[0]);
          var b = Number(parts[1]);
          edgeOwner.set(edgeKey(a, b), ni);
        });
        var visitedEdges = new Set();
        important.forEach(function (start) {
          var nbrs = adjacency.get(start);
          if (!nbrs) return;
          nbrs.forEach(function (next) {
            var ek = edgeKey(start, next);
            if (visitedEdges.has(ek)) return;
            var prev = start;
            var cur = next;
            visitedEdges.add(ek);
            while (!important.has(cur)) {
              var cn = adjacency.get(cur);
              if (!cn || cn.size !== 2) break;
              var nextNode = null;
              cn.forEach(function (n) { if (n !== prev) nextNode = n; });
              if (nextNode === null) break;
              var ek2 = edgeKey(cur, nextNode);
              if (visitedEdges.has(ek2)) break;
              visitedEdges.add(ek2);
              prev = cur;
              cur = nextNode;
            }
            var p1 = nodeXY(start);
            var p2 = nodeXY(cur);
            if (p1.x !== p2.x || p1.y !== p2.y) {
              wires.push('w ' + p1.x + ' ' + p1.y + ' ' + p2.x + ' ' + p2.y + ' 0');
            }
          });
        });
      }
      return { wires: wires, maxX: maxUsedX, maxY: maxUsedY };
    }
    var result;
    try {
      result = routeAttempt(true);
    } catch (firstError) {
      try {
        result = routeAttempt(false);
      } catch (secondError) {
        throw secondError;
      }
    }
    result.wires.forEach(function (line) { body.push(line); });
    return { maxX: result.maxX, maxY: result.maxY };
  }

  function build(spec, options) {
    options = options || {};
    var normalized = normalizeSpec(spec);
    var warnings = [];
    var components = normalized.components.map(normalizeComponent);
    var activeComponents = components.filter(function (c) { return c.type !== 'ground'; });
    if (!activeComponents.length) throw new Error('电路至少需要 1 个非接地元件');

    var nets = [];
    var netIndex = Object.create(null);
    function useNet(net) {
      if (net === null || net === undefined || net === '') return;
      if (netIndex[net] === undefined) {
        netIndex[net] = nets.length;
        nets.push(net);
      }
    }
    activeComponents.forEach(function (c) { useNet(c.from); useNet(c.to); });
    var groundNet = chooseGroundNet(nets, activeComponents, warnings);
    useNet(groundNet);

    var disconnected = findUnpowered(activeComponents, groundNet);
    if (disconnected.length) {
      warnings.push('以下元件未形成电源到地的通路，仿真中可能无电流：' + disconnected.map(function (c) { return c.name; }).join('、'));
    }

    var branched = branchLayout(activeComponents, groundNet, warnings);
    if (branched) {
      return {
        ok: true,
        title: normalized.title,
        netlist: [HEADER].concat(branched.body).join('\n') + '\n',
        componentCount: activeComponents.length,
        netCount: nets.length,
        nets: nets,
        groundNet: groundNet,
        components: branched.meta,
        warnings: warnings,
        bounds: Object.assign({ busCount: nets.length }, branched.bounds),
        raw: options.raw === true
      };
    }

    var hasExplicitLayout = activeComponents.some(function (c) {
      return Number.isFinite(c.x) && Number.isFinite(c.y);
    });
    if (hasExplicitLayout) {
      return buildExplicitLayout(activeComponents, groundNet, warnings, normalized, nets, options);
    }

    // 通用电路：按网络 BFS 分层布局，自动混用横向/竖向元件并正交连线
    var COL_SPACING = 192;
    var ROW_SPACING = 112;
    var LEFT_X = 160;
    var TOP_Y = 96;
    var source = activeComponents.filter(function (c) { return TYPES[c.type].source; })[0] || null;
    var hotNet = source ? source.from : (activeComponents[0] ? activeComponents[0].from : nets[0]);
    var nonSource = activeComponents.filter(function (c) { return c !== source; });
    var netSet = {};
    nets.forEach(function (net) { netSet[net] = true; });
    var adjacency = Object.create(null);
    nets.forEach(function (net) { adjacency[net] = []; });
    nonSource.forEach(function (comp) {
      if (comp.from === groundNet || comp.to === groundNet) return;
      adjacency[comp.from].push(comp.to);
      adjacency[comp.to].push(comp.from);
    });
    var levelOf = Object.create(null);
    var queue = [];
    if (hotNet !== groundNet) {
      levelOf[hotNet] = 0;
      queue.push(hotNet);
    }
    while (queue.length) {
      var current = queue.shift();
      adjacency[current].forEach(function (next) {
        if (levelOf[next] === undefined && next !== groundNet) {
          levelOf[next] = levelOf[current] + 1;
          queue.push(next);
        }
      });
    }
    var maxLevel = 0;
    nets.forEach(function (net) {
      if (net === groundNet) return;
      if (levelOf[net] === undefined) levelOf[net] = 0;
      maxLevel = Math.max(maxLevel, levelOf[net]);
    });
    var groundLevel = maxLevel + 1;
    var levels = [];
    for (var lv = 0; lv <= maxLevel; lv++) levels.push([]);
    nets.forEach(function (net) {
      if (net === groundNet) return;
      if (levels[levelOf[net]].indexOf(net) < 0) levels[levelOf[net]].push(net);
    });
    // 初始顺序按首次出现，随后做两轮 barycenter 排序
    var firstOrder = Object.create(null);
    nets.forEach(function (net, index) { firstOrder[net] = index; });
    levels.forEach(function (levelNets) {
      levelNets.sort(function (a, b) { return firstOrder[a] - firstOrder[b]; });
    });
    function netNeighbors(net) {
      var list = [];
      nonSource.forEach(function (comp) {
        if (comp.from === net && comp.to !== groundNet) list.push(comp.to);
        else if (comp.to === net && comp.from !== groundNet) list.push(comp.from);
      });
      return list;
    }
    for (var pass = 0; pass < 2; pass++) {
      for (var li = 1; li <= maxLevel; li++) {
        var prev = levels[li - 1];
        if (!prev.length) continue;
        var prevIndex = Object.create(null);
        prev.forEach(function (net, idx) { prevIndex[net] = idx; });
        levels[li].sort(function (a, b) {
          function avg(net) {
            var ns = netNeighbors(net).filter(function (n) { return prevIndex[n] !== undefined; });
            if (!ns.length) return firstOrder[net];
            return ns.reduce(function (sum, n) { return sum + prevIndex[n]; }, 0) / ns.length;
          }
          return avg(a) - avg(b);
        });
      }
    }
    var netPos = Object.create(null);
    var netRows = Object.create(null);
    levels.forEach(function (levelNets, levelIndex) {
      levelNets.forEach(function (net, rowIndex) {
        netPos[net] = { x: LEFT_X + levelIndex * COL_SPACING, y: TOP_Y + rowIndex * ROW_SPACING };
      });
    });
    if (source) {
      // 让电源正极所在网络对齐到顶部，便于左侧电源直连
      if (netPos[hotNet] && netPos[hotNet].y !== TOP_Y) {
        var hotRow = levels[levelOf[hotNet]].indexOf(hotNet);
        if (hotRow > 0) {
          var shift = netPos[hotNet].y - TOP_Y;
          levels[levelOf[hotNet]].forEach(function (net) {
            if (netPos[net].y <= netPos[hotNet].y) netPos[net].y = Math.max(TOP_Y, netPos[net].y - shift);
          });
        }
      }
    }
    var maxNetY = TOP_Y;
    nets.forEach(function (net) {
      if (net === groundNet || !netPos[net]) return;
      maxNetY = Math.max(maxNetY, netPos[net].y);
    });
    var groundX = LEFT_X + maxLevel * COL_SPACING;
    var groundY = maxNetY + ROW_SPACING;
    netPos[groundNet] = { x: groundX, y: groundY };

    var body = [];
    var meta = [];
    function pushWire(x1, y1, x2, y2) {
      if (x1 === x2 && y1 === y2) return;
      body.push('w ' + x1 + ' ' + y1 + ' ' + x2 + ' ' + y2 + ' 0');
    }
    function pushComponent(comp, x1, y1, x2, y2) {
      var def = TYPES[comp.type];
      var params = componentParams(comp, warnings);
      var line;
      if (def.polar) {
        line = def.tag + ' ' + x2 + ' ' + y2 + ' ' + x1 + ' ' + y1 + ' ' + params;
      } else {
        line = def.tag + ' ' + x1 + ' ' + y1 + ' ' + x2 + ' ' + y2 + ' ' + params;
      }
      body.push(line);
      meta.push({ name: comp.name, type: comp.type, from: comp.from, to: comp.to, value: comp.value, index: body.length - 1 });
    }
    var pointOwner = Object.create(null);
    function pointKey(x, y) { return x + ',' + y; }
    function claimPoint(x, y, owner) {
      var key = pointKey(x, y);
      if (pointOwner[key] === undefined) pointOwner[key] = owner;
      return pointOwner[key] === owner;
    }
    function isPointFree(x, y, owner) {
      var existing = pointOwner[pointKey(x, y)];
      return existing === undefined || existing === owner;
    }
    Object.keys(netPos).forEach(function (net) {
      claimPoint(netPos[net].x, netPos[net].y, net);
    });
    if (source) {
      claimPoint(64, TOP_Y, source.from);
      claimPoint(64, TOP_Y + 64, source.to);
    }
    var occupied = [];
    function overlaps(x1, y1, x2, y2) {
      for (var i = 0; i < occupied.length; i++) {
        var b = occupied[i];
        if (x1 < b.x2 + 16 && x2 > b.x1 - 16 && y1 < b.y2 + 16 && y2 > b.y1 - 16) return true;
      }
      var points = Object.keys(netPos).map(function (net) { return netPos[net]; });
      for (var j = 0; j < points.length; j++) {
        var pt = points[j];
        if (pt.x >= x1 - 8 && pt.x <= x2 + 8 && pt.y >= y1 - 8 && pt.y <= y2 + 8) return true;
      }
      return false;
    }
    var records = [];
    nonSource.forEach(function (comp) {
      var pFrom = netPos[comp.from] || netPos[groundNet];
      var pTo = netPos[comp.to] || netPos[groundNet];
      var dx = pTo.x - pFrom.x;
      var dy = pTo.y - pFrom.y;
      var horizontal = Math.abs(dx) >= Math.abs(dy);
      var mx = (pFrom.x + pTo.x) / 2;
      var my = (pFrom.y + pTo.y) / 2;
      var x1, y1, x2, y2;
      if (horizontal) {
        y1 = y2 = Math.round(my / 16) * 16;
        x1 = Math.round((mx - 32) / 16) * 16;
        x2 = x1 + 64;
        for (var attempt = 0; attempt < 12 && overlaps(x1, y1, x2, y2); attempt++) {
          var delta = (attempt % 2 === 0 ? 1 : -1) * Math.ceil((attempt + 1) / 2) * 48;
          y1 = y2 = Math.round((my + delta) / 16) * 16;
        }
      } else {
        x1 = x2 = Math.round(mx / 16) * 16;
        y1 = Math.round((my - 32) / 16) * 16;
        y2 = y1 + 64;
        for (var attemptV = 0; attemptV < 12 && overlaps(x1, y1, x2, y2); attemptV++) {
          var deltaX = (attemptV % 2 === 0 ? 1 : -1) * Math.ceil((attemptV + 1) / 2) * 48;
          x1 = x2 = Math.round((mx + deltaX) / 16) * 16;
        }
      }
      occupied.push({ x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2) });
      var fromIsFirst;
      if (horizontal) fromIsFirst = pFrom.x <= pTo.x;
      else fromIsFirst = pFrom.y <= pTo.y;
      var postFrom = fromIsFirst ? { x: x1, y: y1 } : { x: x2, y: y2 };
      var postTo = fromIsFirst ? { x: x2, y: y2 } : { x: x1, y: y1 };
      claimPoint(postFrom.x, postFrom.y, comp.from);
      claimPoint(postTo.x, postTo.y, comp.to);
      records.push({ comp: comp, horizontal: horizontal, postFrom: postFrom, postTo: postTo, pFrom: pFrom, pTo: pTo });
    });

    function uniquePoints(points) {
      var seen = Object.create(null);
      var list = [];
      points.forEach(function (pt) {
        var k = pointKey(pt.x, pt.y);
        if (seen[k]) return;
        seen[k] = true;
        list.push(pt);
      });
      return list;
    }
    var netTerminals = Object.create(null);
    nets.forEach(function (net) { netTerminals[net] = []; });
    if (netPos[groundNet]) netTerminals[groundNet].push({ x: netPos[groundNet].x, y: netPos[groundNet].y });
    records.forEach(function (rec) {
      netTerminals[rec.comp.from].push({ x: rec.postFrom.x, y: rec.postFrom.y });
      netTerminals[rec.comp.to].push({ x: rec.postTo.x, y: rec.postTo.y });
    });
    if (source) {
      netTerminals[source.from].push({ x: 64, y: TOP_Y });
      netTerminals[source.to].push({ x: 64, y: TOP_Y + 64 });
    }
    function routeNet(net) {
      var terminals = uniquePoints(netTerminals[net] || []);
      if (terminals.length < 2) return;
      var xs = terminals.map(function (pt) { return pt.x; });
      var ys = terminals.map(function (pt) { return pt.y; });
      var minX = Math.min.apply(null, xs);
      var maxX = Math.max.apply(null, xs);
      var minY = Math.min.apply(null, ys);
      var maxY = Math.max.apply(null, ys);
      var trunk = netPos[net] || { x: Math.round((minX + maxX) / 2), y: Math.round((minY + maxY) / 2) };
      var horizontalTrunk = (maxX - minX) >= (maxY - minY);
      if (horizontalTrunk) {
        var trunkY = trunk.y;
        var groupsByX = Object.create(null);
        terminals.forEach(function (pt) {
          if (!groupsByX[pt.x]) groupsByX[pt.x] = [];
          groupsByX[pt.x].push(pt.y);
        });
        Object.keys(groupsByX).forEach(function (xKey) {
          var x = Number(xKey);
          var values = uniqueSorted(groupsByX[xKey].concat([trunkY]));
          for (var i = 0; i < values.length - 1; i++) {
            pushWire(x, values[i], x, values[i + 1]);
          }
        });
        var tapXs = uniqueSorted(xs.concat([trunk.x]));
        for (var j = 0; j < tapXs.length - 1; j++) {
          pushWire(tapXs[j], trunkY, tapXs[j + 1], trunkY);
        }
      } else {
        var trunkX = trunk.x;
        var groupsByY = Object.create(null);
        terminals.forEach(function (pt) {
          if (!groupsByY[pt.y]) groupsByY[pt.y] = [];
          groupsByY[pt.y].push(pt.x);
        });
        Object.keys(groupsByY).forEach(function (yKey) {
          var y = Number(yKey);
          var values = uniqueSorted(groupsByY[yKey].concat([trunkX]));
          for (var i = 0; i < values.length - 1; i++) {
            pushWire(values[i], y, values[i + 1], y);
          }
        });
        var tapYs = uniqueSorted(ys.concat([trunk.y]));
        for (var j = 0; j < tapYs.length - 1; j++) {
          pushWire(trunkX, tapYs[j], trunkX, tapYs[j + 1]);
        }
      }
    }
    if (source) {
      pushComponent(source, 64, TOP_Y, 64, TOP_Y + 64);
    }
    records.forEach(function (rec) {
      pushComponent(rec.comp, rec.postFrom.x, rec.postFrom.y, rec.postTo.x, rec.postTo.y);
    });
    var genericSegments = records.map(function (rec) {
      return [{ x: rec.postFrom.x, y: rec.postFrom.y }, { x: rec.postTo.x, y: rec.postTo.y }];
    });
    if (source) genericSegments.push([{ x: 64, y: TOP_Y }, { x: 64, y: TOP_Y + 64 }]);
    var genericGrid = routeNetsWithTrunks(body, nets, netTerminals, groundNet, netPos);
    if (!genericGrid) {
      genericGrid = routeNetsWithGrid(body, nets, netTerminals, genericSegments, groundNet);
    }
    body.push('g ' + groundX + ' ' + groundY + ' ' + groundX + ' ' + (groundY + 32) + ' 0');

    var boundsMaxX = 0;
    var boundsMaxY = 0;
    Object.keys(netPos).forEach(function (net) {
      boundsMaxX = Math.max(boundsMaxX, netPos[net].x);
      boundsMaxY = Math.max(boundsMaxY, netPos[net].y);
    });
    occupied.forEach(function (b) {
      boundsMaxX = Math.max(boundsMaxX, b.x2);
      boundsMaxY = Math.max(boundsMaxY, b.y2);
    });
    return {
      ok: true,
      title: normalized.title,
      netlist: [HEADER].concat(body).join('\n') + '\n',
      componentCount: activeComponents.length,
      netCount: nets.length,
      nets: nets,
      groundNet: groundNet,
      components: meta,
      warnings: warnings,
      bounds: { maxX: Math.max(boundsMaxX, groundX, genericGrid.maxX) + 64, maxY: Math.max(boundsMaxY, groundY, genericGrid.maxY) + 96, busCount: nets.length, orientation: 'layered' },
      raw: options.raw === true
    };
  }

  function snap16(value) {
    return Math.round(Number(value) / 16) * 16;
  }

  function buildExplicitLayout(components, groundNet, warnings, normalized, nets, options) {
    var source = components.filter(function (c) { return TYPES[c.type].source; })[0] || null;
    var explicitPoints = components.filter(function (c) { return c.x !== null && c.y !== null; });
    var minX = explicitPoints.length ? Math.min.apply(null, explicitPoints.map(function (c) { return c.x; })) : 64;
    var minY = explicitPoints.length ? Math.min.apply(null, explicitPoints.map(function (c) { return c.y; })) : 96;
    var maxX = explicitPoints.length ? Math.max.apply(null, explicitPoints.map(function (c) { return c.x; })) : 64;
    var maxY = explicitPoints.length ? Math.max.apply(null, explicitPoints.map(function (c) { return c.y; })) : 96;
    var placed = [];
    var fallbackIndex = 0;
    components.forEach(function (comp) {
      var hasCoords = comp.x !== null && comp.y !== null;
      var orientation = comp.orientation || (TYPES[comp.type].source ? 'vertical' : 'horizontal');
      var cx, cy;
      if (hasCoords) {
        cx = snap16(comp.x);
        cy = snap16(comp.y);
      } else if (comp === source && explicitPoints.length) {
        cx = snap16(minX - 96);
        cy = snap16(minY + 16);
      } else {
        cx = snap16(maxX + 96 + fallbackIndex * 112);
        cy = snap16(minY + (fallbackIndex % 4) * 96);
        fallbackIndex += 1;
      }
      cx = Math.max(32, cx);
      cy = Math.max(32, cy);
      var half = 32;
      var pFrom = orientation === 'vertical' ? { x: cx, y: cy - half } : { x: cx - half, y: cy };
      var pTo = orientation === 'vertical' ? { x: cx, y: cy + half } : { x: cx + half, y: cy };
      placed.push({
        comp: comp,
        orientation: orientation,
        horizontal: orientation !== 'vertical',
        postFrom: pFrom,
        postTo: pTo,
        bounds: {
          x1: Math.min(pFrom.x, pTo.x), y1: Math.min(pFrom.y, pTo.y),
          x2: Math.max(pFrom.x, pTo.x), y2: Math.max(pFrom.y, pTo.y)
        }
      });
    });
    // 自动化解模型坐标碰撞：保持朝向与网络连接，将重叠元件沿空闲网格挪开
    function explicitConflicts(rec, other) {
      var a = rec.bounds;
      var b = other.bounds;
      if (a.x1 < b.x2 + 8 && a.x2 > b.x1 - 8 && a.y1 < b.y2 + 8 && a.y2 > b.y1 - 8) return true;
      var ap = [rec.postFrom, rec.postTo];
      var bp = [other.postFrom, other.postTo];
      for (var ai = 0; ai < ap.length; ai++) {
        for (var bi = 0; bi < bp.length; bi++) {
          if (ap[ai].x === bp[bi].x && ap[ai].y === bp[bi].y) return true;
        }
      }
      return false;
    }
    function placeExplicitAt(rec, cx, cy) {
      var half = 32;
      var pFrom = rec.orientation === 'vertical' ? { x: cx, y: cy - half } : { x: cx - half, y: cy };
      var pTo = rec.orientation === 'vertical' ? { x: cx, y: cy + half } : { x: cx + half, y: cy };
      rec.postFrom = pFrom;
      rec.postTo = pTo;
      rec.bounds = {
        x1: Math.min(pFrom.x, pTo.x), y1: Math.min(pFrom.y, pTo.y),
        x2: Math.max(pFrom.x, pTo.x), y2: Math.max(pFrom.y, pTo.y)
      };
    }
    for (var ci = 0; ci < placed.length; ci++) {
      var rec = placed[ci];
      var conflict = false;
      for (var k = 0; k < placed.length; k++) {
        if (k === ci) continue;
        if (explicitConflicts(rec, placed[k])) { conflict = true; break; }
      }
      if (!conflict) continue;
      var centerX = (rec.bounds.x1 + rec.bounds.x2) / 2;
      var centerY = (rec.bounds.y1 + rec.bounds.y2) / 2;
      var moved = false;
      for (var radius = 1; radius <= 24 && !moved; radius++) {
        var steps = radius * 48;
        var candidates = [
          { x: centerX + steps, y: centerY }, { x: centerX - steps, y: centerY },
          { x: centerX, y: centerY + steps }, { x: centerX, y: centerY - steps },
          { x: centerX + steps, y: centerY + steps }, { x: centerX + steps, y: centerY - steps },
          { x: centerX - steps, y: centerY + steps }, { x: centerX - steps, y: centerY - steps }
        ];
        for (var cand = 0; cand < candidates.length; cand++) {
          var ncx = Math.max(32, snap16(candidates[cand].x));
          var ncy = Math.max(32, snap16(candidates[cand].y));
          var oldBounds = rec.bounds, oldFrom = rec.postFrom, oldTo = rec.postTo;
          placeExplicitAt(rec, ncx, ncy);
          var clash = false;
          for (var q = 0; q < placed.length; q++) {
            if (q === ci) continue;
            if (explicitConflicts(rec, placed[q])) { clash = true; break; }
          }
          if (!clash) {
            warnings.push('已自动调整重叠元件位置：' + rec.comp.name);
            moved = true;
            break;
          }
          rec.bounds = oldBounds; rec.postFrom = oldFrom; rec.postTo = oldTo;
        }
      }
      if (!moved) throw new Error('元件位置重叠且无法自动调整：' + rec.comp.name + '，请调整 x/y 坐标');
    }
    var netTerminals = Object.create(null);
    nets.forEach(function (net) { netTerminals[net] = []; });
    placed.forEach(function (rec) {
      netTerminals[rec.comp.from].push({ x: rec.postFrom.x, y: rec.postFrom.y });
      netTerminals[rec.comp.to].push({ x: rec.postTo.x, y: rec.postTo.y });
    });
    var allPoints = [];
    placed.forEach(function (rec) { allPoints.push(rec.postFrom, rec.postTo); });
    var maxBoundsX = allPoints.reduce(function (m, pt) { return Math.max(m, pt.x); }, 0);
    var maxBoundsY = allPoints.reduce(function (m, pt) { return Math.max(m, pt.y); }, 0);
    var groundTerms = netTerminals[groundNet] || [];
    var groundMedianX = groundTerms.length ? groundTerms.map(function (pt) { return pt.x; }).sort(function (a, b) { return a - b; })[Math.floor(groundTerms.length / 2)] : maxBoundsX;
    var groundPoint = { x: snap16(groundMedianX), y: snap16(maxBoundsY + 80) };
    netTerminals[groundNet].push(groundPoint);
    var anchors = Object.create(null);
    nets.forEach(function (net) {
      if (net === groundNet) { anchors[net] = { x: groundPoint.x, y: groundPoint.y }; return; }
      var list = netTerminals[net] || [];
      if (!list.length) { anchors[net] = { x: 0, y: 0 }; return; }
      var xs = list.map(function (pt) { return pt.x; }).sort(function (a, b) { return a - b; });
      var ys = list.map(function (pt) { return pt.y; }).sort(function (a, b) { return a - b; });
      anchors[net] = {
        x: snap16(xs[Math.floor(xs.length / 2)]),
        y: snap16(ys[Math.floor(ys.length / 2)])
      };
    });
    var body = [];
    var meta = [];
    var boundaryMaxX = Math.max(maxBoundsX, groundPoint.x);
    var boundaryMaxY = Math.max(maxBoundsY, groundPoint.y);
    function pushWire(x1, y1, x2, y2) {
      if (x1 === x2 && y1 === y2) return;
      boundaryMaxX = Math.max(boundaryMaxX, x1, x2);
      boundaryMaxY = Math.max(boundaryMaxY, y1, y2);
      body.push('w ' + x1 + ' ' + y1 + ' ' + x2 + ' ' + y2 + ' 0');
    }
    function pushComponent(comp, x1, y1, x2, y2) {
      var def = TYPES[comp.type];
      var params = componentParams(comp, warnings);
      var line = def.polar
        ? def.tag + ' ' + x2 + ' ' + y2 + ' ' + x1 + ' ' + y1 + ' ' + params
        : def.tag + ' ' + x1 + ' ' + y1 + ' ' + x2 + ' ' + y2 + ' ' + params;
      boundaryMaxX = Math.max(boundaryMaxX, x1, x2);
      boundaryMaxY = Math.max(boundaryMaxY, y1, y2);
      body.push(line);
      meta.push({ name: comp.name, type: comp.type, from: comp.from, to: comp.to, value: comp.value, x: x1, y: y1, index: body.length - 1 });
    }
    placed.forEach(function (rec) {
      pushComponent(rec.comp, rec.postFrom.x, rec.postFrom.y, rec.postTo.x, rec.postTo.y);
    });
    var explicitSegments = placed.map(function (rec) {
      return [{ x: rec.postFrom.x, y: rec.postFrom.y }, { x: rec.postTo.x, y: rec.postTo.y }];
    });
    var explicitGrid = routeNetsWithTrunks(body, nets, netTerminals, groundNet, anchors);
    if (!explicitGrid) {
      explicitGrid = routeNetsWithGrid(body, nets, netTerminals, explicitSegments, groundNet);
    }
    boundaryMaxX = Math.max(boundaryMaxX, explicitGrid.maxX);
    boundaryMaxY = Math.max(boundaryMaxY, explicitGrid.maxY);
    body.push('g ' + groundPoint.x + ' ' + groundPoint.y + ' ' + groundPoint.x + ' ' + (groundPoint.y + 32) + ' 0');
    return {
      ok: true,
      title: normalized.title,
      netlist: [HEADER].concat(body).join('\n') + '\n',
      componentCount: components.length,
      netCount: nets.length,
      nets: nets,
      groundNet: groundNet,
      components: meta,
      warnings: warnings,
      bounds: { maxX: boundaryMaxX + 64, maxY: boundaryMaxY + 96, busCount: nets.length, orientation: 'explicit' },
      raw: options.raw === true
    };
  }



  // 将只包含受支持两端元件的原始 CircuitJS 网表转换为结构化 spec，
  // 交由标准自动布局引擎排版，避免模型手写坐标产生细长/空白/不均衡布局。
  function rawToSpec(text, options) {
    options = options || {};
    var source = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    var lines = source.split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
    if (lines.length < 2) return null;
    var metaTags = { '$': 1, 'o': 1, 'h': 1, 'O': 1, 'x': 1, 'b': 1, '38': 1, '&': 1, '?': 1, '!': 1 };
    var supportedTags = { r: 1, c: 1, l: 1, i: 1, d: 1, '162': 1, v: 1 };
    var wires = [], grounds = [], elems = [];
    try {
      lines.forEach(function (line) {
        var parts = line.split(/\s+/);
        var tag = parts[0];
        if (metaTags[tag]) return;
        if (tag === 'w') {
          if (parts.length < 5) return;
          var wx1 = Number(parts[1]), wy1 = Number(parts[2]), wx2 = Number(parts[3]), wy2 = Number(parts[4]);
          if (![wx1, wy1, wx2, wy2].every(function (n) { return Number.isFinite(n); })) throw new Error('bad wire');
          wires.push({ x1: wx1, y1: wy1, x2: wx2, y2: wy2 });
          return;
        }
        if (tag === 'g') {
          var gx = Number(parts[1]), gy = Number(parts[2]);
          if (![gx, gy].every(function (n) { return Number.isFinite(n); })) throw new Error('bad ground');
          grounds.push({ x: gx, y: gy });
          return;
        }
        if (!supportedTags[tag]) throw new Error('unsupported tag ' + tag);
        if (parts.length < 5) throw new Error('bad element');
        var x1 = Number(parts[1]), y1 = Number(parts[2]), x2 = Number(parts[3]), y2 = Number(parts[4]);
        if (![x1, y1, x2, y2].every(function (n) { return Number.isFinite(n); })) throw new Error('bad coords');
        elems.push({ tag: tag, x1: x1, y1: y1, x2: x2, y2: y2, parts: parts });
      });
    } catch (e) { return null; }
    if (elems.length < 2) return null;

    var parent = Object.create(null);
    function pkey(x, y) { return Math.round(Number(x) * 1000) / 1000 + ',' + (Math.round(Number(y) * 1000) / 1000); }
    function addPoint(k) { if (!(k in parent)) parent[k] = k; }
    function find(k) {
      if (!(k in parent)) parent[k] = k;
      var p = parent[k];
      while (p !== parent[p]) { parent[p] = parent[parent[p]]; p = parent[p]; }
      return p;
    }
    function union(a, b) {
      var ra = find(a), rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    }
    wires.forEach(function (w) {
      var a = pkey(w.x1, w.y1), b = pkey(w.x2, w.y2);
      addPoint(a); addPoint(b); union(a, b);
    });
    elems.forEach(function (e) { addPoint(pkey(e.x1, e.y1)); addPoint(pkey(e.x2, e.y2)); });
    grounds.forEach(function (g) { addPoint(pkey(g.x, g.y)); });
    if (grounds.length > 1) {
      var g0 = pkey(grounds[0].x, grounds[0].y);
      for (var gi = 1; gi < grounds.length; gi++) union(g0, pkey(grounds[gi].x, grounds[gi].y));
    }
    function onWireSegment(px, py, w) {
      var minX = Math.min(w.x1, w.x2), maxX = Math.max(w.x1, w.x2);
      var minY = Math.min(w.y1, w.y2), maxY = Math.max(w.y1, w.y2);
      if (px < minX - 0.01 || px > maxX + 0.01 || py < minY - 0.01 || py > maxY + 0.01) return false;
      var dx = w.x2 - w.x1, dy = w.y2 - w.y1;
      var cross = (px - w.x1) * dy - (py - w.y1) * dx;
      var len = Math.sqrt(dx * dx + dy * dy);
      return Math.abs(cross) <= 0.01 * Math.max(1, len);
    }
    var pointKeys = Object.keys(parent);
    wires.forEach(function (w) {
      var a = pkey(w.x1, w.y1), b = pkey(w.x2, w.y2);
      pointKeys.forEach(function (k) {
        var xy = k.split(',');
        if (onWireSegment(Number(xy[0]), Number(xy[1]), w)) union(k, a);
      });
    });
    var groundRoot = null;
    if (grounds.length) groundRoot = find(pkey(grounds[0].x, grounds[0].y));
    var sourceElem = elems.filter(function (e) { return e.tag === 'v'; })[0] || null;
    if (groundRoot === null) {
      if (sourceElem) groundRoot = find(pkey(sourceElem.x2, sourceElem.y2));
      else {
        var counts = Object.create(null);
        elems.forEach(function (e) {
          [pkey(e.x1, e.y1), pkey(e.x2, e.y2)].forEach(function (k) {
            var r = find(k); counts[r] = (counts[r] || 0) + 1;
          });
        });
        var bestRoot = null, bestCount = -1;
        Object.keys(counts).forEach(function (r) { if (counts[r] > bestCount) { bestRoot = r; bestCount = counts[r]; } });
        groundRoot = bestRoot || find(pkey(elems[0].x1, elems[0].y1));
      }
    }
    var labels = Object.create(null);
    labels[groundRoot] = 'GND';
    var nextNet = 1;
    function netOf(x, y) {
      var root = find(pkey(x, y));
      if (!labels[root]) labels[root] = 'N' + (nextNet++);
      return labels[root];
    }
    var counters = Object.create(null);
    function uniqueName(prefix) {
      counters[prefix] = (counters[prefix] || 0) + 1;
      return prefix + counters[prefix];
    }
    var comps = [];
    try {
      elems.forEach(function (e) {
        var n1 = netOf(e.x1, e.y1);
        var n2 = netOf(e.x2, e.y2);
        if (n1 === n2) throw new Error('shorted element');
        var c = null;
        if (e.tag === 'r') {
          var rv = Number(e.parts[6]);
          if (!Number.isFinite(rv) || rv <= 0) throw new Error('bad R');
          c = { type: 'resistor', name: uniqueName('R'), from: n1, to: n2, value: rv };
        } else if (e.tag === 'c') {
          var cv = Number(e.parts[6]);
          if (!Number.isFinite(cv) || cv <= 0) throw new Error('bad C');
          c = { type: 'capacitor', name: uniqueName('C'), from: n1, to: n2, value: cv };
        } else if (e.tag === 'l') {
          var lv = Number(e.parts[6]);
          if (!Number.isFinite(lv) || lv <= 0) throw new Error('bad L');
          c = { type: 'inductor', name: uniqueName('L'), from: n1, to: n2, value: lv };
        } else if (e.tag === 'i') {
          var iv = Number(e.parts[6]);
          if (!Number.isFinite(iv)) throw new Error('bad I');
          c = { type: 'current_source', name: uniqueName('I'), from: n1, to: n2, value: iv };
        } else if (e.tag === 'd') {
          c = { type: 'diode', name: uniqueName('D'), from: n2, to: n1, value: 0 };
        } else if (e.tag === '162') {
          var rawColor = String(e.parts[6] || '').trim().toLowerCase().replace(/\s+/g, '');
          var color = rawColor.replace(/-?led$/, '');
          if (!color || color === 'default') color = 'default';
          c = { type: 'led', name: uniqueName('LED'), from: n2, to: n1, value: 0, color: color };
        } else if (e.tag === 'v') {
          var wave = Number(e.parts[6]);
          var freq = Number(e.parts[7]);
          var amp = Number(e.parts[8]);
          if (!Number.isFinite(wave) || !Number.isFinite(freq) || !Number.isFinite(amp)) throw new Error('bad source');
          var srcType = ['dc_source', 'ac_source', 'square_source', 'triangle_source', 'sawtooth_source'][Math.max(0, Math.min(4, Math.round(wave)))];
          if (Math.round(wave) < 0 || Math.round(wave) > 4) throw new Error('bad wave');
          c = { type: srcType, name: uniqueName('V'), from: n1, to: n2, value: amp, frequency: freq };
        }
        if (!c) throw new Error('unmapped');
        comps.push(c);
      });
    } catch (e) { return null; }
    if (!comps.length) return null;
    comps.unshift({ type: 'ground', name: 'GND', from: 'GND' });
    return { title: options.title || '自动重排电路', components: comps };
  }

  function compactNetlist(text, options) {
    options = options || {};
    var maxGap = Number.isFinite(Number(options.maxGap)) && Number(options.maxGap) >= 32 ? Number(options.maxGap) : 96;
    var uniformGap = Number.isFinite(Number(options.uniformGap)) && Number(options.uniformGap) >= 32 ? Number(options.uniformGap) : 0;
    var sourceText = String(text == null ? '' : text);
    var newline = sourceText.indexOf('\r\n') >= 0 ? '\r\n' : '\n';
    var lines = sourceText.replace(/\r\n?/g, '\n').split('\n');
    var skipTags = { '$': 1, 'o': 1, 'h': 1, '38': 1, '&': 1, '?': 1 };
    var records = [];
    var xs = Object.create(null), ys = Object.create(null);
    var componentXs = Object.create(null), componentYs = Object.create(null);
    var intervalsX = [], intervalsY = [];
    lines.forEach(function (line, idx) {
      var trimmed = line.trim();
      if (!trimmed) return;
      var parts = trimmed.split(/\s+/);
      var tag = parts[0];
      if (skipTags[tag] || parts.length < 5) return;
      var x1 = Number(parts[1]), y1 = Number(parts[2]), x2 = Number(parts[3]), y2 = Number(parts[4]);
      if (![x1, y1, x2, y2].every(function (n) { return Number.isFinite(n); })) return;
      records.push({ idx: idx, parts: parts, x1: x1, y1: y1, x2: x2, y2: y2, tag: tag });
      xs[x1] = 1; xs[x2] = 1; ys[y1] = 1; ys[y2] = 1;
      if (tag !== 'w' && tag !== 'g') {
        componentXs[x1] = 1; componentXs[x2] = 1;
        componentYs[y1] = 1; componentYs[y2] = 1;
        intervalsX.push([Math.min(x1, x2), Math.max(x1, x2)]);
        intervalsY.push([Math.min(y1, y2), Math.max(y1, y2)]);
      }
    });
    if (!records.length) return { netlist: sourceText, changed: false, bounds: null };
    function buildMap(values, intervals, componentValues) {
      var sorted = Object.keys(values).map(Number).sort(function (a, b) { return a - b; });
      var map = Object.create(null);
      if (!sorted.length) return map;
      var comps = Object.keys(componentValues || {}).map(Number).sort(function (a, b) { return a - b; });
      if (comps.length < 2) {
        map[sorted[0]] = sorted[0];
        for (var i = 1; i < sorted.length; i++) {
          var a = sorted[i - 1];
          var b = sorted[i];
          var protectedGap = intervals.some(function (iv) { return iv[0] <= a && iv[1] >= b; });
          var gap = b - a;
          map[b] = map[a] + (protectedGap ? gap : (uniformGap > 0 ? uniformGap : Math.min(gap, maxGap)));
        }
        return map;
      }
      // 以“元件坐标”为骨架做间距收紧；导线中间拐点只按比例映射，不能阻止空白压缩。
      map[comps[0]] = comps[0];
      for (var ci = 1; ci < comps.length; ci++) {
        var ca = comps[ci - 1];
        var cb = comps[ci];
        var spanProtected = intervals.some(function (iv) { return iv[0] <= ca && iv[1] >= cb; });
        var rawGap = cb - ca;
        var nextGap = spanProtected ? rawGap : (uniformGap > 0 ? uniformGap : Math.min(rawGap, maxGap));
        map[cb] = map[ca] + nextGap;
      }
      var firstComp = comps[0];
      var lastComp = comps[comps.length - 1];
      sorted.forEach(function (v) {
        if (Object.prototype.hasOwnProperty.call(map, v)) return;
        if (v < firstComp) {
          map[v] = map[firstComp] - Math.min(firstComp - v, maxGap);
          return;
        }
        if (v > lastComp) {
          map[v] = map[lastComp] + Math.min(v - lastComp, maxGap);
          return;
        }
        var lo = firstComp;
        var hi = lastComp;
        for (var k = 1; k < comps.length; k++) {
          if (comps[k] >= v) { lo = comps[k - 1]; hi = comps[k]; break; }
        }
        var t = hi === lo ? 0 : (v - lo) / (hi - lo);
        map[v] = Math.round(map[lo] + (map[hi] - map[lo]) * t);
      });
      return map;
    }
    var mapX = buildMap(xs, intervalsX, componentXs);
    var mapY = buildMap(ys, intervalsY, componentYs);
    var changed = false;
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    records.forEach(function (rec) {
      var nx1 = mapX[rec.x1], ny1 = mapY[rec.y1], nx2 = mapX[rec.x2], ny2 = mapY[rec.y2];
      if (nx1 !== rec.x1 || ny1 !== rec.y1 || nx2 !== rec.x2 || ny2 !== rec.y2) changed = true;
      rec.nx1 = nx1; rec.ny1 = ny1; rec.nx2 = nx2; rec.ny2 = ny2;
      minX = Math.min(minX, nx1, nx2); maxX = Math.max(maxX, nx1, nx2);
      minY = Math.min(minY, ny1, ny2); maxY = Math.max(maxY, ny1, ny2);
    });
    // 统一锚定到左上角固定边距，避免原始网表留出大片顶部/左侧空白
    var margin = 64;
    var shiftX = margin - minX;
    var shiftY = margin - minY;
    if (shiftX !== 0 || shiftY !== 0) changed = true;
    records.forEach(function (rec) {
      rec.parts[1] = String(rec.nx1 + shiftX);
      rec.parts[2] = String(rec.ny1 + shiftY);
      rec.parts[3] = String(rec.nx2 + shiftX);
      rec.parts[4] = String(rec.ny2 + shiftY);
    });
    if (!changed) return { netlist: sourceText, changed: false, bounds: null };
    records.forEach(function (rec) { lines[rec.idx] = rec.parts.join(' '); });
    return {
      netlist: lines.join(newline),
      changed: true,
      bounds: {
        minX: 64,
        minY: 64,
        maxX: maxX + shiftX,
        maxY: maxY + shiftY
      }
    };
  }

  return {
    build: build,
    rawToSpec: rawToSpec,
    compactNetlist: compactNetlist,
    parseValue: parseValue,
    normalizeType: normalizeType,
    types: Object.keys(TYPES),
    aliases: TYPE_ALIASES
  };
});

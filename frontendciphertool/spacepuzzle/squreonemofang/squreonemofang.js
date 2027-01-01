(function () {
    const SQUARE_ONE_STYLE_ID = 'square-one-inline-style';

    function injectSquareOneStyles() {
        if (typeof document === 'undefined') return;
        if (document.getElementById(SQUARE_ONE_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = SQUARE_ONE_STYLE_ID;
        style.textContent = `
.squareone-control-panel {
  min-width: 360px;
}

.squareone-action-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.squareone-panel {
  min-width: 470px;
  background:
    radial-gradient(circle at 24% 16%, rgba(255, 218, 89, 0.1), transparent 30%),
    linear-gradient(135deg, rgba(64, 224, 255, 0.06), rgba(159, 124, 255, 0.06)),
    rgba(0, 0, 0, 0.22);
}

.squareone-scene {
  width: 340px;
  height: 360px;
  display: grid;
  place-items: center;
  perspective: 920px;
  margin: 0 auto 2rem;
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.squareone-scene.dragging {
  cursor: grabbing;
}

.squareone-3d {
  width: 246px;
  height: 246px;
  position: relative;
  transform-style: preserve-3d;
  transform: rotateX(var(--squareone-rot-x, -30deg)) rotateY(var(--squareone-rot-y, -34deg));
  transition: transform 0.08s linear;
}

.squareone-layer {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 244px;
  height: 244px;
  margin: -122px 0 0 -122px;
  transform-style: preserve-3d;
}

.squareone-layer-top {
  transform: translateZ(122px);
}

.squareone-layer-bottom {
  transform: translateZ(-122px) rotateY(180deg);
}

.squareone-shell {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 244px;
  height: 244px;
  margin: -122px 0 0 -122px;
  transform-style: preserve-3d;
  pointer-events: none;
}

.squareone-side-panel {
  position: absolute;
  left: 0;
  top: 0;
  width: 244px;
  height: 244px;
  display: grid;
  grid-template-columns: 21.13% 28.87% 28.87% 21.13%;
  grid-template-rows: repeat(3, 81.333px);
  overflow: hidden;
  transform-style: preserve-3d;
  backface-visibility: hidden;
  border-top: 1px solid rgba(2, 12, 18, 0.72);
  border-bottom: 1px solid rgba(2, 12, 18, 0.72);
  box-shadow: inset 0 0 9px rgba(0, 0, 0, 0.32);
}

.squareone-side-panel span {
  display: block;
  min-height: 0;
  border-right: 1px solid rgba(2, 12, 18, 0.55);
  border-bottom: 1px solid rgba(2, 12, 18, 0.55);
}

.squareone-side-panel span:nth-child(4n) {
  border-right: 0;
}

.squareone-side-middle {
  background:
    linear-gradient(180deg, rgba(17, 45, 55, 0.98), rgba(3, 14, 20, 0.98));
  box-shadow: inset 0 0 10px rgba(0, 0, 0, 0.45);
}

.squareone-layer-svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.squareone-unit {
  fill: var(--piece-color);
  stroke: rgba(2, 12, 18, 0.92);
  stroke-width: 1.8;
}

.squareone-unit.cut {
  stroke: rgba(255, 218, 89, 0.9);
  stroke-width: 2.2;
}

.squareone-layer-core {
  fill: rgba(2, 12, 18, 0.92);
  stroke: rgba(64, 224, 255, 0.42);
  stroke-width: 1.5;
}

.squareone-cut-line {
  stroke: rgba(255, 255, 255, 0.16);
  stroke-width: 1.4;
  stroke-dasharray: 7 6;
}

.squareone-layer-label {
  fill: rgba(255, 255, 255, 0.74);
  text-anchor: middle;
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0;
}

.squareone-move-spatial {
  grid-template-areas:
    ". top top ."
    "left left right right"
    ". bottom bottom .";
}

.squareone-top-control {
  grid-area: top;
}

.squareone-slice-control {
  grid-column: 1 / -1;
  grid-row: 2;
}

.squareone-bottom-control {
  grid-area: bottom;
}

.squareone-face-control {
  min-height: 90px;
}

.squareone-face-control .cube-face-control-actions {
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

.squareone-slice-control .cube-face-control-actions {
  grid-template-columns: 1fr;
}

.squareone-slash-chip {
  min-height: 42px;
  font-size: 1.2rem;
}

#squareone-step-counter {
  color: #ffda59;
  font-weight: 800;
  text-shadow: 0 0 6px rgba(255, 218, 89, 0.86);
}

#squareone-step-move {
  font-size: 0.86rem;
  color: rgba(255, 255, 255, 0.78);
}

@media (max-width: 980px) {
  .squareone-move-spatial {
    width: min(580px, 100%);
  }
}

@media (max-width: 760px) {
  .squareone-control-panel {
    min-width: 0;
    width: 100%;
    padding: 1.25rem;
  }

  .squareone-action-grid {
    grid-template-columns: 1fr;
  }

  .squareone-scene {
    width: 320px;
    height: 340px;
    margin-bottom: 1.6rem;
  }

  .squareone-move-spatial {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas:
      "top top"
      "left right"
      "bottom bottom";
  }

  .squareone-face-control .cube-face-control-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .squareone-slice-control .cube-face-control-actions {
    grid-template-columns: 1fr;
  }
}
`;
        document.head.appendChild(style);
    }

    injectSquareOneStyles();

    const UNIT_COUNT = 12;
    const TOP_COLOR = '#f4f7fb';
    const BOTTOM_COLOR = '#ffd84a';
    const EDGE_COLORS = ['#19d27f', '#ff4d5e', '#2688ff', '#ff9f2e', '#48d6c8', '#9f7cff', '#ff6b8a', '#40e0ff'];
    const TURN_OPTIONS = [-3, -2, -1, 1, 2, 3];
    const SIDE_BANDS = [
        { key: 'north', units: [10, 11, 0, 1] },
        { key: 'east', units: [1, 2, 3, 4] },
        { key: 'south', units: [7, 6, 5, 4] },
        { key: 'west', units: [10, 9, 8, 7] }
    ];
    const SHELL_ROWS = {
        north: ['bottom', 'middle', 'top'],
        east: ['bottom', 'middle', 'top'],
        south: ['top', 'middle', 'bottom'],
        west: ['top', 'middle', 'bottom']
    };
    const BOTTOM_UNITS = {
        north: [7, 6, 5, 4],
        east: [4, 3, 2, 1],
        south: [10, 11, 0, 1],
        west: [7, 8, 9, 10]
    };
    const SHELL_TRANSFORMS = {
        north: 'translate3d(0, -122px, 0) rotateX(90deg)',
        east: 'translate3d(122px, 0, 0) rotateY(90deg) rotateZ(90deg)',
        south: 'translate3d(0, 122px, 0) rotateX(-90deg)',
        west: 'translate3d(-122px, 0, 0) rotateY(-90deg) rotateZ(90deg)'
    };

    let topLayer = createSolvedLayer('U', TOP_COLOR, 0);
    let bottomLayer = createSolvedLayer('D', BOTTOM_COLOR, 4);
    let history = [];
    let rawHistoryLength = 0;
    let lastSolution = [];
    let solutionIndex = 0;
    let solutionElapsed = 0;
    let squareOneRotX = -30;
    let squareOneRotY = -34;

    function makePieceUnits(id, type, faceColor, sideColor) {
        const size = type === 'corner' ? 2 : 1;
        return Array.from({ length: size }, (_, part) => ({
            id,
            type,
            part,
            size,
            faceColor,
            sideColor,
            shapeAngle: 0
        }));
    }

    function createSolvedLayer(prefix, faceColor, colorOffset) {
        const units = [];
        for (let i = 0; i < 4; i++) {
            units.push(...makePieceUnits(`${prefix}C${i + 1}`, 'corner', faceColor, EDGE_COLORS[(colorOffset + i * 2) % EDGE_COLORS.length]));
            units.push(...makePieceUnits(`${prefix}E${i + 1}`, 'edge', faceColor, EDGE_COLORS[(colorOffset + i * 2 + 1) % EDGE_COLORS.length]));
        }
        return units;
    }

    function cloneUnit(unit) {
        return { ...unit };
    }

    function cloneLayer(layer) {
        return layer.map(cloneUnit);
    }

    function setText(id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    function normalizeAmount(amount) {
        let normalized = Math.round(Number(amount) || 0) % UNIT_COUNT;
        if (normalized > 6) normalized -= UNIT_COUNT;
        if (normalized < -5) normalized += UNIT_COUNT;
        return normalized;
    }

    function normalizeAngle(value) {
        return ((Math.round(Number(value) || 0) % 360) + 360) % 360;
    }

    function rotateLayer(layer, amount) {
        const shift = ((amount % UNIT_COUNT) + UNIT_COUNT) % UNIT_COUNT;
        if (!shift) return cloneLayer(layer);
        return layer.slice(UNIT_COUNT - shift).concat(layer.slice(0, UNIT_COUNT - shift)).map(cloneUnit);
    }

    function layerHasSliceCut(layer) {
        return layer[0].id !== layer[UNIT_COUNT - 1].id && layer[5].id !== layer[6].id;
    }

    function canSlice() {
        return layerHasSliceCut(topLayer) && layerHasSliceCut(bottomLayer);
    }

    function isSolvedLayer(layer, prefix) {
        const solved = createSolvedLayer(prefix, prefix === 'U' ? TOP_COLOR : BOTTOM_COLOR, prefix === 'U' ? 0 : 4);
        return layer.every((unit, index) => unit.id === solved[index].id && unit.part === solved[index].part);
    }

    function isSolved() {
        return isSolvedLayer(topLayer, 'U') && isSolvedLayer(bottomLayer, 'D');
    }

    function clearSolution() {
        lastSolution = [];
        solutionIndex = 0;
        solutionElapsed = 0;
    }

    function formatTurn(topAmount, bottomAmount) {
        return `(${normalizeAmount(topAmount)},${normalizeAmount(bottomAmount)})`;
    }

    function recordLabel(record) {
        return record.type === 'slash' ? '/' : formatTurn(record.top, record.bottom);
    }

    function invertRecord(record) {
        if (record.type === 'slash') return { type: 'slash' };
        return {
            type: 'turn',
            top: normalizeAmount(-record.top),
            bottom: normalizeAmount(-record.bottom)
        };
    }

    function pushHistory(record) {
        history.push(record);
        rawHistoryLength++;
        clearSolution();
    }

    function applyTurn(topAmount, bottomAmount, options = {}) {
        const topTurn = normalizeAmount(topAmount);
        const bottomTurn = normalizeAmount(bottomAmount);
        if (topTurn === 0 && bottomTurn === 0) return true;

        topLayer = rotateLayer(topLayer, topTurn);
        bottomLayer = rotateLayer(bottomLayer, bottomTurn);
        if (topTurn) {
            topLayer.forEach(unit => {
                unit.shapeAngle = normalizeAngle(unit.shapeAngle + topTurn * 30);
            });
        }
        if (bottomTurn) {
            bottomLayer.forEach(unit => {
                unit.shapeAngle = normalizeAngle(unit.shapeAngle + bottomTurn * 30);
            });
        }

        if (options.record) {
            pushHistory({ type: 'turn', top: topTurn, bottom: bottomTurn });
        }

        if (options.render !== false) renderSquareOne();
        return true;
    }

    function applySlash(options = {}) {
        if (!canSlice()) {
            if (options.render !== false) {
                renderSquareOne();
                setText('squareone-status', '当前切线穿过角块，不能执行 / 切片');
            }
            return false;
        }

        const reflectAngle = unit => ({ ...unit, shapeAngle: normalizeAngle(180 - unit.shapeAngle) });
        const topFront = topLayer.slice(0, 6).reverse().map(cloneUnit).map(reflectAngle);
        const bottomFront = bottomLayer.slice(0, 6).reverse().map(cloneUnit).map(reflectAngle);
        topLayer = bottomFront.concat(topLayer.slice(6).map(cloneUnit));
        bottomLayer = topFront.concat(bottomLayer.slice(6).map(cloneUnit));

        if (options.record) {
            pushHistory({ type: 'slash' });
        }

        if (options.render !== false) renderSquareOne();
        return true;
    }

    function applyRecord(record, options = {}) {
        if (record.type === 'slash') return applySlash(options);
        return applyTurn(record.top, record.bottom, options);
    }

    // General Square-1 solver ported from Atlas puzzles/square1full.js.
    const SQUARE_ONE_SOLVER = (() => {
        const solved = {
            top: createSolvedLayer('U', TOP_COLOR, 0),
            bottom: createSolvedLayer('D', BOTTOM_COLOR, 4)
        };
        const pieces = new Map([...solved.top, ...solved.bottom].map(unit => [unit.id, unit]));
        let tables = null;

        function validate(instance) {
            const seen = new Set();
            for (const name of ['top', 'bottom']) {
                const layer = instance?.[name];
                const layerName = name === 'top' ? '上层' : '下层';
                if (!Array.isArray(layer) || layer.length !== UNIT_COUNT) {
                    throw new Error(`${layerName}需要 12 个单元`);
                }
                for (let i = 0; i < UNIT_COUNT; i++) {
                    const unit = layer[i];
                    const piece = pieces.get(unit?.id);
                    if (!piece || unit.type !== piece.type || !Number.isInteger(unit.part) || unit.part < 0 || unit.part >= piece.size ||
                        unit.faceColor !== piece.faceColor || unit.sideColor !== piece.sideColor ||
                        (unit.size !== undefined && unit.size !== piece.size)) {
                        throw new Error(`${layerName}第 ${i + 1} 个单元的编号或颜色无效`);
                    }
                    if (unit.shapeAngle !== undefined && (!Number.isInteger(unit.shapeAngle) || unit.shapeAngle % 30 ||
                        unit.shapeAngle < 0 || unit.shapeAngle >= 360)) {
                        throw new Error(`${layerName}第 ${i + 1} 个单元的形变角度无效`);
                    }
                    const key = unit.id + unit.part;
                    if (seen.has(key)) throw new Error(`块 ${unit.id} 重复出现`);
                    seen.add(key);
                    if (unit.type === 'corner' && unit.part === 0) {
                        const home = unit.id[0] === (name === 'top' ? 'U' : 'D');
                        const other = layer[(i + (home ? 1 : 11)) % UNIT_COUNT];
                        if (other?.id !== unit.id || other.part !== 1) throw new Error(`角块 ${unit.id} 被拆分或翻转`);
                    }
                }
            }
        }

        function isSolved(instance) {
            return ['top', 'bottom'].every(name => instance[name].every((unit, i) => {
                const goal = solved[name][i];
                return unit.id === goal.id && unit.part === goal.part &&
                    unit.faceColor === goal.faceColor && unit.sideColor === goal.sideColor;
            }));
        }

        function normalize(amount) {
            const shift = (amount % UNIT_COUNT + UNIT_COUNT) % UNIT_COUNT;
            return shift > 6 ? shift - 12 : shift;
        }

        function turn(top, bottom) {
            return { type: 'turn', top: normalize(top), bottom: normalize(bottom) };
        }

        function inverse(move) {
            return move.type === 'slash' ? { type: 'slash' } : turn(-move.top, -move.bottom);
        }

        function rotate(layer, amount) {
            const shift = (UNIT_COUNT + amount % UNIT_COUNT) % UNIT_COUNT;
            return layer.slice(UNIT_COUNT - shift).concat(layer.slice(0, UNIT_COUNT - shift));
        }

        function hasCuts(layer) {
            return layer[0].id !== layer[UNIT_COUNT - 1].id && layer[5].id !== layer[6].id;
        }

        function legalTurns(layer) {
            const choices = [];
            for (let amount = -5; amount <= 6; amount++) {
                if (hasCuts(rotate(layer, amount))) choices.push(amount);
            }
            return choices;
        }

        function applyTurn(state, top, bottom) {
            function spin(layer, amount) {
                const delta = normalize(amount) * 30;
                return rotate(layer, amount).map(unit => ({
                    ...unit,
                    shapeAngle: ((unit.shapeAngle ?? 0) + delta + 360) % 360
                }));
            }
            return { top: spin(state.top, top), bottom: spin(state.bottom, bottom) };
        }

        function applySlash({ top, bottom }) {
            if (!hasCuts(top) || !hasCuts(bottom)) throw new Error('切片穿过角块');
            function front(layer) {
                return layer.slice(0, 6).reverse().map(unit => ({
                    ...unit,
                    shapeAngle: (540 - (unit.shapeAngle ?? 0)) % 360
                }));
            }
            return { top: front(bottom).concat(top.slice(6)), bottom: front(top).concat(bottom.slice(6)) };
        }

        function applyMove(state, move) {
            if (move?.type === 'slash') return applySlash(state);
            if (move?.type !== 'turn') throw new Error('无效的转动记录');
            if (!Number.isSafeInteger(move.top) || !Number.isSafeInteger(move.bottom)) throw new Error('转动值必须为整数');
            return applyTurn(state, move.top, move.bottom);
        }

        // Reverse BFS over shape+parity, corners, and edges, as in Atlas.
        function shapeKey({ top, bottom }) {
            const ids = [];
            let shape = 0;
            let parity = 0;
            for (const unit of top.concat(bottom)) {
                if (unit.part !== 0) continue;
                shape = (shape << 1) | (unit.type === 'corner' ? 1 : 0);
                for (const id of ids) if (id > unit.id) parity ^= 1;
                ids.push(unit.id);
            }
            return (shape << 1) | parity;
        }

        function buildShapeTable() {
            const goal = shapeKey(solved);
            const table = new Map([[goal, null]]);
            const expanded = new Set();
            const queue = [[goal, solved]];
            for (const [parent, state] of queue) {
                function visit(move, next) {
                    const key = shapeKey(next);
                    if (move.type === 'turn') expanded.add(key);
                    if (table.has(key)) return;
                    table.set(key, { parent, moves: [inverse(move)] });
                    queue.push([key, next]);
                }
                if (table.get(parent)?.moves[0].type !== 'slash') visit({ type: 'slash' }, applySlash(state));
                if (expanded.has(parent)) continue;
                const rotations = layer => legalTurns(layer).map(amount => [amount, rotate(layer, amount)]);
                const bottoms = rotations(state.bottom);
                for (const [x, top] of rotations(state.top)) {
                    for (const [y, bottom] of bottoms) {
                        visit(turn(x, y), { top, bottom });
                    }
                }
            }
            if (table.size !== 2 * 3678) throw new Error('形状与奇偶查找表不完整');
            return table;
        }

        function order({ top, bottom }, type) {
            const result = [];
            for (const unit of top.concat(bottom)) {
                if (unit.type === type && unit.part === 0) {
                    result.push(Number(unit.id[2]) - 1 + (unit.id[0] === 'D' ? 4 : 0));
                }
            }
            return result;
        }

        function pack(slots) {
            return slots.reduce((key, slot) => (key << 3) | slot, 0);
        }

        function permutationTable(type, sequences, expectedSize) {
            const generators = new Map();
            for (const moves of sequences) {
                const state = moves.reduce(applyMove, solved);
                const slots = order(state, type);
                if (shapeKey(state) !== shapeKey(solved) ||
                    (type === 'edge' && pack(order(state, 'corner')) !== pack(order(solved, 'corner')))) {
                    throw new Error(`无效的${type === 'corner' ? '角块' : '棱块'}置换生成元`);
                }
                if (generators.has(pack(slots))) continue;
                generators.set(pack(slots), {
                    shifts: slots.map(i => 3 * (7 - i)),
                    moves: simplify(moves.slice().reverse().map(inverse))
                });
            }
            const table = new Map([[pack(order(solved, type)), null]]);
            for (const parent of table.keys()) {
                if (table.size === expectedSize) break;
                for (const { shifts, moves } of generators.values()) {
                    let key = 0;
                    for (const shift of shifts) key = (key << 3) | ((parent >>> shift) & 7);
                    if (!table.has(key)) table.set(key, { parent, moves });
                }
            }
            if (table.size !== expectedSize) throw new Error(`${type === 'corner' ? '角块' : '棱块'}置换查找表不完整`);
            return table;
        }

        function conjugate(setup, moves) {
            return [...setup, ...moves, ...setup.slice().reverse().map(inverse)];
        }

        function buildTables() {
            const slash = [{ type: 'slash' }];
            const a = conjugate([turn(0, 1)], slash);
            const b = conjugate([turn(1, 0)], slash);
            const pair = a.concat(b);
            const shifted = conjugate([turn(-3, 0)], a);
            const secondPair = conjugate(shifted, pair);
            const corners = [a];
            const edges = [];
            for (let i = 0; i < 12; i += 3) {
                for (let j = 0; j < 12; j += 3) {
                    const setup = [turn(i, j)];
                    if (i || j) corners.push(setup);
                    edges.push(conjugate(setup, pair), conjugate(setup, secondPair));
                }
            }
            return {
                shapes: buildShapeTable(),
                corners: permutationTable('corner', corners, 40320),
                edges: permutationTable('edge', edges, 20160)
            };
        }

        function path(table, key) {
            if (!table.has(key)) throw new Error('当前状态不可还原');
            const moves = [];
            for (let step = table.get(key); step; step = table.get(step.parent)) moves.push(...step.moves);
            return moves;
        }

        function simplify(moves) {
            const result = [];
            for (const move of moves) {
                const prev = result[result.length - 1];
                if (move.type === 'slash') {
                    if (prev?.type === 'slash') result.pop();
                    else result.push({ type: 'slash' });
                } else {
                    const last = prev?.type === 'turn' ? result.pop() : { top: 0, bottom: 0 };
                    const merged = turn(last.top + move.top, last.bottom + move.bottom);
                    if (merged.top || merged.bottom) result.push(merged);
                }
            }
            return result;
        }

        function solve(instance) {
            validate(instance);
            if (isSolved(instance)) return [];
            tables ??= buildTables();
            let state = instance;
            const moves = [];
            function play(sequence) {
                state = sequence.reduce(applyMove, state);
                moves.push(...sequence);
            }
            if (!hasCuts(state.top) || !hasCuts(state.bottom)) {
                play([turn(legalTurns(state.top)[0], legalTurns(state.bottom)[0])]);
            }
            play(path(tables.shapes, shapeKey(state)));
            play(path(tables.corners, pack(order(state, 'corner'))));
            moves.push(...path(tables.edges, pack(order(state, 'edge'))));
            return simplify(moves);
        }

        // Fill the schema the site's isSolved compares (id + part), using the
        // canonical piece catalogue for type, size and colours.
        function snapshot(top, bottom) {
            const canonical = unit => {
                const piece = pieces.get(unit?.id);
                if (!piece) return { ...unit };
                return {
                    id: unit.id,
                    type: piece.type,
                    part: unit.part,
                    size: piece.size,
                    faceColor: piece.faceColor,
                    sideColor: piece.sideColor,
                    shapeAngle: unit.shapeAngle === undefined ? 0 : unit.shapeAngle
                };
            };
            return { top: top.map(canonical), bottom: bottom.map(canonical) };
        }

        return { solve, snapshot };
    })();

    function getLegalLayerTurns(layer) {
        const turns = [];
        for (let amount = -5; amount <= 6; amount++) {
            if (layerHasSliceCut(rotateLayer(layer, amount))) turns.push(amount);
        }
        return turns.length ? turns : [0];
    }

    function chooseRandom(list) {
        return list[Math.floor(Math.random() * list.length)];
    }

    function randomScramble(length = 10) {
        const records = [];
        for (let i = 0; i < length; i++) {
            const topTurn = chooseRandom(getLegalLayerTurns(topLayer));
            const bottomTurn = chooseRandom(getLegalLayerTurns(bottomLayer));
            if (topTurn || bottomTurn) {
                const record = { type: 'turn', top: topTurn, bottom: bottomTurn };
                applyRecord(record, { record: false, render: false });
                records.push(record);
            }
            if (canSlice()) {
                const slash = { type: 'slash' };
                applyRecord(slash, { record: false, render: false });
                records.push(slash);
            }
        }
        return records;
    }

    function parseFormula(formula) {
        const source = String(formula || '')
            .replace(/[，]/g, ',')
            .replace(/[／]/g, '/')
            .replace(/\s+/g, '');
        const records = [];
        let index = 0;

        while (index < source.length) {
            const char = source[index];
            if (char === '/') {
                records.push({ type: 'slash' });
                index++;
                continue;
            }

            if (char !== '(') {
                throw new Error('公式格式错误：请使用 (x,y) / 记号，例如：(3,0)/(-2,1)/');
            }

            const end = source.indexOf(')', index);
            if (end < 0) throw new Error('公式格式错误：缺少右括号');
            const parts = source.slice(index + 1, end).split(',');
            if (parts.length !== 2) throw new Error('公式格式错误：括号内需要两个数字');

            const top = Number(parts[0]);
            const bottom = Number(parts[1]);
            if (!Number.isInteger(top) || !Number.isInteger(bottom) || top < -6 || top > 6 || bottom < -6 || bottom > 6) {
                throw new Error('Square-1 转动值必须是 -6 到 6 的整数');
            }
            records.push({ type: 'turn', top: normalizeAmount(top), bottom: normalizeAmount(bottom) });
            index = end + 1;
        }

        return records;
    }

    function squareBoundaryPoint(halfSize, angleDeg) {
        const angle = (angleDeg - 90) * Math.PI / 180;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const scale = halfSize / Math.max(Math.abs(dx), Math.abs(dy));
        return {
            x: dx * scale,
            y: dy * scale
        };
    }

    function squareBoundaryPoints(startAngle, endAngle, halfSize) {
        const cornerAngles = [45, 135, 225, 315];
        const angles = [startAngle];
        cornerAngles.forEach(cornerAngle => {
            [-360, 0, 360, 720].forEach(offset => {
                const angle = cornerAngle + offset;
                if (angle > startAngle && angle < endAngle) angles.push(angle);
            });
        });
        angles.push(endAngle);
        return angles.map(angle => squareBoundaryPoint(halfSize, angle));
    }

    function pointsToPath(points) {
        return points.map((point, index) => {
            const command = index === 0 ? 'M' : 'L';
            return `${command} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
        }).join(' ');
    }

    function squareWedgePath(startAngle, endAngle, innerHalf, outerHalf) {
        const outerPoints = squareBoundaryPoints(startAngle, endAngle, outerHalf);
        const innerPoints = squareBoundaryPoints(startAngle, endAngle, innerHalf).reverse();
        return `${pointsToPath(outerPoints)} ${pointsToPath(innerPoints).replace(/^M/, 'L')} Z`;
    }

    function collectLayerPieces(layer) {
        const pieces = [];
        for (let index = 0; index < UNIT_COUNT;) {
            const unit = layer[index];
            let span = 1;
            while (index + span < UNIT_COUNT && layer[index + span].id === unit.id) {
                span++;
            }
            pieces.push({ unit, start: index, span });
            index += span;
        }
        return pieces;
    }

    function isSliceBoundaryPiece(start, span) {
        const end = start + span;
        return start === 0 || start === 6 || end === 6 || end === UNIT_COUNT;
    }

    function renderSideSegments(layer, units) {
        return units.map(unitIndex => `<span style="background:${layer[unitIndex].sideColor}"></span>`).join('');
    }

    function renderShellSide(band) {
        const cells = SHELL_ROWS[band.key].map(layerKey => {
            if (layerKey === 'middle') return '<span class="squareone-side-middle"></span>'.repeat(4);
            if (layerKey === 'top') return renderSideSegments(topLayer, band.units);
            return renderSideSegments(bottomLayer, BOTTOM_UNITS[band.key]);
        }).join('');
        return `<div class="squareone-side-panel" style="transform:${SHELL_TRANSFORMS[band.key]}">${cells}</div>`;
    }

    function renderShell() {
        return SIDE_BANDS.map(renderShellSide).join('');
    }

    function renderLayerFacePieces(layer) {
        return collectLayerPieces(layer).map(piece => {
            const start = piece.start * 30;
            const end = (piece.start + piece.span) * 30;
            const angle = normalizeAngle(piece.unit.shapeAngle || 0);
            const cutClass = isSliceBoundaryPiece(piece.start, piece.span) ? 'cut' : '';
            const path = squareWedgePath(start - angle, end - angle, 18, 118);
            return `<path class="squareone-unit ${piece.unit.type} ${cutClass}" d="${path}" transform="rotate(${angle})" style="--piece-color:${piece.unit.faceColor}" />`;
        }).join('');
    }

    function squareCorePath(halfSize) {
        const p = halfSize;
        return [
            `M ${-p} ${-p}`,
            `L ${p} ${-p}`,
            `L ${p} ${p}`,
            `L ${-p} ${p}`,
            'Z'
        ].join(' ');
    }

    function renderLayerSvg(layer, label, className) {
        return `<svg class="squareone-layer-svg ${className}" viewBox="-122 -122 244 244" aria-label="${label}">
            ${renderLayerFacePieces(layer)}
            <path class="squareone-layer-core" d="${squareCorePath(18)}"></path>
            <line class="squareone-cut-line" x1="0" y1="-122" x2="0" y2="122"></line>
            <line class="squareone-cut-line" x1="-122" y1="0" x2="122" y2="0"></line>
            <text class="squareone-layer-label" x="0" y="6">${label}</text>
        </svg>`;
    }

    function applySquareOneRotation() {
        const mount = document.getElementById('squareone-3d');
        if (!mount) return;
        mount.style.setProperty('--squareone-rot-x', `${squareOneRotX}deg`);
        mount.style.setProperty('--squareone-rot-y', `${squareOneRotY}deg`);
    }

    function bindSquareOneDrag() {
        const scene = document.querySelector ? document.querySelector('.squareone-scene') : null;
        if (!scene || scene.dataset.dragReady === 'true') return;
        scene.dataset.dragReady = 'true';

        let dragging = false;
        let startX = 0;
        let startY = 0;
        let startRotX = squareOneRotX;
        let startRotY = squareOneRotY;

        scene.addEventListener('pointerdown', event => {
            dragging = true;
            startX = event.clientX;
            startY = event.clientY;
            startRotX = squareOneRotX;
            startRotY = squareOneRotY;
            scene.classList.add('dragging');
            if (scene.setPointerCapture) scene.setPointerCapture(event.pointerId);
        });

        scene.addEventListener('pointermove', event => {
            if (!dragging) return;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            squareOneRotY = startRotY - dx * 0.45;
            squareOneRotX = Math.max(-78, Math.min(78, startRotX + dy * 0.45));
            applySquareOneRotation();
        });

        const stopDragging = event => {
            if (!dragging) return;
            dragging = false;
            scene.classList.remove('dragging');
            if (scene.releasePointerCapture) scene.releasePointerCapture(event.pointerId);
        };

        scene.addEventListener('pointerup', stopDragging);
        scene.addEventListener('pointercancel', stopDragging);
        scene.addEventListener('pointerleave', stopDragging);
    }

    function updateSolutionPanel() {
        setText('squareone-history-count', String(rawHistoryLength));
        setText('squareone-solution-count', String(lastSolution.length));
        setText('squareone-time-elapsed', String(solutionElapsed));
        setText('squareone-slice-state', canSlice() ? '可切片' : '切线锁定');
        setText('squareone-state-summary', isSolved() ? '已还原' : '待还原');

        const output = document.getElementById('squareone-solution-output');
        if (output) output.textContent = lastSolution.length ? lastSolution.map(recordLabel).join(' ') : '等待生成解法。';

        const panel = document.getElementById('squareone-step-panel');
        const counter = document.getElementById('squareone-step-counter');
        const move = document.getElementById('squareone-step-move');
        const progress = document.getElementById('squareone-step-progress');
        if (panel) panel.style.display = lastSolution.length ? 'grid' : 'none';
        if (counter) counter.textContent = `${solutionIndex} / ${lastSolution.length}`;
        if (move) {
            move.textContent = solutionIndex >= lastSolution.length
                ? (lastSolution.length ? '执行完成' : '等待求解')
                : recordLabel(lastSolution[solutionIndex]);
        }
        if (progress) {
            const percent = lastSolution.length ? (solutionIndex / lastSolution.length) * 100 : 0;
            progress.style.width = `${percent}%`;
        }
    }

    function renderSquareOne() {
        const mount = document.getElementById('squareone-3d');
        if (mount) {
            mount.innerHTML = `
                <div class="squareone-layer squareone-layer-top">${renderLayerSvg(topLayer, 'TOP', 'top')}</div>
                <div class="squareone-shell">${renderShell()}</div>
                <div class="squareone-layer squareone-layer-bottom">${renderLayerSvg(bottomLayer, 'BOTTOM', 'bottom')}</div>
            `;
            applySquareOneRotation();
            bindSquareOneDrag();
        }

        updateSolutionPanel();
        setText('squareone-status', isSolved() ? 'Square-1 魔方处于还原态' : 'Square-1 已扰乱，等待求解');
    }

    function getWorkspaceHTML() {
        const turnButtons = TURN_OPTIONS
            .map(amount => `<button class="cube-move-chip" onclick="window.turnSquareOneTop(${amount})">${amount > 0 ? '+' : ''}${amount}</button>`)
            .join('');
        const bottomButtons = TURN_OPTIONS
            .map(amount => `<button class="cube-move-chip" onclick="window.turnSquareOneBottom(${amount})">${amount > 0 ? '+' : ''}${amount}</button>`)
            .join('');

        return `<div id="squreonemofang-workspace" class="space-workspace">
            <div class="grid-container card space-control-panel squareone-control-panel">
                <button class="cyber-button space-back-btn" onclick="window.backSpacePuzzle()"><span class="cyber-button__tag">← 返回空间类</span></button>
                <h2 class="space-title">Square-1 魔方</h2>
                <div class="space-subtitle">形变魔方 / (x,y) / 切片记号 / 状态求解</div>

                <textarea id="squareone-formula-input" class="space-formula-input" placeholder="输入扰乱公式，例如：(3,0)/(-2,1)/(0,-3)/"></textarea>

                <div class="space-action-grid squareone-action-grid">
                    <button class="cyber-button" onclick="window.applySquareOneFormula()"><span class="cyber-button__tag">应用公式</span></button>
                    <button class="cyber-button" onclick="window.scrambleSquareOne()"><span class="cyber-button__tag">随机扰乱</span></button>
                    <button class="cyber-button" onclick="window.resetSquareOne()"><span class="cyber-button__tag">重置魔方</span></button>
                    <button class="cyber-button cyber-glow" onclick="window.solveSquareOne()"><span class="cyber-button__tag">求解</span></button>
                    <button class="cyber-button" onclick="window.executeSquareOneSolution()"><span class="cyber-button__tag">执行全部</span></button>
                    <button class="cyber-button" onclick="window.clearSquareOneHistory()"><span class="cyber-button__tag">清空记录</span></button>
                </div>

                <div class="space-stats">
                    <div>状态: <span id="squareone-state-summary">已还原</span></div>
                    <div>切片: <span id="squareone-slice-state">可切片</span></div>
                    <div>历史步数: <span id="squareone-history-count">0</span></div>
                    <div>解法步数: <span id="squareone-solution-count">0</span></div>
                    <div>算力耗时: <span id="squareone-time-elapsed">0</span> ms</div>
                </div>

                <div class="space-solution-card">
                    <div class="cube-step-panel squareone-step-panel" id="squareone-step-panel">
                        <div class="cube-step-reader">
                            <button class="cyber-button" onclick="window.browseSquareOneSolution(-1)"><span class="cyber-button__tag">上一步</span></button>
                            <div class="cube-step-current">
                                <div id="squareone-step-counter">0 / 0</div>
                                <div id="squareone-step-move">等待求解</div>
                            </div>
                            <button class="cyber-button" onclick="window.browseSquareOneSolution(1)"><span class="cyber-button__tag">下一步</span></button>
                        </div>
                        <div class="cube-step-bar"><span id="squareone-step-progress"></span></div>
                    </div>
                    <div class="result" id="squareone-solution-output">等待生成解法。</div>
                </div>

                <div class="instructions space-instructions">
                    <h3>系统规则:</h3>
                    <p>支持 Square-1 常用记号：(x,y) 表示上层和下层按 30 度单位旋转，/ 表示切片。</p>
                    <p>切片前必须保证上下层切线没有穿过角块；状态栏会显示当前是否可切片。</p>
                    <p>求解器会从当前上下层状态直接搜索还原路径（形状/奇偶、角块、棱块分层查表），不依赖操作历史；首次求解构建查找表，之后复用。</p>
                </div>
            </div>

            <div class="grid-container card space-display-panel squareone-panel">
                <div class="space-cube-hud">
                    <span id="squareone-status">Square-1 魔方处于还原态</span>
                </div>
                <div class="squareone-scene">
                    <div id="squareone-3d" class="squareone-3d"></div>
                </div>
                <div class="cube-drag-hint">拖动 Square-1 观察上下层形变</div>
                <div class="cube-control-title">Square-1 空间操作台</div>
                <div class="cube-move-spatial squareone-move-spatial">
                    <div class="cube-face-control squareone-face-control squareone-top-control" style="--face-color:${TOP_COLOR}">
                        <div class="cube-face-control-label"><span>U</span><small>上层旋转</small></div>
                        <div class="cube-face-control-actions">${turnButtons}</div>
                    </div>
                    <div class="cube-face-control squareone-face-control squareone-slice-control" style="--face-color:#40e0ff">
                        <div class="cube-face-control-label"><span>/</span><small>切片交换</small></div>
                        <div class="cube-face-control-actions">
                            <button class="cube-move-chip squareone-slash-chip" onclick="window.sliceSquareOne()">/</button>
                        </div>
                    </div>
                    <div class="cube-face-control squareone-face-control squareone-bottom-control" style="--face-color:${BOTTOM_COLOR}">
                        <div class="cube-face-control-label"><span>D</span><small>下层旋转</small></div>
                        <div class="cube-face-control-actions">${bottomButtons}</div>
                    </div>
                </div>
            </div>
        </div>`;
    }

    function initSquareOne() {
        topLayer = createSolvedLayer('U', TOP_COLOR, 0);
        bottomLayer = createSolvedLayer('D', BOTTOM_COLOR, 4);
        history = [];
        rawHistoryLength = 0;
        clearSolution();
        renderSquareOne();
    }

    function openSquareOneWorkspace() {
        const workspace = document.getElementById('squreonemofang-workspace');
        if (!workspace) return;
        workspace.style.display = 'flex';
        renderSquareOne();
    }

    window.spacePuzzleModules = (window.spacePuzzleModules || []).filter(module => module.id !== 'squreonemofang');
    window.spacePuzzleModules.push({
        id: 'squreonemofang',
        getListButton() {
            return '<button class="logic-btn" type="button" onclick="window.openSpacePuzzle(\'squreonemofang\')">Square-1 魔方</button>';
        },
        getWorkspaceHTML: getWorkspaceHTML,
        init: initSquareOne,
        open: openSquareOneWorkspace
    });

    window.resetSquareOne = function () {
        initSquareOne();
        const input = document.getElementById('squareone-formula-input');
        if (input) input.value = '';
    };

    window.clearSquareOneHistory = function () {
        history = [];
        rawHistoryLength = 0;
        clearSolution();
        renderSquareOne();
        setText('squareone-status', '已清空当前操作记录');
    };

    window.turnSquareOneTop = function (amount) {
        applyTurn(amount, 0, { record: true });
    };

    window.turnSquareOneBottom = function (amount) {
        applyTurn(0, amount, { record: true });
    };

    window.sliceSquareOne = function () {
        applySlash({ record: true });
    };

    window.applySquareOneFormula = function () {
        try {
            const input = document.getElementById('squareone-formula-input');
            const records = parseFormula(input ? input.value : '');
            records.forEach(record => {
                const ok = applyRecord(record, { record: true, render: false });
                if (!ok) throw new Error(`无法执行 ${recordLabel(record)}：切线穿过角块`);
            });
            renderSquareOne();
        } catch (error) {
            renderSquareOne();
            setText('squareone-status', error.message);
        }
    };

    window.scrambleSquareOne = function () {
        initSquareOne();
        const records = randomScramble();
        history = records.map(record => ({ ...record }));
        rawHistoryLength = history.length;
        clearSolution();
        const input = document.getElementById('squareone-formula-input');
        if (input) input.value = history.map(recordLabel).join(' ');
        renderSquareOne();
        setText('squareone-status', `已随机扰乱 ${rawHistoryLength} 步，等待求解`);
    };

    window.solveSquareOne = function () {
        const started = performance.now();
        if (isSolved()) {
            history = [];
            rawHistoryLength = 0;
            clearSolution();
            renderSquareOne();
            setText('squareone-status', '无需求解，当前 Square-1 已处于还原态');
            return;
        }
        try {
            const instance = SQUARE_ONE_SOLVER.snapshot(topLayer, bottomLayer);
            lastSolution = SQUARE_ONE_SOLVER.solve(instance);
            solutionIndex = 0;
        } catch (error) {
            lastSolution = [];
            solutionIndex = 0;
            solutionElapsed = Math.max(1, Math.round(performance.now() - started));
            renderSquareOne();
            setText('squareone-status', `求解失败：${error.message}`);
            return;
        }
        solutionElapsed = Math.max(1, Math.round(performance.now() - started));
        renderSquareOne();
        if (lastSolution.length) {
            setText('squareone-status', `已生成解法：共 ${lastSolution.length} 步，下一步 ${recordLabel(lastSolution[0])}`);
        } else {
            setText('squareone-status', '当前 Square-1 无需移动');
        }
    };

    window.browseSquareOneSolution = function (delta) {
        if (!lastSolution.length) return;

        if (delta > 0) {
            if (solutionIndex >= lastSolution.length) return;
            applyRecord(lastSolution[solutionIndex], { record: false, render: false });
            solutionIndex++;
        } else if (delta < 0) {
            if (solutionIndex <= 0) return;
            solutionIndex--;
            applyRecord(invertRecord(lastSolution[solutionIndex]), { record: false, render: false });
        }

        renderSquareOne();
        if (solutionIndex >= lastSolution.length && isSolved()) {
            history = [];
            rawHistoryLength = 0;
            updateSolutionPanel();
            setText('squareone-status', '解法已执行完成，Square-1 已还原');
        } else if (solutionIndex < lastSolution.length) {
            setText('squareone-status', `下一步 ${recordLabel(lastSolution[solutionIndex])}`);
        }
    };

    window.executeSquareOneSolution = function () {
        if (!lastSolution.length) window.solveSquareOne();
        if (!lastSolution.length) return;

        while (solutionIndex < lastSolution.length) {
            applyRecord(lastSolution[solutionIndex], { record: false, render: false });
            solutionIndex++;
        }
        history = [];
        rawHistoryLength = 0;
        renderSquareOne();
        setText('squareone-status', isSolved() ? '解法已执行完成，Square-1 已还原' : '解法执行完成，但状态仍未还原');
    };
})();

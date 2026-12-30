(function () {
    const RUBIKS_CLOCK_STYLE_ID = 'rubiks-clock-inline-style';

    function injectRubiksClockStyles() {
        if (typeof document === 'undefined') return;
        if (document.getElementById(RUBIKS_CLOCK_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = RUBIKS_CLOCK_STYLE_ID;
        style.textContent = `
.rubiks-clock-control {
  min-width: 360px;
}

.clock-action-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.rubiks-clock-panel {
  min-width: 460px;
  background:
    radial-gradient(circle at 20% 16%, rgba(255, 218, 89, 0.1), transparent 28%),
    linear-gradient(135deg, rgba(64, 224, 255, 0.06), rgba(255, 107, 138, 0.06)),
    rgba(0, 0, 0, 0.22);
}

.rubiks-clock-board {
  width: min(820px, 100%);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.2rem;
  align-items: start;
  user-select: none;
  -webkit-user-select: none;
}

.rubiks-clock-side {
  min-width: 0;
  padding: 1rem;
  border: 1px solid rgba(64, 224, 255, 0.2);
  background:
    linear-gradient(145deg, rgba(2, 12, 18, 0.96), rgba(8, 24, 32, 0.78)),
    rgba(0, 0, 0, 0.34);
  box-shadow:
    inset 0 0 24px rgba(64, 224, 255, 0.08),
    0 0 26px rgba(0, 0, 0, 0.22);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.rubiks-clock-side.active {
  border-color: rgba(255, 218, 89, 0.72);
  box-shadow:
    inset 0 0 24px rgba(255, 218, 89, 0.1),
    0 0 22px rgba(255, 218, 89, 0.15);
}

.rubiks-clock-side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
  margin-bottom: 0.85rem;
  color: rgba(255, 255, 255, 0.84);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-size: 0.9rem;
  font-weight: 800;
}

.rubiks-clock-focus-btn {
  min-width: 72px;
  min-height: 28px;
  padding: 0 0.55rem;
  border: 1px solid rgba(64, 224, 255, 0.28);
  color: rgba(255, 255, 255, 0.72);
  background: rgba(0, 0, 0, 0.32);
  border-radius: 4px;
  cursor: pointer;
}

.rubiks-clock-side.active .rubiks-clock-focus-btn {
  border-color: rgba(255, 218, 89, 0.64);
  color: #ffda59;
}

.rubiks-clock-grid {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(3, minmax(0, 1fr));
  gap: 0.68rem;
  padding: 0.72rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background:
    radial-gradient(circle at 50% 50%, rgba(64, 224, 255, 0.06), transparent 58%),
    rgba(0, 0, 0, 0.22);
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.rubiks-clock-board.gear-dragging .rubiks-clock-grid {
  cursor: grabbing;
}

.rubiks-clock-dial {
  position: relative;
  min-width: 0;
  min-height: 0;
  border-radius: 50%;
  border: 2px solid rgba(64, 224, 255, 0.32);
  background:
    radial-gradient(circle at 34% 26%, rgba(255, 255, 255, 0.22), transparent 22%),
    radial-gradient(circle at center, rgba(255, 218, 89, 0.12), rgba(2, 12, 18, 0.94) 64%);
  box-shadow:
    inset 0 0 18px rgba(0, 0, 0, 0.36),
    0 0 13px rgba(64, 224, 255, 0.12);
}

.rubiks-clock-dial.solved {
  border-color: rgba(255, 218, 89, 0.54);
}

.rubiks-clock-hand {
  position: absolute;
  left: calc(50% - 2px);
  top: 16%;
  width: 4px;
  height: 36%;
  border-radius: 999px;
  background: linear-gradient(180deg, #ffda59, #ff6b8a);
  box-shadow: 0 0 10px rgba(255, 218, 89, 0.45);
  transform: rotate(var(--clock-angle, 0deg));
  transform-origin: 50% 94%;
  transition: transform 0.16s ease;
}

.rubiks-clock-hand::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -5px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ffffff;
  transform: translateX(-50%);
  box-shadow: 0 0 8px rgba(255, 255, 255, 0.55);
}

.rubiks-clock-value {
  position: absolute;
  left: 50%;
  bottom: 12%;
  transform: translateX(-50%);
  color: rgba(255, 255, 255, 0.82);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-size: clamp(0.66rem, 1.7vw, 0.95rem);
  font-weight: 900;
}

.rubiks-clock-tick {
  position: absolute;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.44);
}

.rubiks-clock-tick-12 {
  top: 9%;
  left: calc(50% - 2px);
}

.rubiks-clock-tick-3 {
  top: calc(50% - 2px);
  right: 9%;
}

.rubiks-clock-tick-6 {
  bottom: 9%;
  left: calc(50% - 2px);
}

.rubiks-clock-tick-9 {
  top: calc(50% - 2px);
  left: 9%;
}

.rubiks-clock-pin {
  position: absolute;
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 2px solid rgba(64, 224, 255, 0.5);
  color: rgba(255, 255, 255, 0.86);
  background: rgba(3, 16, 22, 0.94);
  box-shadow: 0 0 14px rgba(64, 224, 255, 0.2);
  cursor: grab;
  touch-action: none;
  transform: translate(-50%, -50%);
  z-index: 3;
  transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.rubiks-clock-pin span {
  font-size: 0.62rem;
  font-weight: 900;
  letter-spacing: 0;
}

.rubiks-clock-pin.up {
  border-color: rgba(255, 218, 89, 0.94);
  color: #061016;
  background: linear-gradient(135deg, #ffda59, #40e0ff);
  box-shadow:
    0 0 14px rgba(255, 218, 89, 0.36),
    0 0 9px rgba(64, 224, 255, 0.24);
}

.rubiks-clock-pin:hover {
  transform: translate(-50%, -50%) scale(1.06);
}

.rubiks-clock-pin-ul {
  left: 35%;
  top: 35%;
}

.rubiks-clock-pin-ur {
  left: 65%;
  top: 35%;
}

.rubiks-clock-pin-dl {
  left: 35%;
  top: 65%;
}

.rubiks-clock-pin-dr {
  left: 65%;
  top: 65%;
}

#clock-step-counter {
  color: #ffda59;
  font-weight: 800;
  text-shadow: 0 0 6px rgba(255, 218, 89, 0.86);
}

#clock-step-move {
  font-size: 0.78rem;
  color: rgba(255, 255, 255, 0.76);
  word-break: break-word;
}

@media (max-width: 980px) {
  .rubiks-clock-board {
    grid-template-columns: 1fr;
    width: min(460px, 100%);
  }
}

@media (max-width: 760px) {
  .rubiks-clock-control {
    min-width: 0;
    width: 100%;
    padding: 1.25rem;
  }

  .clock-action-grid {
    grid-template-columns: 1fr;
  }

  .rubiks-clock-grid {
    gap: 0.42rem;
    padding: 0.5rem;
  }

  .rubiks-clock-pin {
    width: 32px;
    height: 32px;
  }
}
`;
        document.head.appendChild(style);
    }

    injectRubiksClockStyles();

    const PIN_KEYS = ['UL', 'UR', 'DL', 'DR'];
    const SIDE_NAMES = { front: '正面', back: '背面' };
    const SIDE_SHORT = { front: 'F', back: 'B' };
    const PIN_LABELS = { UL: '左上', UR: '右上', DL: '左下', DR: '右下' };
    const MIRROR_PIN = { UL: 'UR', UR: 'UL', DL: 'DR', DR: 'DL' };
    const CORNER_INDEX = { UL: 0, UR: 2, DL: 6, DR: 8 };
    const PIN_CELLS = {
        UL: [0, 1, 3, 4],
        UR: [1, 2, 4, 5],
        DL: [3, 4, 6, 7],
        DR: [4, 5, 7, 8]
    };
    const PIN_PATTERNS = {
        UL: ['UL'],
        UR: ['UR'],
        DL: ['DL'],
        DR: ['DR'],
        U: ['UL', 'UR'],
        R: ['UR', 'DR'],
        D: ['DL', 'DR'],
        L: ['UL', 'DL'],
        ALL: ['UL', 'UR', 'DL', 'DR']
    };
    const WHEEL_FOR_PATTERN = {
        UL: 'UL',
        UR: 'UR',
        DL: 'DL',
        DR: 'DR',
        U: 'UR',
        R: 'UR',
        D: 'DR',
        L: 'UL',
        ALL: 'UR'
    };
    const SCRAMBLE_SEQUENCE = ['UR', 'DR', 'DL', 'UL', 'U', 'R', 'D', 'L', 'ALL', 'y2', 'U', 'R', 'D', 'L', 'ALL'];

    const PIN_GRAPH = PIN_KEYS.reduce((graph, pin) => {
        graph[pin] = PIN_KEYS.filter(other => other !== pin && PIN_CELLS[pin].some(cell => PIN_CELLS[other].includes(cell)));
        return graph;
    }, {});

    let faces = createSolvedFaces();
    let physicalPins = createPhysicalPins(false);
    let activeSide = 'front';
    let history = [];
    let rawHistoryLength = 0;
    let lastSolution = [];
    let solutionIndex = 0;
    let solutionElapsed = 0;

    function createSolvedFaces() {
        return {
            front: Array(9).fill(0),
            back: Array(9).fill(0)
        };
    }

    function createPhysicalPins(value) {
        return Object.fromEntries(PIN_KEYS.map(pin => [pin, Boolean(value)]));
    }

    function normalizeHour(value) {
        return ((value % 12) + 12) % 12;
    }

    function displayHour(value) {
        const hour = normalizeHour(value);
        return hour === 0 ? '12' : String(hour);
    }

    function getOtherSide(side) {
        return side === 'front' ? 'back' : 'front';
    }

    function setText(id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    function getVisiblePins(side = activeSide) {
        const pins = {};
        PIN_KEYS.forEach(pin => {
            pins[pin] = side === 'front'
                ? physicalPins[pin]
                : !physicalPins[MIRROR_PIN[pin]];
        });
        return pins;
    }

    function setVisiblePins(pinList, side = activeSide) {
        const wanted = new Set(pinList || []);
        PIN_KEYS.forEach(pin => {
            if (side === 'front') {
                physicalPins[pin] = wanted.has(pin);
            } else {
                physicalPins[MIRROR_PIN[pin]] = !wanted.has(pin);
            }
        });
    }

    function setVisiblePinsFromMap(pinMap, side = activeSide) {
        const wanted = PIN_KEYS.filter(pin => pinMap[pin]);
        setVisiblePins(wanted, side);
    }

    function getPinListFromMap(pinMap) {
        return PIN_KEYS.filter(pin => pinMap[pin]);
    }

    function getPatternFromPins(pinMap) {
        const activePins = getPinListFromMap(pinMap);
        const key = Object.keys(PIN_PATTERNS).find(pattern => {
            const patternPins = PIN_PATTERNS[pattern];
            return patternPins.length === activePins.length && patternPins.every(pin => activePins.includes(pin));
        });
        return key || (activePins.length ? activePins.join('+') : 'DOWN');
    }

    function getAffectedCells(side, selectedPin) {
        const pins = getVisiblePins(side);
        if (!pins[selectedPin]) return [CORNER_INDEX[selectedPin]];

        const queue = [selectedPin];
        const seen = new Set([selectedPin]);
        while (queue.length) {
            const current = queue.shift();
            PIN_GRAPH[current].forEach(next => {
                if (pins[next] && !seen.has(next)) {
                    seen.add(next);
                    queue.push(next);
                }
            });
        }

        return Array.from(new Set(Array.from(seen).flatMap(pin => PIN_CELLS[pin]))).sort((a, b) => a - b);
    }

    function addToFace(side, cells, amount) {
        cells.forEach(index => {
            faces[side][index] = normalizeHour(faces[side][index] + amount);
        });
    }

    function formatTurnAmount(amount) {
        const value = Math.abs(amount) % 12;
        return `${value}${amount >= 0 ? '+' : '-'}`;
    }

    function formatPatternMove(pattern, amount, side = activeSide) {
        return `${SIDE_SHORT[side]}:${pattern}${formatTurnAmount(amount)}`;
    }

    function formatManualMove(selectedPin, amount, pins, side = activeSide) {
        const pattern = getPatternFromPins(pins);
        return `${SIDE_SHORT[side]}:${selectedPin}${formatTurnAmount(amount)} [${pattern}]`;
    }

    function makeHistoryRecord(side, selectedPin, amount, pins, label) {
        return {
            side,
            selectedPin,
            amount,
            pins: getPinListFromMap(pins),
            label
        };
    }

    function clearSolution() {
        lastSolution = [];
        solutionIndex = 0;
        solutionElapsed = 0;
    }

    function applyClockTurn(selectedPin, amount, options = {}) {
        const turnAmount = normalizeSignedAmount(amount);
        if (!PIN_KEYS.includes(selectedPin) || turnAmount === 0) return false;

        const side = options.side || activeSide;
        const pinsBeforeTurn = getVisiblePins(side);
        const otherSide = getOtherSide(side);
        const otherPin = MIRROR_PIN[selectedPin];

        addToFace(side, getAffectedCells(side, selectedPin), turnAmount);
        addToFace(otherSide, getAffectedCells(otherSide, otherPin), -turnAmount);

        if (options.record) {
            history.push(makeHistoryRecord(
                side,
                selectedPin,
                turnAmount,
                pinsBeforeTurn,
                options.label || formatManualMove(selectedPin, turnAmount, pinsBeforeTurn, side)
            ));
            rawHistoryLength++;
            clearSolution();
        }

        if (options.makeActive !== false) activeSide = side;
        return true;
    }

    function normalizeSignedAmount(amount) {
        const numeric = Number(amount) || 0;
        let normalized = numeric % 12;
        if (normalized > 6) normalized -= 12;
        if (normalized < -6) normalized += 12;
        return normalized;
    }

    // Atlas general solver: clock moves are linear over Z/12Z, so an arbitrary
    // dial state is solved by CRT from Gaussian elimination mod 4 and mod 3.
    // The site's manual pin/wheel turns reach states outside the 18 standard
    // Atlas pattern moves, so one site-valid manual turn is added as a 19th
    // column; states inside the pattern span still get the Atlas solution.
    function getClockAffectedCells(pinList, selectedPin) {
        const pins = new Set(pinList);
        if (!pins.has(selectedPin)) return [CORNER_INDEX[selectedPin]];

        const queue = [selectedPin];
        const seen = new Set(queue);
        while (queue.length) {
            const current = queue.shift();
            PIN_GRAPH[current].forEach(next => {
                if (pins.has(next) && !seen.has(next)) {
                    seen.add(next);
                    queue.push(next);
                }
            });
        }
        return Array.from(new Set(Array.from(seen).flatMap(pin => PIN_CELLS[pin]))).sort((a, b) => a - b);
    }

    function buildClockTurnVector(side, pinList, selectedPin) {
        const otherSide = getOtherSide(side);
        const otherPinList = PIN_KEYS.filter(pin => !pinList.includes(MIRROR_PIN[pin]));
        const vector = new Array(18).fill(0);
        getClockAffectedCells(pinList, selectedPin).forEach(cell => {
            vector[(side === 'front' ? 0 : 9) + cell] += 1;
        });
        getClockAffectedCells(otherPinList, MIRROR_PIN[selectedPin]).forEach(cell => {
            vector[(otherSide === 'front' ? 0 : 9) + cell] -= 1;
        });
        return vector;
    }

    const CLOCK_SOLVER_MOVES = [];
    ['front', 'back'].forEach(side => {
        Object.keys(PIN_PATTERNS).forEach(pattern => {
            CLOCK_SOLVER_MOVES.push({
                side,
                pattern,
                pins: PIN_PATTERNS[pattern],
                selectedPin: WHEEL_FOR_PATTERN[pattern]
            });
        });
    });
    CLOCK_SOLVER_MOVES.push({ side: 'front', pins: [], selectedPin: 'UR' });
    const CLOCK_SOLVER_VECTORS = CLOCK_SOLVER_MOVES.map(move => buildClockTurnVector(move.side, move.pins, move.selectedPin));
    const CLOCK_SOLVER_MATRIX = Array.from({ length: 18 }, (_, row) => CLOCK_SOLVER_VECTORS.map(vector => vector[row]));

    function solveClockGF(matrix, rhs, prime) {
        const rowCount = matrix.length;
        const columnCount = matrix[0].length;
        const table = matrix.map((row, index) => row
            .map(value => ((value % prime) + prime) % prime)
            .concat([((rhs[index] % prime) + prime) % prime]));
        const pivotColumns = [];
        let currentRow = 0;

        for (let column = 0; column < columnCount && currentRow < rowCount; column++) {
            let pivotRow = -1;
            for (let row = currentRow; row < rowCount; row++) {
                if (table[row][column] % prime) {
                    pivotRow = row;
                    break;
                }
            }
            if (pivotRow < 0) continue;

            [table[currentRow], table[pivotRow]] = [table[pivotRow], table[currentRow]];
            const inverse = prime === 2 ? 1 : (table[currentRow][column] === 1 ? 1 : 2);
            table[currentRow] = table[currentRow].map(value => (value * inverse) % prime);
            for (let row = 0; row < rowCount; row++) {
                if (row === currentRow || !table[row][column]) continue;
                const factor = table[row][column];
                table[row] = table[row].map((value, index) => (value - factor * table[currentRow][index] + prime * prime) % prime);
            }
            pivotColumns.push(column);
            currentRow++;
        }

        for (let row = currentRow; row < rowCount; row++) {
            if (table[row][columnCount] % prime) return null;
        }

        const solution = new Array(columnCount).fill(0);
        pivotColumns.forEach((column, index) => {
            solution[column] = table[index][columnCount] % prime;
        });
        const pivotSet = new Set(pivotColumns);
        const freeColumns = [];
        for (let column = 0; column < columnCount; column++) {
            if (!pivotSet.has(column)) freeColumns.push(column);
        }
        const nullBasis = freeColumns.map(freeColumn => {
            const vector = new Array(columnCount).fill(0);
            vector[freeColumn] = 1;
            pivotColumns.forEach((column, index) => {
                vector[column] = (prime - table[index][freeColumn]) % prime;
            });
            return vector;
        });
        return { solution, nullBasis };
    }

    function multiplyClockMatrix(matrix, vector) {
        return matrix.map(row => row.reduce((sum, value, index) => sum + value * vector[index], 0));
    }

    function solveClockMod4(rhs) {
        const mod2 = solveClockGF(CLOCK_SOLVER_MATRIX, rhs, 2);
        if (!mod2) return null;

        const candidates = [mod2.solution];
        mod2.nullBasis.forEach(nullVector => {
            candidates.push(mod2.solution.map((value, index) => (value + nullVector[index]) % 2));
        });
        for (const liftBase of candidates) {
            const applied = multiplyClockMatrix(CLOCK_SOLVER_MATRIX, liftBase);
            const difference = rhs.map((value, index) => value - applied[index]);
            if (difference.some(value => ((value % 2) + 2) % 2 !== 0)) continue;
            const halfRhs = difference.map(value => (((value / 2) % 2) + 2) % 2);
            const lift = solveClockGF(CLOCK_SOLVER_MATRIX, halfRhs, 2);
            if (!lift) continue;
            return liftBase.map((value, index) => ((value + 2 * lift.solution[index]) % 4 + 4) % 4);
        }
        return null;
    }

    function solveClockLinear() {
        const state = faces.front.concat(faces.back);
        const rhs = state.map(value => ((-value % 12) + 12) % 12);
        const mod4 = solveClockMod4(rhs);
        const mod3 = solveClockGF(CLOCK_SOLVER_MATRIX, rhs, 3);
        if (!mod4 || !mod3) return null;

        const moves = [];
        for (let index = 0; index < CLOCK_SOLVER_MOVES.length; index++) {
            const lift = (mod3.solution[index] - mod4[index]) % 3;
            const amount = normalizeSignedAmount(mod4[index] + 4 * ((lift + 3) % 3));
            if (amount !== 0) {
                moves.push({
                    side: CLOCK_SOLVER_MOVES[index].side,
                    pattern: CLOCK_SOLVER_MOVES[index].pattern,
                    pins: CLOCK_SOLVER_MOVES[index].pins,
                    selectedPin: CLOCK_SOLVER_MOVES[index].selectedPin,
                    amount
                });
            }
        }
        return moves;
    }

    function getClockPatternSolution() {
        const moves = solveClockLinear();
        if (!moves) return null;
        return moves.map(move => {
            const pinMap = Object.fromEntries(PIN_KEYS.map(pin => [pin, move.pins.includes(pin)]));
            return {
                side: move.side,
                selectedPin: move.selectedPin,
                amount: move.amount,
                pins: move.pins.slice(),
                label: move.pattern
                    ? formatPatternMove(move.pattern, move.amount, move.side)
                    : formatManualMove(move.selectedPin, move.amount, pinMap, move.side)
            };
        });
    }

    function applyPatternMove(pattern, amount, options = {}) {
        if (!PIN_PATTERNS[pattern]) return false;
        const side = options.side || activeSide;
        const turnAmount = normalizeSignedAmount(amount);
        setVisiblePins(PIN_PATTERNS[pattern], side);

        if (turnAmount !== 0) {
            applyClockTurn(WHEEL_FOR_PATTERN[pattern], turnAmount, {
                side,
                record: options.record,
                makeActive: options.makeActive,
                label: options.label || formatPatternMove(pattern, turnAmount, side)
            });
        }

        if (options.autoDrop !== false) setVisiblePins([], side);
        return true;
    }

    function applySolutionRecord(record, amountOverride) {
        const amount = typeof amountOverride === 'number' ? amountOverride : record.amount;
        setVisiblePins(record.pins, record.side);
        applyClockTurn(record.selectedPin, amount, {
            side: record.side,
            record: false,
            makeActive: true
        });
        setVisiblePins([], record.side);
    }

    function parseClockFormula(formula) {
        const source = String(formula || '')
            .toUpperCase()
            .replace(/[，,;；]/g, ' ')
            .replace(/[−–—]/g, '-')
            .replace(/\s+/g, '');
        const tokens = [];
        let index = 0;
        const tokenRegex = /(ALL|UR|DR|DL|UL|U|R|D|L)(\d{1,2})([+-])|Y2/g;

        while (index < source.length) {
            tokenRegex.lastIndex = index;
            const match = tokenRegex.exec(source);
            if (!match || match.index !== index) {
                throw new Error('公式格式错误：支持 UR3+、D2-、ALL4+ 与 y2');
            }

            if (match[0] === 'Y2') {
                tokens.push({ type: 'flip' });
            } else {
                const value = Number(match[2]);
                if (!Number.isFinite(value) || value > 11) {
                    throw new Error('转动步数必须在 0 到 11 之间');
                }
                tokens.push({
                    type: 'move',
                    pattern: match[1],
                    amount: value * (match[3] === '+' ? 1 : -1)
                });
            }
            index = tokenRegex.lastIndex;
        }

        return tokens;
    }

    function applyClockTokens(tokens, options = {}) {
        tokens.forEach(token => {
            if (token.type === 'flip') {
                activeSide = getOtherSide(activeSide);
                setVisiblePins([], activeSide);
                return;
            }
            applyPatternMove(token.pattern, token.amount, {
                record: options.record,
                autoDrop: true,
                makeActive: true
            });
        });
    }

    function formatClockToken(pattern, amount) {
        return `${pattern}${formatTurnAmount(amount)}`;
    }

    function makeRandomClockToken(pattern) {
        const magnitude = Math.floor(Math.random() * 6);
        const sign = Math.random() < 0.5 ? -1 : 1;
        return {
            type: 'move',
            pattern,
            amount: magnitude * sign,
            text: formatClockToken(pattern, magnitude * sign)
        };
    }

    function isSolved() {
        return faces.front.every(value => value === 0) && faces.back.every(value => value === 0);
    }

    function renderClockDial(side, index) {
        const value = faces[side][index];
        const angle = value * 30;
        return `<div class="rubiks-clock-dial ${value === 0 ? 'solved' : ''}">
            <span class="rubiks-clock-tick rubiks-clock-tick-12"></span>
            <span class="rubiks-clock-tick rubiks-clock-tick-3"></span>
            <span class="rubiks-clock-tick rubiks-clock-tick-6"></span>
            <span class="rubiks-clock-tick rubiks-clock-tick-9"></span>
            <span class="rubiks-clock-hand" style="--clock-angle:${angle}deg"></span>
            <span class="rubiks-clock-value">${displayHour(value)}</span>
        </div>`;
    }

    function renderClockSide(side) {
        const pins = getVisiblePins(side);
        const activeClass = side === activeSide ? ' active' : '';
        const dials = faces[side].map((_, index) => renderClockDial(side, index)).join('');
        const pinButtons = PIN_KEYS.map(pin => {
            const stateClass = pins[pin] ? ' up' : ' down';
            return `<button class="rubiks-clock-pin rubiks-clock-pin-${pin.toLowerCase()}${stateClass}" type="button" data-pin="${pin}" onclick="window.focusRubiksClockSide('${side}'); window.toggleRubiksClockPin('${pin}')" title="${PIN_LABELS[pin]}针">
                <span>${pin}</span>
            </button>`;
        }).join('');

        return `<div class="rubiks-clock-side${activeClass}" data-side="${side}">
            <div class="rubiks-clock-side-head">
                <span>${SIDE_NAMES[side]}</span>
                <button class="rubiks-clock-focus-btn" type="button" onclick="window.focusRubiksClockSide('${side}')">${side === activeSide ? '操作中' : '操作此面'}</button>
            </div>
            <div class="rubiks-clock-grid">
                ${dials}
                ${pinButtons}
            </div>
        </div>`;
    }

    function renderClockBoards() {
        const board = document.getElementById('rubiks-clock-board');
        if (!board) return;
        board.innerHTML = renderClockSide('front') + renderClockSide('back');
    }

    function gearPinFromGrid(grid, clientX, clientY) {
        const rect = grid.getBoundingClientRect();
        const column = clientX - rect.left < rect.width / 2 ? 0 : 1;
        const row = clientY - rect.top < rect.height / 2 ? 0 : 1;
        return PIN_KEYS[row * 2 + column];
    }

    function bindClockGearDrag() {
        const board = document.getElementById('rubiks-clock-board');
        if (!board || board.dataset.dragReady === 'true') return;
        board.dataset.dragReady = 'true';

        let drag = null;
        let suppressClickUntil = 0;

        board.addEventListener('click', event => {
            if (performance.now() > suppressClickUntil) return;
            suppressClickUntil = 0;
            event.preventDefault();
            event.stopPropagation();
        }, true);

        board.addEventListener('pointerdown', event => {
            if (event.button !== 0) return;
            const grid = event.target.closest('.rubiks-clock-grid');
            if (!grid) return;
            const pinElement = event.target.closest('.rubiks-clock-pin');
            const sideElement = grid.closest('.rubiks-clock-side');
            if (!sideElement) return;
            const side = sideElement.dataset.side;
            if (side !== 'front' && side !== 'back') return;
            const pin = pinElement ? pinElement.dataset.pin : gearPinFromGrid(grid, event.clientX, event.clientY);
            if (!PIN_KEYS.includes(pin)) return;

            drag = {
                pointerId: event.pointerId,
                side,
                pin,
                grid,
                startX: event.clientX,
                startY: event.clientY,
                applied: 0,
                captured: false,
                fromPin: Boolean(pinElement)
            };
            board.classList.add('gear-dragging');
        });

        board.addEventListener('pointermove', event => {
            if (!drag || event.pointerId !== drag.pointerId) return;
            if (!drag.captured && Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY) > 6) {
                drag.captured = true;
                suppressClickUntil = performance.now() + 250;
                if (board.setPointerCapture) board.setPointerCapture(event.pointerId);
            }
            const steps = Math.trunc((drag.startY - event.clientY) / 22);
            const delta = steps - drag.applied;
            if (!delta) return;
            drag.applied = steps;
            suppressClickUntil = performance.now() + 250;
            const direction = delta > 0 ? 1 : -1;
            for (let index = 0; index < Math.abs(delta); index++) {
                applyClockTurn(drag.pin, direction, {
                    side: drag.side,
                    record: true,
                    label: formatManualMove(drag.pin, direction, getVisiblePins(drag.side), drag.side)
                });
            }
            renderRubiksClock();
        });

        const stopDrag = event => {
            if (!drag || event.pointerId !== drag.pointerId) return;
            if (drag.captured && board.releasePointerCapture) board.releasePointerCapture(event.pointerId);
            const rect = drag.grid.getBoundingClientRect();
            const inside = event.clientX >= rect.left && event.clientX <= rect.right
                && event.clientY >= rect.top && event.clientY <= rect.bottom;
            const stepDrag = !drag.captured && !drag.fromPin && inside ? drag : null;
            drag = null;
            board.classList.remove('gear-dragging');
            if (stepDrag) {
                const direction = event.shiftKey ? -1 : 1;
                applyClockTurn(stepDrag.pin, direction, {
                    side: stepDrag.side,
                    record: true,
                    label: formatManualMove(stepDrag.pin, direction, getVisiblePins(stepDrag.side), stepDrag.side)
                });
                renderRubiksClock();
            }
        };

        board.addEventListener('pointerup', stopDrag);
        board.addEventListener('pointercancel', stopDrag);
        window.addEventListener('pointerup', stopDrag);
        window.addEventListener('pointercancel', stopDrag);
    }

    function updateSolutionPanel() {
        setText('clock-history-count', String(rawHistoryLength));
        setText('clock-solution-count', String(lastSolution.length));
        setText('clock-time-elapsed', String(solutionElapsed));

        const output = document.getElementById('clock-solution-output');
        if (output) {
            output.textContent = lastSolution.length
                ? lastSolution.map(record => record.label).join(' ')
                : '等待生成解法。';
        }

        const panel = document.getElementById('clock-step-panel');
        const counter = document.getElementById('clock-step-counter');
        const move = document.getElementById('clock-step-move');
        const progress = document.getElementById('clock-step-progress');
        if (panel) panel.style.display = lastSolution.length ? 'grid' : 'none';
        if (counter) counter.textContent = `${solutionIndex} / ${lastSolution.length}`;
        if (move) {
            move.textContent = solutionIndex >= lastSolution.length
                ? (lastSolution.length ? '执行完成' : '等待求解')
                : lastSolution[solutionIndex].label;
        }
        if (progress) {
            const percent = lastSolution.length ? (solutionIndex / lastSolution.length) * 100 : 0;
            progress.style.width = `${percent}%`;
        }
    }

    function renderRubiksClock() {
        renderClockBoards();
        bindClockGearDrag();
        updateSolutionPanel();
        setText('clock-active-side', SIDE_NAMES[activeSide]);
        setText('clock-active-pattern', getPatternFromPins(getVisiblePins(activeSide)));
        setText('clock-state-summary', isSolved() ? '已还原' : '待还原');
        setText('clock-status', isSolved() ? 'Rubik\'s Clock 处于还原态' : 'Rubik\'s Clock 已扰乱，等待求解');
    }

    function resetState() {
        faces = createSolvedFaces();
        physicalPins = createPhysicalPins(false);
        activeSide = 'front';
        history = [];
        rawHistoryLength = 0;
        clearSolution();
    }

    function getWorkspaceHTML() {
        return `<div id="rubiksclock-workspace" class="space-workspace">
            <div class="grid-container card space-control-panel rubiks-clock-control">
                <button class="cyber-button space-back-btn" onclick="window.backSpacePuzzle()"><span class="cyber-button__tag">← 返回空间类</span></button>
                <h2 class="space-title">Rubik's Clock</h2>
                <div class="space-subtitle">双面时钟 / 针位联动 / 状态线性求解</div>

                <textarea id="clock-formula-input" class="space-formula-input" placeholder="输入公式，例如：UR4+ DR3+ DL5- UL3+ U2- R3- D1+ L0+ ALL4- y2 U4+ R0+ D4+ L4- ALL2-"></textarea>

                <div class="space-action-grid clock-action-grid">
                    <button class="cyber-button" onclick="window.applyRubiksClockFormula()"><span class="cyber-button__tag">应用公式</span></button>
                    <button class="cyber-button" onclick="window.scrambleRubiksClock()"><span class="cyber-button__tag">随机扰乱</span></button>
                    <button class="cyber-button" onclick="window.resetRubiksClock()"><span class="cyber-button__tag">重置时钟</span></button>
                    <button class="cyber-button" onclick="window.flipRubiksClockView()"><span class="cyber-button__tag">翻转视角</span></button>
                    <button class="cyber-button" onclick="window.setRubiksClockPinPattern('DOWN')"><span class="cyber-button__tag">针位全下</span></button>
                    <button class="cyber-button cyber-glow" onclick="window.solveRubiksClock()"><span class="cyber-button__tag">求解</span></button>
                </div>

                <div class="space-stats">
                    <div>操作面: <span id="clock-active-side">正面</span></div>
                    <div>针位: <span id="clock-active-pattern">DOWN</span></div>
                    <div>状态: <span id="clock-state-summary">已还原</span></div>
                    <div>历史步数: <span id="clock-history-count">0</span></div>
                    <div>解法步数: <span id="clock-solution-count">0</span></div>
                    <div>算力耗时: <span id="clock-time-elapsed">0</span> ms</div>
                </div>

                <div class="space-solution-card">
                    <div class="cube-step-panel clock-step-panel" id="clock-step-panel">
                        <div class="cube-step-reader">
                            <button class="cyber-button" onclick="window.browseRubiksClockSolution(-1)"><span class="cyber-button__tag">上一步</span></button>
                            <div class="cube-step-current">
                                <div id="clock-step-counter">0 / 0</div>
                                <div id="clock-step-move">等待求解</div>
                            </div>
                            <button class="cyber-button" onclick="window.browseRubiksClockSolution(1)"><span class="cyber-button__tag">下一步</span></button>
                        </div>
                        <div class="cube-step-bar"><span id="clock-step-progress"></span></div>
                    </div>
                    <div class="result" id="clock-solution-output">等待生成解法。</div>
                </div>

                <div class="instructions space-instructions">
                    <h3>系统规则:</h3>
                    <p>支持 WCA 风格记号：UR、DR、DL、UL、U、R、D、L、ALL，加 0-11 和 +/-，可用 y2 翻面。</p>
                    <p>手动模式先点击针位，再在棋盘上拖动对应角落转动齿轮，或点击棋盘单步旋转（Shift+点击反向）；正反面会按针位联动。</p>
                    <p>求解器根据当前表盘状态解线性方程得到还原步骤，不依赖操作历史，随机扰乱、公式输入或手动转动后均可使用。</p>
                </div>
            </div>

            <div class="grid-container card space-display-panel rubiks-clock-panel">
                <div class="space-cube-hud">
                    <span id="clock-status">Rubik's Clock 处于还原态</span>
                </div>
                <div class="cube-drag-hint">拖动或点击棋盘转动四角齿轮，点击针位切换上下</div>
                <div id="rubiks-clock-board" class="rubiks-clock-board"></div>
            </div>
        </div>`;
    }

    function initRubiksClock() {
        resetState();
        renderRubiksClock();
    }

    function openRubiksClockWorkspace() {
        const workspace = document.getElementById('rubiksclock-workspace');
        if (!workspace) return;
        workspace.style.display = 'flex';
        renderRubiksClock();
    }

    window.spacePuzzleModules = (window.spacePuzzleModules || []).filter(module => module.id !== 'rubiksclock');
    window.spacePuzzleModules.push({
        id: 'rubiksclock',
        getListButton() {
            return `<button class="logic-btn" type="button" onclick="window.openSpacePuzzle('rubiksclock')">Rubik's Clock</button>`;
        },
        getWorkspaceHTML: getWorkspaceHTML,
        init: initRubiksClock,
        open: openRubiksClockWorkspace
    });

    window.focusRubiksClockSide = function (side) {
        if (side !== 'front' && side !== 'back') return;
        activeSide = side;
        renderRubiksClock();
    };

    window.setRubiksClockPinPattern = function (pattern) {
        if (pattern === 'DOWN') {
            setVisiblePins([], activeSide);
        } else if (PIN_PATTERNS[pattern]) {
            setVisiblePins(PIN_PATTERNS[pattern], activeSide);
        }
        renderRubiksClock();
    };

    window.toggleRubiksClockPin = function (pin) {
        if (!PIN_KEYS.includes(pin)) return;
        const pins = getVisiblePins(activeSide);
        pins[pin] = !pins[pin];
        setVisiblePinsFromMap(pins, activeSide);
        renderRubiksClock();
    };

    window.flipRubiksClockView = function () {
        activeSide = getOtherSide(activeSide);
        setVisiblePins([], activeSide);
        renderRubiksClock();
    };

    window.applyRubiksClockFormula = function () {
        try {
            const input = document.getElementById('clock-formula-input');
            const tokens = parseClockFormula(input ? input.value : '');
            applyClockTokens(tokens, { record: true });
            renderRubiksClock();
        } catch (error) {
            setText('clock-status', error.message);
        }
    };

    window.scrambleRubiksClock = function () {
        resetState();
        const tokens = SCRAMBLE_SEQUENCE.map(pattern => pattern === 'y2' ? { type: 'flip', text: 'y2' } : makeRandomClockToken(pattern));
        const formula = tokens.map(token => token.text).join(' ');
        const input = document.getElementById('clock-formula-input');
        if (input) input.value = formula;
        applyClockTokens(tokens, { record: true });

        if (isSolved()) {
            applyPatternMove('UR', 3, { record: true, autoDrop: true });
        }

        activeSide = 'front';
        setVisiblePins([], activeSide);
        renderRubiksClock();
    };

    window.resetRubiksClock = function () {
        resetState();
        const input = document.getElementById('clock-formula-input');
        if (input) input.value = '';
        renderRubiksClock();
    };

    window.solveRubiksClock = function () {
        const started = performance.now();
        if (isSolved()) {
            history = [];
            rawHistoryLength = 0;
            clearSolution();
        } else {
            let records = null;
            try {
                records = getClockPatternSolution();
            } catch (error) {
                records = null;
            }
            if (!records) {
                clearSolution();
                solutionElapsed = Math.max(1, Math.round(performance.now() - started));
                renderRubiksClock();
                setText('clock-status', '当前表盘状态无解，请检查表盘数值');
                return;
            }
            lastSolution = records;
            solutionIndex = 0;
            solutionElapsed = Math.max(1, Math.round(performance.now() - started));
        }

        renderRubiksClock();
        if (lastSolution.length) {
            setText('clock-status', `已生成解法：共 ${lastSolution.length} 步，下一步 ${lastSolution[0].label}`);
        } else {
            setText('clock-status', isSolved() ? '无需求解，当前时钟已处于还原态' : '当前表盘状态无解，请检查表盘数值');
        }
    };

    window.browseRubiksClockSolution = function (delta) {
        if (!lastSolution.length) return;

        if (delta > 0) {
            if (solutionIndex >= lastSolution.length) return;
            applySolutionRecord(lastSolution[solutionIndex]);
            solutionIndex++;
        } else if (delta < 0) {
            if (solutionIndex <= 0) return;
            solutionIndex--;
            applySolutionRecord(lastSolution[solutionIndex], -lastSolution[solutionIndex].amount);
        }

        renderRubiksClock();
        if (solutionIndex >= lastSolution.length && isSolved()) {
            history = [];
            rawHistoryLength = 0;
            updateSolutionPanel();
            setText('clock-status', '解法已执行完成，时钟已还原');
        } else if (solutionIndex < lastSolution.length) {
            setText('clock-status', `下一步 ${lastSolution[solutionIndex].label}`);
        }
    };

    window.executeRubiksClockSolution = function () {
        if (!lastSolution.length) window.solveRubiksClock();
        while (solutionIndex < lastSolution.length) {
            applySolutionRecord(lastSolution[solutionIndex]);
            solutionIndex++;
        }
        history = [];
        rawHistoryLength = 0;
        renderRubiksClock();
    };
})();

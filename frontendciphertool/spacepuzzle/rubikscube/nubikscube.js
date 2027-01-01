(function () {
    const STANDARD_CUBE_STYLE_ID = 'standard-rubiks-cube-style';
const STANDARD_CUBE_STYLES = `
/* 空间类：标准三维魔方 */
#cube-step-counter {
  color: var(--neon-cyan);
  font-weight: 800;
  text-shadow: 0 0 6px var(--neon-cyan);
}

#cube-step-move {
  font-size: 0.82rem;
  color: rgba(255, 255, 255, 0.7);
}

#standard-cube-workspace .space-cube-hud {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  row-gap: 0.25rem;
  font-size: 0.9rem;
}

.cube-last-move {
  color: rgba(64, 224, 255, 0.62);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-size: 0.78rem;
  letter-spacing: 1px;
  white-space: nowrap;
}

.cube-last-move b {
  margin-left: 2px;
  color: #eaffff;
  font-weight: 800;
}

.space-cube-panel {
  min-width: 400px;
  background:
    linear-gradient(135deg, rgba(64, 224, 255, 0.07), rgba(255, 255, 255, 0.02)),
    rgba(0, 0, 0, 0.22);
}

.space-workspace-header {
  display: none;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
}

.space-mobile-actions {
  display: none;
}

.cube-scene {
  position: relative;
  width: 320px;
  height: 300px;
  display: grid;
  place-items: center;
  perspective: 900px;
  margin: 0 auto 1.1rem;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.cube-scene.dragging {
  cursor: grabbing;
}

.cube-3d {
  width: 180px;
  height: 180px;
  position: relative;
  transform-style: preserve-3d;
  transform: rotateX(var(--cube-rot-x, -28deg)) rotateY(var(--cube-rot-y, -38deg));
  transition: transform 0.08s linear;
}

.cube-3d.is-resetting {
  transition: transform 0.46s cubic-bezier(0.2, 0.85, 0.25, 1);
}

.cube-face {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 4px;
  padding: 7px;
  background: rgba(2, 12, 18, 0.86);
  border: 1px solid rgba(64, 224, 255, 0.26);
  box-shadow:
    inset 0 0 18px rgba(64, 224, 255, 0.12),
    0 0 24px rgba(64, 224, 255, 0.08);
}

.cube-face b {
  position: absolute;
  right: 8px;
  bottom: 5px;
  color: rgba(255, 255, 255, 0.28);
  font-size: 0.65rem;
  letter-spacing: 1px;
  pointer-events: none;
}

.cube-face-f {
  transform: translateZ(94px);
}

.cube-face-b {
  transform: rotateY(180deg) translateZ(94px);
}

.cube-face-r {
  transform: rotateY(90deg) translateZ(94px);
}

.cube-face-l {
  transform: rotateY(-90deg) translateZ(94px);
}

.cube-face-u {
  transform: rotateX(90deg) translateZ(94px);
}

.cube-face-d {
  transform: rotateX(-90deg) translateZ(94px);
}

.cube-sticker {
  display: block;
  border-radius: 4px;
  background:
    radial-gradient(circle at 28% 22%, rgba(255, 255, 255, 0.72), transparent 22%),
    linear-gradient(145deg, rgba(255, 255, 255, 0.24), transparent 42%),
    var(--sticker-color);
  border: 1px solid rgba(255, 255, 255, 0.38);
  box-shadow:
    inset 0 0 10px rgba(255, 255, 255, 0.24),
    0 0 12px rgba(64, 224, 255, 0.16);
}

.cube-sticker.is-grabbed {
  outline: 2px solid rgba(240, 255, 255, 0.92);
  outline-offset: -2px;
  box-shadow:
    inset 0 0 14px rgba(255, 255, 255, 0.6),
    0 0 18px rgba(64, 224, 255, 0.62);
}

.cube-face.is-turned {
  animation: cube-face-turn 0.44s ease;
}

@keyframes cube-face-turn {
  0% {
    border-color: rgba(170, 248, 255, 0.95);
    box-shadow:
      inset 0 0 30px rgba(64, 224, 255, 0.5),
      0 0 36px rgba(64, 224, 255, 0.45);
  }

  100% {
    border-color: rgba(64, 224, 255, 0.26);
    box-shadow:
      inset 0 0 18px rgba(64, 224, 255, 0.12),
      0 0 24px rgba(64, 224, 255, 0.08);
  }
}

.cube-drag-badge {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 6;
  min-width: 48px;
  padding: 3px 10px;
  transform: translate(-50%, -165%);
  border: 1px solid var(--cube-badge-color, #40e0ff);
  border-radius: 4px;
  background: rgba(2, 12, 18, 0.9);
  color: #f2ffff;
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-size: 0.82rem;
  font-weight: 800;
  letter-spacing: 1px;
  text-align: center;
  box-shadow: 0 0 14px rgba(64, 224, 255, 0.4);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.12s ease;
}

.cube-drag-badge.is-visible {
  opacity: 1;
}

.cube-drag-badge.is-committed {
  animation: cube-badge-pop 0.32s ease;
}

@keyframes cube-badge-pop {
  0% {
    transform: translate(-50%, -165%) scale(0.78);
  }

  55% {
    transform: translate(-50%, -165%) scale(1.12);
  }

  100% {
    transform: translate(-50%, -165%) scale(1);
  }
}

#standard-cube-workspace .cube-drag-hint {
  margin: -0.35rem 0 1rem;
  line-height: 1.7;
  text-align: center;
}

.cube-toolbar {
  width: min(620px, 100%);
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin-bottom: 1.1rem;
}

.cube-toolbar .cyber-button {
  flex: 1 1 0;
  min-width: 0;
  min-height: 42px;
  padding: 0.35rem 0.3rem;
  font-size: 0.78rem;
}

.cube-toolbar .cyber-button:disabled {
  opacity: 0.34;
  border-color: rgba(255, 255, 255, 0.28);
  color: rgba(255, 255, 255, 0.5);
  box-shadow: none;
  cursor: not-allowed;
  pointer-events: none;
}

.cube-pad {
  width: min(620px, 100%);
}

.cube-pad-toggle {
  width: 100%;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  padding: 0.4rem 0.8rem;
  border: 1px dashed rgba(64, 224, 255, 0.3);
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.24);
  color: rgba(255, 255, 255, 0.72);
  font-family: inherit;
  font-size: 0.8rem;
  letter-spacing: 2px;
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease;
}

.cube-pad-toggle:hover {
  border-color: rgba(64, 224, 255, 0.72);
  color: #eaffff;
}

.cube-pad-caret {
  transition: transform 0.24s ease;
}

.cube-pad:not(.is-collapsed) .cube-pad-caret {
  transform: rotate(180deg);
}

.cube-pad.is-collapsed .cube-move-spatial {
  display: none;
}

.cube-move-grid {
  display: none;
}

.cube-move-btn {
  min-width: 0;
  padding: 0.55rem 0.25rem;
}

.space-stats.cube-stats-area {
  display: block;
}

.cube-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 0.7rem;
}

.cube-map-panel {
  display: none;
  width: 100%;
}

.space-stats.cube-map-open .cube-stat-grid {
  display: none;
}

.space-stats.cube-map-open .cube-map-panel {
  display: block;
}

.cube-map-frame {
  min-height: 238px;
  padding: 0.75rem;
  border: 1px solid rgba(64, 224, 255, 0.18);
  background:
    radial-gradient(circle at 50% 50%, rgba(64, 224, 255, 0.1), transparent 68%),
    rgba(0, 0, 0, 0.28);
  overflow: visible;
}

.cube-map-svg {
  display: block;
  width: 100%;
  min-height: 238px;
}

.cube-map-cycle {
  fill: none;
  stroke: rgba(225, 241, 255, 0.28);
  stroke-width: 1.15;
  vector-effect: non-scaling-stroke;
}

.cube-map-face-loop {
  fill: none;
  stroke: rgba(64, 224, 255, 0.2);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
}

.cube-map-node {
  stroke: rgba(2, 12, 18, 0.92);
  stroke-width: 1.4;
  filter: drop-shadow(0 0 3px rgba(64, 224, 255, 0.35));
}

.cube-map-node-center {
  stroke: rgba(255, 255, 255, 0.82);
  stroke-width: 1.7;
}

.cube-map-label {
  fill: rgba(234, 255, 255, 0.72);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0;
  text-anchor: middle;
  pointer-events: none;
}

@media (max-width: 760px) {
  .cube-scene {
    width: 100%;
    height: 280px;
    margin-bottom: 0.9rem;
  }

  .cube-3d {
    width: 138px;
    height: 138px;
  }

  .cube-face {
    gap: 3px;
    padding: 5px;
  }

  .cube-face-f {
    transform: translateZ(72px);
  }

  .cube-face-b {
    transform: rotateY(180deg) translateZ(72px);
  }

  .cube-face-r {
    transform: rotateY(90deg) translateZ(72px);
  }

  .cube-face-l {
    transform: rotateY(-90deg) translateZ(72px);
  }

  .cube-face-u {
    transform: rotateX(90deg) translateZ(72px);
  }

  .cube-face-d {
    transform: rotateX(-90deg) translateZ(72px);
  }

  #standard-cube-workspace {
    flex-direction: column;
    gap: 1rem;
  }

  #standard-cube-workspace .space-workspace-header {
    display: flex;
    order: -2;
  }

  #standard-cube-workspace .space-workspace-header .space-back-btn {
    margin-bottom: 0.35rem;
  }

  #standard-cube-workspace .space-workspace-header .space-title {
    margin: 0;
    line-height: 1.2;
  }

  #standard-cube-workspace .space-workspace-header .space-subtitle {
    margin-bottom: 0;
  }

  #standard-cube-workspace .space-mobile-actions {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.4rem;
    margin-top: 0.45rem;
  }

  #standard-cube-workspace .space-mobile-actions .cyber-button {
    min-height: 36px;
    padding: 0.35rem 0.2rem;
    font-size: 0.78rem;
  }

  #standard-cube-workspace > .space-display-panel {
    order: -1;
  }

  .space-cube-panel {
    min-width: 0;
  }

  .cube-toolbar {
    gap: 0.4rem;
  }

  .cube-toolbar .cyber-button {
    min-height: 46px;
    font-size: 0.8rem;
  }

  .cube-pad-toggle {
    min-height: 44px;
  }

  #standard-cube-workspace .cube-move-chip {
    min-height: 42px;
    font-size: 0.85rem;
  }

  #standard-cube-workspace .cube-move-spatial {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-template-areas:
      "top top top"
      "left front right"
      "back bottom bottom";
    gap: 0.5rem;
  }

  #standard-cube-workspace > .space-control-panel > .space-back-btn,
  #standard-cube-workspace > .space-control-panel > .space-title,
  #standard-cube-workspace > .space-control-panel > .space-subtitle {
    display: none;
  }
}
`;

    function injectStandardCubeStyles() {
        if (window.SpacePuzzleUI && typeof window.SpacePuzzleUI.injectStyles === 'function') {
            window.SpacePuzzleUI.injectStyles(STANDARD_CUBE_STYLE_ID, STANDARD_CUBE_STYLES);
            return;
        }
        if (typeof document === 'undefined' || document.getElementById(STANDARD_CUBE_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STANDARD_CUBE_STYLE_ID;
        style.textContent = STANDARD_CUBE_STYLES;
        document.head.appendChild(style);
    }

    injectStandardCubeStyles();

    const FACE_COLORS = {
        U: '#f4f7fb',
        D: '#ffd84a',
        F: '#19d27f',
        B: '#2688ff',
        R: '#ff4d5e',
        L: '#ff9f2e'
    };

    const MOVE_DEFS = {
        U: { axis: 'y', layer: 1, dir: 1 },
        D: { axis: 'y', layer: -1, dir: -1 },
        R: { axis: 'x', layer: 1, dir: 1 },
        L: { axis: 'x', layer: -1, dir: -1 },
        F: { axis: 'z', layer: 1, dir: 1 },
        B: { axis: 'z', layer: -1, dir: -1 }
    };

    const FACE_NAMES = ['U', 'R', 'F', 'D', 'L', 'B'];
    const AXIS_INDEX = { x: 0, y: 1, z: 2 };
    const FACE_AXIS = { U: 'y', D: 'y', R: 'x', L: 'x', F: 'z', B: 'z' };
    const FACE_ORDER = ['U', 'D', 'R', 'L', 'F', 'B'];
    let stickers = [];
    let history = [];
    let rawHistoryLength = 0;
    let lastSolution = [];
    let solutionFrames = [];
    let solutionFrameIndex = 0;
    let cubeRotX = -28;
    let cubeRotY = -38;
    let cubeMapOpen = false;
    let moveLog = [];
    let redoStack = [];
    let gesture = null;
    let orbitFrame = 0;
    let orbitVelocity = { x: 0, y: 0 };
    let lastBackgroundTap = null;
    let faceFlashTimer = 0;
    let badgeTimer = 0;
    const activePointers = new Map();

    const DEFAULT_VIEW = { x: -28, y: -38 };
    const TURN_THRESHOLD = 12;
    const ORBIT_SENSITIVITY = 0.45;
    const FACE_NORMALS = {
        U: [0, 1, 0],
        D: [0, -1, 0],
        R: [1, 0, 0],
        L: [-1, 0, 0],
        F: [0, 0, 1],
        B: [0, 0, -1]
    };

    function makeSticker(face, x, y, z, nx, ny, nz) {
        return {
            pos: [x, y, z],
            normal: [nx, ny, nz],
            color: FACE_COLORS[face]
        };
    }

    function createSolvedStickers() {
        const next = [];
        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
                const x = col - 1;
                const y = 1 - row;
                const z = 1 - row;
                next.push(makeSticker('F', x, y, 1, 0, 0, 1));
                next.push(makeSticker('B', -x, y, -1, 0, 0, -1));
                next.push(makeSticker('U', x, 1, row - 1, 0, 1, 0));
                next.push(makeSticker('D', x, -1, 1 - row, 0, -1, 0));
                next.push(makeSticker('R', 1, y, -x, 1, 0, 0));
                next.push(makeSticker('L', -1, y, x, -1, 0, 0));
            }
        }
        return next;
    }

    function cloneState(state) {
        return state.map(sticker => ({
            pos: [...sticker.pos],
            normal: [...sticker.normal],
            color: sticker.color
        }));
    }

    function normalToFace(normal) {
        const [x, y, z] = normal;
        if (y === 1) return 'U';
        if (y === -1) return 'D';
        if (z === 1) return 'F';
        if (z === -1) return 'B';
        if (x === 1) return 'R';
        return 'L';
    }

    function faceIndex(face, pos) {
        const [x, y, z] = pos;
        let row = 0;
        let col = 0;
        if (face === 'F') { row = 1 - y; col = x + 1; }
        if (face === 'B') { row = 1 - y; col = 1 - x; }
        if (face === 'U') { row = z + 1; col = x + 1; }
        if (face === 'D') { row = 1 - z; col = x + 1; }
        if (face === 'R') { row = 1 - y; col = 1 - z; }
        if (face === 'L') { row = 1 - y; col = z + 1; }
        return row * 3 + col;
    }

    function getFacelets(state = stickers) {
        const faces = {};
        FACE_NAMES.forEach(face => faces[face] = Array(9).fill('#111'));
        state.forEach(sticker => {
            const face = normalToFace(sticker.normal);
            faces[face][faceIndex(face, sticker.pos)] = sticker.color;
        });
        return faces;
    }

    function stateKey(state) {
        const faces = getFacelets(state);
        return FACE_NAMES.map(face => faces[face].join(',')).join('|');
    }

    function rotateVector(vec, axis, dir) {
        const [x, y, z] = vec;
        if (axis === 'x') return dir === 1 ? [x, -z, y] : [x, z, -y];
        if (axis === 'y') return dir === 1 ? [z, y, -x] : [-z, y, x];
        return dir === 1 ? [-y, x, z] : [y, -x, z];
    }

    function invertMove(move) {
        if (move.endsWith('2')) return move;
        if (move.endsWith("'")) return move.slice(0, -1);
        return move + "'";
    }

    function moveAmount(move) {
        if (move.endsWith('2')) return 2;
        if (move.endsWith("'")) return 3;
        return 1;
    }

    function amountToMove(face, amount) {
        const normalized = ((amount % 4) + 4) % 4;
        if (normalized === 0) return '';
        if (normalized === 1) return face;
        if (normalized === 2) return `${face}2`;
        return `${face}'`;
    }

    function normalizeMoveSequence(moves) {
        let current = moves.filter(move => MOVE_DEFS[move.charAt(0)]);
        let changed = true;

        while (changed) {
            changed = false;
            const next = [];

            for (let i = 0; i < current.length;) {
                const axis = FACE_AXIS[current[i].charAt(0)];
                const amounts = {};
                const blockMoves = [];
                let j = i;

                while (j < current.length && FACE_AXIS[current[j].charAt(0)] === axis) {
                    const face = current[j].charAt(0);
                    amounts[face] = ((amounts[face] || 0) + moveAmount(current[j])) % 4;
                    blockMoves.push(current[j]);
                    j++;
                }

                const normalizedBlock = [];
                FACE_ORDER.forEach(face => {
                    if (FACE_AXIS[face] !== axis) return;
                    const move = amountToMove(face, amounts[face] || 0);
                    if (move) normalizedBlock.push(move);
                });

                if (normalizedBlock.join(' ') !== blockMoves.join(' ')) changed = true;
                next.push(...normalizedBlock);
                i = j;
            }

            if (next.join(' ') !== current.join(' ')) changed = true;
            current = next;
        }

        return current;
    }

    function parseFormula(formula) {
        const compact = String(formula || '')
            .toUpperCase()
            .replace(/[’`]/g, "'")
            .replace(/[，,]/g, ' ')
            .replace(/\s+/g, '');
        if (!compact) return [];
        const tokens = compact.match(/[URFDLB](?:2|')?/g) || [];
        if (tokens.join('') !== compact) {
            throw new Error('公式只能包含 U D R L F B、撇号和 2，例如 R U R\' U\'');
        }
        return tokens;
    }

    function turnState(state, move) {
        const base = move.charAt(0);
        const def = MOVE_DEFS[base];
        if (!def) return;
        const turns = move.endsWith('2') ? 2 : 1;
        const dir = move.endsWith("'") ? -def.dir : def.dir;
        const layerAxisIndex = AXIS_INDEX[def.axis];

        for (let turn = 0; turn < turns; turn++) {
            state.forEach(sticker => {
                if (sticker.pos[layerAxisIndex] !== def.layer) return;
                sticker.pos = rotateVector(sticker.pos, def.axis, dir);
                sticker.normal = rotateVector(sticker.normal, def.axis, dir);
            });
        }
    }

    function applyMove(move, shouldRecord) {
        turnState(stickers, move);

        if (shouldRecord) {
            moveLog.push(move);
            redoStack.length = 0;
            rawHistoryLength = moveLog.length;
            history = normalizeMoveSequence(moveLog);
            lastSolution = [];
            resetSolutionPreview();
            setLastAction(move);
        }
    }

    function applyMoves(moves, shouldRecord) {
        moves.forEach(move => applyMove(move, shouldRecord));
        renderCube();
    }

    function syncHistoryAfterLog() {
        rawHistoryLength = moveLog.length;
        history = normalizeMoveSequence(moveLog);
        lastSolution = [];
        resetSolutionPreview();
    }

    function inverseSequence(moves) {
        return [...moves].reverse().map(invertMove);
    }

    function removeStateLoops(moves) {
        const result = [];
        const seen = new Map();
        let state = createSolvedStickers();
        seen.set(stateKey(state), 0);

        moves.forEach(move => {
            turnState(state, move);
            result.push(move);

            const key = stateKey(state);
            if (!seen.has(key)) {
                seen.set(key, result.length);
                return;
            }

            result.length = seen.get(key);
            seen.clear();
            state = createSolvedStickers();
            seen.set(stateKey(state), 0);
            result.forEach((recordedMove, index) => {
                turnState(state, recordedMove);
                seen.set(stateKey(state), index + 1);
            });
        });

        return result;
    }

    function optimizedInverseSequence(moves) {
        const reducedPath = removeStateLoops(normalizeMoveSequence(moves));
        return normalizeMoveSequence(inverseSequence(reducedPath));
    }

    function isSolved(state = stickers) {
        const faces = getFacelets(state);
        return FACE_NAMES.every(face => faces[face].every(color => color === faces[face][0]));
    }

    function setText(id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    function setStatus(text) {
        setText('cube-status', text);
    }

    function applyCubeRotation() {
        const mount = document.getElementById('standard-cube-3d');
        if (!mount) return;
        mount.style.setProperty('--cube-rot-x', `${cubeRotX}deg`);
        mount.style.setProperty('--cube-rot-y', `${cubeRotY}deg`);
    }

    const MAP_RING_ORDER = [0, 1, 2, 5, 8, 7, 6, 3];
    const MAP_FACE_LAYOUT = {
        U: { x: 180, y: 54 },
        L: { x: 96, y: 122 },
        F: { x: 180, y: 122 },
        R: { x: 264, y: 122 },
        B: { x: 132, y: 196 },
        D: { x: 228, y: 196 }
    };

    function getCubeMapPositions() {
        const positions = {};
        FACE_NAMES.forEach(face => {
            const center = MAP_FACE_LAYOUT[face];
            const start = -Math.PI / 2;
            const radius = 25;
            MAP_RING_ORDER.forEach((index, orderIndex) => {
                const angle = start + (Math.PI * 2 * orderIndex / MAP_RING_ORDER.length);
                positions[`${face}${index}`] = {
                    x: center.x + Math.cos(angle) * radius,
                    y: center.y + Math.sin(angle) * radius
                };
            });
            positions[`${face}4`] = { x: center.x, y: center.y };
        });
        return positions;
    }

    function stickerPositionId(sticker) {
        const face = normalToFace(sticker.normal);
        return `${face}${faceIndex(face, sticker.pos)}`;
    }

    function getMoveCycles(move, positions) {
        const before = createSolvedStickers();
        const after = cloneState(before);
        const mapping = new Map();
        turnState(after, move);

        before.forEach((sticker, index) => {
            const from = stickerPositionId(sticker);
            const to = stickerPositionId(after[index]);
            if (from !== to && positions[from] && positions[to]) {
                mapping.set(from, to);
            }
        });

        const cycles = [];
        const visited = new Set();
        mapping.forEach((_, start) => {
            if (visited.has(start)) return;
            const cycle = [];
            let current = start;
            while (mapping.has(current) && !visited.has(current)) {
                visited.add(current);
                cycle.push(current);
                current = mapping.get(current);
            }
            if (cycle.length > 1 && current === start) cycles.push(cycle);
        });
        return cycles;
    }

    function makeCurvedPath(points) {
        if (points.length < 2) return '';
        const center = points.reduce((acc, point) => ({
            x: acc.x + point.x / points.length,
            y: acc.y + point.y / points.length
        }), { x: 0, y: 0 });
        return points.map((point, index) => {
            if (index === 0) return `M ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
            return `Q ${center.x.toFixed(1)} ${center.y.toFixed(1)} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
        }).join(' ') + ` Q ${center.x.toFixed(1)} ${center.y.toFixed(1)} ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    }

    function getDisplayedCubeState() {
        if (solutionFrames.length && solutionFrames[solutionFrameIndex]) {
            return solutionFrames[solutionFrameIndex].state;
        }
        return stickers;
    }

    function renderCubeMap(state = getDisplayedCubeState()) {
        const svg = document.getElementById('cube-map-svg');
        if (!svg || !cubeMapOpen) return;
        const faces = getFacelets(state);
        const positions = getCubeMapPositions();
        const faceLoops = FACE_NAMES.map(face => {
            const center = MAP_FACE_LAYOUT[face];
            return `<circle class="cube-map-face-loop" cx="${center.x}" cy="${center.y}" r="29"></circle>`;
        }).join('');
        const cyclePaths = Object.keys(MOVE_DEFS).flatMap(move =>
            getMoveCycles(move, positions).map(cycle => {
                const points = cycle.map(id => positions[id]).filter(Boolean);
                return `<path class="cube-map-cycle" d="${makeCurvedPath(points)}"></path>`;
            })
        ).join('');
        const nodes = FACE_NAMES.map(face => faces[face].map((color, index) => {
            const point = positions[`${face}${index}`];
            const centerClass = index === 4 ? ' cube-map-node-center' : '';
            const radius = index === 4 ? 6.2 : 5.5;
            return `<circle class="cube-map-node${centerClass}" cx="${point.x}" cy="${point.y}" r="${radius}" fill="${color}"><title>${face}${index + 1}</title></circle>`;
        }).join('')).join('');
        const labels = FACE_NAMES.map(face => {
            const center = MAP_FACE_LAYOUT[face];
            return `<text class="cube-map-label" x="${center.x}" y="${center.y + 3}">${face}</text>`;
        }).join('');
        svg.innerHTML = `${faceLoops}${cyclePaths}${nodes}${labels}`;
    }

    function setCubeMapOpen(open) {
        cubeMapOpen = open;
        const area = document.getElementById('cube-stats-area');
        const panel = document.getElementById('cube-map-panel');
        const button = document.getElementById('cube-map-toggle');
        const tag = button ? button.querySelector('.cyber-button__tag') : null;
        if (area) area.classList.toggle('cube-map-open', cubeMapOpen);
        if (panel) panel.setAttribute('aria-hidden', String(!cubeMapOpen));
        if (tag) tag.textContent = cubeMapOpen ? '二维映射收起' : '二维映射展开';
        renderCubeMap(getDisplayedCubeState());
    }

    function renderCube(state = stickers, options = {}) {
        const mount = document.getElementById('standard-cube-3d');
        if (!mount) return;
        const faces = getFacelets(state);
        mount.innerHTML = FACE_NAMES.map(face => {
            const cells = faces[face].map(color => `<span class="cube-sticker" style="--sticker-color:${color}"></span>`).join('');
            return `<div class="cube-face cube-face-${face.toLowerCase()}">${cells}<b>${face}</b></div>`;
        }).join('');
        applyCubeRotation();
        renderCubeMap(state);
        setText('cube-history-count', String(rawHistoryLength));
        setText('cube-reduced-count', String(history.length));
        syncHistoryButtons();
        if (!options.preview) {
            setStatus(isSolved() ? '魔方处于还原态' : '魔方已扰乱，等待求解');
        }
    }

    function setLastAction(label) {
        setText('cube-last-move', label);
    }

    function syncHistoryButtons() {
        const undo = document.getElementById('cube-undo-btn');
        const redo = document.getElementById('cube-redo-btn');
        if (undo) undo.disabled = moveLog.length === 0;
        if (redo) redo.disabled = redoStack.length === 0;
    }

    function updateSolutionPanel(solution, elapsed) {
        const output = document.getElementById('cube-solution-output');
        const count = document.getElementById('cube-solutionsCount');
        const time = document.getElementById('cube-timeElapsed');
        const raw = document.getElementById('cube-history-count');
        const reduced = document.getElementById('cube-reduced-count');
        if (count) count.textContent = solution.length ? '1' : '0';
        if (time) time.textContent = `${elapsed} ms`;
        if (raw) raw.textContent = String(rawHistoryLength);
        if (reduced) reduced.textContent = String(history.length);
        if (output) {
            output.textContent = solution.length
                ? solution.join(' ')
                : '当前没有需要执行的还原步骤。';
        }
    }

    function updateStepPanel() {
        const panel = document.getElementById('cube-step-panel');
        const counter = document.getElementById('cube-step-counter');
        const move = document.getElementById('cube-step-move');
        const progress = document.getElementById('cube-step-progress');
        if (!panel || !counter || !move || !progress) return;

        if (!solutionFrames.length) {
            panel.style.display = 'none';
            counter.textContent = '0 / 0';
            move.textContent = '等待求解';
            progress.style.width = '0%';
            return;
        }

        const frame = solutionFrames[solutionFrameIndex];
        const totalMoves = Math.max(0, solutionFrames.length - 1);
        panel.style.display = 'grid';
        counter.textContent = `${solutionFrameIndex} / ${totalMoves}`;
        move.textContent = solutionFrameIndex === 0 ? '起始状态' : `执行 ${frame.move}`;
        progress.style.width = totalMoves ? `${(solutionFrameIndex / totalMoves) * 100}%` : '0%';
        renderCube(frame.state, { preview: true });
        setStatus(solutionFrameIndex === totalMoves
            ? '预览完成：此状态将被还原'
            : `解法预览：第 ${solutionFrameIndex} 步`);
    }

    function resetSolutionPreview() {
        solutionFrames = [];
        solutionFrameIndex = 0;
        updateStepPanel();
    }

    function buildSolutionFrames(solution) {
        let frameState = cloneState(stickers);
        solutionFrames = [{ move: 'START', state: cloneState(frameState) }];
        solution.forEach(move => {
            turnState(frameState, move);
            solutionFrames.push({ move, state: cloneState(frameState) });
        });
        solutionFrameIndex = 0;
        updateStepPanel();
    }

    function randomScramble(length) {
        const faces = Object.keys(MOVE_DEFS);
        const suffixes = ['', "'", '2'];
        const moves = [];
        let previous = '';
        while (moves.length < length) {
            const face = faces[Math.floor(Math.random() * faces.length)];
            if (face === previous) continue;
            previous = face;
            moves.push(face + suffixes[Math.floor(Math.random() * suffixes.length)]);
        }
        return moves;
    }

    function solutionRestoresCube(solution) {
        const state = cloneState(stickers);
        solution.forEach(move => turnState(state, move));
        return isSolved(state);
    }

    function rotateByView(point) {
        const angleX = cubeRotX * Math.PI / 180;
        const angleY = cubeRotY * Math.PI / 180;
        const cosY = Math.cos(angleY);
        const sinY = Math.sin(angleY);
        const x1 = point[0] * cosY + point[2] * sinY;
        const z1 = -point[0] * sinY + point[2] * cosY;
        const cosX = Math.cos(angleX);
        const sinX = Math.sin(angleX);
        const y2 = -point[1] * cosX - z1 * sinX;
        const z2 = -point[1] * sinX + z1 * cosX;
        return [x1, y2, z2];
    }

    function projectCubePoint(point, metrics) {
        const [x, y, z] = rotateByView(point);
        const scale = metrics.perspective / Math.max(1, metrics.perspective - z);
        return { x: metrics.cx + x * scale, y: metrics.cy + y * scale, z };
    }

    function cubeMetrics() {
        const scene = document.getElementById('cube-scene');
        const mount = document.getElementById('standard-cube-3d');
        if (!scene || !mount) return null;
        const rect = scene.getBoundingClientRect();
        if (!rect.width) return null;
        const size = parseFloat(getComputedStyle(mount).width) || 180;
        const face = mount.querySelector('.cube-face-f');
        let faceZ = size / 2 + 4;
        if (face) {
            const transform = getComputedStyle(face).transform;
            if (transform && transform.indexOf('matrix3d') === 0) {
                const depth = parseFloat(transform.slice(9, -1).split(',')[14]);
                if (Number.isFinite(depth) && depth > 0) faceZ = depth;
            }
        }
        const faceStyle = face ? getComputedStyle(face) : null;
        const padding = faceStyle ? parseFloat(faceStyle.paddingLeft) || 0 : 0;
        const gap = faceStyle ? parseFloat(faceStyle.columnGap) || 0 : 0;
        const cell = (size - padding * 2 - gap * 2) / 3;
        return {
            cx: rect.left + rect.width / 2,
            cy: rect.top + rect.height / 2,
            left: rect.left,
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            size,
            faceZ,
            pitch: cell + gap || size / 3,
            perspective: parseFloat(getComputedStyle(scene).perspective) || 900
        };
    }

    function faceBasis(face) {
        const axis = FACE_AXIS[face];
        if (axis === 'x') return [[0, 1, 0], [0, 0, 1]];
        if (axis === 'y') return [[1, 0, 0], [0, 0, 1]];
        return [[1, 0, 0], [0, 1, 0]];
    }

    function stickerWorldPoint(sticker, metrics) {
        const axisIndex = AXIS_INDEX[FACE_AXIS[normalToFace(sticker.normal)]];
        return sticker.pos.map((value, index) => value * (index === axisIndex ? metrics.faceZ : metrics.pitch));
    }

    function hitTestCube(clientX, clientY, metrics) {
        if (!metrics) return null;
        if (clientX < metrics.left || clientX > metrics.right || clientY < metrics.top || clientY > metrics.bottom) return null;
        const radius = metrics.pitch * 0.8;
        let best = null;
        stickers.forEach(sticker => {
            if (rotateByView(sticker.normal)[2] <= 0.02) return;
            const point = projectCubePoint(stickerWorldPoint(sticker, metrics), metrics);
            const distance = Math.hypot(clientX - point.x, clientY - point.y);
            if (distance > radius) return;
            if (!best || distance < best.distance - 2 || (Math.abs(distance - best.distance) <= 2 && point.z > best.z)) {
                const face = normalToFace(sticker.normal);
                best = {
                    face,
                    index: faceIndex(face, sticker.pos),
                    pos: [...sticker.pos],
                    distance,
                    z: point.z
                };
            }
        });
        return best;
    }

    function turnScreenDelta(point, face, metrics) {
        const def = MOVE_DEFS[face];
        const axisIndex = AXIS_INDEX[def.axis];
        const rotated = rotateVector(point, def.axis, def.dir);
        const tangent = rotated.map((value, index) => index === axisIndex ? 0 : value);
        const length = Math.hypot(...tangent);
        if (!length) return { x: 0, y: 0 };
        const step = metrics.pitch * 0.4 / length;
        const from = projectCubePoint(point, metrics);
        const to = projectCubePoint(point.map((value, index) => value + tangent[index] * step), metrics);
        return { x: to.x - from.x, y: to.y - from.y };
    }

    function faceReferencePoint(face, metrics, dragX, dragY) {
        const centerPoint = FACE_NORMALS[face].map(value => value * metrics.faceZ);
        const origin = projectCubePoint(centerPoint, metrics);
        const basis = faceBasis(face);
        const projected = basis.map(vector =>
            projectCubePoint(centerPoint.map((value, index) => value + vector[index] * metrics.pitch), metrics)
        );
        const horizontal = Math.abs(dragX) >= Math.abs(dragY);
        let use = 0;
        if (horizontal) {
            if (Math.abs(projected[1].y - origin.y) > Math.abs(projected[0].y - origin.y)) use = 1;
        } else if (Math.abs(projected[1].x - origin.x) > Math.abs(projected[0].x - origin.x)) {
            use = 1;
        }
        const screen = { x: projected[use].x - origin.x, y: projected[use].y - origin.y };
        const flip = horizontal ? screen.y > 0 : screen.x < 0;
        return centerPoint.map((value, index) => {
            const offset = basis[use][index] * metrics.pitch * 0.7;
            return value + (flip ? -offset : offset);
        });
    }

    function turnSign(point, face, dragX, dragY, metrics) {
        const delta = turnScreenDelta(point, face, metrics);
        const scale = Math.hypot(delta.x, delta.y) * Math.hypot(dragX, dragY);
        if (!scale) return 0;
        return (delta.x * dragX + delta.y * dragY) / scale;
    }

    function resolveTurn(hit, dragX, dragY, metrics) {
        if (!metrics) return '';
        const axisIndex = AXIS_INDEX[FACE_AXIS[hit.face]];
        const contact = hit.pos.map((value, index) => value * (index === axisIndex ? metrics.faceZ : metrics.pitch));
        const inPlane = Math.hypot(...contact.map((value, index) => index === axisIndex ? 0 : value));
        let score = inPlane < metrics.pitch * 0.3 ? 0 : turnSign(contact, hit.face, dragX, dragY, metrics);
        if (Math.abs(score) < 0.22) {
            score = turnSign(faceReferencePoint(hit.face, metrics, dragX, dragY), hit.face, dragX, dragY, metrics);
        }
        return score >= 0 ? hit.face : `${hit.face}'`;
    }

    function stickerElement(hit) {
        const mount = document.getElementById('standard-cube-3d');
        if (!mount) return null;
        const face = mount.querySelector(`.cube-face-${hit.face.toLowerCase()}`);
        if (!face) return null;
        return face.querySelectorAll('.cube-sticker')[hit.index] || null;
    }

    function flashFace(face) {
        const mount = document.getElementById('standard-cube-3d');
        if (!mount) return;
        const element = mount.querySelector(`.cube-face-${face.toLowerCase()}`);
        if (!element) return;
        window.clearTimeout(faceFlashTimer);
        mount.querySelectorAll('.cube-face.is-turned').forEach(node => node.classList.remove('is-turned'));
        element.classList.add('is-turned');
        faceFlashTimer = window.setTimeout(() => element.classList.remove('is-turned'), 460);
    }

    function showDragBadge(move, clientX, clientY) {
        const scene = document.getElementById('cube-scene');
        const badge = document.getElementById('cube-drag-badge');
        if (!scene || !badge) return;
        const rect = scene.getBoundingClientRect();
        badge.textContent = move;
        badge.style.left = `${clientX - rect.left}px`;
        badge.style.top = `${clientY - rect.top}px`;
        badge.style.setProperty('--cube-badge-color', FACE_COLORS[move.charAt(0)] || '#40e0ff');
        badge.classList.remove('is-committed');
        badge.classList.add('is-visible');
        window.clearTimeout(badgeTimer);
    }

    function hideDragBadge(committed) {
        const badge = document.getElementById('cube-drag-badge');
        if (!badge) return;
        window.clearTimeout(badgeTimer);
        if (committed) {
            badge.classList.add('is-committed');
            badgeTimer = window.setTimeout(() => badge.classList.remove('is-visible', 'is-committed'), 420);
            return;
        }
        badge.classList.remove('is-visible', 'is-committed');
    }

    function commitCubeTurn(move, face) {
        applyMove(move, true);
        hideDragBadge(true);
        renderCube();
        flashFace(face);
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try { navigator.vibrate(8); } catch (error) {}
        }
    }

    function stopOrbitInertia() {
        if (orbitFrame) window.cancelAnimationFrame(orbitFrame);
        orbitFrame = 0;
        orbitVelocity = { x: 0, y: 0 };
    }

    function startOrbitInertia(velocityX, velocityY) {
        stopOrbitInertia();
        if (Math.hypot(velocityX, velocityY) < 0.4) return;
        orbitVelocity = {
            x: Math.max(-6, Math.min(6, velocityX)),
            y: Math.max(-6, Math.min(6, velocityY))
        };
        const step = () => {
            rotateByDrag(orbitVelocity.x, orbitVelocity.y);
            orbitVelocity.x *= 0.87;
            orbitVelocity.y *= 0.87;
            if (Math.abs(orbitVelocity.x) + Math.abs(orbitVelocity.y) < 0.2) {
                orbitFrame = 0;
                return;
            }
            orbitFrame = window.requestAnimationFrame(step);
        };
        orbitFrame = window.requestAnimationFrame(step);
    }

    function rotateByDrag(x, y) {
        cubeRotY += x;
        cubeRotX = Math.max(-85, Math.min(85, cubeRotX + y));
        applyCubeRotation();
    }

    function pointerCentroid() {
        let x = 0;
        let y = 0;
        activePointers.forEach(point => {
            x += point.x;
            y += point.y;
        });
        const count = activePointers.size || 1;
        return { x: x / count, y: y / count };
    }

    function releasePointer(scene, pointerId) {
        if (!scene || !scene.releasePointerCapture || pointerId === undefined) return;
        try { scene.releasePointerCapture(pointerId); } catch (error) {}
    }

    function clearCubeGesture(scene, pointerId) {
        if (gesture && gesture.stickerEl) gesture.stickerEl.classList.remove('is-grabbed');
        if (scene) scene.classList.remove('dragging');
        releasePointer(scene, pointerId);
        activePointers.clear();
        gesture = null;
    }

    function handleScenePointerDown(event) {
        if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) return;
        const scene = event.currentTarget;
        if (!gesture) activePointers.clear();
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (gesture) {
            if (gesture.mode === 'sticker') {
                if (gesture.stickerEl) gesture.stickerEl.classList.remove('is-grabbed');
                gesture.stickerEl = null;
                gesture.committed = true;
                gesture.mode = 'orbit';
                scene.classList.add('dragging');
            }
            gesture.lastCentroid = pointerCentroid();
            return;
        }

        stopOrbitInertia();
        hideDragBadge(false);
        const mount = document.getElementById('standard-cube-3d');
        if (mount) mount.classList.remove('is-resetting');
        const forceOrbit = event.pointerType === 'mouse' && event.button === 2;
        const metrics = forceOrbit ? null : cubeMetrics();
        const hit = forceOrbit ? null : hitTestCube(event.clientX, event.clientY, metrics);
        if (hit) {
            if (solutionFrames.length) {
                resetSolutionPreview();
                renderCube();
            }
        } else {
            scene.classList.add('dragging');
        }

        gesture = {
            pointerId: event.pointerId,
            mode: hit ? 'sticker' : 'orbit',
            hit,
            metrics,
            startX: event.clientX,
            startY: event.clientY,
            startedAt: performance.now(),
            lastMoveAt: performance.now(),
            lastCentroid: pointerCentroid(),
            moved: 0,
            committed: false,
            velocityX: 0,
            velocityY: 0,
            stickerEl: hit ? stickerElement(hit) : null
        };
        if (gesture.stickerEl) gesture.stickerEl.classList.add('is-grabbed');
        try { scene.setPointerCapture(event.pointerId); } catch (error) {}
    }

    function handleScenePointerMove(event) {
        if (!activePointers.has(event.pointerId)) return;
        activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (!gesture) return;

        if (gesture.mode === 'sticker') {
            if (event.pointerId !== gesture.pointerId) return;
            const dragX = event.clientX - gesture.startX;
            const dragY = event.clientY - gesture.startY;
            const distance = Math.hypot(dragX, dragY);
            gesture.moved = Math.max(gesture.moved, distance);
            if (gesture.committed) return;
            if (distance >= TURN_THRESHOLD) {
                const move = resolveTurn(gesture.hit, dragX, dragY, gesture.metrics);
                if (move) {
                    gesture.committed = true;
                    commitCubeTurn(move, gesture.hit.face);
                }
                return;
            }
            if (distance > 6) {
                const move = resolveTurn(gesture.hit, dragX, dragY, gesture.metrics);
                if (move) showDragBadge(move, event.clientX, event.clientY);
            }
            return;
        }

        const centroid = pointerCentroid();
        const dx = centroid.x - gesture.lastCentroid.x;
        const dy = centroid.y - gesture.lastCentroid.y;
        if (!dx && !dy) return;
        gesture.lastCentroid = centroid;
        gesture.moved = Math.max(gesture.moved, Math.hypot(centroid.x - gesture.startX, centroid.y - gesture.startY));
        rotateByDrag(dx * ORBIT_SENSITIVITY, -dy * ORBIT_SENSITIVITY);
        const now = performance.now();
        const frameRatio = Math.min(2.5, 16.7 / Math.max(8, now - gesture.lastMoveAt));
        gesture.velocityX = gesture.velocityX * 0.7 + dx * ORBIT_SENSITIVITY * frameRatio * 0.35;
        gesture.velocityY = gesture.velocityY * 0.7 - dy * ORBIT_SENSITIVITY * frameRatio * 0.35;
        gesture.lastMoveAt = now;
    }

    function handleBackgroundTap(clientX, clientY) {
        const now = performance.now();
        if (lastBackgroundTap && now - lastBackgroundTap.at < 340 && Math.hypot(clientX - lastBackgroundTap.x, clientY - lastBackgroundTap.y) < 40) {
            lastBackgroundTap = null;
            window.resetCubeView();
            return;
        }
        lastBackgroundTap = { x: clientX, y: clientY, at: now };
    }

    function finishCubeGesture(event, cancelled) {
        const scene = event.currentTarget;
        const current = gesture;
        if (!current) {
            releasePointer(scene, event.pointerId);
            return;
        }
        const distance = Math.max(current.moved, Math.hypot(event.clientX - current.startX, event.clientY - current.startY));
        const duration = performance.now() - current.startedAt;
        const tapped = !cancelled && duration < 500 && distance < TURN_THRESHOLD;

        if (!cancelled && current.mode === 'sticker' && !current.committed && tapped) {
            current.committed = true;
            showDragBadge(current.hit.face, event.clientX, event.clientY);
            commitCubeTurn(current.hit.face, current.hit.face);
        }
        if (!cancelled && current.mode === 'orbit' && tapped) {
            handleBackgroundTap(event.clientX, event.clientY);
        }
        if (!cancelled && current.mode === 'orbit' && !tapped && performance.now() - current.lastMoveAt < 90) {
            lastBackgroundTap = null;
            startOrbitInertia(current.velocityX, current.velocityY);
        }
        if (!current.committed) hideDragBadge(false);
        clearCubeGesture(scene, event.pointerId);
    }

    function handleScenePointerUp(event) {
        activePointers.delete(event.pointerId);
        if (!gesture) {
            releasePointer(event.currentTarget, event.pointerId);
            return;
        }
        if (event.pointerId !== gesture.pointerId) {
            gesture.lastCentroid = pointerCentroid();
            return;
        }
        finishCubeGesture(event, false);
    }

    function handleScenePointerCancel(event) {
        activePointers.delete(event.pointerId);
        if (!gesture) return;
        finishCubeGesture(event, true);
    }

    function bindCubeGestures() {
        const scene = document.getElementById('cube-scene');
        if (!scene || scene.dataset.gestureReady === 'true') return;
        scene.dataset.gestureReady = 'true';
        scene.addEventListener('pointerdown', handleScenePointerDown);
        scene.addEventListener('pointermove', handleScenePointerMove);
        scene.addEventListener('pointerup', handleScenePointerUp);
        scene.addEventListener('pointercancel', handleScenePointerCancel);
        scene.addEventListener('contextmenu', event => event.preventDefault());
    }

    function bindCubeKeyboard() {
        if (window.standardCubeKeyboardReady) return;
        window.standardCubeKeyboardReady = true;
        document.addEventListener('keydown', event => {
            const target = event.target;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
            const workspace = document.getElementById('standard-cube-workspace');
            if (!workspace || !workspace.offsetParent) return;
            const key = event.key.length === 1 ? event.key.toUpperCase() : '';

            if (event.ctrlKey || event.metaKey) {
                if (key === 'Z') {
                    event.preventDefault();
                    if (event.shiftKey) window.redoCubeMove();
                    else window.undoCubeMove();
                } else if (key === 'Y') {
                    event.preventDefault();
                    window.redoCubeMove();
                }
                return;
            }
            if (event.key === 'Backspace') {
                event.preventDefault();
                window.undoCubeMove();
                return;
            }
            if (!FACE_NAMES.includes(key)) return;
            event.preventDefault();
            const move = event.shiftKey ? `${key}'` : key;
            applyMove(move, true);
            renderCube();
            flashFace(key);
        });
    }

    function getRegisteredSpacePuzzleModules() {
        return Array.isArray(window.spacePuzzleModules) ? window.spacePuzzleModules : [];
    }

    function getSpacePuzzleHTML() {
        const faceGroups = [
            { face: 'U', label: '上层', pos: 'top' },
            { face: 'L', label: '左层', pos: 'left' },
            { face: 'F', label: '前层', pos: 'front' },
            { face: 'R', label: '右层', pos: 'right' },
            { face: 'B', label: '后层', pos: 'back' },
            { face: 'D', label: '下层', pos: 'bottom' }
        ];
        const moveButtons = faceGroups.map(group => {
            const moves = [group.face, `${group.face}'`, `${group.face}2`]
                .map(move => `<button class="cube-move-chip" onclick="window.applyCubeMoveFromButton('${move.replace("'", "\\'")}')">${move}</button>`)
                .join('');
            return `<div class="cube-face-control cube-face-control-${group.pos}" style="--face-color:${FACE_COLORS[group.face]}">
                <div class="cube-face-control-label"><span>${group.face}</span><small>${group.label}</small></div>
                <div class="cube-face-control-actions">${moves}</div>
            </div>`;
        })
            .join('');

        const extraModules = getRegisteredSpacePuzzleModules();
        const extraButtons = extraModules
            .map(module => typeof module.getListButton === 'function' ? module.getListButton() : '')
            .join('');
        const extraWorkspaces = extraModules
            .map(module => typeof module.getWorkspaceHTML === 'function' ? module.getWorkspaceHTML() : '')
            .join('');

        return `
            <div class="container" id="space-list-container">
                <button class="logic-btn" type="button" onclick="window.openSpacePuzzle('standard-cube')">标准三维魔方</button>
                ${extraButtons}
            </div>

            <div id="space-workspace-container" class="space-workspace-container">
                <div id="standard-cube-workspace" class="space-workspace">
                    <div class="space-workspace-header">
                        <button class="cyber-button space-back-btn" onclick="window.backSpacePuzzle()"><span class="cyber-button__tag">← 返回空间类</span></button>
                        <h2 class="neon-title space-title" data-text="STANDARD CUBE">STANDARD CUBE</h2>
                        <div class="space-subtitle">标准三维魔方求解</div>
                        <div class="space-mobile-actions">
                            <button class="cyber-button" onclick="window.resetStandardCube()"><span class="cyber-button__tag">重置</span></button>
                            <button class="cyber-button" onclick="window.scrambleStandardCube()"><span class="cyber-button__tag">扰乱</span></button>
                            <button class="cyber-button cyber-glow" onclick="window.solveStandardCube()"><span class="cyber-button__tag">求解</span></button>
                        </div>
                    </div>

                    <div class="control-panel card cyber-border space-control-panel">
                        <button class="cyber-button space-back-btn" onclick="window.backSpacePuzzle()"><span class="cyber-button__tag">← 返回空间类</span></button>
                        <h2 class="neon-title space-title" data-text="STANDARD CUBE">STANDARD CUBE</h2>
                        <div class="space-subtitle">标准三维魔方求解</div>

                        <textarea id="cube-formula-input" class="space-formula-input" placeholder="输入扰乱公式，例如：R U R' U' F2"></textarea>

                        <div class="space-action-grid">
                            <button class="cyber-button" onclick="window.resetStandardCube()"><span class="cyber-button__tag">重置魔方</span></button>
                            <button class="cyber-button" onclick="window.scrambleStandardCube()"><span class="cyber-button__tag">随机扰乱</span></button>
                            <button class="cyber-button" onclick="window.applyCubeFormula()"><span class="cyber-button__tag">执行公式</span></button>
                            <button class="cyber-button cyber-glow" id="cube-solve-btn" onclick="window.solveStandardCube()"><span class="cyber-button__tag">求解</span></button>
                        </div>

                        <div class="space-stats cube-stats-area" id="cube-stats-area">
                            <div class="cube-stat-grid">
                                <div>解记录数: <span id="cube-solutionsCount">0</span></div>
                                <div>算力耗时: <span id="cube-timeElapsed">0 ms</span></div>
                                <div>历史步数: <span id="cube-history-count">0</span></div>
                                <div>有效步数: <span id="cube-reduced-count">0</span></div>
                            </div>
                            <div class="cube-map-panel" id="cube-map-panel" aria-hidden="true">
                                <div class="cube-map-frame">
                                    <svg class="cube-map-svg" id="cube-map-svg" viewBox="48 18 264 226" role="img" aria-label="三阶魔方二维映射"></svg>
                                </div>
                            </div>
                        </div>

                        <div class="space-solution-card">
                            <div class="badge">解法步骤</div>
                            <div class="cube-step-panel" id="cube-step-panel">
                                <div class="cube-step-reader">
                                    <button class="cyber-button" onclick="window.browseCubeSolution(-1)"><span class="cyber-button__tag">上一页</span></button>
                                    <div class="cube-step-current">
                                        <div id="cube-step-counter">0 / 0</div>
                                        <div id="cube-step-move">等待求解</div>
                                    </div>
                                    <button class="cyber-button" onclick="window.browseCubeSolution(1)"><span class="cyber-button__tag">下一页</span></button>
                                </div>
                                <div class="cube-step-bar"><span id="cube-step-progress"></span></div>
                            </div>
                            <div class="result" id="cube-solution-output">等待生成解法。</div>
                            <button class="cyber-button cyber-glow" onclick="window.executeCubeSolution()"><span class="cyber-button__tag">执行全部解法</span></button>
                            <button class="cyber-button" id="cube-map-toggle" onclick="window.toggleCubeMap()"><span class="cyber-button__tag">二维映射展开</span></button>
                        </div>

                        <div class="instructions space-instructions">
                            <h3>系统法则:</h3>
                            <p>支持标准 Singmaster 记号：U D R L F B，可加 ' 或 2。</p>
                            <p>求解器根据当前贴纸状态，使用 Kociemba 两阶段算法直接计算还原公式。</p>
                            <p>直接拖动魔方贴纸即可转动该面，空白处拖动旋转视角；点击贴纸旋转 90°。桌面端可按 U D R L F B 键，按住 Shift 反向。</p>
                        </div>
                    </div>

                    <div class="grid-container card space-display-panel space-cube-panel">
                        <div class="space-cube-hud">
                            <span id="cube-status">魔方处于还原态</span>
                            <span class="cube-last-move" aria-live="polite">最近 <b id="cube-last-move">—</b></span>
                        </div>
                        <div class="cube-scene" id="cube-scene" role="img" aria-label="三维魔方：拖动贴纸转动该面，空白处拖动旋转视角">
                            <div class="cube-3d" id="standard-cube-3d"></div>
                            <div class="cube-drag-badge" id="cube-drag-badge" aria-hidden="true"></div>
                        </div>
                        <div class="cube-drag-hint">拖动贴纸转面 · 空白处拖动转视角</div>
                        <div class="cube-toolbar">
                            <button class="cyber-button cube-tool-btn" id="cube-undo-btn" type="button" onclick="window.undoCubeMove()"><span class="cyber-button__tag">↶ 撤销</span></button>
                            <button class="cyber-button cube-tool-btn" id="cube-redo-btn" type="button" onclick="window.redoCubeMove()"><span class="cyber-button__tag">↷ 重做</span></button>
                            <button class="cyber-button cube-tool-btn" type="button" onclick="window.resetCubeView()"><span class="cyber-button__tag">⟲ 视角</span></button>
                        </div>
                        <div class="cube-pad is-collapsed" id="cube-pad">
                            <button class="cube-pad-toggle" id="cube-pad-toggle" type="button" aria-expanded="false" onclick="window.toggleCubePad()">
                                <span class="cube-pad-label">空间转动面板 · 展开</span><span class="cube-pad-caret">▾</span>
                            </button>
                            <div class="cube-move-spatial">${moveButtons}</div>
                        </div>
                    </div>
                </div>
                ${extraWorkspaces}
            </div>`;
    }

    window.initSpacePuzzle = function () {
        const container = document.getElementById('spacepuzzle');
        if (!container) return;
        container.innerHTML = getSpacePuzzleHTML();
        window.resetStandardCube();
        getRegisteredSpacePuzzleModules().forEach(module => {
            if (typeof module.init === 'function') module.init();
        });
        bindCubeGestures();
        bindCubeKeyboard();
    };

    window.openSpacePuzzle = function (id) {
        document.getElementById('space-list-container').style.display = 'none';
        document.getElementById('space-workspace-container').style.display = 'block';
        document.querySelectorAll('#space-workspace-container > div').forEach(el => el.style.display = 'none');
        if (id === 'standard-cube') {
            document.getElementById('standard-cube-workspace').style.display = 'flex';
            renderCube();
            bindCubeGestures();
            bindCubeKeyboard();
        }
        const extraModule = getRegisteredSpacePuzzleModules().find(module => module.id === id);
        if (extraModule && typeof extraModule.open === 'function') {
            extraModule.open();
        }
    };

    window.backSpacePuzzle = function () {
        document.getElementById('space-workspace-container').style.display = 'none';
        document.querySelectorAll('#space-workspace-container > div').forEach(el => el.style.display = 'none');
        document.getElementById('space-list-container').style.display = '';
    };

    window.resetStandardCube = function () {
        stickers = createSolvedStickers();
        history = [];
        moveLog = [];
        redoStack = [];
        rawHistoryLength = 0;
        lastSolution = [];
        setLastAction('—');
        resetSolutionPreview();
        const input = document.getElementById('cube-formula-input');
        if (input) input.value = '';
        updateSolutionPanel([], 0);
        renderCube();
    };

    window.scrambleStandardCube = function () {
        stickers = createSolvedStickers();
        history = [];
        moveLog = [];
        redoStack = [];
        rawHistoryLength = 0;
        lastSolution = [];
        resetSolutionPreview();
        const moves = randomScramble(20);
        const input = document.getElementById('cube-formula-input');
        if (input) input.value = moves.join(' ');
        applyMoves(moves, true);
        setLastAction('扰乱');
        updateSolutionPanel([], 0);
    };

    window.applyCubeFormula = function () {
        try {
            const input = document.getElementById('cube-formula-input');
            const moves = parseFormula(input ? input.value : '');
            applyMoves(moves, true);
            if (moves.length) setLastAction('公式');
            updateSolutionPanel([], 0);
        } catch (error) {
            setStatus(error.message);
        }
    };

    window.applyCubeMoveFromButton = function (move) {
        applyMoves([move], true);
        flashFace(move.charAt(0));
    };

    window.undoCubeMove = function () {
        if (!moveLog.length) return;
        const move = moveLog.pop();
        redoStack.push(move);
        turnState(stickers, invertMove(move));
        syncHistoryAfterLog();
        setLastAction(`↶ ${move}`);
        renderCube();
    };

    window.redoCubeMove = function () {
        if (!redoStack.length) return;
        const move = redoStack.pop();
        turnState(stickers, move);
        moveLog.push(move);
        syncHistoryAfterLog();
        setLastAction(`↷ ${move}`);
        renderCube();
    };

    window.resetCubeView = function () {
        stopOrbitInertia();
        cubeRotX = DEFAULT_VIEW.x;
        cubeRotY = DEFAULT_VIEW.y;
        const mount = document.getElementById('standard-cube-3d');
        if (mount) {
            mount.classList.add('is-resetting');
            window.setTimeout(() => mount.classList.remove('is-resetting'), 520);
        }
        applyCubeRotation();
    };

    window.toggleCubePad = function (force) {
        const pad = document.getElementById('cube-pad');
        if (!pad) return;
        const open = typeof force === 'boolean' ? force : pad.classList.contains('is-collapsed');
        pad.classList.toggle('is-collapsed', !open);
        const toggle = document.getElementById('cube-pad-toggle');
        const label = toggle ? toggle.querySelector('.cube-pad-label') : null;
        if (toggle) toggle.setAttribute('aria-expanded', String(open));
        if (label) label.textContent = open ? '空间转动面板 · 收起' : '空间转动面板 · 展开';
    };

    // ---- BEGIN vendored rubik-solver 0.1.2 (MIT) ----
    // rubik-solver 0.1.2 (npm package), CommonJS build dist/index.js.
    // Vendored from atlas/vendor/rubik-solver/rubik-solver.cjs.
    // MIT License
    //
    // Copyright (c) 2026 Tmob
    //
    // Permission is hereby granted, free of charge, to any person obtaining a copy
    // of this software and associated documentation files (the "Software"), to deal
    // in the Software without restriction, including without limitation the rights
    // to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    // copies of the Software, and to permit persons to whom the Software is
    // furnished to do so, subject to the following conditions:
    //
    // The above copyright notice and this permission notice shall be included in all
    // copies or substantial portions of the Software.
    //
    // THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    // IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    // FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    // AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    // LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    // OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    // SOFTWARE.
    const RUBIK_SOLVER = (function () {
        const module = { exports: {} };
        const exports = module.exports;
        "use strict";
        var __defProp = Object.defineProperty;
        var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
        var __getOwnPropNames = Object.getOwnPropertyNames;
        var __hasOwnProp = Object.prototype.hasOwnProperty;
        var __export = (target, all) => {
          for (var name in all)
            __defProp(target, name, { get: all[name], enumerable: true });
        };
        var __copyProps = (to, from, except, desc) => {
          if (from && typeof from === "object" || typeof from === "function") {
            for (let key of __getOwnPropNames(from))
              if (!__hasOwnProp.call(to, key) && key !== except)
                __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
          }
          return to;
        };
        var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

        // src/index.ts
        var index_exports = {};
        __export(index_exports, {
          Center: () => Center,
          Corner: () => Corner,
          Cube: () => Cube,
          Edge: () => Edge,
          initSolver: () => initSolver,
          scramble: () => scramble,
          solve: () => solve
        });
        module.exports = __toCommonJS(index_exports);

        // src/types.ts
        var Center = /* @__PURE__ */ ((Center2) => {
          Center2[Center2["U"] = 0] = "U";
          Center2[Center2["R"] = 1] = "R";
          Center2[Center2["F"] = 2] = "F";
          Center2[Center2["D"] = 3] = "D";
          Center2[Center2["L"] = 4] = "L";
          Center2[Center2["B"] = 5] = "B";
          return Center2;
        })(Center || {});
        var Corner = /* @__PURE__ */ ((Corner2) => {
          Corner2[Corner2["URF"] = 0] = "URF";
          Corner2[Corner2["UFL"] = 1] = "UFL";
          Corner2[Corner2["ULB"] = 2] = "ULB";
          Corner2[Corner2["UBR"] = 3] = "UBR";
          Corner2[Corner2["DFR"] = 4] = "DFR";
          Corner2[Corner2["DLF"] = 5] = "DLF";
          Corner2[Corner2["DBL"] = 6] = "DBL";
          Corner2[Corner2["DRB"] = 7] = "DRB";
          return Corner2;
        })(Corner || {});
        var Edge = /* @__PURE__ */ ((Edge2) => {
          Edge2[Edge2["UR"] = 0] = "UR";
          Edge2[Edge2["UF"] = 1] = "UF";
          Edge2[Edge2["UL"] = 2] = "UL";
          Edge2[Edge2["UB"] = 3] = "UB";
          Edge2[Edge2["DR"] = 4] = "DR";
          Edge2[Edge2["DF"] = 5] = "DF";
          Edge2[Edge2["DL"] = 6] = "DL";
          Edge2[Edge2["DB"] = 7] = "DB";
          Edge2[Edge2["FR"] = 8] = "FR";
          Edge2[Edge2["FL"] = 9] = "FL";
          Edge2[Edge2["BL"] = 10] = "BL";
          Edge2[Edge2["BR"] = 11] = "BR";
          return Edge2;
        })(Edge || {});

        // src/constants.ts
        var N_TWIST = 2187;
        var N_FLIP = 2048;
        var N_PARITY = 2;
        var N_FRtoBR = 11880;
        var N_SLICE1 = 495;
        var N_SLICE2 = 24;
        var N_URFtoDLF = 20160;
        var N_URtoDF = 20160;
        var N_URtoUL = 1320;
        var N_UBtoDF = 1320;
        var _U = (x) => x - 1;
        var _R = (x) => _U(9) + x;
        var _F = (x) => _R(9) + x;
        var _D = (x) => _F(9) + x;
        var _L = (x) => _D(9) + x;
        var _B = (x) => _L(9) + x;
        var cornerFacelet = [
          [_U(9), _R(1), _F(3)],
          [_U(7), _F(1), _L(3)],
          [_U(1), _L(1), _B(3)],
          [_U(3), _B(1), _R(3)],
          [_D(3), _F(9), _R(7)],
          [_D(1), _L(9), _F(7)],
          [_D(7), _B(9), _L(7)],
          [_D(9), _R(9), _B(7)]
        ];
        var edgeFacelet = [
          [_U(6), _R(2)],
          [_U(8), _F(2)],
          [_U(4), _L(2)],
          [_U(2), _B(2)],
          [_D(6), _R(8)],
          [_D(2), _F(8)],
          [_D(4), _L(8)],
          [_D(8), _B(8)],
          [_F(6), _R(4)],
          [_F(4), _L(6)],
          [_B(6), _L(4)],
          [_B(4), _R(6)]
        ];
        var centerColor = ["U", "R", "F", "D", "L", "B"];
        var cornerColor = [
          ["U", "R", "F"],
          ["U", "F", "L"],
          ["U", "L", "B"],
          ["U", "B", "R"],
          ["D", "F", "R"],
          ["D", "L", "F"],
          ["D", "B", "L"],
          ["D", "R", "B"]
        ];
        var edgeColor = [
          ["U", "R"],
          ["U", "F"],
          ["U", "L"],
          ["U", "B"],
          ["D", "R"],
          ["D", "F"],
          ["D", "L"],
          ["D", "B"],
          ["F", "R"],
          ["F", "L"],
          ["B", "L"],
          ["B", "R"]
        ];
        var faceNames = {
          0: "U",
          1: "R",
          2: "F",
          3: "D",
          4: "L",
          5: "B"
        };
        var faceNums = {
          U: 0,
          R: 1,
          F: 2,
          D: 3,
          L: 4,
          B: 5,
          E: 6,
          M: 7,
          S: 8,
          x: 9,
          y: 10,
          z: 11,
          u: 12,
          r: 13,
          f: 14,
          d: 15,
          l: 16,
          b: 17
        };
        var BASE_MOVE_DATA = [
          // U
          { center: [0, 1, 2, 3, 4, 5], cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
          // R
          { center: [0, 1, 2, 3, 4, 5], cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
          // F
          { center: [0, 1, 2, 3, 4, 5], cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
          // D
          { center: [0, 1, 2, 3, 4, 5], cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
          // L
          { center: [0, 1, 2, 3, 4, 5], cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
          // B
          { center: [0, 1, 2, 3, 4, 5], cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
          // E
          { center: [0 /* U */, 2 /* F */, 4 /* L */, 3 /* D */, 5 /* B */, 1 /* R */], cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 9 /* FL */, 10 /* BL */, 11 /* BR */, 8 /* FR */], eo: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1] },
          // M
          { center: [5 /* B */, 1 /* R */, 0 /* U */, 2 /* F */, 4 /* L */, 3 /* D */], cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 3 /* UB */, 2, 7 /* DB */, 4, 1 /* UF */, 6, 5 /* DF */, 8, 9, 10, 11], eo: [0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0] },
          // S
          { center: [4 /* L */, 0 /* U */, 2 /* F */, 1 /* R */, 3 /* D */, 5 /* B */], cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [2 /* UL */, 1, 6 /* DL */, 3, 0 /* UR */, 5, 4 /* DR */, 7, 8, 9, 10, 11], eo: [1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0] }
        ];
        var COMPOUND_MOVES = [
          "R M' L'",
          // x  (9)
          "U E' D'",
          // y  (10)
          "F S B'",
          // z  (11)
          "U E'",
          // u  (12)
          "R M'",
          // r  (13)
          "F S",
          // f  (14)
          "D E",
          // d  (15)
          "L M",
          // l  (16)
          "B S'"
          // b  (17)
        ];
        var PARITY_TABLE = [
          [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
          [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]
        ];

        // src/math.ts
        function Cnk(n, k) {
          if (n < k) return 0;
          if (k > Math.floor(n / 2)) k = n - k;
          let s = 1, i = n, j = 1;
          while (i !== n - k) {
            s *= i;
            s = Math.floor(s / j);
            i--;
            j++;
          }
          return s;
        }
        function factorial(n) {
          let f = 1;
          for (let i = 2; i <= n; i++) f *= i;
          return f;
        }
        function rotateLeft(array, l, r) {
          const tmp = array[l];
          for (let i = l; i < r; i++) array[i] = array[i + 1];
          array[r] = tmp;
        }
        function rotateRight(array, l, r) {
          const tmp = array[r];
          for (let i = r; i > l; i--) array[i] = array[i - 1];
          array[l] = tmp;
        }

        // src/cube.ts
        var _Cube = class _Cube {
          constructor() {
            this.center = new Int8Array([0, 1, 2, 3, 4, 5]);
            this.cp = new Int8Array([0, 1, 2, 3, 4, 5, 6, 7]);
            this.co = new Int8Array(8);
            this.ep = new Int8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
            this.eo = new Int8Array(12);
            this.newCenter = new Int8Array(6);
            this.newCp = new Int8Array(8);
            this.newEp = new Int8Array(12);
            this.newCo = new Int8Array(8);
            this.newEo = new Int8Array(12);
          }
          // ── Construction ─────────────────────────────────────────────────
          clone() {
            const c = new _Cube();
            c.center.set(this.center);
            c.cp.set(this.cp);
            c.co.set(this.co);
            c.ep.set(this.ep);
            c.eo.set(this.eo);
            return c;
          }
          fromRaw(raw) {
            this.center.set(raw.center);
            this.cp.set(raw.cp);
            this.co.set(raw.co);
            this.ep.set(raw.ep);
            this.eo.set(raw.eo);
            return this;
          }
          toJSON() {
            return {
              center: Array.from(this.center),
              cp: Array.from(this.cp),
              co: Array.from(this.co),
              ep: Array.from(this.ep),
              eo: Array.from(this.eo)
            };
          }
          // ── String serialization ─────────────────────────────────────────
          /**
           * Returns the 54-character facelet string (U face first, then R F D L B).
           */
          asString() {
            const result = new Array(54);
            for (let i = 0; i < 6; i++) result[9 * i + 4] = centerColor[this.center[i]];
            for (let i = 0; i < 8; i++) {
              const corner = this.cp[i], ori = this.co[i];
              for (let n = 0; n < 3; n++)
                result[cornerFacelet[i][(n + ori) % 3]] = cornerColor[corner][n];
            }
            for (let i = 0; i < 12; i++) {
              const edge = this.ep[i], ori = this.eo[i];
              for (let n = 0; n < 2; n++)
                result[edgeFacelet[i][(n + ori) % 2]] = edgeColor[edge][n];
            }
            return result.join("");
          }
          static fromString(str) {
            const cube = new _Cube();
            for (let i = 0; i < 6; i++)
              for (let j = 0; j < 6; j++)
                if (str[9 * i + 4] === centerColor[j]) cube.center[i] = j;
            for (let i = 0; i < 8; i++) {
              let ori = 0;
              for (; ori < 3; ori++)
                if (str[cornerFacelet[i][ori]] === "U" || str[cornerFacelet[i][ori]] === "D") break;
              const col1 = str[cornerFacelet[i][(ori + 1) % 3]];
              const col2 = str[cornerFacelet[i][(ori + 2) % 3]];
              for (let j = 0; j < 8; j++)
                if (col1 === cornerColor[j][1] && col2 === cornerColor[j][2]) {
                  cube.cp[i] = j;
                  cube.co[i] = ori % 3;
                }
            }
            for (let i = 0; i < 12; i++) {
              for (let j = 0; j < 12; j++) {
                if (str[edgeFacelet[i][0]] === edgeColor[j][0] && str[edgeFacelet[i][1]] === edgeColor[j][1]) {
                  cube.ep[i] = j;
                  cube.eo[i] = 0;
                  break;
                }
                if (str[edgeFacelet[i][0]] === edgeColor[j][1] && str[edgeFacelet[i][1]] === edgeColor[j][0]) {
                  cube.ep[i] = j;
                  cube.eo[i] = 1;
                  break;
                }
              }
            }
            return cube;
          }
          // ── Multiplication ────────────────────────────────────────────────
          centerMultiply(other) {
            for (let to = 0; to < 6; to++) this.newCenter[to] = this.center[other.center[to]];
            this.center.set(this.newCenter);
          }
          cornerMultiply(other) {
            for (let to = 0; to < 8; to++) {
              const from = other.cp[to];
              this.newCp[to] = this.cp[from];
              this.newCo[to] = (this.co[from] + other.co[to]) % 3;
            }
            this.cp.set(this.newCp);
            this.co.set(this.newCo);
          }
          edgeMultiply(other) {
            for (let to = 0; to < 12; to++) {
              const from = other.ep[to];
              this.newEp[to] = this.ep[from];
              this.newEo[to] = (this.eo[from] + other.eo[to]) % 2;
            }
            this.ep.set(this.newEp);
            this.eo.set(this.newEo);
          }
          multiply(other) {
            this.centerMultiply(other);
            this.cornerMultiply(other);
            this.edgeMultiply(other);
          }
          // ── Move application ──────────────────────────────────────────────
          /**
           * Apply an algorithm string, e.g. "R U R' U'".
           * Supports U R F D L B, E M S, x y z, u r f d l b.
           */
          move(alg) {
            for (const m of alg.trim().split(/\s+/)) {
              if (!m) continue;
              const face = faceNums[m[0]];
              if (face === void 0) throw new Error(`Invalid move: ${m}`);
              let power;
              if (m.length === 1) power = 0;
              else if (m[1] === "2") power = 1;
              else if (m[1] === "'") power = 2;
              else throw new Error(`Invalid move: ${m}`);
              for (let i = 0; i <= power; i++) this.multiply(_Cube.moves[face]);
            }
            return this;
          }
          // ── Upright rotation ──────────────────────────────────────────────
          /**
           * Returns a rotation sequence (x/y/z) that puts the cube in standard
           * orientation (F center facing front, U center on top).
           */
          upright() {
            const clone = this.clone();
            const result = [];
            let i = 0;
            for (; i < 6; i++) if (clone.center[i] === 2 /* F */) break;
            const rot1 = i === 3 /* D */ ? "x" : i === 0 /* U */ ? "x'" : i === 5 /* B */ ? "x2" : i === 1 /* R */ ? "y" : i === 4 /* L */ ? "y'" : "";
            if (rot1) {
              result.push(rot1);
              clone.move(rot1);
            }
            let j = 0;
            for (; j < 6; j++) if (clone.center[j] === 0 /* U */) break;
            const rot2 = j === 4 /* L */ ? "z" : j === 1 /* R */ ? "z'" : j === 3 /* D */ ? "z2" : "";
            if (rot2) result.push(rot2);
            return result.join(" ");
          }
          // ── Solved check ──────────────────────────────────────────────────
          /**
           * Verifies the cube state is mathematically valid.
           * Returns true if valid, or an error message string if not.
           */
          verify() {
            const cornerCount = new Int8Array(8);
            for (let i = 0; i < 8; i++) {
              if (this.cp[i] === -1) return "Invalid cube: Unrecognized or missing corners.";
              cornerCount[this.cp[i]]++;
            }
            for (let i = 0; i < 8; i++)
              if (cornerCount[i] !== 1) return "Invalid cube: Duplicate corner detected.";
            const edgeCount = new Int8Array(12);
            for (let i = 0; i < 12; i++) {
              if (this.ep[i] === -1) return "Invalid cube: Unrecognized or missing edges.";
              edgeCount[this.ep[i]]++;
            }
            for (let i = 0; i < 12; i++)
              if (edgeCount[i] !== 1) return "Invalid cube: Duplicate edge detected.";
            let twistSum = 0;
            for (let i = 0; i < 8; i++) twistSum += this.co[i];
            if (twistSum % 3 !== 0)
              return "Invalid cube: Corner twist error (1 corner needs twisting).";
            let flipSum = 0;
            for (let i = 0; i < 12; i++) flipSum += this.eo[i];
            if (flipSum % 2 !== 0)
              return "Invalid cube: Edge flip error (1 edge needs flipping).";
            if (this.cornerParity() !== this.edgeParity())
              return "Invalid cube: Parity error (2 edges or 2 corners need swapping).";
            return true;
          }
          isSolved() {
            const clone = this.clone();
            clone.move(clone.upright());
            for (let i = 0; i < 6; i++) if (clone.center[i] !== i) return false;
            for (let i = 0; i < 8; i++) if (clone.cp[i] !== i || clone.co[i] !== 0) return false;
            for (let i = 0; i < 12; i++) if (clone.ep[i] !== i || clone.eo[i] !== 0) return false;
            return true;
          }
          // ── Randomization ─────────────────────────────────────────────────
          randomize() {
            const randint = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
            const shuffle = (arr) => {
              let cur = arr.length;
              while (cur--) {
                const r = randint(0, cur);
                const tmp = arr[cur];
                arr[cur] = arr[r];
                arr[r] = tmp;
              }
            };
            const swaps = (arr) => {
              let n = 0;
              const seen = new Array(arr.length).fill(false);
              while (true) {
                let cur = -1;
                for (let i = 0; i < arr.length; i++) if (!seen[i]) {
                  cur = i;
                  break;
                }
                if (cur === -1) break;
                let len = 0;
                while (!seen[cur]) {
                  seen[cur] = true;
                  len++;
                  cur = arr[cur];
                }
                n += len + 1;
              }
              return n;
            };
            const randOri = (arr, mod) => {
              for (let i = 0; i < arr.length; i++) arr[i] = randint(0, mod - 1);
            };
            const validOri = (arr, mod) => Array.from(arr).reduce((a, b) => a + b, 0) % mod === 0;
            shuffle(this.ep);
            shuffle(this.cp);
            while ((swaps(this.ep) + swaps(this.cp)) % 2 !== 0) {
              shuffle(this.ep);
              shuffle(this.cp);
            }
            randOri(this.co, 3);
            while (!validOri(this.co, 3)) randOri(this.co, 3);
            randOri(this.eo, 2);
            while (!validOri(this.eo, 2)) randOri(this.eo, 2);
            return this;
          }
          static random() {
            return new _Cube().randomize();
          }
          // ── Algorithm helpers ─────────────────────────────────────────────
          static inverse(alg) {
            return alg.trim().split(/\s+/).filter(Boolean).map((m) => {
              const f = m[0];
              if (m.length === 1) return f + "'";
              if (m[1] === "2") return f + "2";
              if (m[1] === "'") return f;
              throw new Error(`Invalid move: ${m}`);
            }).reverse().join(" ");
          }
          // ── Coordinates (Phase 1 & 2) ─────────────────────────────────────
          twist(val) {
            if (val !== void 0) {
              let parity = 0;
              for (let i = 6; i >= 0; i--) {
                const ori = val % 3;
                val = Math.floor(val / 3);
                this.co[i] = ori;
                parity += ori;
              }
              this.co[7] = (3 - parity % 3) % 3;
            } else {
              let v = 0;
              for (let i = 0; i <= 6; i++) v = 3 * v + this.co[i];
              return v;
            }
          }
          flip(val) {
            if (val !== void 0) {
              let parity = 0;
              for (let i = 10; i >= 0; i--) {
                const ori = val % 2;
                val = Math.floor(val / 2);
                this.eo[i] = ori;
                parity += ori;
              }
              this.eo[11] = (2 - parity % 2) % 2;
            } else {
              let v = 0;
              for (let i = 0; i <= 10; i++) v = 2 * v + this.eo[i];
              return v;
            }
          }
          cornerParity() {
            let s = 0;
            for (let i = 7 /* DRB */; i >= 0 /* URF */ + 1; i--)
              for (let j = i - 1; j >= 0 /* URF */; j--)
                if (this.cp[j] > this.cp[i]) s++;
            return s % 2;
          }
          edgeParity() {
            let s = 0;
            for (let i = 11 /* BR */; i >= 0 /* UR */ + 1; i--)
              for (let j = i - 1; j >= 0 /* UR */; j--)
                if (this.ep[j] > this.ep[i]) s++;
            return s % 2;
          }
          permutationIndex(context, start, end, fromEnd, index) {
            const maxOur = end - start;
            const maxB = factorial(maxOur + 1);
            const maxAll = context === "corners" ? 7 : 11;
            const permArray = context === "corners" ? this.cp : this.ep;
            const our = new Int8Array(maxOur + 1);
            if (index !== void 0) {
              for (let i = 0; i <= maxOur; i++) our[i] = i + start;
              let b = index % maxB;
              let a = Math.floor(index / maxB);
              permArray.fill(-1);
              for (let j = 1; j <= maxOur; j++) {
                let k = b % (j + 1);
                b = Math.floor(b / (j + 1));
                while (k-- > 0) rotateRight(our, 0, j);
              }
              let x = maxOur;
              if (fromEnd) {
                for (let j = 0; j <= maxAll; j++) {
                  const c = Cnk(maxAll - j, x + 1);
                  if (a - c >= 0) {
                    permArray[j] = our[maxOur - x];
                    a -= c;
                    x--;
                  }
                }
              } else {
                for (let j = maxAll; j >= 0; j--) {
                  const c = Cnk(j, x + 1);
                  if (a - c >= 0) {
                    permArray[j] = our[x];
                    a -= c;
                    x--;
                  }
                }
              }
              return index;
            } else {
              our.fill(-1);
              let a = 0, b = 0, x = 0;
              if (fromEnd) {
                for (let j = maxAll; j >= 0; j--) {
                  if (start <= permArray[j] && permArray[j] <= end) {
                    a += Cnk(maxAll - j, x + 1);
                    our[maxOur - x] = permArray[j];
                    x++;
                  }
                }
              } else {
                for (let j = 0; j <= maxAll; j++) {
                  if (start <= permArray[j] && permArray[j] <= end) {
                    a += Cnk(j, x + 1);
                    our[x] = permArray[j];
                    x++;
                  }
                }
              }
              for (let j = maxOur; j >= 0; j--) {
                let k = 0;
                while (our[j] !== start + j) {
                  rotateLeft(our, 0, j);
                  k++;
                }
                b = (j + 1) * b + k;
              }
              return a * maxB + b;
            }
          }
          URFtoDLF(idx) {
            return this.permutationIndex("corners", 0 /* URF */, 5 /* DLF */, false, idx);
          }
          URtoUL(idx) {
            return this.permutationIndex("edges", 0 /* UR */, 2 /* UL */, false, idx);
          }
          UBtoDF(idx) {
            return this.permutationIndex("edges", 3 /* UB */, 5 /* DF */, false, idx);
          }
          URtoDF(idx) {
            return this.permutationIndex("edges", 0 /* UR */, 5 /* DF */, false, idx);
          }
          FRtoBR(idx) {
            return this.permutationIndex("edges", 8 /* FR */, 11 /* BR */, true, idx);
          }
        };
        // ── Static move registry (populated by initSolver) ──────────────
        _Cube.moves = [];
        var Cube = _Cube;

        // src/tables/tables.ts
        function pruning(table, index, value) {
          const pos = index % 8;
          const slot = index >> 3;
          const shift = pos << 2;
          if (value !== void 0) {
            table[slot] &= ~(15 << shift);
            table[slot] |= value << shift;
            return value;
          }
          return (table[slot] & 15 << shift) >>> shift;
        }
        function computeMoveTable(context, coordMethod, size) {
          const table = [];
          const c = new Cube();
          for (let i = 0; i < size; i++) {
            c[coordMethod](i);
            const inner = [];
            for (let j = 0; j < 6; j++) {
              for (let k = 0; k < 3; k++) {
                if (context === "corners") c.cornerMultiply(Cube.moves[j]);
                else c.edgeMultiply(Cube.moves[j]);
                inner.push(c[coordMethod]());
              }
              if (context === "corners") c.cornerMultiply(Cube.moves[j]);
              else c.edgeMultiply(Cube.moves[j]);
            }
            table.push(inner);
          }
          return table;
        }
        function computeMergeURtoDF() {
          const table = [];
          const a = new Cube(), b = new Cube();
          for (let i = 0; i < 336; i++) {
            table[i] = [];
            for (let j = 0; j < 336; j++) {
              a.URtoUL(i);
              b.UBtoDF(j);
              let collision = false;
              for (let k = 0; k < 8; k++) {
                if (a.ep[k] !== -1) {
                  if (b.ep[k] !== -1) {
                    collision = true;
                    break;
                  } else b.ep[k] = a.ep[k];
                }
              }
              table[i][j] = collision ? -1 : b.URtoDF();
            }
          }
          return table;
        }
        function buildMoveTables() {
          return {
            parity: PARITY_TABLE,
            twist: computeMoveTable("corners", "twist", N_TWIST),
            flip: computeMoveTable("edges", "flip", N_FLIP),
            FRtoBR: computeMoveTable("edges", "FRtoBR", N_FRtoBR),
            URFtoDLF: computeMoveTable("corners", "URFtoDLF", N_URFtoDLF),
            URtoDF: computeMoveTable("edges", "URtoDF", N_URtoDF),
            URtoUL: computeMoveTable("edges", "URtoUL", N_URtoUL),
            UBtoDF: computeMoveTable("edges", "UBtoDF", N_UBtoDF),
            mergeURtoDF: computeMergeURtoDF()
          };
        }
        function computePruningTable(phase, size, moveTables2, currentCoords, nextIndex) {
          const table = new Int32Array(Math.ceil(size / 8)).fill(4294967295);
          const moves = phase === 1 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] : [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
          let depth = 0;
          pruning(table, 0, depth);
          let done = 1;
          while (done !== size) {
            for (let index = 0; index < size; index++) {
              if (pruning(table, index) === depth) {
                const current = currentCoords(index);
                for (const move of moves) {
                  const next = nextIndex(current, move);
                  if (pruning(table, next) === 15) {
                    pruning(table, next, depth + 1);
                    done++;
                  }
                }
              }
            }
            depth++;
          }
          return table;
        }
        function buildPruningTables(mt) {
          const sliceTwist = computePruningTable(
            1,
            N_SLICE1 * N_TWIST,
            mt,
            (i) => [i % N_SLICE1, Math.floor(i / N_SLICE1)],
            (cur, m) => mt.twist[cur[1]][m] * N_SLICE1 + Math.floor(mt.FRtoBR[cur[0] * 24][m] / 24)
          );
          const sliceFlip = computePruningTable(
            1,
            N_SLICE1 * N_FLIP,
            mt,
            (i) => [i % N_SLICE1, Math.floor(i / N_SLICE1)],
            (cur, m) => mt.flip[cur[1]][m] * N_SLICE1 + Math.floor(mt.FRtoBR[cur[0] * 24][m] / 24)
          );
          const sliceURFtoDLFParity = computePruningTable(
            2,
            N_SLICE2 * N_URFtoDLF * N_PARITY,
            mt,
            (i) => [i % 2, Math.floor(i / 2) % N_SLICE2, Math.floor(i / (2 * N_SLICE2))],
            (cur, m) => (mt.URFtoDLF[cur[2]][m] * N_SLICE2 + mt.FRtoBR[cur[1]][m]) * 2 + mt.parity[cur[0]][m]
          );
          const sliceURtoDFParity = computePruningTable(
            2,
            N_SLICE2 * N_URtoDF * N_PARITY,
            mt,
            (i) => [i % 2, Math.floor(i / 2) % N_SLICE2, Math.floor(i / (2 * N_SLICE2))],
            (cur, m) => (mt.URtoDF[cur[2]][m] * N_SLICE2 + mt.FRtoBR[cur[1]][m]) * 2 + mt.parity[cur[0]][m]
          );
          return { sliceTwist, sliceFlip, sliceURFtoDLFParity, sliceURtoDFParity };
        }

        // src/solver/searchState.ts
        var moveNames = [
          "U",
          "U2",
          "U'",
          "R",
          "R2",
          "R'",
          "F",
          "F2",
          "F'",
          "D",
          "D2",
          "D'",
          "L",
          "L2",
          "L'",
          "B",
          "B2",
          "B'"
        ];
        var SearchState = class {
          constructor() {
            this.parent = null;
            this.lastMove = null;
            this.depth = 0;
            this.flip = 0;
            this.twist = 0;
            this.slice = 0;
            this.parity = 0;
            this.URFtoDLF = 0;
            this.FRtoBR = 0;
            this.URtoUL = 0;
            this.UBtoDF = 0;
            this.URtoDF = 0;
          }
          setTables(mt, pt) {
            this.mt = mt;
            this.pt = pt;
            return this;
          }
          initFromCube(c) {
            this.flip = c.flip();
            this.twist = c.twist();
            this.slice = Math.floor(c.FRtoBR() / 24);
            this.parity = c.cornerParity();
            this.URFtoDLF = c.URFtoDLF();
            this.FRtoBR = c.FRtoBR();
            this.URtoUL = c.URtoUL();
            this.UBtoDF = c.UBtoDF();
            return this;
          }
          solution() {
            return this.parent ? this.parent.solution() + moveNames[this.lastMove] + " " : "";
          }
          minDist1() {
            return Math.max(
              pruning(this.pt.sliceFlip, N_SLICE1 * this.flip + this.slice),
              pruning(this.pt.sliceTwist, N_SLICE1 * this.twist + this.slice)
            );
          }
          minDist2() {
            const idx1 = (N_SLICE2 * this.URtoDF + this.FRtoBR) * N_PARITY + this.parity;
            const idx2 = (N_SLICE2 * this.URFtoDLF + this.FRtoBR) * N_PARITY + this.parity;
            return Math.max(
              pruning(this.pt.sliceURtoDFParity, idx1),
              pruning(this.pt.sliceURFtoDLFParity, idx2)
            );
          }
          /** Propagate Phase-2 coordinates down the parent chain. */
          init2(top = true) {
            if (!this.parent) return;
            this.parent.init2(false);
            const m = this.lastMove;
            this.URFtoDLF = this.mt.URFtoDLF[this.parent.URFtoDLF][m];
            this.FRtoBR = this.mt.FRtoBR[this.parent.FRtoBR][m];
            this.parity = this.mt.parity[this.parent.parity][m];
            this.URtoUL = this.mt.URtoUL[this.parent.URtoUL][m];
            this.UBtoDF = this.mt.UBtoDF[this.parent.UBtoDF][m];
            if (top) this.URtoDF = this.mt.mergeURtoDF[this.URtoUL][this.UBtoDF];
          }
        };

        // src/solver/solver.ts
        var moveTables = null;
        var pruningTables = null;
        var solverReady = false;
        function initSolver() {
          if (solverReady) return;
          Cube.moves = BASE_MOVE_DATA.map((raw) => new Cube().fromRaw(raw));
          for (const alg of COMPOUND_MOVES) {
            const c = new Cube();
            for (const m of alg.trim().split(/\s+/)) {
              if (!m) continue;
              const face = faceNums[m[0]];
              const power = m.length > 1 ? m[1] === "2" ? 2 : 3 : 1;
              for (let i = 0; i < power; i++) c.multiply(Cube.moves[face]);
            }
            Cube.moves.push(c);
          }
          moveTables = buildMoveTables();
          pruningTables = buildPruningTables(moveTables);
          solverReady = true;
        }
        function solve(cube, maxDepth = 22) {
          initSolver();
          const clone = cube.clone();
          const uprightAlg = clone.upright();
          clone.move(uprightAlg);
          const rotation = Array.from(clone.center);
          const uprightSolution = _solveUpright(clone, maxDepth);
          if (uprightSolution === null) return null;
          return uprightSolution.trim().split(/\s+/).filter(Boolean).map((m) => {
            const originalFace = rotation[faceNums[m[0]]];
            return faceNames[originalFace] + (m.length > 1 ? m[1] : "");
          }).join(" ");
        }
        function scramble(length = 25) {
          initSolver();
          const faces = [0, 1, 2, 3, 4, 5];
          const names = ["U", "D", "R", "L", "F", "B"];
          const mods = ["", "'", "2"];
          const opposite = [1, 0, 3, 2, 5, 4];
          const result = [];
          let last = -1;
          let secondLast = -1;
          while (result.length < length) {
            const available = faces.filter((f) => {
              if (f === last) return false;
              if (f === opposite[last]) return false;
              if (f === secondLast && opposite[secondLast] === last) return false;
              return true;
            });
            const face = available[Math.floor(Math.random() * available.length)];
            const mod = mods[Math.floor(Math.random() * mods.length)];
            result.push(names[face] + mod);
            secondLast = last;
            last = face;
          }
          return result.join(" ");
        }
        function _solveUpright(cube, maxDepth) {
          const mt = moveTables;
          const pt = pruningTables;
          const allMoves1 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
          const allMoves2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
          const nextMoves1 = [];
          const nextMoves2 = [];
          for (let lastFace = 0; lastFace <= 5; lastFace++) {
            const n1 = [], n2 = [];
            for (let face = 0; face <= 5; face++) {
              if (face !== lastFace && face !== lastFace - 3) {
                for (let p = 0; p < 3; p++) n1.push(face * 3 + p);
                for (const p of face === 0 || face === 3 ? [0, 1, 2] : [1])
                  n2.push(face * 3 + p);
              }
            }
            nextMoves1.push(n1);
            nextMoves2.push(n2);
          }
          const found = { solution: null };
          const freeStates = Array.from(
            { length: maxDepth + 1 },
            () => new SearchState().setTables(mt, pt)
          );
          const phase1 = (ss, depth) => {
            if (found.solution !== null) return;
            if (depth === 0) {
              if (ss.minDist1() === 0 && (ss.lastMove === null || !allMoves2.includes(ss.lastMove))) {
                phase2search(ss);
              }
            } else if (ss.minDist1() <= depth) {
              const candidates = ss.lastMove !== null ? nextMoves1[Math.floor(ss.lastMove / 3)] : allMoves1;
              for (const move of candidates) {
                const next = freeStates.pop();
                next.parent = ss;
                next.lastMove = move;
                next.depth = ss.depth + 1;
                next.flip = mt.flip[ss.flip][move];
                next.twist = mt.twist[ss.twist][move];
                next.slice = Math.floor(mt.FRtoBR[ss.slice * 24][move] / 24);
                phase1(next, depth - 1);
                freeStates.push(next);
                if (found.solution !== null) return;
              }
            }
          };
          const phase2search = (ss) => {
            ss.init2();
            for (let depth = 1; depth <= maxDepth - ss.depth; depth++) {
              phase2(ss, depth);
              if (found.solution !== null) return;
            }
          };
          const phase2 = (ss, depth) => {
            if (found.solution !== null) return;
            if (depth === 0) {
              if (ss.minDist2() === 0) found.solution = ss.solution();
            } else if (ss.minDist2() <= depth) {
              const candidates = ss.lastMove !== null ? nextMoves2[Math.floor(ss.lastMove / 3)] : allMoves2;
              for (const move of candidates) {
                const next = freeStates.pop();
                next.parent = ss;
                next.lastMove = move;
                next.depth = ss.depth + 1;
                next.URFtoDLF = mt.URFtoDLF[ss.URFtoDLF][move];
                next.FRtoBR = mt.FRtoBR[ss.FRtoBR][move];
                next.parity = mt.parity[ss.parity][move];
                next.URtoDF = mt.URtoDF[ss.URtoDF][move];
                phase2(next, depth - 1);
                freeStates.push(next);
                if (found.solution !== null) return;
              }
            }
          };
          const root = freeStates.pop().initFromCube(cube);
          for (let depth = 1; depth <= maxDepth; depth++) {
            phase1(root, depth);
            if (found.solution !== null) break;
          }
          return found.solution !== null ? found.solution.trim() : null;
        }
        // Annotate the CommonJS export names for ESM import in node:
        0 && (module.exports = {
          Center,
          Corner,
          Cube,
          Edge,
          initSolver,
          scramble,
          solve
        });
        return module.exports;
    })();
    // ---- END vendored rubik-solver ----

    const CUBE_COLOR_FACE = {};
    FACE_NAMES.forEach(face => { CUBE_COLOR_FACE[FACE_COLORS[face]] = face; });

    function cubeFaceletString(state = stickers) {
        const faces = getFacelets(state);
        return FACE_NAMES.map(face => faces[face].map(color => {
            const letter = CUBE_COLOR_FACE[color];
            if (!letter) throw new Error('存在无法识别的贴纸颜色，无法求解当前魔方');
            return letter;
        }).join('')).join('');
    }

    function isValidCubeFaceletString(facelets) {
        if (typeof facelets !== 'string' || !/^[URFDLB]{54}$/.test(facelets)) return false;
        if (!FACE_NAMES.every(face => facelets.split(face).length - 1 === 9)) return false;
        return facelets[4] === 'U' && facelets[13] === 'R' && facelets[22] === 'F'
            && facelets[31] === 'D' && facelets[40] === 'L' && facelets[49] === 'B';
    }

    function convertCubeSolutionToSite(solution) {
        return String(solution || '').trim().split(/\s+/).filter(Boolean).map(move => {
            if (!MOVE_DEFS[move.charAt(0)]) throw new Error(`求解器返回了无法识别的转动：${move}`);
            return invertMove(move);
        });
    }

    function solveCubeFacelets(facelets) {
        if (!isValidCubeFaceletString(facelets)) throw new Error('当前魔方状态无效，无法求解');
        const cube = RUBIK_SOLVER.Cube.fromString(facelets);
        const validity = cube.verify();
        if (validity !== true) throw new Error(`当前魔方状态无效，无法求解：${validity}`);
        const solution = RUBIK_SOLVER.solve(cube);
        if (!solution) throw new Error('当前魔方状态未能求得解法');
        return normalizeMoveSequence(removeStateLoops(convertCubeSolutionToSite(solution)));
    }

    window.solveStandardCube = function () {
        const started = performance.now();
        if (isSolved()) {
            lastSolution = [];
            history = [];
            moveLog = [];
            redoStack = [];
            rawHistoryLength = 0;
            setLastAction('—');
        } else {
            try {
                lastSolution = solveCubeFacelets(cubeFaceletString());
                if (!solutionRestoresCube(lastSolution)) throw new Error('生成的解法未通过当前魔方校验');
            } catch (error) {
                lastSolution = [];
                resetSolutionPreview();
                updateSolutionPanel([], Math.max(1, Math.round(performance.now() - started)));
                syncHistoryButtons();
                setStatus(`求解失败：${error && error.message ? error.message : '未知错误'}`);
                return;
            }
        }
        const elapsed = Math.max(1, Math.round(performance.now() - started));
        updateSolutionPanel(lastSolution, elapsed);
        syncHistoryButtons();
        if (lastSolution.length) {
            buildSolutionFrames(lastSolution);
            setStatus(`已生成解法：共 ${lastSolution.length} 步，可翻页预览或执行`);
        } else {
            resetSolutionPreview();
            setStatus('无需求解，当前魔方已处于还原态');
        }
    };

    window.browseCubeSolution = function (delta) {
        if (!solutionFrames.length) return;
        const nextIndex = Math.max(0, Math.min(solutionFrames.length - 1, solutionFrameIndex + delta));
        solutionFrameIndex = nextIndex;
        updateStepPanel();
    };

    window.toggleCubeMap = function () {
        setCubeMapOpen(!cubeMapOpen);
    };

    window.executeCubeSolution = function () {
        if (!lastSolution.length) {
            window.solveStandardCube();
        }
        if (!lastSolution.length) return;
        applyMoves(lastSolution, false);
        history = [];
        moveLog = [];
        redoStack = [];
        rawHistoryLength = 0;
        lastSolution = [];
        setLastAction('—');
        resetSolutionPreview();
        updateSolutionPanel([], 0);
        renderCube();
    };

})();

(function () {
    const PYRAMINX_STYLE_ID = 'pyraminx-module-style';
    const PYRAMINX_STYLES = `
/* 空间类：金字塔魔方 */
.space-pyraminx-panel {
  min-width: 420px;
  background:
    linear-gradient(135deg, rgba(255, 218, 89, 0.08), rgba(64, 224, 255, 0.04)),
    rgba(0, 0, 0, 0.22);
}

.pyraminx-scene {
  width: min(520px, 100%);
  height: 360px;
  display: grid;
  place-items: center;
  perspective: 980px;
  margin: 0 auto 1.4rem;
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.pyraminx-scene.dragging {
  cursor: grabbing;
}

.pyraminx-solid {
  width: 360px;
  height: 310px;
  position: relative;
  transform: scale(var(--pyraminx-scale, 1));
  transition: transform 0.08s linear;
}

.pyraminx-projection {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}

.pyraminx-projection-sticker {
  fill: var(--sticker-color);
  stroke: rgba(6, 16, 22, 0.82);
  stroke-width: 2.6;
  stroke-linejoin: round;
  filter:
    drop-shadow(0 0 6px rgba(64, 224, 255, 0.14))
    drop-shadow(0 0 3px rgba(255, 255, 255, 0.18));
}

.pyraminx-projection-label {
  color: rgba(255, 255, 255, 0.72);
  fill: rgba(255, 255, 255, 0.9);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 1px;
  pointer-events: none;
  paint-order: stroke;
  stroke: rgba(4, 12, 18, 0.88);
  stroke-width: 3px;
  stroke-linejoin: round;
  text-shadow: 0 0 8px var(--face-tint);
  text-anchor: middle;
  dominant-baseline: middle;
}

.pyraminx-move-grid {
  width: min(660px, 100%);
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
}

.pyraminx-move-group {
  display: grid;
  gap: 0.55rem;
  padding: 0.7rem;
  border: 1px solid rgba(64, 224, 255, 0.18);
  border-top-color: var(--face-color);
  background: rgba(0, 0, 0, 0.28);
}

.pyraminx-move-title {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem;
  color: var(--face-color);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-weight: 900;
}

.pyraminx-move-title small {
  color: rgba(255, 255, 255, 0.62);
  font-size: 0.72rem;
  font-weight: 600;
}

.pyraminx-move-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.4rem;
}

.pyraminx-move-chip {
  min-width: 0;
  min-height: 34px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  color: rgba(255, 255, 255, 0.88);
  background: rgba(0, 0, 0, 0.32);
  font-family: 'Orbitron', 'Segoe UI', sans-serif;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
}

.pyraminx-move-chip:hover {
  transform: translateY(-2px);
  border-color: var(--face-color);
  background: rgba(64, 224, 255, 0.12);
  box-shadow: 0 0 12px rgba(64, 224, 255, 0.22);
}

#pyraminx-step-counter {
  color: #ffda59;
  font-weight: 800;
  text-shadow: 0 0 6px rgba(255, 218, 89, 0.86);
}

#pyraminx-step-move {
  font-size: 0.9rem;
  color: rgba(255, 255, 255, 0.78);
}

.pyraminx-step-panel .cyber-button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  filter: grayscale(0.45);
}

.pyraminx-step-panel .cyber-button:disabled:hover {
  transform: none;
}

@media (max-width: 760px) {
  .pyraminx-scene {
    height: 280px;
  }

  .pyraminx-solid {
    --pyraminx-scale: 0.78;
  }

  .pyraminx-move-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
`;

    function injectPyraminxStyles() {
        if (window.SpacePuzzleUI && typeof window.SpacePuzzleUI.injectStyles === 'function') {
            window.SpacePuzzleUI.injectStyles(PYRAMINX_STYLE_ID, PYRAMINX_STYLES);
            return;
        }
        if (typeof document === 'undefined' || document.getElementById(PYRAMINX_STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = PYRAMINX_STYLE_ID;
        style.textContent = PYRAMINX_STYLES;
        document.head.appendChild(style);
    }

    injectPyraminxStyles();

    const FACE_COLORS = {
        U: '#ffda59',
        L: '#40e0ff',
        R: '#ff6b8a',
        B: '#2ecc71'
    };
    const FACE_NAMES = ['U', 'L', 'R', 'B'];
    const FACE_LABELS = {
        U: '顶角',
        L: '左角',
        R: '右角',
        B: '后角'
    };
    const CORNER_VERTEX = {
        U: 'top',
        L: 'front',
        R: 'left',
        B: 'right'
    };
    const TRIANGLE_HEIGHT = 155.884;
    const FACE_WIDTH = 220;
    const FACE_HEIGHT = 190;
    const TETRA_EDGE = 220;
    const TETRA_BASE_RADIUS = TETRA_EDGE / Math.sqrt(3);
    const TETRA_HEIGHT = TETRA_EDGE * Math.sqrt(2 / 3);
    const TETRA_VERTICES = {
        top: { x: 0, y: -TETRA_HEIGHT * 0.72, z: 0 },
        front: { x: 0, y: TETRA_HEIGHT * 0.28, z: TETRA_BASE_RADIUS },
        left: { x: -TETRA_EDGE / 2, y: TETRA_HEIGHT * 0.28, z: -TETRA_BASE_RADIUS / 2 },
        right: { x: TETRA_EDGE / 2, y: TETRA_HEIGHT * 0.28, z: -TETRA_BASE_RADIUS / 2 }
    };
    const FACE_VERTEX_KEYS = {
        U: ['top', 'left', 'right'],
        L: ['top', 'front', 'left'],
        R: ['top', 'right', 'front'],
        B: ['front', 'right', 'left']
    };
    const PYRAMINX_VIEWBOX = { width: 360, height: 310, perspective: 660 };
    const PYRAMINX_ZOOM = 1.35;
    const TRIANGLE_POINTS = [
        [[90, 0], [60, TRIANGLE_HEIGHT / 3], [120, TRIANGLE_HEIGHT / 3]],
        [[60, TRIANGLE_HEIGHT / 3], [30, TRIANGLE_HEIGHT * 2 / 3], [90, TRIANGLE_HEIGHT * 2 / 3]],
        [[60, TRIANGLE_HEIGHT / 3], [120, TRIANGLE_HEIGHT / 3], [90, TRIANGLE_HEIGHT * 2 / 3]],
        [[120, TRIANGLE_HEIGHT / 3], [90, TRIANGLE_HEIGHT * 2 / 3], [150, TRIANGLE_HEIGHT * 2 / 3]],
        [[30, TRIANGLE_HEIGHT * 2 / 3], [0, TRIANGLE_HEIGHT], [60, TRIANGLE_HEIGHT]],
        [[30, TRIANGLE_HEIGHT * 2 / 3], [90, TRIANGLE_HEIGHT * 2 / 3], [60, TRIANGLE_HEIGHT]],
        [[90, TRIANGLE_HEIGHT * 2 / 3], [60, TRIANGLE_HEIGHT], [120, TRIANGLE_HEIGHT]],
        [[90, TRIANGLE_HEIGHT * 2 / 3], [150, TRIANGLE_HEIGHT * 2 / 3], [120, TRIANGLE_HEIGHT]],
        [[150, TRIANGLE_HEIGHT * 2 / 3], [120, TRIANGLE_HEIGHT], [180, TRIANGLE_HEIGHT]]
    ];
    const MOVE_CYCLES = {
        U: [
            [['U', 1], ['L', 1], ['R', 1]],
            [['U', 3], ['L', 3], ['R', 3]],
            [['U', 2], ['L', 2], ['R', 2]]
        ],
        L: [
            [['B', 3], ['R', 6], ['L', 1]],
            [['R', 7], ['L', 5], ['B', 2]],
            [['L', 6], ['B', 1], ['R', 3]]
        ],
        R: [
            [['B', 7], ['L', 7], ['U', 5]],
            [['B', 3], ['L', 3], ['U', 6]],
            [['B', 6], ['L', 6], ['U', 1]]
        ],
        B: [
            [['U', 7], ['R', 5], ['B', 5]],
            [['U', 3], ['R', 6], ['B', 6]],
            [['R', 1], ['B', 1], ['U', 6]]
        ]
    };

    let faces = createSolvedPyraminx();
    let history = [];
    let rawHistoryLength = 0;
    let lastSolution = [];
    let solutionIndex = 0;
    let solutionElapsed = 0;
    let pyraminxRotX = -35;
    let pyraminxRotY = -125;

    function createSolvedPyraminx() {
        return Object.fromEntries(FACE_NAMES.map(face => [face, Array(9).fill(FACE_COLORS[face])]));
    }

    function cloneFaces(state = faces) {
        return Object.fromEntries(FACE_NAMES.map(face => [face, state[face].slice()]));
    }

    function setText(id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    }

    function normalizeAngleAmount(move) {
        if (move.endsWith("'") || move.endsWith('2')) return 2;
        return 1;
    }

    function amountToMove(face, amount) {
        const normalized = ((amount % 3) + 3) % 3;
        if (normalized === 0) return '';
        if (normalized === 1) return face;
        return `${face}'`;
    }

    function invertMove(move) {
        if (move.endsWith("'") || move.endsWith('2')) return move.charAt(0);
        return `${move.charAt(0)}'`;
    }

    function normalizeMoveSequence(moves) {
        const result = [];
        moves.forEach(move => {
            const face = move.charAt(0);
            const previous = result[result.length - 1];
            if (!previous || previous.charAt(0) !== face) {
                result.push(move);
                return;
            }

            const amount = normalizeAngleAmount(previous) + normalizeAngleAmount(move);
            result.pop();
            const merged = amountToMove(face, amount);
            if (merged) result.push(merged);
        });
        return result;
    }

    function parseFormula(formula) {
        const compact = String(formula || '')
            .toUpperCase()
            .replace(/[’`]/g, "'")
            .replace(/[，,]/g, ' ')
            .replace(/\s+/g, '');
        if (!compact) return [];
        const tokens = compact.match(/[ULRB](?:2|')?/g) || [];
        if (tokens.join('') !== compact) {
            throw new Error("公式只能包含 U L R B、撇号和 2，例如：U R U' L");
        }
        return tokens;
    }

    function isSolved(state = faces) {
        return FACE_NAMES.every(face => state[face].every(color => color === state[face][0]));
    }

    function turnState(state, move) {
        const face = move.charAt(0);
        if (!MOVE_CYCLES[face]) return;
        const turns = move.endsWith("'") || move.endsWith('2') ? 2 : 1;
        for (let step = 0; step < turns; step++) {
            const snapshot = cloneFaces(state);
            MOVE_CYCLES[face].forEach(cycle => {
                cycle.forEach((slot, index) => {
                    const target = cycle[(index + 1) % cycle.length];
                    state[target[0]][target[1]] = snapshot[slot[0]][slot[1]];
                });
            });
        }
    }

    function applyMove(move, options = {}) {
        const { record = true, render = true } = options;
        turnState(faces, move);
        if (record) {
            rawHistoryLength++;
            history = normalizeMoveSequence([...history, move]);
            lastSolution = [];
            solutionIndex = 0;
            solutionElapsed = 0;
        }
        if (render) renderPyraminx();
    }

    function inverseSequence(moves) {
        return moves.slice().reverse().map(invertMove);
    }

    function randomScramble(length = 15) {
        const moves = [];
        const moveFaces = FACE_NAMES;
        const suffixes = ['', "'", '2'];
        let previous = '';
        while (moves.length < length) {
            const face = moveFaces[Math.floor(Math.random() * moveFaces.length)];
            if (face === previous) continue;
            previous = face;
            moves.push(face + suffixes[Math.floor(Math.random() * suffixes.length)]);
        }
        return moves;
    }

    function pointsToAttr(points) {
        return points.map(point => `${point[0].toFixed(2)},${point[1].toFixed(2)}`).join(' ');
    }

    function subtract3(a, b) {
        return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
    }

    function cross3(a, b) {
        return {
            x: a.y * b.z - a.z * b.y,
            y: a.z * b.x - a.x * b.z,
            z: a.x * b.y - a.y * b.x
        };
    }

    function faceOutwardNormal(face) {
        const [apexKey, leftKey, rightKey] = FACE_VERTEX_KEYS[face];
        const apex = TETRA_VERTICES[apexKey];
        const left = TETRA_VERTICES[leftKey];
        const right = TETRA_VERTICES[rightKey];
        return cross3(subtract3(left, apex), subtract3(right, apex));
    }

    function divide3(v, scalar) {
        return { x: v.x / scalar, y: v.y / scalar, z: v.z / scalar };
    }

    function faceBasis(face) {
        const [apexKey, leftKey, rightKey] = FACE_VERTEX_KEYS[face];
        const apex = TETRA_VERTICES[apexKey];
        const left = TETRA_VERTICES[leftKey];
        const right = TETRA_VERTICES[rightKey];
        const axisX = divide3(subtract3(right, left), FACE_WIDTH);
        const origin = subtract3(apex, {
            x: axisX.x * FACE_WIDTH / 2,
            y: axisX.y * FACE_WIDTH / 2,
            z: axisX.z * FACE_WIDTH / 2
        });
        const axisY = divide3(subtract3(left, origin), FACE_HEIGHT);
        return { origin, axisX, axisY };
    }

    function localFacePointTo3D(face, point) {
        const { origin, axisX, axisY } = faceBasis(face);
        const x = point[0] / 180 * FACE_WIDTH;
        const y = point[1] / TRIANGLE_HEIGHT * FACE_HEIGHT;
        return {
            x: origin.x + axisX.x * x + axisY.x * y,
            y: origin.y + axisX.y * x + axisY.y * y,
            z: origin.z + axisX.z * x + axisY.z * y
        };
    }

    function rotate3D(point) {
        const rx = pyraminxRotX * Math.PI / 180;
        const ry = pyraminxRotY * Math.PI / 180;
        const cosX = Math.cos(rx);
        const sinX = Math.sin(rx);
        const cosY = Math.cos(ry);
        const sinY = Math.sin(ry);
        const y1 = point.y * cosX - point.z * sinX;
        const z1 = point.y * sinX + point.z * cosX;
        const x2 = point.x * cosY + z1 * sinY;
        const z2 = -point.x * sinY + z1 * cosY;
        return { x: x2, y: y1, z: z2 };
    }

    function project3D(point) {
        const rotated = rotate3D(point);
        const scale = PYRAMINX_VIEWBOX.perspective / (PYRAMINX_VIEWBOX.perspective - rotated.z);
        return {
            x: PYRAMINX_VIEWBOX.width / 2 + rotated.x * scale * PYRAMINX_ZOOM,
            y: PYRAMINX_VIEWBOX.height / 2 + rotated.y * scale * PYRAMINX_ZOOM,
            z: rotated.z
        };
    }

    function projectedPolygonAttr(points) {
        return points.map(point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');
    }

    function faceCentroid3D(face) {
        const keys = FACE_VERTEX_KEYS[face];
        return {
            x: (TETRA_VERTICES[keys[0]].x + TETRA_VERTICES[keys[1]].x + TETRA_VERTICES[keys[2]].x) / 3,
            y: (TETRA_VERTICES[keys[0]].y + TETRA_VERTICES[keys[1]].y + TETRA_VERTICES[keys[2]].y) / 3,
            z: (TETRA_VERTICES[keys[0]].z + TETRA_VERTICES[keys[1]].z + TETRA_VERTICES[keys[2]].z) / 3
        };
    }

    function cornerLabels() {
        return Object.entries(CORNER_VERTEX).map(([label, vertexKey]) => {
            const vertex = TETRA_VERTICES[vertexKey];
            const adjacent = FACE_NAMES
                .filter(face => FACE_VERTEX_KEYS[face].includes(vertexKey))
                .sort((a, b) => rotate3D(faceOutwardNormal(b)).z - rotate3D(faceOutwardNormal(a)).z);
            const face = adjacent[0];
            if (rotate3D(faceOutwardNormal(face)).z <= 0.001) return null;
            const centroid = faceCentroid3D(face);
            const anchor = {
                x: vertex.x + (centroid.x - vertex.x) * 0.34,
                y: vertex.y + (centroid.y - vertex.y) * 0.34,
                z: vertex.z + (centroid.z - vertex.z) * 0.34
            };
            return { label, face, center: project3D(anchor) };
        }).filter(Boolean).sort((a, b) => a.center.z - b.center.z);
    }

    function renderPyraminxView() {
        const solid = document.getElementById('pyraminx-solid');
        if (!solid) return;

        const polygons = [];
        const visibleFaces = FACE_NAMES.filter(face => rotate3D(faceOutwardNormal(face)).z > 0.001);
        visibleFaces.forEach(face => {
            TRIANGLE_POINTS.forEach((points, index) => {
                const projected = points.map(point => project3D(localFacePointTo3D(face, point)));
                polygons.push({
                    face,
                    index,
                    color: faces[face][index],
                    depth: projected.reduce((sum, point) => sum + point.z, 0) / projected.length,
                    points: projected
                });
            });
        });
        polygons.sort((a, b) => a.depth - b.depth);

        const labels = cornerLabels();

        solid.innerHTML = `
            <svg class="pyraminx-projection" viewBox="0 0 ${PYRAMINX_VIEWBOX.width} ${PYRAMINX_VIEWBOX.height}" aria-label="金字塔魔方">
                ${polygons.map(item => `
                    <polygon class="pyraminx-projection-sticker"
                        points="${projectedPolygonAttr(item.points)}"
                        style="--sticker-color:${item.color};--face-tint:${FACE_COLORS[item.face]}"></polygon>
                `).join('')}
                ${labels.map(item => `
                    <text class="pyraminx-projection-label"
                        x="${item.center.x.toFixed(2)}"
                        y="${item.center.y.toFixed(2)}"
                        style="--face-tint:${FACE_COLORS[item.face]}">${item.label}</text>
                `).join('')}
            </svg>
        `;
    }

    function renderFace(face) {
        const stickers = faces[face];
        const polygons = TRIANGLE_POINTS.map((points, index) => `
            <polygon class="pyraminx-sticker" points="${pointsToAttr(points)}" style="--sticker-color:${stickers[index]}"></polygon>
        `).join('');
        return `
            <div class="pyraminx-3d-face pyraminx-3d-face-${face.toLowerCase()}" style="--face-tint:${FACE_COLORS[face]}">
                <svg class="pyraminx-face-svg" viewBox="0 0 180 ${TRIANGLE_HEIGHT.toFixed(3)}" aria-label="${FACE_LABELS[face]}">
                    ${polygons}
                </svg>
                <b>${face}</b>
            </div>`;
    }

    function renderMoveControls() {
        return FACE_NAMES.map(face => {
            const buttons = [face, `${face}'`, `${face}2`].map(move => `
                <button class="pyraminx-move-chip" onclick="window.applyPyraminxMoveFromButton('${move.replace("'", "\\'")}')">${move}</button>
            `).join('');
            return `
                <div class="pyraminx-move-group" style="--face-color:${FACE_COLORS[face]}">
                    <div class="pyraminx-move-title">${face}<small>${FACE_LABELS[face]}</small></div>
                    <div class="pyraminx-move-actions">${buttons}</div>
                </div>`;
        }).join('');
    }

    function updateStats() {
        setText('pyraminx-history-count', String(rawHistoryLength));
        setText('pyraminx-reduced-count', String(history.length));
        setText('pyraminx-solutionsCount', lastSolution.length ? '1' : '0');
    }

    function updateStepPanel() {
        const panel = document.getElementById('pyraminx-step-panel');
        const counter = document.getElementById('pyraminx-step-counter');
        const move = document.getElementById('pyraminx-step-move');
        const progress = document.getElementById('pyraminx-step-progress');
        const prev = document.getElementById('pyraminx-step-prev');
        const next = document.getElementById('pyraminx-step-next');
        const current = document.getElementById('pyraminx-step-current-btn');
        if (!panel || !counter || !move || !progress) return;

        const total = lastSolution.length;
        if (!total) {
            panel.style.display = 'none';
            counter.textContent = '0 / 0';
            move.textContent = '等待求解';
            progress.style.width = '0%';
            if (prev) prev.disabled = true;
            if (next) next.disabled = true;
            if (current) current.disabled = true;
            return;
        }

        const done = solutionIndex >= total;
        panel.style.display = 'grid';
        counter.textContent = `${solutionIndex} / ${total}`;
        move.textContent = done ? '已完成' : `下一步：${lastSolution[solutionIndex]}`;
        progress.style.width = `${(solutionIndex / total) * 100}%`;
        if (prev) prev.disabled = solutionIndex <= 0;
        if (next) next.disabled = done;
        if (current) current.disabled = done;
    }

    function updateSolutionPanel() {
        const output = document.getElementById('pyraminx-solution-output');
        const time = document.getElementById('pyraminx-timeElapsed');
        if (time) time.textContent = String(solutionElapsed);
        updateStats();
        updateStepPanel();
        if (!output) return;
        if (!lastSolution.length) {
            output.textContent = '等待生成解法。';
        } else if (solutionIndex >= lastSolution.length) {
            output.textContent = '解法已执行完成。';
        } else {
            output.textContent = `下一步执行：${lastSolution[solutionIndex]}`;
        }
    }

    function setStatus(text) {
        setText('pyraminx-status', text);
    }

    function applyPyraminxRotation() {
        renderPyraminxView();
    }

    function bindPyraminxDrag() {
        const scene = document.getElementById('pyraminx-scene');
        if (!scene || scene.dataset.dragReady === 'true') return;
        scene.dataset.dragReady = 'true';

        let dragging = false;
        let startX = 0;
        let startY = 0;
        let startRotX = pyraminxRotX;
        let startRotY = pyraminxRotY;

        scene.addEventListener('pointerdown', event => {
            dragging = true;
            startX = event.clientX;
            startY = event.clientY;
            startRotX = pyraminxRotX;
            startRotY = pyraminxRotY;
            scene.classList.add('dragging');
            if (scene.setPointerCapture) scene.setPointerCapture(event.pointerId);
        });

        scene.addEventListener('pointermove', event => {
            if (!dragging) return;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            pyraminxRotY = startRotY - dx * 0.45;
            pyraminxRotX = Math.max(-170, Math.min(170, startRotX + dy * 0.45));
            applyPyraminxRotation();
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

    function renderPyraminx() {
        renderPyraminxView();
        updateSolutionPanel();
        setStatus(isSolved() ? '金字塔魔方处于还原态' : '金字塔魔方已扰乱，等待求解');
    }

    function getWorkspaceHTML() {
        return `
            <div id="jinzitamofang-workspace" class="space-workspace">
                <div class="control-panel card cyber-border space-control-panel">
                    <button class="cyber-button space-back-btn" onclick="window.backSpacePuzzle()"><span class="cyber-button__tag">← 返回空间类</span></button>
                    <h2 class="neon-title space-title" data-text="PYRAMINX">PYRAMINX</h2>
                    <div class="space-subtitle">金字塔魔方求解</div>

                    <textarea id="pyraminx-formula-input" class="space-formula-input" placeholder="输入扰乱公式，例如：U R U' L B2"></textarea>

                    <div class="space-action-grid">
                        <button class="cyber-button" onclick="window.resetPyraminx()"><span class="cyber-button__tag">重置魔方</span></button>
                        <button class="cyber-button" onclick="window.scramblePyraminx()"><span class="cyber-button__tag">随机扰乱</span></button>
                        <button class="cyber-button" onclick="window.applyPyraminxFormula()"><span class="cyber-button__tag">执行公式</span></button>
                        <button class="cyber-button cyber-glow" onclick="window.solvePyraminx()"><span class="cyber-button__tag">求解</span></button>
                    </div>

                    <div class="space-stats">
                        <div>解记录数: <span id="pyraminx-solutionsCount">0</span></div>
                        <div>算力耗时: <span id="pyraminx-timeElapsed">0</span> ms</div>
                        <div>历史步数: <span id="pyraminx-history-count">0</span></div>
                        <div>有效步数: <span id="pyraminx-reduced-count">0</span></div>
                    </div>

                    <div class="space-solution-card">
                        <div class="badge">解法步骤</div>
                        <div class="cube-step-panel pyraminx-step-panel" id="pyraminx-step-panel">
                            <div class="cube-step-reader">
                                <button class="cyber-button" id="pyraminx-step-prev" onclick="window.browsePyraminxSolution(-1)"><span class="cyber-button__tag">上一步</span></button>
                                <div class="cube-step-current">
                                    <div id="pyraminx-step-counter">0 / 0</div>
                                    <div id="pyraminx-step-move">等待求解</div>
                                </div>
                                <button class="cyber-button" id="pyraminx-step-next" onclick="window.browsePyraminxSolution(1)"><span class="cyber-button__tag">下一步</span></button>
                            </div>
                            <div class="cube-step-bar"><span id="pyraminx-step-progress"></span></div>
                            <button class="cyber-button cyber-glow" id="pyraminx-step-current-btn" onclick="window.executePyraminxStep()"><span class="cyber-button__tag">执行当前步</span></button>
                        </div>
                        <div class="result" id="pyraminx-solution-output">等待生成解法。</div>
                        <button class="cyber-button" onclick="window.executePyraminxSolution()"><span class="cyber-button__tag">执行全部解法</span></button>
                    </div>

                    <div class="instructions space-instructions">
                        <h3>系统法则:</h3>
                        <p>支持金字塔魔方基础记号：U L R B，可加 ' 或 2。</p>
                        <p>U L R B 分别绕四个角块转动两层，角尖不随转动改变。</p>
                        <p>求解器从当前状态直接搜索还原路径（双向 BFS），不依赖操作历史。</p>
                        <p>可用右侧转动面板单步操作，也可直接输入完整公式。</p>
                    </div>
                </div>

                <div class="grid-container card space-display-panel space-pyraminx-panel">
                    <div class="space-cube-hud">
                        <span id="pyraminx-status">金字塔魔方处于还原态</span>
                    </div>
                    <div class="pyraminx-scene" id="pyraminx-scene">
                        <div class="pyraminx-solid" id="pyraminx-solid"></div>
                    </div>
                    <div class="cube-drag-hint">拖动金字塔观察空间姿态</div>
                    <div class="cube-control-title">金字塔转动面板</div>
                    <div class="pyraminx-move-grid">${renderMoveControls()}</div>
                </div>
            </div>`;
    }

    function initPyraminx() {
        faces = createSolvedPyraminx();
        history = [];
        rawHistoryLength = 0;
        lastSolution = [];
        solutionIndex = 0;
        solutionElapsed = 0;
        renderPyraminx();
        bindPyraminxDrag();
    }

    function openPyraminxWorkspace() {
        const workspace = document.getElementById('jinzitamofang-workspace');
        if (!workspace) return;
        workspace.style.display = 'flex';
        renderPyraminx();
        bindPyraminxDrag();
    }

    window.spacePuzzleModules = (window.spacePuzzleModules || []).filter(module => module.id !== 'jinzitamofang');
    window.spacePuzzleModules.push({
        id: 'jinzitamofang',
        getListButton() {
            return '<button class="logic-btn" type="button" onclick="window.openSpacePuzzle(\'jinzitamofang\')">金字塔魔方</button>';
        },
        getWorkspaceHTML: getWorkspaceHTML,
        init: initPyraminx,
        open: openPyraminxWorkspace
    });

    window.resetPyraminx = function () {
        initPyraminx();
        const input = document.getElementById('pyraminx-formula-input');
        if (input) input.value = '';
    };

    window.scramblePyraminx = function () {
        faces = createSolvedPyraminx();
        history = [];
        rawHistoryLength = 0;
        lastSolution = [];
        solutionIndex = 0;
        solutionElapsed = 0;
        const moves = randomScramble();
        const input = document.getElementById('pyraminx-formula-input');
        if (input) input.value = moves.join(' ');
        moves.forEach(move => applyMove(move, { record: true, render: false }));
        renderPyraminx();
    };

    window.applyPyraminxFormula = function () {
        try {
            const input = document.getElementById('pyraminx-formula-input');
            const moves = parseFormula(input ? input.value : '');
            moves.forEach(move => applyMove(move, { record: true, render: false }));
            renderPyraminx();
        } catch (error) {
            setStatus(error.message);
        }
    };

    window.applyPyraminxMoveFromButton = function (move) {
        applyMove(move);
    };

    const PYRAMINX_SOLVER_MOVES = [];
    FACE_NAMES.forEach(face => ['', "'", '2'].forEach(suffix => PYRAMINX_SOLVER_MOVES.push(face + suffix)));
    const PYRAMINX_FACE_INDEX = { U: 0, L: 1, R: 2, B: 3 };
    const PYRAMINX_COLOR_TO_FACE = Object.fromEntries(FACE_NAMES.map(face => [FACE_COLORS[face], face]));
    const PYRAMINX_SOLVED_STATE = FACE_NAMES.map(face => face.repeat(9)).join('');

    function pyraminxStateKey(state = faces) {
        return FACE_NAMES.map(face => state[face].map(color => {
            const token = PYRAMINX_COLOR_TO_FACE[color];
            if (!token) throw new Error('无法识别金字塔魔方颜色');
            return token;
        }).join('')).join('');
    }

    function applySolverMove(state, move) {
        const face = move.charAt(0);
        const out = state.split('');
        const turns = move.endsWith("'") || move.endsWith('2') ? 2 : 1;
        for (let step = 0; step < turns; step++) {
            const snapshot = out.slice();
            MOVE_CYCLES[face].forEach(cycle => {
                cycle.forEach((source, index) => {
                    const target = cycle[(index + 1) % cycle.length];
                    out[PYRAMINX_FACE_INDEX[target[0]] * 9 + target[1]] = snapshot[PYRAMINX_FACE_INDEX[source[0]] * 9 + source[1]];
                });
            });
        }
        return out.join('');
    }

    function bfsPyraminx(state, maxDepth) {
        const dist = new Map([[state, 0]]);
        const parent = new Map();
        const pmove = new Map();
        let frontier = [state];
        for (let depth = 0; depth < maxDepth && frontier.length; depth++) {
            const next = [];
            for (const cur of frontier) {
                const lastMove = pmove.get(cur);
                for (const move of PYRAMINX_SOLVER_MOVES) {
                    if (lastMove && move.charAt(0) === lastMove.charAt(0)) continue;
                    const nxt = applySolverMove(cur, move);
                    if (dist.has(nxt)) continue;
                    dist.set(nxt, depth + 1);
                    parent.set(nxt, cur);
                    pmove.set(nxt, move);
                    next.push(nxt);
                }
            }
            frontier = next;
        }
        return { dist, parent, pmove };
    }

    let pyraminxSolvedTable = null;

    function solvePyraminxState(state) {
        if (!pyraminxSolvedTable) pyraminxSolvedTable = bfsPyraminx(PYRAMINX_SOLVED_STATE, 5);
        const fromStart = bfsPyraminx(state, 5);
        let meet = null;
        for (const candidate of fromStart.dist.keys()) {
            if (pyraminxSolvedTable.dist.has(candidate)) {
                meet = candidate;
                break;
            }
        }
        if (!meet) throw new Error('当前金字塔魔方状态超出求解范围');
        const first = [];
        let cur = meet;
        while (cur !== state) {
            first.push(fromStart.pmove.get(cur));
            cur = fromStart.parent.get(cur);
        }
        first.reverse();
        const second = [];
        cur = meet;
        while (cur !== PYRAMINX_SOLVED_STATE) {
            second.push(invertMove(pyraminxSolvedTable.pmove.get(cur)));
            cur = pyraminxSolvedTable.parent.get(cur);
        }
        return first.concat(second);
    }

    window.solvePyraminx = function () {
        const started = performance.now();
        if (isSolved()) {
            lastSolution = [];
            history = [];
            rawHistoryLength = 0;
            solutionIndex = 0;
        } else {
            try {
                lastSolution = normalizeMoveSequence(solvePyraminxState(pyraminxStateKey()));
            } catch (error) {
                lastSolution = [];
                solutionIndex = 0;
                solutionElapsed = Math.max(1, Math.round(performance.now() - started));
                updateSolutionPanel();
                setStatus(error.message);
                return;
            }
            solutionIndex = 0;
        }
        solutionElapsed = Math.max(1, Math.round(performance.now() - started));
        updateSolutionPanel();
        if (lastSolution.length) {
            setStatus(`已生成解法：共 ${lastSolution.length} 步，下一步执行 ${lastSolution[0]}`);
        } else {
            setStatus('无需求解，当前金字塔魔方已处于还原态');
        }
    };

    window.browsePyraminxSolution = function (delta) {
        if (!lastSolution.length) return;
        if (delta > 0) {
            if (solutionIndex >= lastSolution.length) return;
            applyMove(lastSolution[solutionIndex], { record: false, render: false });
            solutionIndex++;
        } else if (delta < 0) {
            if (solutionIndex <= 0) return;
            applyMove(invertMove(lastSolution[solutionIndex - 1]), { record: false, render: false });
            solutionIndex--;
        }
        renderPyraminx();
        if (solutionIndex >= lastSolution.length) {
            setStatus('解法已执行完成，魔方已还原');
        } else {
            setStatus(`下一步执行 ${lastSolution[solutionIndex]}`);
        }
    };

    window.executePyraminxStep = function () {
        window.browsePyraminxSolution(1);
    };

    window.executePyraminxSolution = function () {
        if (!lastSolution.length) window.solvePyraminx();
        if (!lastSolution.length) return;
        lastSolution.slice(solutionIndex).forEach(move => applyMove(move, { record: false, render: false }));
        solutionIndex = lastSolution.length;
        history = [];
        rawHistoryLength = 0;
        renderPyraminx();
    };
})();

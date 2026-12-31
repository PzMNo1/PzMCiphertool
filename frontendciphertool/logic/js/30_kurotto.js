/**
 * 30_kurotto.js — Kurotto 纯算法求解器
 * window.solveKurotto(puzzle) → { solutions, timeout }
 * puzzle = { rows, cols, clues: { "r,c": number } }
 *
 * 规则：
 *  - 线索格(白)的数字 = 与其正交相邻的所有黑格连通分量的大小之和
 *  - 线索格本身必须为白
 *  - 非线索格可黑可白
 */
window.solveKurotto = function (puzzle) {
    const { rows: R, cols: C, clues } = puzzle;
    const TIMEOUT = 3500, MAX = 100, t0 = performance.now();
    const N = R * C;
    let timedOut = false;

    // 解析线索
    const cp = []; // [{pos, val}]
    const isClue = new Uint8Array(N);
    for (const k in clues) {
        const [r, c] = k.split(',').map(Number);
        const p = r * C + c;
        cp.push({ pos: p, val: clues[k] });
        isClue[p] = 1;
    }
    cp.sort((a, b) => a.val - b.val || a.pos - b.pos);
    const neighbors = Array.from({ length: N }, (_, p) => {
        const r = p / C | 0, c = p % C, out = [];
        if (r > 0) out.push(p - C);
        if (r + 1 < R) out.push(p + C);
        if (c > 0) out.push(p - 1);
        if (c + 1 < C) out.push(p + 1);
        return out;
    });

    // 棋盘: -1=未定, 0=白, 1=黑
    const G = new Int8Array(N).fill(-1);
    for (const { pos } of cp) G[pos] = 0; // 线索格强制白
    const seenBlack = new Int32Array(N), seenPossible = new Int32Array(N);
    const blackQueue = new Int32Array(N), possibleQueue = new Int32Array(N);
    let visitStamp = 0;

    // A zero clue cannot touch any black component. Mark its neighbours white
    // before search so this exact local consequence is propagated once.
    for (const { pos, val } of cp) if (val === 0) {
        const r = pos / C | 0, c = pos % C;
        if (r > 0) G[pos - C] = 0;
        if (r + 1 < R) G[pos + C] = 0;
        if (c > 0) G[pos - 1] = 0;
        if (c + 1 < C) G[pos + 1] = 0;
    }

    // Analyze the black cells currently connected to a clue, plus the
    // non-white cells that could still join those components.
    function analyzeClue(ci) {
        const { pos, val } = cp[ci];
        const r0 = pos / C | 0, c0 = pos % C;
        const blackStamp = ++visitStamp;
        let blackHead = 0, blackTail = 0;
        const seedBlack = (p) => {
            if (p >= 0 && p < N && G[p] === 1 && seenBlack[p] !== blackStamp) {
                seenBlack[p] = blackStamp;
                blackQueue[blackTail++] = p;
            }
        };
        if (r0 > 0) seedBlack(pos - C);
        if (r0 + 1 < R) seedBlack(pos + C);
        if (c0 > 0) seedBlack(pos - 1);
        if (c0 + 1 < C) seedBlack(pos + 1);
        let count = 0;
        while (blackHead < blackTail) {
            const p = blackQueue[blackHead++];
            count++;
            if (count > val) return false;
            for (const q of neighbors[p]) {
                if (q >= 0 && G[q] === 1 && seenBlack[q] !== blackStamp) {
                    seenBlack[q] = blackStamp;
                    blackQueue[blackTail++] = q;
                }
            }
        }
        if (count > val) return null;
        if (count === val) return { pos, val, count, blackTail, possibleTail: 0 };

        // Upper-bound every non-white cell reachable through black/unknown
        // cells from the clue. Any such cell can join a component touching the
        // clue, so fewer than `val` reachable cells proves the clue impossible.
        const possibleStamp = ++visitStamp;
        let possibleHead = 0, possibleTail = 0;
        const seedPossible = (p) => {
            if (p >= 0 && p < N && G[p] !== 0 && seenPossible[p] !== possibleStamp) {
                seenPossible[p] = possibleStamp;
                possibleQueue[possibleTail++] = p;
            }
        };
        for (const next of neighbors[pos]) seedPossible(next);
        while (possibleHead < possibleTail) {
            for (const next of neighbors[possibleQueue[possibleHead++]]) seedPossible(next);
        }
        if (possibleTail < val || possibleTail === count) return null;
        return { pos, val, count, blackTail, possibleTail };
    }

    function propagate(trail) {
        let changed;
        do {
            changed = false;
            for (let ci = 0; ci < cp.length; ci++) {
                const state = analyzeClue(ci);
                if (!state) return false;
                if (state.count === state.val) {
                    // The required sum is already present. Every unknown cell
                    // touching one of these black components would add to it.
                    for (const next of neighbors[state.pos]) if (G[next] === -1) {
                        G[next] = 0;
                        trail.push(next);
                        changed = true;
                    }
                    for (let i = 0; i < state.blackTail; i++) {
                        for (const next of neighbors[blackQueue[i]]) if (G[next] === -1) {
                            G[next] = 0;
                            trail.push(next);
                            changed = true;
                        }
                    }
                } else if (state.possibleTail === state.val) {
                    // There is exactly enough possible area, so every cell in
                    // this reachable set must be black in any valid answer.
                    for (let i = 0; i < state.possibleTail; i++) {
                        const p = possibleQueue[i];
                        if (G[p] === -1) {
                            G[p] = 1;
                            trail.push(p);
                            changed = true;
                        }
                    }
                }
            }
        } while (changed);
        return true;
    }

    // 终局严格检查
    function strictCheck(ci) {
        const { pos, val } = cp[ci];
        const r0 = pos / C | 0, c0 = pos % C;
        const seen = new Uint8Array(N);
        let count = 0;
        const q = [];
        const tryAdd = (nr, nc) => {
            if (nr < 0 || nr >= R || nc < 0 || nc >= C) return;
            const np = nr * C + nc;
            if (G[np] === 1 && !seen[np]) { seen[np] = 1; q.push(np); }
        };
        tryAdd(r0 - 1, c0); tryAdd(r0 + 1, c0); tryAdd(r0, c0 - 1); tryAdd(r0, c0 + 1);
        let h = 0;
        while (h < q.length) {
            const p = q[h++]; count++;
            const pr = p / C | 0, pc = p % C;
            tryAdd(pr - 1, pc); tryAdd(pr + 1, pc); tryAdd(pr, pc - 1); tryAdd(pr, pc + 1);
        }
        return count === val;
    }

    const res = [];

    // Visit cells that participate in the most restrictive clue boundaries
    // first. This exposes clue contradictions before unrelated interior cells
    // multiply the search tree. The order is independent of generated answers.
    const order = Array.from({ length: N }, (_, p) => p);
    const priority = new Float64Array(N);
    const blackPriority = new Float64Array(N);
    for (const { pos, val } of cp) {
        if (val <= 0) continue;
        const r = pos / C | 0, c = pos % C, weight = 1 / val;
        for (const p of [r > 0 ? pos - C : -1, r + 1 < R ? pos + C : -1,
            c > 0 ? pos - 1 : -1, c + 1 < C ? pos + 1 : -1]) {
            if (p >= 0 && p < N && G[p] === -1) {
                priority[p] += weight;
                blackPriority[p] += val;
            }
        }
    }
    order.sort((a, b) => priority[b] - priority[a] || a - b);
    let nodes = 0;

    function solve(idx) {
        if (timedOut || res.length >= MAX) return;
        if ((++nodes & 255) === 0 && performance.now() - t0 > TIMEOUT) { timedOut = true; return; }

        const trail = [];
        if (!propagate(trail)) {
            for (let i = trail.length - 1; i >= 0; i--) G[trail[i]] = -1;
            return;
        }

        if (idx === N) {
            let valid = true;
            for (let i = 0; i < cp.length; i++) if (!strictCheck(i)) { valid = false; break; }
            if (valid) {
                const sol = [];
                for (let r = 0; r < R; r++) sol.push(Array.from(G.subarray(r * C, r * C + C)));
                res.push(sol);
            }
            for (let i = trail.length - 1; i >= 0; i--) G[trail[i]] = -1;
            return;
        }

        let nextIdx = idx;
        while (nextIdx < N && G[order[nextIdx]] !== -1) nextIdx++;
        if (nextIdx === N) {
            let valid = true;
            for (let i = 0; i < cp.length; i++) if (!strictCheck(i)) { valid = false; break; }
            if (valid) {
                const sol = [];
                for (let r = 0; r < R; r++) sol.push(Array.from(G.subarray(r * C, r * C + C)));
                res.push(sol);
            }
            for (let i = trail.length - 1; i >= 0; i--) G[trail[i]] = -1;
            return;
        }
        const pos = order[nextIdx];

        const firstValue = blackPriority[pos] >= 5 ? 1 : 0;
        for (let branch = 0; branch < 2; branch++) {
            G[pos] = branch === 0 ? firstValue : 1 - firstValue;
            solve(nextIdx + 1);
            G[pos] = -1;
            if (timedOut || res.length >= MAX) break;
        }
        for (let i = trail.length - 1; i >= 0; i--) G[trail[i]] = -1;
    }

    solve(0);
    return { solutions: res, timeout: timedOut };
};

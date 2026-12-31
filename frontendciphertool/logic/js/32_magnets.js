/* Magnets. Domino-domain propagation, exact line counts and MRV search. */
window.solveMagnets = function ({ rows: R, cols: C, hBorders: hB, vBorders: vB, topClues: tC, leftClues: lC, bottomClues: bC, rightClues: rC }) {
    const TM = 3500, MX = 100, t0 = performance.now(), N = R * C;
    let timeout = false, ticks = 0;
    const solutions = [], owner = new Int32Array(N).fill(-1), end = new Uint8Array(N), doms = [];
    const neighbors = Array.from({ length: N }, (_, i) => {
        const r = i / C | 0, c = i % C, out = [];
        if (r) out.push(i - C);
        if (r + 1 < R) out.push(i + C);
        if (c) out.push(i - 1);
        if (c + 1 < C) out.push(i + 1);
        return out;
    });
    for (let i = 0; i < N; i++) {
        if (owner[i] >= 0) continue;
        const id = doms.length, cells = [i]; owner[i] = id;
        for (let h = 0; h < cells.length; h++) {
            const p = cells[h], r = p / C | 0, c = p % C;
            for (const q of neighbors[p]) {
                const blocked = q === p - C ? hB[r - 1][c] : q === p + C ? hB[r][c] : q === p - 1 ? vB[r][c - 1] : vB[r][c];
                if (!blocked && owner[q] < 0) { owner[q] = id; cells.push(q); }
            }
        }
        if (cells.length !== 2) return { solutions: [], timeout: false };
        end[cells[1]] = 1; doms.push(cells);
    }
    const D = doms.length, poles = [[3, 3], [1, 2], [2, 1]];
    const arcs = Array.from({ length: D }, () => []);
    for (let a = 0; a < D; a++) {
        const touching = new Map();
        for (const p of doms[a]) for (const q of neighbors[p]) if (owner[q] !== a) {
            const b = owner[q];
            if (!touching.has(b)) touching.set(b, []);
            touching.get(b).push([end[p], end[q]]);
        }
        for (const [b, contacts] of touching) {
            const support = [0, 0, 0];
            for (let s = 0; s < 3; s++) for (let t = 0; t < 3; t++) {
                if (contacts.every(([x, y]) => poles[s][x] === 3 || poles[s][x] !== poles[t][y])) support[s] |= 1 << t;
            }
            arcs[a].push({ b, support });
        }
    }
    const lines = [];
    function addLine(cells, plus, minus) {
        plus = plus == null ? -1 : plus; minus = minus == null ? -1 : minus;
        if (plus < 0 && minus < 0) return;
        const ids = [...new Set(cells.map(p => owner[p]))];
        const entries = ids.map(id => {
            const counts = [[0, 0], [0, 0], [0, 0]];
            for (const p of cells) if (owner[p] === id) for (let s = 1; s < 3; s++) {
                const value = poles[s][end[p]];
                if (value < 3) counts[s][value - 1]++;
            }
            return { id, counts };
        });
        lines.push({ entries, targets: [plus, minus], base: cells.length + 1 });
    }
    for (let r = 0; r < R; r++) addLine(Array.from({ length: C }, (_, c) => r * C + c), lC?.[r], rC?.[r]);
    for (let c = 0; c < C; c++) addLine(Array.from({ length: R }, (_, r) => r * C + c), tC?.[c], bC?.[c]);
    const bits = [[], [0], [1], [0, 1], [2], [0, 2], [1, 2], [0, 1, 2]];
    function propagate(dom) {
        let changed;
        do {
            if ((++ticks & 127) === 0 && performance.now() - t0 > TM) { timeout = true; return false; }
            changed = false;
            for (let a = 0; a < D; a++) for (const { b, support } of arcs[a]) {
                let mask = 0;
                for (const s of bits[dom[a]]) if (support[s] & dom[b]) mask |= 1 << s;
                if (!mask) return false;
                if (mask !== dom[a]) { dom[a] = mask; changed = true; }
            }
            for (const { entries, targets, base } of lines) {
                for (let color = 0; color < 2; color++) {
                    const target = targets[color];
                    if (target < 0) continue;
                    let lo = 0, hi = 0;
                    const bounds = entries.map(({ id, counts }) => {
                        let mn = 2, mx = 0;
                        for (const s of bits[dom[id]]) { mn = Math.min(mn, counts[s][color]); mx = Math.max(mx, counts[s][color]); }
                        lo += mn; hi += mx; return [mn, mx];
                    });
                    if (target < lo || target > hi) return false;
                    for (let k = 0; k < entries.length; k++) {
                        const { id, counts } = entries[k]; let mask = 0;
                        for (const s of bits[dom[id]]) {
                            const val = counts[s][color];
                            if (lo - bounds[k][0] + val <= target && hi - bounds[k][1] + val >= target) mask |= 1 << s;
                        }
                        if (!mask) return false;
                        if (mask !== dom[id]) { dom[id] = mask; changed = true; }
                    }
                }
                if (targets[0] < 0 || targets[1] < 0) continue;
                // Both pole counts constrain the same domino choices. Prefix
                // and suffix sums retain their correlation, including parity.
                const K = entries.length, prefix = [new Set([0])], suffix = Array(K + 1);
                function extend(previous, entry) {
                    const next = new Set();
                    for (const x of previous) for (const s of bits[dom[entry.id]]) {
                        const a = (x / base | 0) + entry.counts[s][0], b = x % base + entry.counts[s][1];
                        if (a <= targets[0] && b <= targets[1]) next.add(a * base + b);
                    }
                    return next;
                }
                for (let k = 0; k < K; k++) prefix.push(extend(prefix[k], entries[k]));
                if (!prefix[K].has(targets[0] * base + targets[1])) return false;
                suffix[K] = new Set([0]);
                for (let k = K - 1; k >= 0; k--) suffix[k] = extend(suffix[k + 1], entries[k]);
                for (let k = 0; k < K; k++) {
                    const { id, counts } = entries[k]; let mask = 0;
                    for (const s of bits[dom[id]]) for (const x of prefix[k]) {
                        const a = targets[0] - counts[s][0] - (x / base | 0), b = targets[1] - counts[s][1] - x % base;
                        if (a >= 0 && b >= 0 && suffix[k + 1].has(a * base + b)) { mask |= 1 << s; break; }
                    }
                    if (!mask) return false;
                    if (mask !== dom[id]) { dom[id] = mask; changed = true; }
                }
            }
        } while (changed);
        return true;
    }
    function search(dom) {
        if (timeout || solutions.length >= MX || !propagate(dom)) return;
        let best = -1, score = -1;
        for (let a = 0; a < D; a++) if (bits[dom[a]].length > 1) {
            const value = 100 * (3 - bits[dom[a]].length) + arcs[a].length;
            if (value > score) { best = a; score = value; }
        }
        if (best < 0) {
            const grid = Array.from({ length: R }, () => Array(C));
            for (let a = 0; a < D; a++) for (let k = 0; k < 2; k++) { const p = doms[a][k]; grid[p / C | 0][p % C] = poles[bits[dom[a]][0]][k]; }
            solutions.push(grid); return;
        }
        for (const s of bits[dom[best]]) {
            const child = dom.slice(); child[best] = 1 << s; search(child);
            if (timeout || solutions.length >= MX) return;
        }
    }
    search(new Uint8Array(D).fill(7));
    return { solutions, timeout };
};

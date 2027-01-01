/* 38_ncells.js — window.solveNcells({rows,cols,regionSize,clues}) → {solutions,timeout}
 * clues = {"r,c": number}  number = count of orthogonal neighbors in a DIFFERENT region
 * solution = borders {hB: bool[R-1][C], vB: bool[R][C-1]}  (true = border between regions)
 *
 * Search: exact cover over locally valid region candidates.
 *
 * A region candidate is a connected set of regionSize cells. For a clue cell p
 * inside a candidate C, the number of p's orthogonal neighbors that lie in a
 * DIFFERENT region is exactly degree(p) - |neighbors(p) ∩ C|: every neighbor
 * outside C must belong to some other region. That condition depends only on C,
 * so all connected candidates are generated level by level, filtered by their
 * local clues, and the board is exact-covered by dynamic-MRV backtracking.
 *
 * This is complete for arbitrary connected regions, including U-shaped and
 * Hamiltonian-path regions that the old row-major "join an already adjacent
 * region" search could not represent. Timeout and solution limits are unchanged.
 */
window.solveNcells = function ({ rows: R, cols: C, regionSize: RS, clues }) {
    const TM = 3500, MX = 20, t0 = performance.now(), N = R * C;
    let out = false;
    if (!Number.isInteger(RS) || RS <= 0 || N % RS !== 0) return { solutions: [], timeout: false };

    // Orthogonal adjacency.
    const nb = Array.from({ length: N }, () => []);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const p = r * C + c;
        if (r > 0) nb[p].push(p - C);
        if (r < R - 1) nb[p].push(p + C);
        if (c > 0) nb[p].push(p - 1);
        if (c < C - 1) nb[p].push(p + 1);
    }

    // req[p] = number of p's neighbors that must be in the SAME region, or -1
    // if p has no clue. A clue value outside 0..degree(p) is unsatisfiable.
    const req = new Int8Array(N).fill(-1);
    for (const k in (clues || {})) {
        const m = /^(\d+),(\d+)$/.exec(k);
        if (!m) continue;
        const r = Number(m[1]), c = Number(m[2]);
        if (r >= R || c >= C) continue;
        const v = clues[k];
        const p = r * C + c;
        if (!Number.isInteger(v) || v < 0 || v > nb[p].length) return { solutions: [], timeout: false };
        req[p] = nb[p].length - v;
    }
    for (let p = 0; p < N; p++) if (req[p] > RS - 1) return { solutions: [], timeout: false };

    // A partial set of k cells can be completed to a valid region only if each
    // clue cell already in it has not exceeded its required same-region
    // neighbors and can still reach that number with the remaining cells.
    function clueFeasible(cells, k) {
        for (let i = 0; i < cells.length; i++) {
            const p = cells[i];
            if (req[p] < 0) continue;
            let inc = 0;
            for (const q of nb[p]) if (cells.includes(q)) inc++;
            if (inc > req[p]) return false;
            if (inc + (RS - k) < req[p]) return false;
        }
        return true;
    }

    // Generate all connected regionSize-cell subsets that satisfy the clue
    // conditions of the clue cells they contain. Subsets are grown from their
    // minimum-index cell; a subset is stored once per size level.
    let work = 0;
    function timedOutDuringBuild() {
        if ((++work & 1023) === 0 && performance.now() - t0 > TM) { out = true; return true; }
        return false;
    }
    let candidates;
    if (RS === 1) {
        candidates = [];
        for (let p = 0; p < N; p++) {
            if (timedOutDuringBuild()) return { solutions: [], timeout: true };
            if (clueFeasible([p], 1)) candidates.push([p]);
        }
    } else {
        let level = new Map();
        for (let p = 0; p < N; p++) {
            if (timedOutDuringBuild()) return { solutions: [], timeout: true };
            if (clueFeasible([p], 1)) level.set(String(p), [p]);
        }
        for (let k = 1; k < RS && level.size; k++) {
            const next = new Map();
            for (const cells of level.values()) {
                const min = cells[0];
                for (let i = 0; i < cells.length; i++) {
                    const x = cells[i];
                    for (const q of nb[x]) {
                        if (q <= min || cells.includes(q)) continue;
                        const nc = cells.slice();
                        nc.push(q);
                        nc.sort((a, b) => a - b);
                        const key = nc.join(',');
                        if (next.has(key)) continue;
                        if (timedOutDuringBuild()) return { solutions: [], timeout: true };
                        if (!clueFeasible(nc, k + 1)) continue;
                        next.set(key, nc);
                    }
                }
            }
            level = next;
        }
        if (out) return { solutions: [], timeout: true };
        candidates = [...level.values()];
    }
    if (out) return { solutions: [], timeout: true };
    if (candidates.length < N / RS) return { solutions: [], timeout: false };

    const candAt = Array.from({ length: N }, () => []);
    for (let ci = 0; ci < candidates.length; ci++) {
        for (const p of candidates[ci]) candAt[p].push(ci);
    }
    for (let p = 0; p < N; p++) if (!candAt[p].length) return { solutions: [], timeout: false };

    const used = new Uint8Array(N);
    const reg = new Int16Array(N).fill(-1);
    const res = [];
    let nodes = 0;

    function compatible(ci) {
        for (const p of candidates[ci]) if (used[p]) return false;
        return true;
    }
    function makeSolution() {
        const hB = [], vB = [];
        for (let r = 0; r < R - 1; r++) {
            const row = [];
            for (let c = 0; c < C; c++) row.push(reg[r * C + c] !== reg[(r + 1) * C + c]);
            hB.push(row);
        }
        for (let r = 0; r < R; r++) {
            const row = [];
            for (let c = 0; c < C - 1; c++) row.push(reg[r * C + c] !== reg[r * C + c + 1]);
            vB.push(row);
        }
        return { hB, vB };
    }

    function search() {
        if (out || res.length >= MX) return;
        if ((++nodes & 63) === 0 && performance.now() - t0 > TM) { out = true; return; }
        let best = -1, bestList = null, bestCount = Infinity;
        for (let p = 0; p < N; p++) {
            if (used[p]) continue;
            const list = [];
            for (const ci of candAt[p]) if (compatible(ci)) list.push(ci);
            if (!list.length) return;
            if (list.length < bestCount) {
                bestCount = list.length;
                best = p;
                bestList = list;
                if (bestCount === 1) break;
            }
        }
        if (best < 0) { res.push(makeSolution()); return; }
        for (const ci of bestList) {
            const cells = candidates[ci];
            for (const p of cells) { used[p] = 1; reg[p] = ci; }
            search();
            for (const p of cells) { used[p] = 0; reg[p] = -1; }
            if (out || res.length >= MX) return;
        }
    }

    search();
    return { solutions: res, timeout: out };
};

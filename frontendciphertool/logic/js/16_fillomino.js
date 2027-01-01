/* logic/js/16_fillomino.js — Fillomino Solver v4 (IIFE, DOM-free, optimised) */
(function () {
    'use strict';

    window.solveFillomino = function (puzzle) {
        const R = puzzle.R || puzzle.rows;
        const C = puzzle.C || puzzle.cols;
        const N = R * C;
        const gridData = puzzle.grid;
        const startTime = performance.now();
        const TIMEOUT_MS = 5000;
        const deadline = startTime + TIMEOUT_MS;

        const MAX_SOLUTIONS = 5;
        let timedOut = false;
        const grid = new Int32Array(N);
        const fixed = new Uint8Array(N);

        for (let r = 0; r < R; r++) {
            for (let c = 0; c < C; c++) {
                const v = gridData[r][c].value;
                if (v !== null && v > 0) {
                    const i = r * C + c;
                    grid[i] = v;
                    fixed[i] = 1;
                }
            }
        }
        const maxVal = N;
        // Values present in clues are overwhelmingly the useful candidates. Keep
        // the complete 1..N domain for rule completeness, but try clue sizes first
        // so row-major search reaches a valid partition without exploring large
        // impossible sizes at every blank cell.
        const clueValues = [];
        const clueSeen = new Uint8Array(maxVal + 1);
        for (let i = 0; i < N; i++) {
            const v = gridData[(i / C) | 0][i % C].value;
            if (Number.isInteger(v) && v > 0 && v <= maxVal && !clueSeen[v]) {
                clueSeen[v] = 1;
                clueValues.push(v);
            }
        }
        clueValues.sort((a, b) => a - b);
        const valueOrder = clueValues.slice();
        for (let v = 1; v <= maxVal; v++) if (!clueSeen[v]) valueOrder.push(v);
        let domainSize = clueValues.length;
        const clueCellsByValue = new Map();
        for (let i = 0; i < N; i++) if (fixed[i]) {
            const value = grid[i];
            if (!clueCellsByValue.has(value)) clueCellsByValue.set(value, []);
            clueCellsByValue.get(value).push(i);
        }
        const minimumCluedArea = clueValues.reduce((sum, value) => sum + value, 0);
        const forcedSingleRegionValues = [...clueCellsByValue.keys()]
            .filter((value) => minimumCluedArea + value > N);
        const adj = new Array(N);
        for (let i = 0; i < N; i++) {
            const r = (i / C) | 0, c2 = i % C, a = [];
            if (r > 0) a.push(i - C);
            if (c2 < C - 1) a.push(i + 1);
            if (r < R - 1) a.push(i + C);
            if (c2 > 0) a.push(i - 1);
            adj[i] = a;
        }
        const par = new Int32Array(N).fill(-1);

        function find(x) { while (par[x] >= 0) x = par[x]; return x; }

        function unionRec(a, b) {
            let ra = find(a), rb = find(b);
            if (ra === rb) return null;
            if (par[ra] > par[rb]) { const t = ra; ra = rb; rb = t; }
            const oa = par[ra], ob = par[rb];
            par[ra] += par[rb];
            par[rb] = ra;
            return [rb, ra, ob, oa];
        }

        function undoUnion(rec) {
            par[rec[1]] = rec[3];
            par[rec[0]] = rec[2];
        }
        const vis = new Int32Array(N);
        let gen = 0;
        function canReachSize(startCell, targetVal, curSize) {
            if (curSize > targetVal) return false;
            if (curSize === targetVal) return true;
            const needed = targetVal - curSize;
            const rootId = find(startCell);
            const g = ++gen;
            const comp = [startCell];
            vis[startCell] = g;
            let ci = 0;
            while (ci < comp.length) {
                const nb = adj[comp[ci++]];
                for (let k = 0, kl = nb.length; k < kl; k++) {
                    const ni = nb[k];
                    if (vis[ni] === g) continue;
                    if (grid[ni] === targetVal && find(ni) === rootId) {
                        vis[ni] = g;
                        comp.push(ni);
                    }
                }
            }
            let count = 0;
            const q = [];

            // Seed from component boundary
            for (let i = 0, il = comp.length; i < il; i++) {
                const nb = adj[comp[i]];
                for (let k = 0, kl = nb.length; k < kl; k++) {
                    const ni = nb[k];
                    if (vis[ni] === g) continue;
                    vis[ni] = g;
                    const nv = grid[ni];
                    if (nv === 0 || (nv === targetVal)) {
                        if (++count >= needed) return true;
                        q.push(ni);
                    }
                }
            }
            let head = 0;
            while (head < q.length) {
                const nb = adj[q[head++]];
                for (let k = 0, kl = nb.length; k < kl; k++) {
                    const ni = nb[k];
                    if (vis[ni] === g) continue;
                    vis[ni] = g;
                    const nv = grid[ni];
                    if (nv === 0 || nv === targetVal) {
                        if (++count >= needed) return true;
                        q.push(ni);
                    }
                }
            }
            return false;
        }

        // Every distinct clue value needs at least one region of that size.
        // If adding a second region of value v would exceed the board area,
        // all clues marked v must stay connected through cells still available
        // to that region. This is a sound global area bound.
        function forcedCluesReachable() {
            for (const value of forcedSingleRegionValues) {
                const targets = clueCellsByValue.get(value);
                if (targets.length < 2) continue;
                const seen = new Uint8Array(N), queue = [targets[0]];
                seen[targets[0]] = 1;
                for (let head = 0; head < queue.length; head++) {
                    for (const next of adj[queue[head]]) {
                        if (seen[next] || (grid[next] !== 0 && grid[next] !== value)) continue;
                        seen[next] = 1;
                        queue.push(next);
                    }
                }
                for (let i = 1; i < targets.length; i++) if (!seen[targets[i]]) return false;
            }
            return true;
        }

        /* ── solutions ── */
        const solutions = [];
        let ticks = 0;

        /* ── main backtracker ── */
        function solve(idx, outside = false) {
            if (solutions.length >= MAX_SOLUTIONS || timedOut) return;
            if ((++ticks & 4095) === 0 && performance.now() > deadline) {
                timedOut = true; return;
            }

            if (idx === N) {
                if (domainSize > clueValues.length && !outside) return; // Already visited in the first pass.
                for (let i = 0; i < N; i++) {
                    if (par[i] < 0 && -par[i] !== grid[i]) return;
                }
                const sol = [];
                for (let r = 0; r < R; r++) {
                    const row = new Array(C);
                    for (let c2 = 0; c2 < C; c2++) row[c2] = grid[r * C + c2];
                    sol.push(row);
                }
                solutions.push(sol);
                return;
            }

            const r = (idx / C) | 0, c = idx % C;

            /* ── build candidates ── */
            let candidates;
            if (fixed[idx]) {
                candidates = [grid[idx]];
            } else {
                // Check ALL 4 neighbours for complete-group exclusion
                const excluded = new Uint8Array(maxVal + 1);
                const preferred = [];
                const prefSeen = new Uint8Array(maxVal + 1);
                const nb = adj[idx];
                for (let k = 0, kl = nb.length; k < kl; k++) {
                    const ni = nb[k];
                    const nv = grid[ni];
                    if (nv <= 0 || nv > maxVal) continue;

                    const root = find(ni);
                    const sz = -par[root];
                    if (sz >= nv) {
                        excluded[nv] = 1;
                    } else if (!excluded[nv] && !prefSeen[nv]) {
                        prefSeen[nv] = 1;
                        preferred.push(nv);
                    }
                }

                candidates = [];
                for (let i = 0; i < preferred.length; i++) {
                    if (!excluded[preferred[i]]) candidates.push(preferred[i]);
                }

                // In a later domain pass, put the newly admitted size first.
                // A solution is emitted in that pass only if it uses this
                // size, so branching on it early avoids repeating large
                // searches that can only be discarded at the leaf.
                const newlyAdmitted = domainSize > clueValues.length
                    ? valueOrder[domainSize - 1] : 0;
                if (newlyAdmitted > 0 && !excluded[newlyAdmitted] && !prefSeen[newlyAdmitted]) {
                    candidates.push(newlyAdmitted);
                    prefSeen[newlyAdmitted] = 1;
                }

                for (let oi = 0; oi < domainSize; oi++) {
                    const v = valueOrder[oi];
                    if (!excluded[v] && !prefSeen[v]) candidates.push(v);
                }
            }

            for (let ci = 0, cl = candidates.length; ci < cl; ci++) {
                const val = candidates[ci];

                grid[idx] = val;
                par[idx] = -1;

                const undos = [];
                let valid = true;

                /* union with same-value above */
                if (r > 0 && grid[idx - C] === val) {
                    const rec = unionRec(idx, idx - C);
                    if (rec) undos.push(rec);
                    if (-par[find(idx)] > val) valid = false;
                }
                /* union with same-value left */
                if (valid && c > 0 && grid[idx - 1] === val) {
                    const rec = unionRec(idx, idx - 1);
                    if (rec) undos.push(rec);
                    if (-par[find(idx)] > val) valid = false;
                }

                /* current component reachability */
                if (valid) {
                    const root = find(idx);
                    const sz = -par[root];
                    if (sz > val) valid = false;
                    else if (sz < val && !canReachSize(idx, val, sz)) valid = false;
                }

                /* above component (different value) sealed? */
                if (valid && r > 0 && grid[idx - C] > 0 && grid[idx - C] !== val) {
                    const upRoot = find(idx - C);
                    const upSz = -par[upRoot];
                    const upVal = grid[idx - C];
                    if (upSz > upVal) valid = false;
                    else if (upSz < upVal && !canReachSize(idx - C, upVal, upSz)) valid = false;
                }

                /* left component (different value) sealed? */
                if (valid && c > 0 && grid[idx - 1] > 0 && grid[idx - 1] !== val) {
                    const leftRoot = find(idx - 1);
                    let skip = false;
                    if (r > 0 && grid[idx - C] > 0 && grid[idx - C] !== val && find(idx - C) === leftRoot) skip = true;
                    if (!skip) {
                        const lSz = -par[leftRoot];
                        const lVal = grid[idx - 1];
                        if (lSz > lVal) valid = false;
                        else if (lSz < lVal && !canReachSize(idx - 1, lVal, lSz)) valid = false;
                    }
                }

                if (valid && !forcedCluesReachable()) valid = false;

                if (valid) solve(idx + 1, outside || val === valueOrder[domainSize - 1]);

                for (let u = undos.length - 1; u >= 0; u--) undoUnion(undos[u]);
                if (!fixed[idx]) grid[idx] = 0;
                par[idx] = -1;

                if (solutions.length >= MAX_SOLUTIONS || timedOut) return;
            }
        }

        function canRepresentArea(area, values) {
            if (area < 0) return false;
            const reachable = new Uint8Array(area + 1);
            reachable[0] = 1;
            for (let total = 1; total <= area; total++) {
                for (let i = 0; i < values.length; i++) {
                    const value = values[i];
                    if (value <= total && reachable[total - value]) {
                        reachable[total] = 1;
                        break;
                    }
                }
            }
            return Boolean(reachable[area]);
        }

        // Try the clue sizes first. Each later pass introduces one additional
        // size and emits only partitions that use it. A small unbounded
        // knapsack check skips domains that cannot cover the area left after
        // one required region of every clue size. All passes share the same
        // clock and solution budget, and together cover every valid size.
        for (; domainSize <= valueOrder.length; domainSize++) {
            const residual = N - minimumCluedArea;
            if (domainSize === clueValues.length) {
                if (!canRepresentArea(residual, clueValues)) continue;
            } else {
                const newest = valueOrder[domainSize - 1];
                if (!canRepresentArea(residual - newest, valueOrder.slice(0, domainSize))) continue;
            }
            solve(0);
            if (solutions.length >= MAX_SOLUTIONS || timedOut) break;
        }
        return { solutions, timeout: timedOut };
    };
})();

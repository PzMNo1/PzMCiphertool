// Yajilin solver. Each non-clue cell is shaded or has exactly two loop edges.
window.solveYajilin = function (puzzle) {
    const { rows: R, cols: C, clues } = puzzle;
    const TL = 3500, MX = 20, t0 = performance.now(), N = R * C;
    let timeout = false;
    const res = [], isClue = new Uint8Array(N), cls = [];
    const bits = [1, 2, 4, 8], opposite = [4, 8, 1, 2], SHADE = 16;
    const neighbors = Array.from({ length: N }, (_, p) => {
        const r = (p / C) | 0, c = p % C;
        return [r ? p - C : -1, c + 1 < C ? p + 1 : -1, r + 1 < R ? p + C : -1, c ? p - 1 : -1];
    });
    for (const key in clues) {
        const [r, c] = key.split(',').map(Number), p = r * C + c;
        const { val, dir } = clues[key] || {}, seen = [];
        if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= R || c < 0 || c >= C ||
            key !== `${r},${c}` || !Number.isInteger(val) || val < 0 || !['u', 'r', 'd', 'l'].includes(dir)) {
            return { solutions: res, timeout: false };
        }
        isClue[p] = 1;
        const d = { u: 0, r: 1, d: 2, l: 3 }[dir];
        for (let q = neighbors[p][d]; q >= 0; q = neighbors[q][d]) seen.push(q);
        cls.push({ val, seen });
    }
    const initial = neighbors.map((ns, p) => isClue[p] ? [0] : [SHADE, ...[3, 5, 6, 9, 10, 12].filter(m =>
        ns.every((q, d) => !(m & bits[d]) || (q >= 0 && !isClue[q])))]);

    function expired() {
        if (performance.now() - t0 > TL) timeout = true;
        return timeout;
    }
    function propagate(domains) {
        let changed = true;
        while (changed) {
            if (expired()) return false;
            changed = false;
            function retain(p, predicate) {
                const ds = domains[p].filter(predicate);
                if (ds.length !== domains[p].length) { domains[p] = ds; changed = true; }
                return ds.length > 0;
            }
            for (let p = 0; p < N; p++) for (let d = 0; d < 4; d++) {
                const q = neighbors[p][d];
                if (q < 0) continue;
                const on = domains[q].some(s => s & opposite[d]);
                const off = domains[q].some(s => !(s & opposite[d]));
                const unshaded = domains[q].some(s => s !== SHADE);
                if (!retain(p, s => (s === SHADE ? unshaded : true) && (s & bits[d] ? on : off))) return false;
            }
            for (const { val, seen } of cls) {
                let lo = 0, hi = 0;
                for (const p of seen) {
                    if (domains[p].length === 1 && domains[p][0] === SHADE) lo++;
                    if (domains[p].includes(SHADE)) hi++;
                }
                if (lo > val || hi < val) return false;
                for (const p of seen) {
                    if (domains[p].length === 1 || !domains[p].includes(SHADE)) continue;
                    if (lo === val && !retain(p, s => s !== SHADE)) return false;
                    if (hi === val && !retain(p, s => s === SHADE)) return false;
                }
            }
            // The chosen degree-two cells must all fit in one connected
            // component of the graph of edges that can still be selected.
            const seen = new Uint8Array(N), groups = [], mandatory = [];
            for (let start = 0; start < N; start++) {
                if (seen[start] || !domains[start].some(s => s > 0 && s < SHADE)) continue;
                const group = [start]; seen[start] = 1;
                let forced = false;
                for (let h = 0; h < group.length; h++) {
                    const p = group[h];
                    if (!domains[p].includes(SHADE)) forced = true;
                    for (let d = 0; d < 4; d++) {
                        const q = neighbors[p][d];
                        if (q < 0 || seen[q] || !domains[p].some(s => s & bits[d]) || !domains[q].some(s => s & opposite[d])) continue;
                        seen[q] = 1; group.push(q);
                    }
                }
                groups.push(group);
                if (forced) mandatory.push(group);
            }
            if (!groups.length || mandatory.length > 1) return false;
            for (const group of groups) if (group.length < 4 || (mandatory.length && group !== mandatory[0])) {
                for (const p of group) if (!retain(p, s => s === SHADE)) return false;
            }
        }
        return true;
    }
    function record(domains) {
        const state = domains.map(ds => ds[0]);
        const loop = state.map((s, p) => s > 0 && s < SHADE ? p : -1).filter(p => p >= 0);
        if (loop.length < 4) return;
        const seen = new Set([loop[0]]), queue = [loop[0]];
        for (let h = 0; h < queue.length; h++) {
            const p = queue[h];
            for (let d = 0; d < 4; d++) if (state[p] & bits[d]) {
                const q = neighbors[p][d];
                if (!seen.has(q)) { seen.add(q); queue.push(q); }
            }
        }
        if (seen.size !== loop.length) return;
        res.push({
            shaded: Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => state[r * C + c] === SHADE)),
            h: Array.from({ length: R }, (_, r) => Array.from({ length: C - 1 }, (_, c) => Boolean(state[r * C + c] & 2))),
            v: Array.from({ length: R - 1 }, (_, r) => Array.from({ length: C }, (_, c) => Boolean(state[r * C + c] & 4))),
        });
    }
    function search(domains) {
        if (timeout || res.length >= MX || !propagate(domains)) return;
        let best = -1, size = Infinity;
        for (let p = 0; p < N; p++) if (domains[p].length > 1 && domains[p].length < size) { best = p; size = domains[p].length; }
        if (best < 0) { record(domains); return; }
        for (const s of domains[best]) {
            const child = domains.slice(); child[best] = [s]; search(child);
            if (timeout || res.length >= MX) return;
        }
    }
    search(initial);
    return { solutions: res, timeout };
};

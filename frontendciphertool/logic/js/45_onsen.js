window.solveOnsen = function (puzzle) {
    const { rows: R, cols: C, clues, rooms } = puzzle;
    const TL = 3500, MX = 20, t0 = performance.now(), N = R * C;
    const clist = Object.entries(clues).map(([key, v], i) => {
        const [r, c] = key.split(',').map(Number);
        return { p: r * C + c, v, id: i + 1 };
    });
    const K = clist.length, res = [];
    if (!K) return { solutions: res, timeout: false };
    const roomOf = new Int32Array(N), clueAt = new Int32Array(N);
    rooms.forEach((room, i) => room.forEach(p => roomOf[p] = i));
    clist.forEach(cl => clueAt[cl.p] = cl.id);
    const bits = [1, 2, 4, 8], opposite = [4, 8, 1, 2];
    const neighbors = Array.from({ length: N }, (_, p) => {
        const r = (p / C) | 0, c = p % C;
        return [r ? p - C : -1, c + 1 < C ? p + 1 : -1, r + 1 < R ? p + C : -1, c ? p - 1 : -1];
    });
    const cross = neighbors.map((ns, p) => ns.reduce((m, q, d) => q >= 0 && roomOf[q] !== roomOf[p] ? m | bits[d] : m, 0));
    const popcount = m => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
    const label = s => s >> 4;
    const initial = neighbors.map((ns, p) => {
        const ds = clueAt[p] ? [] : [0];
        for (let k = 1; k <= K; k++) {
            if (clueAt[p] && clueAt[p] !== k) continue;
            for (const m of [3, 5, 6, 9, 10, 12]) {
                if (ns.some((q, d) => q < 0 && (m & bits[d]))) continue;
                ds.push((k << 4) | m);
            }
        }
        return ds;
    });
    let out = false;
    function expired() {
        if (performance.now() - t0 > TL) out = true;
        return out;
    }

    // Every cell chooses unused or a pair of edges carrying one loop label.
    // Arc consistency enforces reciprocal edges and matching loop labels.
    function propagate(domains) {
        let changed = true;
        while (changed) {
            if (expired()) return false;
            changed = false;
            function retain(p, predicate) {
                const next = domains[p].filter(predicate);
                if (next.length !== domains[p].length) { domains[p] = next; changed = true; }
                return next.length > 0;
            }
            for (let p = 0; p < N; p++) {
                for (let d = 0; d < 4; d++) {
                    const q = neighbors[p][d];
                    if (q < 0) continue;
                    let off = false;
                    const on = new Set();
                    for (const s of domains[q]) {
                        if (s & opposite[d]) on.add(label(s));
                        else off = true;
                    }
                    if (!retain(p, s => s & bits[d] ? on.has(label(s)) : off)) return false;
                }
            }
            for (const room of rooms) for (let k = 1; k <= K; k++) {
                // A loop occupies exactly its clue value in EVERY room.
                // Its room segment has exactly two boundary edges when there
                // is more than one room. Interval bounds are necessary even
                // while the cell and edge choices are still undecided.
                for (let mode = 0; mode < (rooms.length > 1 ? 2 : 1); mode++) {
                    const target = mode ? 2 : clist[k - 1].v;
                    const contribution = (p, s) => label(s) === k ? (mode ? popcount(s & cross[p]) : 1) : 0;
                    const mins = [], maxs = [];
                    let lo = 0, hi = 0;
                    for (const p of room) {
                        let a = 3, b = 0;
                        for (const s of domains[p]) { const v = contribution(p, s); a = Math.min(a, v); b = Math.max(b, v); }
                        mins.push(a); maxs.push(b); lo += a; hi += b;
                    }
                    if (lo > target || hi < target) return false;
                    for (let i = 0; i < room.length; i++) {
                        const p = room[i];
                        if (!retain(p, s => {
                            const v = contribution(p, s);
                            return lo - mins[i] + v <= target && hi - maxs[i] + v >= target;
                        })) return false;
                    }
                }
            }
            // Potential-edge connectivity is a necessary condition for a
            // single loop and for its contiguous segment inside each room.
            // A room component smaller than the required segment is unusable.
            for (let k = 1; k <= K; k++) {
                const allowed = domains.map(ds => ds.some(s => label(s) === k));
                const forced = domains.map(ds => ds.every(s => label(s) === k));
                function components(cells, inRoom) {
                    const members = new Set(cells), seen = new Set();
                    const groups = [];
                    for (const start of cells) {
                        if (!allowed[start] || seen.has(start)) continue;
                        const group = [start]; seen.add(start);
                        for (let h = 0; h < group.length; h++) {
                            const p = group[h];
                            for (let d = 0; d < 4; d++) {
                                const q = neighbors[p][d];
                                if (!members.has(q) || !allowed[q] || seen.has(q)) continue;
                                if (!domains[p].some(s => label(s) === k && (s & bits[d]))) continue;
                                if (!domains[q].some(s => label(s) === k && (s & opposite[d]))) continue;
                                seen.add(q); group.push(q);
                            }
                        }
                        groups.push(group);
                    }
                    const mandatory = groups.filter(g => g.some(p => forced[p]));
                    if (mandatory.length > 1) return false;
                    const root = mandatory[0];
                    for (const g of groups) {
                        if ((root && g !== root) || (inRoom && g.length < clist[k - 1].v)) {
                            for (const p of g) if (!retain(p, s => label(s) !== k)) return false;
                        }
                    }
                    return true;
                }
                if (!components(Array.from({ length: N }, (_, p) => p), false)) return false;
                for (const room of rooms) if (!components(room, true)) return false;
            }
        }
        return true;
    }

    function complete(domains) {
        const states = domains.map(ds => ds[0]);
        // Reject disjoint cycles and disconnected room segments independently
        // of propagation. This also covers a one-room puzzle with no crossings.
        for (let k = 1; k <= K; k++) {
            const connected = cells => {
                const members = new Set(cells), seen = new Set([cells[0]]), queue = [cells[0]];
                for (let h = 0; h < queue.length; h++) {
                    const p = queue[h];
                    for (let d = 0; d < 4; d++) if (states[p] & bits[d]) {
                        const q = neighbors[p][d];
                        if (members.has(q) && !seen.has(q)) { seen.add(q); queue.push(q); }
                    }
                }
                return cells.length > 0 && seen.size === cells.length;
            };
            const cells = states.map((s, p) => label(s) === k ? p : -1).filter(p => p >= 0);
            if (!connected(cells)) return;
            for (const room of rooms) {
                const segment = room.filter(p => label(states[p]) === k);
                if (segment.length !== clist[k - 1].v || !connected(segment)) return;
            }
        }
        res.push(Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => {
            const s = states[r * C + c];
            return { m: s & 15, l: label(s) };
        })));
    }
    function search(domains) {
        if (out || res.length >= MX || !propagate(domains)) return;
        let best = -1, size = Infinity;
        for (let p = 0; p < N; p++) if (domains[p].length > 1 && domains[p].length < size) {
            best = p; size = domains[p].length;
        }
        if (best < 0) { complete(domains); return; }
        for (const state of domains[best]) {
            const child = domains.slice(); child[best] = [state];
            search(child);
            if (out || res.length >= MX) return;
        }
    }
    search(initial);
    return { solutions: res, timeout: out };
};

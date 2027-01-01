// Slitherlink loop search. Edge values are undecided (-1), absent (0) or selected (1).
window.solveSlitherlink = function ({ rows: R, cols: C, clues }) {
    const TL = 4000, MX = 10, t0 = performance.now();
    const solutions = [];
    let timeout = false;
    if (!Number.isInteger(R) || !Number.isInteger(C) || R < 1 || C < 1 ||
        !clues || typeof clues !== 'object' || Array.isArray(clues)) return { solutions, timeout };

    const hCount = (R + 1) * C, edgeCount = hCount + R * (C + 1);
    const vertexCount = (R + 1) * (C + 1);
    const horizontal = (r, c) => r * C + c;
    const vertical = (r, c) => hCount + r * (C + 1) + c;
    const borders = [];
    for (const [key, value] of Object.entries(clues)) {
        const match = /^(\d+),(\d+)$/.exec(key);
        if (!match || !Number.isInteger(value) || value < 0 || value > 3) return { solutions, timeout };
        const r = Number(match[1]), c = Number(match[2]);
        if (r >= R || c >= C) return { solutions, timeout };
        borders.push({ value, edges: [horizontal(r, c), horizontal(r + 1, c), vertical(r, c), vertical(r, c + 1)] });
    }
    const incident = Array.from({ length: vertexCount }, () => []);
    const ends = new Array(edgeCount);
    function connect(e, a, b) {
        incident[a].push(e);
        incident[b].push(e);
        ends[e] = [a, b];
    }
    for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) {
        const v = r * (C + 1) + c;
        if (c < C) connect(horizontal(r, c), v, v + 1);
        if (r < R) connect(vertical(r, c), v, v + C + 1);
    }

    // A selected path may close only if it is the whole loop. Also check
    // connectivity through the edges that could still join different paths.
    const parent = new Int32Array(vertexCount);
    function root(v) {
        while (parent[v] !== v) v = parent[v] = parent[parent[v]];
        return v;
    }
    function join(e) {
        const a = root(ends[e][0]), b = root(ends[e][1]);
        if (a === b) return false;
        parent[b] = a;
        return true;
    }
    const score = new Float64Array(edgeCount);
    function propagate(state) {
        let changed = true;
        while (changed) {
            if (performance.now() - t0 > TL) { timeout = true; return false; }
            changed = false;
            score.fill(0);
            for (const { value, edges } of borders) {
                let need = value, unknown = 0;
                for (const e of edges) {
                    if (state[e] === 1) need--;
                    if (state[e] < 0) unknown++;
                }
                if (need < 0 || need > unknown) return false;
                for (const e of edges) if (state[e] < 0) {
                    if (need === 0 || need === unknown) {
                        state[e] = need ? 1 : 0;
                        changed = true;
                    } else score[e] += 1 / unknown;
                }
            }
            for (const edges of incident) {
                let degree = 0, unknown = 0;
                for (const e of edges) {
                    if (state[e] === 1) degree++;
                    if (state[e] < 0) unknown++;
                }
                if (degree > 2 || (degree === 1 && !unknown)) return false;
                for (const e of edges) if (state[e] < 0) {
                    if (degree === 2 || unknown === 1) {
                        // With one undecided edge only odd degree needs it.
                        state[e] = degree === 1 ? 1 : 0;
                        changed = true;
                    } else if (degree === 1) score[e] += 1 / unknown;
                }
            }
            if (changed) continue;

            for (let v = 0; v < vertexCount; v++) parent[v] = v;
            let cycle = false;
            for (let e = 0; e < edgeCount; e++) if (state[e] === 1 && !join(e)) cycle = true;
            const first = state.indexOf(1);
            if (first < 0) return state.includes(-1); // An empty loop is invalid.
            const start = ends[first][0];
            if (cycle) {
                // The cycle's vertices already have degree two. Close all
                // remaining edges and recheck clue counts before emitting.
                for (let e = 0; e < edgeCount; e++) if (state[e] < 0) {
                    state[e] = 0;
                    changed = true;
                }
            } else {
                for (let e = 0; e < edgeCount; e++) if (state[e] < 0) join(e);
            }
            for (let e = 0; e < edgeCount; e++) {
                if (state[e] === 1 && root(ends[e][0]) !== root(start)) return false;
            }
        }
        return true;
    }

    function search(state) {
        if (!propagate(state)) return;
        // Prefer edges shared by tight clues and open path ends.
        let best = -1;
        for (let e = 0; e < edgeCount; e++) {
            if (state[e] < 0 && (best < 0 || score[e] > score[best])) best = e;
        }
        if (best === -1) {
            const h = Array.from({ length: R + 1 }, (_, r) => Array.from(state.subarray(horizontal(r, 0), horizontal(r + 1, 0))));
            const v = Array.from({ length: R }, (_, r) => Array.from(state.subarray(vertical(r, 0), vertical(r + 1, 0))));
            solutions.push({ h, v });
            return;
        }
        const next = state.slice();
        next[best] = 1;
        search(next);
        if (timeout || solutions.length === MX) return;
        state[best] = 0;
        search(state);
    }
    search(new Int8Array(edgeCount).fill(-1));
    return { solutions, timeout };
};

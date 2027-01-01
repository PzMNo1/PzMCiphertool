window.solveNumberlink = function ({ rows: R, cols: C, clues, useAll }) {
    const TM = 3500, MX = 10, t0 = performance.now(), N = R * C;
    const solutions = [];
    let timeout = false;
    function stop() {
        if (solutions.length === MX || timeout) return true;
        if (performance.now() - t0 > TM) timeout = true;
        return timeout;
    }

    // The first clue entered for a label is the source, even if its sink
    // precedes it on the board. Use dense internal IDs independent of labels.
    const groups = Object.create(null);
    for (const [key, label] of Object.entries(clues || {})) {
        const [r, c] = key.split(',').map(Number);
        if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= R || c < 0 || c >= C)
            return { solutions, timeout };
        (groups[label] ||= []).push(r * C + c);
    }
    const pairs = Object.values(groups);
    if (!pairs.length || pairs.some(pair => pair.length !== 2)) return { solutions, timeout };
    const labels = new Int32Array(N);
    pairs.forEach(([src, sink], i) => { labels[src] = labels[sink] = i + 1; });
    const edges = [], neighbors = Array.from({ length: N }, () => []);
    function connect(a, b) {
        const e = edges.push([a, b]) - 1;
        neighbors[a].push({ cell: b, e });
        neighbors[b].push({ cell: a, e });
    }
    for (let v = 0; v < N; v++) {
        if (v + C < N) connect(v, v + C);
        if (v % C + 1 < C) connect(v, v + 1);
    }
    const direction = (a, b) => b === a - C ? 'U' : b === a + C ? 'D' : b < a ? 'L' : 'R';
    const grid = () => Array.from({ length: R }, () => Array(C).fill(''));
    const queue = new Int32Array(N), seen = new Uint8Array(N);

    // With optional cells, route disjoint paths directly. Every clue and
    // every cell of the current prefix stays blocked until backtracking.
    if (!useAll) {
        const blocked = Uint8Array.from(labels, label => label !== 0);
        const board = grid();
        function canReach(start, sink) {
            seen.fill(0);
            seen[start] = 1;
            queue[0] = start;
            let n = 1;
            for (let h = 0; h < n; h++) {
                for (const { cell } of neighbors[queue[h]]) {
                    if (cell === sink) return true;
                    if (blocked[cell] || seen[cell]) continue;
                    seen[cell] = 1;
                    queue[n++] = cell;
                }
            }
            return false;
        }
        const distance = (a, b) => Math.abs((a / C | 0) - (b / C | 0)) + Math.abs(a % C - b % C);
        pairs.sort(([a, b], [c, d]) => distance(a, b) - distance(c, d));
        function route(i, cur) {
            if (stop()) return;
            const sink = pairs[i][1];
            if (cur === sink) {
                if (i + 1 === pairs.length) solutions.push(board.map(row => row.slice()));
                else route(i + 1, pairs[i + 1][0]);
                return;
            }
            if (!canReach(cur, sink)) return;
            for (let j = i + 1; j < pairs.length; j++) {
                if (!canReach(pairs[j][0], pairs[j][1])) return;
            }
            const moves = neighbors[cur].filter(({ cell }) => !blocked[cell] || cell === sink);
            moves.sort((a, b) => distance(a.cell, sink) - distance(b.cell, sink));
            for (const { cell } of moves) {
                board[cur / C | 0][cur % C] = direction(cur, cell);
                blocked[cell] = 1;
                route(i, cell);
                if (cell !== sink) blocked[cell] = 0;
                board[cur / C | 0][cur % C] = '';
                if (timeout || solutions.length === MX) return;
            }
        }
        route(0, pairs[0][0]);
        return { solutions, timeout };
    }

    // Full coverage fixes the degree of every vertex. Edge states are
    // undecided (-1), excluded (0) or selected (1). Rebuild components after
    // forcing edges, rejecting cycles and connections between unequal labels.
    const parent = new Int32Array(N), label = new Int32Array(N);
    function root(v) {
        while (parent[v] !== v) v = parent[v] = parent[parent[v]];
        return v;
    }
    function propagate(state) {
        let changed = true;
        while (changed) {
            if (stop()) return false;
            changed = false;
            for (let v = 0; v < N; v++) {
                let need = labels[v] ? 1 : 2, unknown = 0;
                for (const { e } of neighbors[v]) {
                    if (state[e] === 1) need--;
                    if (state[e] < 0) unknown++;
                }
                if (need < 0 || need > unknown) return false;
                if (unknown && (need === 0 || need === unknown)) {
                    for (const { e } of neighbors[v]) if (state[e] < 0) state[e] = need ? 1 : 0;
                    changed = true;
                }
            }
            for (let v = 0; v < N; v++) parent[v] = v;
            label.set(labels);
            for (let e = 0; e < edges.length; e++) if (state[e] === 1) {
                const a = root(edges[e][0]), b = root(edges[e][1]);
                if (a === b || (label[a] && label[b] && label[a] !== label[b])) return false;
                parent[b] = a;
                label[a] ||= label[b];
            }
            for (let e = 0; e < edges.length; e++) if (state[e] < 0) {
                const a = root(edges[e][0]), b = root(edges[e][1]);
                if (a === b || (label[a] && label[b] && label[a] !== label[b])) {
                    state[e] = 0;
                    changed = true;
                }
            }
        }
        // Remaining pairs must still connect without using a component
        // already tied to a different clue.
        for (const [src, sink] of pairs) {
            if (root(src) === root(sink)) continue;
            seen.fill(0);
            seen[src] = 1;
            queue[0] = src;
            let n = 1;
            for (let h = 0; h < n && !seen[sink]; h++) {
                for (const { cell, e } of neighbors[queue[h]]) {
                    if (state[e] === 0 || seen[cell]) continue;
                    const other = label[root(cell)];
                    if (other && other !== labels[src]) continue;
                    seen[cell] = 1;
                    queue[n++] = cell;
                }
            }
            if (!seen[sink]) return false;
        }
        return true;
    }
    function search(state) {
        if (!propagate(state)) return;
        let best = -1, fewest = 5;
        for (let v = 0; v < N; v++) {
            let count = 0, candidate = -1;
            for (const { e } of neighbors[v]) if (state[e] < 0) { count++; candidate = e; }
            if (count && count < fewest) { best = candidate; fewest = count; }
        }
        if (best >= 0) {
            const next = state.slice();
            next[best] = 1;
            search(next);
            if (timeout || solutions.length === MX) return;
            state[best] = 0;
            search(state);
            return;
        }
        // At fixed degrees each acyclic component is one complete path.
        const board = grid();
        for (const [src, sink] of pairs) {
            let prev = -1, cur = src;
            while (cur !== sink) {
                const { cell } = neighbors[cur].find(({ cell, e }) => cell !== prev && state[e] === 1);
                board[cur / C | 0][cur % C] = direction(cur, cell);
                prev = cur;
                cur = cell;
            }
        }
        solutions.push(board);
    }
    search(new Int8Array(edges.length).fill(-1));
    return { solutions, timeout };
};

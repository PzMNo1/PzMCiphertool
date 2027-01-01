/* Yin Yang. Propagate diagonal pairs, perimeter arcs and colour reachability. */
window.solveYinYang = function ({ size: N, grid }) {
    const start = performance.now(), S = N * N, solutions = [];
    let timeout = false;
    const initial = new Uint8Array(S), neighbors = [], diagonals = [], rim = [];
    for (let i = 0; i < S; i++) {
        const r = i / N | 0, c = i % N, list = [];
        const given = grid[r][c];
        if (given !== 0 && given !== 1 && given !== 2) return { solutions, timeout };
        initial[i] = given;
        if (r) list.push(i - N);
        if (r + 1 < N) list.push(i + N);
        if (c) list.push(i - 1);
        if (c + 1 < N) list.push(i + 1);
        neighbors.push(list);
        if (r && c) {
            diagonals.push([i, i - N - 1, i - 1, i - N]);
            diagonals.push([i - 1, i - N, i, i - N - 1]);
        }
    }
    for (let c = 0; c < N; c++) rim.push(c);
    for (let r = 1; r < N; r++) rim.push(r * N + N - 1);
    for (let c = N - 2; c >= 0; c--) rim.push(S - N + c);
    for (let r = N - 2; r > 0; r--) rim.push(r * N);

    const seen = new Uint8Array(S), queue = new Int32Array(S);
    function propagate(board) {
        let changed;
        do {
            if (performance.now() - start > 3500) { timeout = true; return false; }
            changed = false;
            // If both diagonals have equal endpoints, this square is solid
            // or alternates colours. In the latter case, the two paths
            // connecting opposite corners would have to cross.
            for (const [a, b, c, d] of diagonals) {
                if (!board[a] || board[a] !== board[b]) continue;
                if (board[c] && board[d]) {
                    if (board[c] === board[d]) return false;
                } else if (board[c] || board[d]) {
                    board[board[c] ? d : c] = 3 - (board[c] || board[d]);
                    changed = true;
                }
            }
            // Four alternating terminals on the board boundary would also
            // require crossings. Once both colours occur there, equal
            // consecutive givens force every intervening boundary cell.
            const known = [];
            for (let k = 0; k < rim.length; k++) if (board[rim[k]]) known.push(k);
            let transitions = 0;
            for (let k = 0; k < known.length; k++) {
                const a = known[k], b = known[(k + 1) % known.length];
                if (board[rim[a]] !== board[rim[b]]) transitions++;
            }
            if (transitions > 2) return false;
            if (transitions === 2) for (let k = 0; k < known.length; k++) {
                const a = known[k], b = known[(k + 1) % known.length];
                if (board[rim[a]] !== board[rim[b]]) continue;
                for (let j = (a + 1) % rim.length; j !== b; j = (j + 1) % rim.length) {
                    board[rim[j]] = board[rim[a]];
                    changed = true;
                }
            }
            // Any cell cut off from a colour must take the opposite colour.
            // With no blanks left these traversals test actual connectivity.
            for (let color = 1; color <= 2; color++) {
                const first = board.indexOf(color);
                if (first < 0) {
                    if (!board.includes(0)) return false;
                    continue;
                }
                seen.fill(0);
                seen[first] = 1;
                queue[0] = first;
                let tail = 1;
                for (let h = 0; h < tail; h++) for (const j of neighbors[queue[h]]) {
                    if (!seen[j] && board[j] !== 3 - color) {
                        seen[j] = 1;
                        queue[tail++] = j;
                    }
                }
                for (let j = 0; j < S; j++) if (!seen[j]) {
                    if (board[j] === color) return false;
                    if (!board[j]) { board[j] = 3 - color; changed = true; }
                }
            }
        } while (changed);
        return true;
    }

    function search(board) {
        if (!propagate(board)) return;
        let next = -1, best = -1;
        for (let i = 0; i < S; i++) if (!board[i]) {
            let score = 4 - neighbors[i].length;
            for (const j of neighbors[i]) if (board[j]) score++;
            if (score > best) { next = i; best = score; }
        }
        if (next < 0) {
            solutions.push(Array.from({ length: N }, (_, r) =>
                Array.from(board.subarray(r * N, (r + 1) * N))));
            return;
        }
        for (let color = 1; color <= 2; color++) {
            const child = board.slice();
            child[next] = color;
            search(child);
            if (timeout || solutions.length >= 20) return;
        }
    }
    search(initial);
    return { solutions, timeout };
};

/* Balance Loop. Tile domains, supported arm lengths and possible loop connectivity. */
(function () {
'use strict';
    const SHAPES = {
        0: { u: 0, r: 0, d: 0, l: 0, name: '' },
        1: { u: 1, r: 0, d: 1, l: 0, name: '│' },
        2: { u: 0, r: 1, d: 0, l: 1, name: '─' },
        3: { u: 1, r: 1, d: 0, l: 0, name: '└' },
        4: { u: 1, r: 0, d: 0, l: 1, name: '┘' },
        5: { u: 0, r: 0, d: 1, l: 1, name: '┐' },
        6: { u: 0, r: 1, d: 1, l: 0, name: '┌' }
    };

    function checkClue(testGrid, r, c, R, C) {
        const clue = testGrid[r][c].clue;
        const s = SHAPES[testGrid[r][c].type];
        const lens = { u: 0, r: 0, d: 0, l: 0 };

        function countDir(dr, dc) {
            let count = 0;
            let currR = r + dr;
            let currC = c + dc;
            while (currR >= 0 && currR < R && currC >= 0 && currC < C) {
                const type = testGrid[currR][currC].type;
                if (type === 1 || type === 2) {
                    count++;
                    currR += dr;
                    currC += dc;
                } else break;
            }
            return count;
        }

        if (s.u) lens.u = countDir(-1, 0);
        if (s.d) lens.d = countDir(1, 0);
        if (s.l) lens.l = countDir(0, -1);
        if (s.r) lens.r = countDir(0, 1);

        const vals = [];
        if (s.u) vals.push(lens.u + 1);
        if (s.d) vals.push(lens.d + 1);
        if (s.l) vals.push(lens.l + 1);
        if (s.r) vals.push(lens.r + 1);

        const v1 = vals[0];
        const v2 = vals[1];

        if (clue.color === 'w' && v1 === v2) return false;
        if (clue.color === 'b' && v1 !== v2) return false;
        if (clue.val !== null && (v1 + v2 !== clue.val)) return false;

        return true;
    }

    function checkGlobalConstraints(testGrid, R, C) {
        for (let r = 0; r < R; r++) {
            for (let c = 0; c < C; c++) {
                if (testGrid[r][c].clue) {
                    if (testGrid[r][c].type === 0) return false;
                    if (!checkClue(testGrid, r, c, R, C)) return false;
                }
            }
        }

        let visited = Array(R).fill(0).map(() => Array(C).fill(false));
        let nonEmptyCount = 0;

        for (let r = 0; r < R; r++) {
            for (let c = 0; c < C; c++) {
                if (testGrid[r][c].type !== 0) nonEmptyCount++;
            }
        }
        if (nonEmptyCount === 0) return false;

        let startNode = null;
        for (let r = 0; r < R; r++) {
            for (let c = 0; c < C; c++) {
                if (testGrid[r][c].type !== 0) {
                    startNode = { r, c };
                    break;
                }
            }
            if (startNode) break;
        }

        let q = [startNode];
        visited[startNode.r][startNode.c] = true;
        let visitedCount = 0;

        while (q.length) {
            const { r, c } = q.pop();
            visitedCount++;
            const s = SHAPES[testGrid[r][c].type];

            const neighbors = [
                { dr: -1, dc: 0, connect: s.u },
                { dr: 1, dc: 0, connect: s.d },
                { dr: 0, dc: -1, connect: s.l },
                { dr: 0, dc: 1, connect: s.r }
            ];

            for (let n of neighbors) {
                if (n.connect) {
                    const nr = r + n.dr;
                    const nc = c + n.dc;
                    if (nr >= 0 && nr < R && nc >= 0 && nc < C && testGrid[nr][nc].type !== 0 && !visited[nr][nc]) {
                        visited[nr][nc] = true;
                        q.push({ r: nr, c: nc });
                    }
                }
            }
        }

        if (visitedCount !== nonEmptyCount) return false;
        return true;
    }

    function solveBalanceloopBT({ rows: R, cols: C, grid }) {
        const start = performance.now(), N = R * C, solutions = [];
        let timeout = false;
        function expired() {
            if (performance.now() - start > 3000) timeout = true;
            return timeout;
        }

        // A domain holds one bit per tile, including bit zero for empty.
        // Each side of a shared edge must agree on whether it is used.
        const directions = ['u', 'r', 'd', 'l'];
        const ports = directions.map(dir => {
            let mask = 0;
            for (let t = 1; t <= 6; t++) if (SHAPES[t][dir]) mask |= 1 << t;
            return mask;
        });
        const arms = Array.from({ length: 7 }, (_, t) =>
            [0, 1, 2, 3].filter(d => (1 << t) & ports[d]));
        const size = new Uint8Array(128);
        for (let m = 1; m < size.length; m++) size[m] = 1 + size[m & (m - 1)];
        const init = new Uint8Array(N).fill(127), neighbors = [], clues = [];
        for (let i = 0; i < N; i++) {
            const r = i / C | 0, c = i % C;
            neighbors.push([r ? i - C : -1, c + 1 < C ? i + 1 : -1,
                r + 1 < R ? i + C : -1, c ? i - 1 : -1]);
            for (let d = 0; d < 4; d++) if (neighbors[i][d] < 0) init[i] &= ~ports[d];
            const clue = grid[r][c].clue;
            if (clue) {
                if (clue.color !== 'b' && clue.color !== 'w') return { solutions, timeout };
                init[i] &= ~1;
                clues.push({ i, equal: clue.color === 'b', sum: clue.val });
            }
        }

        // A length k requires k-1 straight tiles, then a turn facing back
        // towards the clue. Enumerate lengths up to the first forced stop.
        function lengths(domain, i, d) {
            const straight = d % 2 ? 1 << 2 : 1 << 1;
            const turn = ports[d ^ 2] & ~straight;
            const possible = [];
            for (let j = neighbors[i][d], k = 1; j >= 0; j = neighbors[j][d], k++) {
                if (domain[j] & turn) possible.push(k);
                if (!(domain[j] & straight)) break;
            }
            return possible;
        }

        function propagate(domain) {
            let changed;
            do {
                if (expired()) return false;
                changed = false;
                for (let i = 0; i < N; i++) {
                    let mask = domain[i];
                    for (let d = 0; d < 4; d++) {
                        const j = neighbors[i][d];
                        if (j < 0) continue;
                        if (!(domain[j] & ports[d ^ 2])) mask &= ~ports[d];
                        if (!(domain[j] & ~ports[d ^ 2])) mask &= ports[d];
                    }
                    if (!mask) return false;
                    if (mask !== domain[i]) { domain[i] = mask; changed = true; }
                }
                for (const { i, equal, sum } of clues) {
                    const possible = ports.map((_, d) => lengths(domain, i, d));
                    const min = [N, N, N, N], max = [0, 0, 0, 0];
                    let mask = 0;
                    for (let t = 1; t <= 6; t++) if (domain[i] & (1 << t)) {
                        const [a, b] = arms[t];
                        for (const x of possible[a]) for (const y of possible[b]) {
                            if ((x === y) !== equal || (sum !== null && x + y !== sum)) continue;
                            mask |= 1 << t;
                            min[a] = Math.min(min[a], x);
                            min[b] = Math.min(min[b], y);
                            max[a] = Math.max(max[a], x);
                            max[b] = Math.max(max[b], y);
                        }
                    }
                    if (!mask) return false;
                    if (mask !== domain[i]) { domain[i] = mask; changed = true; }
                    // Every supported tile using the same arm forces its
                    // common straight prefix and, for a fixed length, its turn.
                    for (let d = 0; d < 4; d++) if (!(mask & ~ports[d])) {
                        const straight = d % 2 ? 1 << 2 : 1 << 1;
                        let j = neighbors[i][d];
                        for (let k = 1; k <= min[d]; k++, j = neighbors[j][d]) {
                            if (k === min[d] && min[d] !== max[d]) break;
                            const allowed = k < min[d] ? straight : ports[d ^ 2] & ~straight;
                            const next = domain[j] & allowed;
                            if (!next) return false;
                            if (next !== domain[j]) { domain[j] = next; changed = true; }
                        }
                    }
                }
            } while (changed);

            // A closed loop has no possible edges to the rest of the board.
            // More generally, all mandatory tiles must lie in one component
            // of the graph formed by the remaining possible edges.
            const first = domain.findIndex(mask => !(mask & 1));
            if (first < 0) return true;
            const seen = new Uint8Array(N), queue = [first];
            seen[first] = 1;
            for (let h = 0; h < queue.length; h++) {
                const i = queue[h];
                for (let d = 0; d < 4; d++) if (domain[i] & ports[d]) {
                    const j = neighbors[i][d];
                    if (!seen[j]) { seen[j] = 1; queue.push(j); }
                }
            }
            for (let i = 0; i < N; i++) if (!seen[i]) {
                if (!(domain[i] & 1)) return false;
                domain[i] = 1;
            }
            return true;
        }

        function search(domain) {
            if (!propagate(domain)) return;
            let best = -1, lowest = Infinity;
            for (let i = 0; i < N; i++) {
                const count = size[domain[i]];
                if (count < 2) continue;
                // Break ties in favour of clues and mandatory loop tiles.
                const rank = count * 3 + (grid[i / C | 0][i % C].clue ? 0 : 1 + (domain[i] & 1));
                if (rank < lowest) { best = i; lowest = rank; }
            }
            if (best < 0) {
                const solved = grid.map((row, r) => row.map(({ clue }, c) =>
                    ({ clue, type: 31 - Math.clz32(domain[r * C + c]) })));
                if (!expired() && checkGlobalConstraints(solved, R, C)) {
                    solutions.push(solved.map(row => row.map(cell => cell.type)));
                }
                return;
            }
            for (let choices = domain[best]; choices; choices &= choices - 1) {
                const child = domain.slice();
                child[best] = choices & -choices;
                search(child);
                if (timeout || solutions.length >= 10) return;
            }
        }
        search(init);
        return { solutions, timeout };
    }

    window.solveBalanceloop = solveBalanceloopBT;
})();

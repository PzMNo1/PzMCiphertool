// Grow the smaller islands first. Once their shores are fixed, the only
// remaining choice is a connected sea of known area around the last island.
window.solveNurikabe = function ({rows: R, cols: C, clues}) {
    const start = performance.now(), N = R * C, TL = 3500, MX = 80;
    const solutions = [];
    let timeout = false, nodes = 0;
    function stop() {
        if (!(++nodes & 127) && performance.now() - start > TL) timeout = true;
        return timeout || solutions.length >= MX;
    }
    const adj = Array.from({length: N}, (_, p) => {
        const a = [], c = p % C;
        if (p >= C) a.push(p - C);
        if (p + C < N) a.push(p + C);
        if (c) a.push(p - 1);
        if (c + 1 < C) a.push(p + 1);
        return a;
    });
    const blocks = Array.from({length: N}, () => []);
    for (let p = 0; p < N - C; p++) if (p % C < C - 1) {
        const block = [p, p + 1, p + C, p + C + 1];
        for (const q of block) blocks[q].push(block);
    }
    const islands = Object.entries(clues).map(([key, size]) => {
        const [r, c] = key.split(',').map(Number);
        return {root: r * C + c, size};
    }).sort((a, b) => a.size - b.size);
    const last = islands.length, seaSize = N - islands.reduce((s, a) => s + a.size, 0);
    const grid = new Int32Array(N).fill(-1); // 0 sea, positive island id
    islands.forEach(({root}, i) => { grid[root] = i + 1; });
    const queue = new Int32Array(N), seen = new Uint32Array(N);
    let stamp = 0;
    // Count reachable cells and check that no forced cells are cut off.
    function reachable(board, root, color, required, area) {
        ++stamp;
        seen[root] = stamp;
        queue[0] = root;
        let end = 1;
        for (let i = 0; i < end; i++) {
            const p = queue[i];
            if (board[p] === color) required--;
            for (const q of adj[p]) if (seen[q] !== stamp && (board[q] < 0 || board[q] === color)) {
                seen[q] = stamp;
                queue[end++] = q;
            }
        }
        return !required && end >= area;
    }
    function pool(board, p) {
        for (const b of blocks[p]) if (!board[b[0]] && !board[b[1]] && !board[b[2]] && !board[b[3]]) return true;
        return false;
    }
    function sea(board, black, white, first) {
        if (stop() || black > seaSize) return;
        const big = islands[last - 1];
        if (last && (white > big.size || !reachable(board, big.root, last, white, big.size))) return;
        if (black && !reachable(board, first, 0, black, seaSize)) return;
        if (black === seaSize) {
            // All remaining cells must be in the final island. Its reachability
            // check then implies connectivity. Recheck the sea without blanks.
            const g = board.map(v => v < 0 ? last : v);
            if (black && !reachable(g, first, 0, black, seaSize)) return;
            solutions.push(Array.from({length: R}, (_, r) => Array.from(g.subarray(r*C, (r+1)*C), v => v ? 0 : 1)));
            return;
        }
        // Branch along the connected component of the first black cell.
        // If no cell is black yet, the first inclusion chooses its root.
        let cell = -1, score = -1;
        if (!black) cell = board.indexOf(-1);
        else {
            seen[first] = ++stamp;
            queue[0] = first;
            let end = 1;
            for (let i = 0; i < end; i++) for (const q of adj[queue[i]]) {
                if (seen[q] === stamp) continue;
                seen[q] = stamp;
                if (!board[q]) queue[end++] = q;
                if (board[q] < 0) {
                    let weight = 4 - adj[q].length;
                    for (const n of adj[q]) if (!board[n]) weight += 3;
                    if (weight > score) { score = weight; cell = q; }
                }
            }
        }
        if (cell < 0) return;
        board[cell] = 0;
        if (!pool(board, cell)) sea(board, black + 1, white, black ? first : cell);
        board[cell] = last;
        if (last) sea(board, black, white + 1, first);
        board[cell] = -1;
    }
    function grow(id, cells, black) {
        if (stop() || black > seaSize) return;
        if (id >= last) {
            sea(grid, black, last ? 1 : 0, grid.indexOf(0));
            return;
        }
        const {root, size} = islands[id - 1];
        if (!reachable(grid, root, id, cells.length, size)) return;
        let cell = -1;
        for (const p of cells) for (const q of adj[p]) {
            if (grid[q] > 0 && grid[q] !== id) return;
            if (grid[q] < 0) cell = q;
        }
        if (cells.length === size) {
            const rim = [];
            for (const p of cells) for (const q of adj[p]) if (grid[q] < 0) {
                grid[q] = 0;
                rim.push(q);
            }
            if (!rim.some(q => pool(grid, q))) grow(id + 1, [islands[id].root], black + rim.length);
            for (const q of rim) grid[q] = -1;
        } else if (cell >= 0) {
            // Excluding a neighbour of this island makes it sea permanently.
            grid[cell] = id;
            cells.push(cell);
            grow(id, cells, black);
            cells.pop();
            grid[cell] = 0;
            if (!pool(grid, cell)) grow(id, cells, black + 1);
            grid[cell] = -1;
        }
    }
    if (islands.every(a => a.size > 0)) grow(1, last ? [islands[0].root] : [], 0);
    return {solutions, timeout};
};

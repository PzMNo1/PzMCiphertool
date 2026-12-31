// Place whole black bars. Each has a white orthogonal border, so two bars
// of the same length must never have a common border cell.
window.solveNuribou = function ({rows: R, cols: C, clues}) {
    const start = performance.now(), N = R * C, TL = 3500, MX = 80;
    const solutions = [], clue = new Int32Array(N);
    let remaining = N, timeout = false, nodes = 0;
    for (const [pos, value] of Object.entries(clues)) {
        const [r, c] = pos.split(',').map(Number);
        clue[r*C+c] = value;
        remaining -= value;
    }
    const adj = Array.from({length: N}, (_, p) => {
        const a = [], c = p % C;
        if (p >= C) a.push(p - C);
        if (p + C < N) a.push(p + C);
        if (c) a.push(p - 1);
        if (c + 1 < C) a.push(p + 1);
        return a;
    });
    const bars = Array.from({length: N}, () => []);
    function add(first, step, size) {
        const cells = [], rim = new Set();
        for (let i = 0, p = first; i < size; i++, p += step) {
            if (clue[p]) return;
            cells.push(p);
            for (const q of adj[p]) rim.add(q);
        }
        for (const p of cells) rim.delete(p);
        bars[first].push({size, cells, rim: [...rim]});
    }
    for (let size = Math.min(remaining, Math.max(R, C)); size >= 1; size--) {
        for (let p = 0; p < N; p++) {
            if (p % C + size <= C) add(p, 1, size);
            if (size > 1 && p + (size-1)*C < N) add(p, C, size);
        }
    }
    const board = new Uint8Array(N), border = Int32Array.from(clue, v => +!!v);
    const equal = Array.from({length: Math.max(R, C) + 1}, () => new Uint8Array(N));
    const seen = new Uint32Array(N), queue = new Int32Array(N);
    let stamp = 0;
    function feasible(done) {
        // Each still-open component must have space for all its clues, and
        // each forced-white component can belong to at most one island.
        for (let pass = 0; pass < 2; pass++) {
            ++stamp;
            for (let i = 0; i < N; i++) {
                if (seen[i] === stamp || board[i] || (pass && !clue[i] && !border[i])) continue;
                let end = 1, sum = 0, count = 0, fixed = 0;
                seen[i] = stamp;
                queue[0] = i;
                for (let j = 0; j < end; j++) {
                    const p = queue[j];
                    if (clue[p]) { count++; sum += clue[p]; }
                    if (border[p] || clue[p]) fixed++;
                    for (const q of adj[p]) {
                        if (seen[q] === stamp || board[q] || (pass && !clue[q] && !border[q])) continue;
                        seen[q] = stamp;
                        queue[end++] = q;
                    }
                }
                if (done && (count !== 1 || sum !== end)) return false;
                if (!pass && (sum > end || fixed > sum)) return false;
                if (pass && (count > 1 || (count && end > sum))) return false;
            }
            if (done) break;
        }
        return true;
    }
    function search(first, left) {
        if (!feasible(!left)) return;
        if (!left) {
            solutions.push(Array.from({length: R}, (_, r) => Array.from(board.subarray(r*C, (r+1)*C))));
            return;
        }
        // All earlier cells have been decided. A black cell here must
        // start a new bar, since each placement includes its entire rim.
        // The alternative fixes this cell white for the rest of the branch.
        while (first < N && (board[first] || border[first])) first++;
        if (first === N) return;
        if (!(++nodes & 127) && performance.now() - start > TL) { timeout = true; return; }
        next: for (const {cells, rim, size} of bars[first]) {
            if (size > left) continue;
            for (const p of cells) if (board[p] || border[p]) continue next;
            for (const p of rim) if (equal[size][p]) continue next;
            for (const p of cells) board[p] = 1;
            for (const p of rim) { border[p]++; equal[size][p] = 1; }
            search(first + 1, left - size);
            for (const p of cells) board[p] = 0;
            for (const p of rim) { border[p]--; equal[size][p] = 0; }
            if (timeout || solutions.length >= MX) return;
        }
        border[first]++;
        search(first + 1, left);
        border[first]--;
    }
    if (remaining >= 0) search(0, remaining);
    return {solutions, timeout};
};

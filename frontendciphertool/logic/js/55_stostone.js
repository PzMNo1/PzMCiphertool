window.solveStostone = function (puzzle) {
    const { rows: R, cols: C, rooms, clues } = puzzle;
    const N = R * C, TL = 3500, MX = 20, t0 = performance.now(), half = R >>> 1;
    let timeout = false, visited = 0;

    const roomOf = new Int16Array(N);
    rooms.forEach((rm, i) => rm.forEach(p => { roomOf[p] = i; }));

    const roomClue = new Int16Array(rooms.length).fill(-1);
    for (const k in clues) roomClue[roomOf[+k]] = clues[k];
    for (let i = 0; i < rooms.length; i++)
        if (roomClue[i] >= 0 && roomClue[i] > rooms[i].length) return { solutions: [], timeout: false };

    // A valid settled board has exactly half of the rows occupied in every
    // column. Enumerate those column shapes directly instead of branching on
    // every cell in row-major order.
    const patterns = [];
    function makePatterns(nextRow, mask, count) {
        if (count === half) { patterns.push(mask); return; }
        for (let r = nextRow; r <= R - (half - count); r++)
            makePatterns(r + 1, mask | (1 << r), count + 1);
    }
    makePatterns(0, 0, 0);

    const counts = Array.from({ length: C }, (_, c) => patterns.map(mask => {
        const a = new Int16Array(rooms.length);
        for (let r = 0; r < R; r++) if (mask & (1 << r)) a[roomOf[r * C + c]]++;
        return a;
    }));

    // Stones in the same column cannot cross room borders. Invalid patterns
    // can therefore be removed before search.
    const validPattern = Array.from({ length: C }, (_, c) => patterns.map(mask => {
        for (let r = 1; r < R; r++)
            if ((mask & (1 << r)) && (mask & (1 << (r - 1))) && roomOf[r * C + c] !== roomOf[(r - 1) * C + c]) return false;
        return true;
    }));

    const popcount = x => {
        x -= (x >>> 1) & 0x55555555;
        x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
        return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
    };
    // For a cell at row r, the number of occupied cells at or below it fixes
    // its fall distance. Horizontally touching cells must be in the same room
    // and have the same rank, or the stone would shear when dropped.
    const ranks = patterns.map(mask => {
        const a = new Int8Array(R);
        for (let r = 0; r < R; r++) if (mask & (1 << r)) a[r] = popcount(mask & (0x7fffffff << r));
        return a;
    });
    const compatible = Array.from({ length: C - 1 }, (_, c) => patterns.map((a, ai) => patterns.map((b, bi) => {
        if (!validPattern[c][ai] || !validPattern[c + 1][bi]) return false;
        for (let r = 0; r < R; r++) {
            if ((a & (1 << r)) && (b & (1 << r)) &&
                (roomOf[r * C + c] !== roomOf[r * C + c + 1] || ranks[ai][r] !== ranks[bi][r])) return false;
        }
        return true;
    })));

    const initial = Array.from({ length: C }, (_, c) => patterns.map((_, i) => i).filter(i => validPattern[c][i]));
    const solutions = [];

    function checkTime() {
        if (!(++visited & 127) && performance.now() - t0 > TL) timeout = true;
        return timeout;
    }

    function propagate(domains) {
        let changed = true;
        while (changed) {
            changed = false;
            for (let c = 0; c + 1 < C; c++) {
                const left = domains[c], right = domains[c + 1];
                const edge = compatible[c];
                const nl = left.filter(a => right.some(b => edge[a][b]));
                if (!nl.length) return false;
                if (nl.length !== left.length) { domains[c] = nl; changed = true; }
                const nr = right.filter(b => domains[c].some(a => edge[a][b]));
                if (!nr.length) return false;
                if (nr.length !== right.length) { domains[c + 1] = nr; changed = true; }
            }
            if (checkTime()) return false;
        }

        // A room clue is an exact total. Summed per-column domain bounds
        // detect impossible branches before the full board is assigned.
        const mins = new Int16Array(rooms.length), maxs = new Int16Array(rooms.length);
        for (let c = 0; c < C; c++) {
            const d = domains[c];
            for (let ri = 0; ri < rooms.length; ri++) {
                let lo = 32767, hi = 0;
                for (const pi of d) { const n = counts[c][pi][ri]; if (n < lo) lo = n; if (n > hi) hi = n; }
                mins[ri] += lo; maxs[ri] += hi;
            }
        }
        for (let ri = 0; ri < rooms.length; ri++) {
            if (roomClue[ri] >= 0) {
                if (mins[ri] > roomClue[ri] || maxs[ri] < roomClue[ri]) return false;
            } else if (!maxs[ri]) return false;
        }
        return true;
    }

    function emit(domains) {
        const board = new Int8Array(N);
        for (let c = 0; c < C; c++) {
            const mask = patterns[domains[c][0]];
            for (let r = 0; r < R; r++) if (mask & (1 << r)) board[r * C + c] = 1;
        }
        const seen = new Uint8Array(N);
        for (let ri = 0; ri < rooms.length; ri++) {
            let start = -1, stoneCount = 0;
            for (const p of rooms[ri]) if (board[p]) { start = p; stoneCount++; }
            if (!stoneCount || (roomClue[ri] >= 0 && stoneCount !== roomClue[ri])) return;
            const stack = [start]; seen[start] = 1; let connectedCount = 0;
            while (stack.length) {
                const p = stack.pop(); connectedCount++;
                const r = (p / C) | 0, c = p % C;
                const nbs = [p - C, p + C, p - 1, p + 1];
                for (let k = 0; k < 4; k++) {
                    const q = nbs[k];
                    if (q < 0 || q >= N || (k === 2 && c === 0) || (k === 3 && c === C - 1)) continue;
                    if (!seen[q] && board[q] && roomOf[q] === ri) { seen[q] = 1; stack.push(q); }
                }
            }
            if (connectedCount !== stoneCount) return;
        }
        const out = [];
        for (let r = 0; r < R; r++) out.push(Array.from(board.slice(r * C, (r + 1) * C)));
        solutions.push(out);
    }


    function dfs(domains) {
        if (timeout || solutions.length >= MX || checkTime()) return;
        if (!propagate(domains)) return;
        let best = -1, size = Infinity;
        for (let c = 0; c < C; c++) if (domains[c].length > 1 && domains[c].length < size) {
            best = c; size = domains[c].length;
        }
        if (best < 0) {

            emit(domains);
            return;
        }
        for (const pi of domains[best]) {
            const next = domains.map((d, c) => c === best ? [pi] : d.slice());
            dfs(next);
            if (timeout || solutions.length >= MX) return;
        }
    }

    if (initial.some(d => !d.length)) return { solutions: [], timeout: false };
    dfs(initial.map(d => d.slice()));
    return { solutions, timeout };
};

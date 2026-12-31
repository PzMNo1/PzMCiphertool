/* Tren. Place whole vehicles together with their exact travel intervals. */
window.solveTren = function ({ rows: R, cols: C, clues }) {
    const start = performance.now(), N = R * C, solutions = [];
    let timeout = false;
    const bits = Array.from({ length: N }, (_, i) => 1n << BigInt(i));
    const clueAt = new Array(N).fill(null);
    let required = 0n;
    for (const key in clues) {
        const [r, c] = key.split(',').map(Number), value = clues[key];
        if (!Number.isInteger(r) || r < 0 || r >= R || !Number.isInteger(c) || c < 0 || c >= C ||
            !Number.isInteger(value) || value < 0) return { solutions, timeout };
        clueAt[r * C + c] = value;
        required |= bits[r * C + c];
    }

    // A clue of k splits into left and right travel (or up and down).
    // All cells along the travel interval must be empty. A cell just beyond
    // either end must be occupied, unless the interval ends at the board edge.
    const covering = Array.from({ length: N }, () => []);
    function addVehicle(i, step, length, before, after) {
        const cells = [];
        let body = 0n, travel = null;
        for (let k = 0; k < length; k++) {
            const p = i + k * step;
            cells.push(p);
            body |= bits[p];
            if (clueAt[p] === null) continue;
            if (travel !== null && travel !== clueAt[p]) return;
            travel = clueAt[p];
        }
        function add(empty, blockers) {
            if (empty & required) return;
            const vehicle = { cells, body, empty, blockers };
            for (const p of cells) covering[p].push(vehicle);
        }
        if (travel === null) {
            add(0n, 0n);
            return;
        }
        const end = cells[length - 1];
        for (let left = Math.max(0, travel - after); left <= Math.min(before, travel); left++) {
            const right = travel - left;
            let empty = 0n, blockers = 0n;
            for (let k = 1; k <= left; k++) empty |= bits[i - k * step];
            for (let k = 1; k <= right; k++) empty |= bits[end + k * step];
            if (left < before) blockers |= bits[i - (left + 1) * step];
            if (right < after) blockers |= bits[end + (right + 1) * step];
            add(empty, blockers);
        }
    }
    for (let i = 0; i < N; i++) {
        const r = i / C | 0, c = i % C;
        for (let length = 2; length <= 3; length++) {
            if (c + length <= C) addVehicle(i, 1, length, c, C - c - length);
            if (r + length <= R) addVehicle(i, C, length, r, R - r - length);
        }
    }

    const chosen = [];
    function search(occupied, empty, needed) {
        if (performance.now() - start > 4000) { timeout = true; return; }
        let options = null;
        const unavailable = occupied | empty, mustFill = occupied | needed;
        // Select the uncovered clue or required blocker with the fewest
        // legal placements. Different vehicles may share a travel cell or
        // a blocker, but no vehicle may occupy a reserved travel cell.
        if (needed) {
            for (let p = 0; p < N; p++) if (bits[p] & needed) {
                const choices = [];
                for (const v of covering[p]) {
                    if (v.body & unavailable || v.empty & mustFill || v.blockers & empty) continue;
                    choices.push(v);
                }
                if (!choices.length) return;
                if (!options || choices.length < options.length) options = choices;
            }
        } else {
            // Unnumbered vehicles are optional. Each free cell is either
            // empty or covered by exactly one of its remaining placements.
            let p = 0;
            while (p < N && (bits[p] & unavailable)) p++;
            if (p === N) {
                const board = Array.from({ length: R }, () => Array(C).fill(0));
                chosen.forEach(({ cells }, id) => {
                    for (const i of cells) board[i / C | 0][i % C] = id + 1;
                });
                solutions.push(board);
                return;
            }
            search(occupied, empty | bits[p], 0n);
            if (timeout || solutions.length >= 20) return;
            options = covering[p].filter(v => !(v.body & unavailable));
        }
        for (const v of options) {
            chosen.push(v);
            const filled = occupied | v.body;
            search(filled, empty | v.empty, (needed | v.blockers) & ~filled);
            chosen.pop();
            if (timeout || solutions.length >= 20) return;
        }
    }
    search(0n, 0n, required);
    return { solutions, timeout };
};

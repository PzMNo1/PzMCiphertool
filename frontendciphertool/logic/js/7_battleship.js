(function () {
    const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
    const total = FLEET.reduce((a, b) => a + b);

    function solveBattleshipBT(puzzle) {
        const start = performance.now();
        const { rows: R, cols: C, gridHints: hints } = puzzle;
        const solutions = [];
        let timeout = false;

        // A single omitted total on either axis is determined by the fleet.
        function residuals(clues, lineLength) {
            const need = clues.slice();
            const missing = need.filter(n => n === null).length;
            if (need.some(n => n !== null && (!Number.isInteger(n) || n < 0 || n > lineLength))) return null;
            const rest = total - need.reduce((a, b) => a + (b ?? 0), 0);
            if (rest < 0 || rest > missing * lineLength) return null;
            if (missing === 1) need[need.indexOf(null)] = rest;
            return need;
        }
        const rows = residuals(puzzle.rowClues, C), cols = residuals(puzzle.colClues, R);
        if (!rows || !cols) return { solutions, timeout };
        const grid = Array.from({ length: R }, () => Array(C).fill(0));
        const blocked = new Uint8Array(R * C);
        const required = [];
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            if (hints[r][c] === 'w') blocked[r * C + c] = 1;
            else if (hints[r][c]) {
                const minLength = hints[r][c] === 'o' ? 1 : hints[r][c] === 'm' ? 3 : 2;
                required.push({ r, c, minLength });
            }
        }

        // Precompute the ship cells and the rectangle excluded by no-touching.
        const options = [[], [], [], [], []];
        function candidate(r, c, length, vertical) {
            const height = vertical ? length : 1, width = vertical ? 1 : length;
            if (r + height > R || c + width > C) return;
            const cells = [], halo = [];
            for (let i = 0; i < length; i++) {
                const y = vertical ? r + i : r, x = vertical ? c : c + i;
                if (rows[y] === 0 || cols[x] === 0) return;
                const part = length === 1 ? 'o' : i === 0 ? (vertical ? 't' : 'l')
                    : i === length - 1 ? (vertical ? 'b' : 'r') : 'm';
                if (hints[y][x] && hints[y][x] !== part) return;
                cells.push({ y, x, pos: y * C + x });
            }
            for (let y = Math.max(0, r - 1); y <= Math.min(R - 1, r + height); y++) {
                for (let x = Math.max(0, c - 1); x <= Math.min(C - 1, c + width); x++) {
                    const inside = y >= r && y < r + height && x >= c && x < c + width;
                    if (!inside && hints[y][x] && hints[y][x] !== 'w') return;
                    halo.push(y * C + x);
                }
            }
            options[length].push({ r, c, height, width, cells, halo });
        }
        for (let length = 1; length <= 4; length++) {
            for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
                candidate(r, c, length, false);
                if (length > 1) candidate(r, c, length, true);
            }
        }

        function canPlace(ship) {
            if (rows[ship.r] !== null && rows[ship.r] < ship.width) return false;
            if (cols[ship.c] !== null && cols[ship.c] < ship.height) return false;
            for (const { y, x, pos } of ship.cells) {
                if (blocked[pos] || rows[y] === 0 || cols[x] === 0) return false;
            }
            return true;
        }

        function place(ship, delta) {
            for (const pos of ship.halo) blocked[pos] += delta;
            for (const { y, x } of ship.cells) {
                grid[y][x] += delta;
                if (rows[y] !== null) rows[y] -= delta;
                if (cols[x] !== null) cols[x] -= delta;
            }
        }

        // Remaining ship cells must fit outside every halo and completed line.
        const available = new Int32Array(C);
        function feasible(remaining, length) {
            let requiredCount = 0;
            for (const { r, c, minLength } of required) {
                if (grid[r][c]) continue;
                if (length < minLength || rows[r] === 0 || cols[c] === 0) return false;
                requiredCount++;
            }
            if (requiredCount > remaining) return false;
            available.fill(0);
            let capacity = 0, rowNeed = 0, colNeed = 0;
            for (let r = 0; r < R; r++) {
                if (rows[r] === 0) continue;
                let free = 0;
                for (let c = 0; c < C; c++) if (cols[c] !== 0 && !blocked[r * C + c]) {
                    free++;
                    available[c]++;
                }
                if (rows[r] !== null) {
                    if (free < rows[r]) return false;
                    rowNeed += rows[r];
                }
                capacity += free;
            }
            for (let c = 0; c < C; c++) if (cols[c] !== null) {
                if (available[c] < cols[c]) return false;
                colNeed += cols[c];
            }
            return capacity >= remaining && rowNeed <= remaining && colNeed <= remaining;
        }

        function search(depth, first, remaining) {
            if (performance.now() - start > 4000) { timeout = true; return; }
            if (!feasible(remaining, FLEET[depth] || 0)) return;
            if (depth === FLEET.length) {
                solutions.push(grid.map(row => row.slice()));
                return;
            }
            // Equal-length ships are indistinguishable. Enumerate their entire
            // group in increasing order from the same static option list.
            const length = FLEET[depth], list = options[length];
            for (let i = first; i < list.length; i++) {
                const ship = list[i];
                if (!canPlace(ship)) continue;
                place(ship, 1);
                search(depth + 1, FLEET[depth + 1] === length ? i + 1 : 0, remaining - length);
                place(ship, -1);
                if (timeout || solutions.length >= 10) return;
            }
        }
        search(0, 0, total);
        return { solutions, timeout };
    }
    window.solveBattleship = solveBattleshipBT;
})();

(function () {
    function jsDoppelblockSolver(puzzle) {
        const N = puzzle.size, clues = puzzle.clues, userGrid = puzzle.grid;
        const maxSolutions = 10, solutions = [];
        if (!Number.isInteger(N) || N < 3) return solutions;
        const givens = new Int16Array(N * N).fill(-1);
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
            const cell = userGrid[r][c];
            if (cell.type === 'black') givens[r * N + c] = 0;
            else if (cell.type === 'number') {
                if (!Number.isInteger(cell.value) || cell.value < 1 || cell.value > N - 2) return solutions;
                givens[r * N + c] = cell.value;
            }
        }

        // Complete line candidates enforce two indistinguishable black cells,
        // every number once, and the sum strictly between the black cells.
        // Each permutation is stored once and shared by row/column domains.
        let count = 1;
        for (let v = 2; v <= N; v++) count *= v;
        count /= 2;
        const permutations = new Uint8Array(count * N), groups = new Map(), all = [];
        const row = new Uint8Array(N);
        let nextPermutation = 0;
        function generate(pos, used, blacks, sum) {
            if (pos === N) {
                if (!groups.has(sum)) groups.set(sum, []);
                groups.get(sum).push(nextPermutation);
                all.push(nextPermutation);
                permutations.set(row, nextPermutation++ * N);
                return;
            }
            if (blacks < 2) {
                row[pos] = 0;
                generate(pos + 1, used, blacks + 1, sum);
            }
            for (let v = 1; v <= N - 2; v++) {
                const bit = 1 << v;
                if (used & bit) continue;
                row[pos] = v;
                generate(pos + 1, used | bit, blacks, sum + (blacks === 1 ? v : 0));
            }
        }
        generate(0, 0, 0, 0);
        const lines = [];
        for (let axis = 0; axis < 2; axis++) for (let i = 0; i < N; i++) {
            const a = clues[axis ? 'top' : 'left'][i], b = clues[axis ? 'bottom' : 'right'][i];
            if (a != null && b != null && a !== b) return solutions;
            const sum = a == null ? b : a;
            const source = sum == null ? all : (groups.get(sum) || []);
            const given = [];
            for (let j = 0; j < N; j++) {
                const v = givens[axis ? j * N + i : i * N + j];
                if (v >= 0) given.push([j, v]);
            }
            const candidates = source.filter((candidate) =>
                given.every(([j, v]) => permutations[candidate * N + j] === v));
            if (!candidates.length) return solutions;
            lines.push(candidates);
        }

        // Enforce agreement at every row/column intersection. Removing the
        // last support for a value queues the crossing line for another pass.
        function propagate(domains, initial) {
            const supports = domains.map((domain) => {
                const masks = new Int32Array(N);
                for (const candidate of domain) for (let j = 0; j < N; j++)
                    masks[j] |= 1 << permutations[candidate * N + j];
                return masks;
            });
            const queue = initial ? initial.slice() : Array.from({ length: 2 * N }, (_, i) => i);
            const queued = new Uint8Array(2 * N);
            for (const i of queue) queued[i] = 1;
            for (let head = 0; head < queue.length; head++) {
                const i = queue[head], axis = i >= N, line = i % N;
                queued[i] = 0;
                const previous = domains[i], kept = [], masks = new Int32Array(N);
                for (const candidate of previous) {
                    let ok = true;
                    for (let j = 0; j < N; j++) {
                        const cross = axis ? j : N + j;
                        if (!(supports[cross][line] & (1 << permutations[candidate * N + j]))) { ok = false; break; }
                    }
                    if (ok) {
                        kept.push(candidate);
                        for (let j = 0; j < N; j++) masks[j] |= 1 << permutations[candidate * N + j];
                    }
                }
                if (!kept.length) return false;
                if (kept.length === previous.length) continue;
                domains[i] = kept;
                for (let j = 0; j < N; j++) if (supports[i][j] !== masks[j]) {
                    supports[i][j] = masks[j];
                    const cross = axis ? j : N + j;
                    if (!queued[cross]) { queued[cross] = 1; queue.push(cross); }
                }
            }
            return true;
        }
        function search(domains, initial) {
            if (solutions.length >= maxSolutions || !propagate(domains, initial)) return;
            let best = -1;
            for (let i = 0; i < 2 * N; i++) if (domains[i].length > 1 &&
                (best < 0 || domains[i].length < domains[best].length)) best = i;
            if (best < 0) {
                solutions.push(domains.slice(0, N).map((domain) =>
                    Array.from(permutations.subarray(domain[0] * N, (domain[0] + 1) * N))));
                return;
            }
            for (const candidate of domains[best]) {
                const next = domains.slice();
                next[best] = [candidate];
                const crossing = Array.from({ length: N }, (_, j) => best < N ? N + j : j);
                search(next, crossing);
                if (solutions.length >= maxSolutions) return;
            }
        }
        search(lines);
        return solutions;
    }

    // ------------------------------------------------------------------
    // API Export
    // ------------------------------------------------------------------
    window.solveDoppelblock = function (puzzle) {
        return jsDoppelblockSolver(puzzle);
    };

    window.buildSimpleDoppelblockExample = function () {
        const sizeInput = document.getElementById('doppelblock-size');
        if (sizeInput) sizeInput.value = 5;
        window.initDoppelblockGrid();

        // 5x5 Example: numbers are 1, 2, 3
        const exampleClues = {
            top: [1, 2, null, 5, null],
            bottom: [null, null, null, null, null],
            left: [null, null, null, null, 3],
            right: [null, null, null, null, null]
        };

        // For a 5x5 Doppelblock solver, clues should be set in inputs
        for (let c = 0; c < 5; c++) {
            const topInput = document.querySelector(`.doppelblock-clue[data-pos="top"][data-idx="${c}"] input`);
            if (topInput && exampleClues.top[c] !== null) topInput.value = exampleClues.top[c];
        }
        for (let r = 0; r < 5; r++) {
            const leftInput = document.querySelector(`.doppelblock-clue[data-pos="left"][data-idx="${r}"] input`);
            if (leftInput && exampleClues.left[r] !== null) leftInput.value = exampleClues.left[r];
        }

        if (window.doppelblockClues) {
            window.doppelblockClues.top = exampleClues.top;
            window.doppelblockClues.bottom = exampleClues.bottom;
            window.doppelblockClues.left = exampleClues.left;
            window.doppelblockClues.right = exampleClues.right;
        }
    };
})();

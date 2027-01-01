(function() {
    window.solveHaisuslow = function(puzzle) {
        const startTime = performance.now();
        const timeoutLimit = 3500;
        let isTimeout = false;

        const R = puzzle.rows || puzzle.R;
        const C = puzzle.cols || puzzle.C;
        const edges = puzzle.edges || {};
        const puzzleGrid = puzzle.grid;

        const maxSolutions = 5;
        const solutions = [];

        const regionMap = Array(R).fill().map(() => Array(C).fill(-1));
        const regions = [];
        let startPos = null;
        let goalPos = null;

        for(let r=0; r<R; r++) {
            for(let c=0; c<C; c++) {
                const val = puzzleGrid[r][c];
                if (val === 'S') startPos = {r, c};
                if (val === 'G') goalPos = {r, c};
            }
        }

        if (!startPos || !goalPos) {
            return { solutions: [], timeout: false, error: "Start (S) and Goal (G) required" };
        }

        let regionCount = 0;
        for(let r=0; r<R; r++) {
            for(let c=0; c<C; c++) {
                if (regionMap[r][c] === -1) {
                    const q = [{r,c}];
                    regionMap[r][c] = regionCount;
                    const cells = [{r,c}];
                    let clue = null;

                    if (typeof puzzleGrid[r][c] === 'number') clue = puzzleGrid[r][c];

                    let head = 0;
                    while(head < q.length) {
                        const curr = q[head++];
                        const dirs = [
                            {dr: -1, dc: 0, type: 'h', id: `h_${curr.r}_${curr.c}`},
                            {dr: 1, dc: 0, type: 'h', id: `h_${curr.r+1}_${curr.c}`},
                            {dr: 0, dc: -1, type: 'v', id: `v_${curr.r}_${curr.c}`},
                            {dr: 0, dc: 1, type: 'v', id: `v_${curr.r}_${curr.c+1}`}
                        ];

                        for(const d of dirs) {
                            const nr = curr.r + d.dr;
                            const nc = curr.c + d.dc;

                            if (nr>=0 && nr<R && nc>=0 && nc<C) {
                                let edgeId;
                                if (d.dr === -1) edgeId = `h_${curr.r}_${curr.c}`;
                                else if (d.dr === 1) edgeId = `h_${curr.r+1}_${curr.c}`;
                                else if (d.dc === -1) edgeId = `v_${curr.r}_${curr.c}`;
                                else edgeId = `v_${curr.r}_${curr.c+1}`;

                                if (!edges[edgeId]) {
                                    if (regionMap[nr][nc] === -1) {
                                        regionMap[nr][nc] = regionCount;
                                        q.push({r: nr, c: nc});
                                        cells.push({r: nr, c: nc});
                                        if (typeof puzzleGrid[nr][nc] === 'number') {
                                            if (clue !== null && clue !== puzzleGrid[nr][nc]) {
                                                return { solutions: [], timeout: false, error: "Conflicting clues in region" };
                                            }
                                            clue = puzzleGrid[nr][nc];
                                        }
                                    }
                                }
                            }
                        }
                    }

                    regions.push({id: regionCount, cells, clue});
                    regionCount++;
                }
            }
        }

        const totalCells = R * C;
        const start = startPos.r * C + startPos.c;
        const goal = goalPos.r * C + goalPos.c;
        const edgeA = [], edgeB = [];
        const cellEdges = Array.from({ length: totalCells }, () => []);
        const regionEdges = Array.from({ length: regionCount }, () => []);
        const regionOf = new Int32Array(totalCells);
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            regionOf[r * C + c] = regionMap[r][c];
        }
        function addEdge(a, b) {
            const e = edgeA.length;
            edgeA.push(a);
            edgeB.push(b);
            cellEdges[a].push(e);
            cellEdges[b].push(e);
            if (regionOf[a] !== regionOf[b]) {
                regionEdges[regionOf[a]].push(e);
                regionEdges[regionOf[b]].push(e);
            }
        }
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
            const p = r * C + c;
            if (r + 1 < R) addEdge(p, p + C);
            if (c + 1 < C) addEdge(p, p + 1);
        }

        // A region visited k times has 2k path edges crossing its boundary,
        // minus one for each global endpoint in that region. This turns the
        // visit clues into exact edge-count constraints before path ordering.
        const constraints = [];
        for (let p = 0; p < totalCells; p++) {
            constraints.push({ edges: cellEdges[p], target: p === start || p === goal ? 1 : 2 });
        }
        for (let r = 0; r < regionCount; r++) {
            if (regions[r].clue === null) continue;
            const endpoints = (regionOf[start] === r ? 1 : 0) + (regionOf[goal] === r ? 1 : 0);
            constraints.push({ edges: regionEdges[r], target: 2 * regions[r].clue - endpoints });
        }

        function propagate(state) {
            let changed = true;
            while (changed) {
                changed = false;
                for (const constraint of constraints) {
                    let used = 0, unknown = 0;
                    for (const e of constraint.edges) {
                        if (state[e] === 1) used++;
                        else if (state[e] === -1) unknown++;
                    }
                    const need = constraint.target - used;
                    if (need < 0 || need > unknown) return false;
                    if (unknown && (need === 0 || need === unknown)) {
                        const value = need === 0 ? 0 : 1;
                        for (const e of constraint.edges) if (state[e] === -1) state[e] = value;
                        changed = true;
                    }
                }

                // Selected edges must form disjoint paths. Any edge joining
                // vertices already joined by selected edges would close a
                // cycle, which can never be part of a Hamiltonian S-G path.
                const parent = Int32Array.from({ length: totalCells }, (_, p) => p);
                function find(p) {
                    while (parent[p] !== p) {
                        parent[p] = parent[parent[p]];
                        p = parent[p];
                    }
                    return p;
                }
                for (let e = 0; e < state.length; e++) if (state[e] === 1) {
                    const a = find(edgeA[e]), b = find(edgeB[e]);
                    if (a === b) return false;
                    parent[a] = b;
                }
                for (let e = 0; e < state.length; e++) if (state[e] === -1 && find(edgeA[e]) === find(edgeB[e])) {
                    state[e] = 0;
                    changed = true;
                }
            }

            // All cells must remain connected by selected or undecided
            // edges. An isolated component cannot be repaired later.
            const seen = new Uint8Array(totalCells);
            const queue = [start];
            seen[start] = 1;
            for (let head = 0; head < queue.length; head++) {
                const p = queue[head];
                for (const e of cellEdges[p]) if (state[e] !== 0) {
                    const q = edgeA[e] ^ edgeB[e] ^ p;
                    if (!seen[q]) { seen[q] = 1; queue.push(q); }
                }
            }
            return queue.length === totalCells;
        }

        function solve(state) {
            if (isTimeout || solutions.length >= maxSolutions) return;
            if (performance.now() - startTime > timeoutLimit) {
                isTimeout = true;
                return;
            }
            if (!propagate(state)) return;

            // Branch on a tight exact-count constraint, considering complete
            // local choices together so degree deductions happen immediately.
            let choice = null, choiceNeed = 0, choiceCount = Infinity;
            for (const constraint of constraints) {
                let used = 0;
                const unknown = [];
                for (const e of constraint.edges) {
                    if (state[e] === 1) used++;
                    else if (state[e] === -1) unknown.push(e);
                }
                if (!unknown.length) continue;
                const need = constraint.target - used;
                let combinations = 1;
                for (let i = 1; i <= Math.min(need, unknown.length - need); i++) {
                    combinations = combinations * (unknown.length - i + 1) / i;
                }
                if (combinations < choiceCount) {
                    choice = unknown;
                    choiceNeed = need;
                    choiceCount = combinations;
                }
            }
            if (choice === null) {
                const pathGrid = Array.from({ length: R }, () => Array(C).fill(null));
                pathGrid[startPos.r][startPos.c] = '.';
                let p = start, previous = -1, count = 1;
                while (p !== goal) {
                    let next = -1;
                    for (const e of cellEdges[p]) if (state[e] === 1) {
                        const q = edgeA[e] ^ edgeB[e] ^ p;
                        if (q !== previous) { next = q; break; }
                    }
                    if (next === -1 || ++count > totalCells) return;
                    const delta = p - next;
                    pathGrid[Math.floor(next / C)][next % C] = delta === -C ? '^' : delta === C ? 'v' : delta === -1 ? '<' : '>';
                    previous = p;
                    p = next;
                }
                if (count === totalCells) solutions.push(pathGrid);
                return;
            }

            function choose(index, remaining, child) {
                if (isTimeout || solutions.length >= maxSolutions) return;
                if (index === choice.length) { solve(child); return; }
                const e = choice[index];
                if (remaining > 0) {
                    const included = child.slice();
                    included[e] = 1;
                    choose(index + 1, remaining - 1, included);
                }
                if (remaining < choice.length - index) {
                    child[e] = 0;
                    choose(index + 1, remaining, child);
                }
            }
            choose(0, choiceNeed, state.slice());
        }

        solve(new Int8Array(edgeA.length).fill(-1));
        return { solutions, timeout: isTimeout };
    };
})();

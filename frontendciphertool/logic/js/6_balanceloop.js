/* 6_balanceloop.js — Balance Loop solver
 *
 * Cell-order search with incremental clue pruning: for every clue cell that
 * has already been assigned, the two arms have a current run length and a
 * maximum possible run length. Colour and sum constraints are checked against
 * those intervals, so impossible branches are rejected before the whole grid
 * is filled. Local edge matching and the final independent rules check are
 * unchanged; timeout and solution limits are unchanged.
 */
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

    function solveBalanceloopBT(puzzle) {
        const R = puzzle.rows;
        const C = puzzle.cols;
        const startGrid = puzzle.grid;

        let solutions = [];
        let timeoutFlag = false;
        let nodeCount = 0;
        const start = performance.now();

        const clueCells = [];
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (startGrid[r][c].clue) clueCells.push({ r, c, pos: r * C + c, clue: startGrid[r][c].clue });
        clueCells.sort((a, b) => a.pos - b.pos);

        function armBounds(grid, r, c, dr, dc, idx) {
            let lo = 0, hi = 0;
            // Current run: stop at the first cell that is not a straight tile.
            let y = r + dr, x = c + dc;
            while (y >= 0 && y < R && x >= 0 && x < C) {
                const type = grid[y][x].type;
                if (type !== 1 && type !== 2) break;
                lo++;
                y += dr; x += dc;
            }
            // Possible run: unassigned cells can still become straight tiles;
            // assigned non-straight cells and the board edge are hard stops.
            y = r + dr; x = c + dc;
            while (y >= 0 && y < R && x >= 0 && x < C) {
                const type = grid[y][x].type;
                const pos = y * C + x;
                if (pos < idx) {
                    if (type !== 1 && type !== 2) break;
                    hi++;
                } else {
                    hi++;
                }
                y += dr; x += dc;
            }
            return [lo + 1, hi + 1];
        }

        function partialCluesOK(gridCopy, idx) {
            for (const cc of clueCells) {
                if (cc.pos >= idx) break;
                const { r, c, clue } = cc;
                const type = gridCopy[r][c].type;
                if (!type) return false;
                const s = SHAPES[type];
                const dirs = [];
                if (s.u) dirs.push([-1, 0]);
                if (s.d) dirs.push([1, 0]);
                if (s.l) dirs.push([0, -1]);
                if (s.r) dirs.push([0, 1]);
                if (dirs.length !== 2) return false;
                const a = armBounds(gridCopy, r, c, dirs[0][0], dirs[0][1], idx);
                const b = armBounds(gridCopy, r, c, dirs[1][0], dirs[1][1], idx);
                if (clue.color === 'b') {
                    if (Math.max(a[0], b[0]) > Math.min(a[1], b[1])) return false;
                } else if (clue.color === 'w') {
                    if (a[0] === a[1] && b[0] === b[1] && a[0] === b[0]) return false;
                } else return false;
                if (clue.val !== null) {
                    if (a[0] + b[0] > clue.val || a[1] + b[1] < clue.val) return false;
                    if (clue.color === 'b') {
                        if (clue.val % 2 !== 0) return false;
                        const half = clue.val / 2;
                        if (half < Math.max(a[0], b[0]) || half > Math.min(a[1], b[1])) return false;
                    }
                }
            }
            return true;
        }

        function solve(gridCopy, idx) {
            if (timeoutFlag) return false;
            
            // Limit execution time to 3 seconds safely
            if ((++nodeCount & 0x3FF) === 0 && performance.now() - start > 3000) {
                timeoutFlag = true;
                return false;
            }

            if (solutions.length >= 10) return true;
            if (!partialCluesOK(gridCopy, idx)) return false;

            if (idx === R * C) {
                if (checkGlobalConstraints(gridCopy, R, C)) {
                    solutions.push(gridCopy.map(row => row.map(cell => cell.type)));
                    return solutions.length >= 10;
                }
                return false;
            }

            const r = Math.floor(idx / C);
            const c = idx % C;

            const upReq = (r > 0) && SHAPES[gridCopy[r - 1][c].type].d;
            const leftReq = (c > 0) && SHAPES[gridCopy[r][c - 1].type].r;

            const isTop = (r === 0);
            const isBottom = (r === R - 1);
            const isLeft = (c === 0);
            const isRight = (c === C - 1);

            let validShapes = [];
            for (let t = 0; t <= 6; t++) {
                const s = SHAPES[t];
                if (isTop && s.u) continue;
                if (!isTop && !!s.u !== !!upReq) continue;
                if (isLeft && s.l) continue;
                if (!isLeft && !!s.l !== !!leftReq) continue;
                if (isRight && s.r) continue;
                if (isBottom && s.d) continue;
                if (gridCopy[r][c].clue && t === 0) continue;
                validShapes.push(t);
            }

            for (let type of validShapes) {
                gridCopy[r][c].type = type;
                if (solve(gridCopy, idx + 1)) return true;
            }

            gridCopy[r][c].type = 0;
            return false;
        }

        solve(startGrid, 0);

        return {
            solutions: solutions,
            timeout: timeoutFlag
        };
    }

    window.solveBalanceloop = solveBalanceloopBT;


})();

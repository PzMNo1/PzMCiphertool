/* 37_nanro.js — window.solveNanro({rows,cols,hBorders,vBorders,clues}) → {solutions,timeout}
 * clues = {"r,c": number}  线索格（该区域填充数量）
 * solution = grid[R][C]: number(填充值) or 0(空) */
window.solveNanro = function ({ rows: R, cols: C, hBorders: hB, vBorders: vB, clues }) {
    const TM = 3500, MX = 50, t0 = performance.now(), N = R * C;
    let timeout = false;
    const solutions = [];
    if (!N) return { solutions, timeout };

    // BFS regions
    const regOf = new Int16Array(N).fill(-1), regs = [];
    for (let i = 0; i < N; i++) {
        if (regOf[i] >= 0) continue;
        const id = regs.length, q = [i], cells = []; regOf[i] = id;
        while (q.length) {
            const p = q.shift(), r = p / C | 0, c = p % C; cells.push(p);
            const go = n => { if (regOf[n] < 0) { regOf[n] = id; q.push(n); } };
            if (r > 0 && !hB[r - 1][c]) go(p - C);
            if (r < R - 1 && !hB[r][c]) go(p + C);
            if (c > 0 && !vB[r][c - 1]) go(p - 1);
            if (c < C - 1 && !vB[r][c]) go(p + 1);
        }
        regs.push(cells);
    }
    // Each clue describes its entire room, including when the clue cell is empty.
    const regClue = new Array(regs.length).fill(-1); // -1=no clue
    for (const k in clues) {
        const [r, c] = k.split(',').map(Number);
        const id = regOf[r * C + c];
        if (!Number.isInteger(clues[k]) || clues[k] < 1 || clues[k] > regs[id].length) return { solutions, timeout };
        if (regClue[id] !== -1 && regClue[id] !== clues[k]) return { solutions, timeout };
        regClue[id] = clues[k];
    }
    const count = new Int32Array(regs.length);
    const minimum = regClue.map(n => n < 0 ? 1 : n);
    const maximum = regs.map((cells, id) => regClue[id] < 0 ? cells.length : regClue[id]);
    const neighbors = Array.from({ length: N }, (_, p) => {
        const r = (p / C) | 0, c = p % C;
        const ns = [];
        if (r > 0) ns.push(p - C);
        if (c > 0) ns.push(p - 1);
        if (r + 1 < R) ns.push(p + C);
        if (c + 1 < C) ns.push(p + 1);
        return ns;
    });
    const G = new Int8Array(N); // 1 = filled, 0 = available, -1 = excluded
    const contacts = new Uint8Array(N);
    const squares = Array.from({ length: N }, () => []);
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
        const p = r * C + c, cells = [p, p + 1, p + C, p + C + 1];
        for (const q of cells) squares[q].push(cells.filter(x => x !== q));
    }

    function allowed(p) {
        const id = regOf[p];
        if (G[p] !== 0 || count[id] === maximum[id]) return false;
        for (const a of squares[p]) {
            if (G[a[0]] === 1 && G[a[1]] === 1 && G[a[2]] === 1) return false;
        }
        // Unclued rooms can still grow, so only fixed counts exclude an edge now.
        for (const q of neighbors[p]) {
            const other = regOf[q];
            if (G[q] === 1 && id !== other && regClue[id] > 0 && regClue[id] === regClue[other]) return false;
        }
        return true;
    }
    function record() {
        for (let p = 0; p < N; p++) if (G[p] === 1) {
            for (const q of neighbors[p]) {
                if (G[q] === 1 && regOf[p] !== regOf[q] && count[regOf[p]] === count[regOf[q]]) return;
            }
        }
        solutions.push(Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => {
            const p = r * C + c;
            return G[p] === 1 ? count[regOf[p]] : 0;
        })));
    }

    let nodes = 0;
    function grow(p, needed) {
        if ((++nodes & 255) === 0 && performance.now() - t0 > TM) { timeout = true; return; }
        G[p] = 1;
        const id = regOf[p];
        if (++count[id] <= minimum[id]) needed--;
        for (const q of neighbors[p]) contacts[q]++;
        // Once the minima are met, larger supersets in unclued rooms may
        // still be valid, even if equal counts currently prevent recording.
        if (!needed) record();

        // Every connected extension must include a cell on the frontier. Branch
        // on the first such cell it includes, excluding earlier ones until we
        // backtrack to avoid enumerating permutations of the same shading.
        const choices = [];
        for (let q = 0; q < N; q++) if (contacts[q] && allowed(q)) choices.push(q);
        choices.sort((a, b) => count[regOf[a]] - count[regOf[b]]);
        for (const q of choices) {
            if (timeout || solutions.length >= MX) break;
            grow(q, needed);
            G[q] = -1;
        }
        for (const q of choices) G[q] = 0;
        for (const q of neighbors[p]) contacts[q]--;
        count[id]--;
        G[p] = 0;
    }

    // Every room is used. The first filled cell in the smallest room gives
    // each solution exactly one root, even when that room has no clue.
    const rootRoom = regs.reduce((a, b) => a.length <= b.length ? a : b);
    const needed = minimum.reduce((a, b) => a + b, 0);
    for (const root of rootRoom) {
        grow(root, needed);
        if (timeout || solutions.length >= MX) break;
        G[root] = -1;
    }
    return { solutions, timeout };
};

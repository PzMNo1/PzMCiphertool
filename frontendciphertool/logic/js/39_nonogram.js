/* 39_nonogram.js — window.solveNonogram({rows,cols,rowClues,colClues}) → {solutions,timeout}
 * Line-candidate propagation + MRV backtracking (Heuristic-Learning pilot v2 approach).
 * rowClues = [[2,1],[3],...], colClues = [[1],[2,2],...]
 * solutions = bool[][][] (true=filled), timeout = the search hit the time limit.
 * At most 20 solutions are returned; stops when the search space is exhausted. */
window.solveNonogram = function ({ rows: R, cols: C, rowClues: rc, colClues: cc } = {}) {
    const TM = 3500, MX = 20;
    const now = (typeof performance !== 'undefined' && performance.now)
        ? () => performance.now() : () => Date.now();
    const t0 = now();
    const res = { solutions: [], timeout: false };

    const normClue = clue => {
        if (!Array.isArray(clue)) return null;
        const out = [];
        for (const v of clue) {
            if (!Number.isInteger(v) || v < 0) return null;
            if (v > 0) out.push(v);
        }
        return out;
    };

    if (!Number.isInteger(R) || !Number.isInteger(C) || R < 1 || C < 1) return res;
    if (rc !== undefined && rc !== null && !Array.isArray(rc)) return res;
    if (cc !== undefined && cc !== null && !Array.isArray(cc)) return res;

    const rowClues = [], colClues = [];
    for (let r = 0; r < R; r++) {
        const v = rc && r < rc.length ? rc[r] : undefined;
        if (v === undefined || v === null) { rowClues.push([]); continue; }
        const clue = normClue(v);
        if (clue === null) return res;
        rowClues.push(clue);
    }
    for (let c = 0; c < C; c++) {
        const v = cc && c < cc.length ? cc[c] : undefined;
        if (v === undefined || v === null) { colClues.push([]); continue; }
        const clue = normClue(v);
        if (clue === null) return res;
        colClues.push(clue);
    }

    let rowFill = 0, colFill = 0;
    for (const clue of rowClues) for (const v of clue) rowFill += v;
    for (const clue of colClues) for (const v of clue) colFill += v;
    if (rowFill !== colFill) return res;

    // Masks are 32-bit numbers for the UI's sizes; BigInt keeps wider boards exact.
    const big = R > 30 || C > 30;
    const zero = big ? 0n : 0;
    const bits = new Array(Math.max(R, C) + 1), lows = new Array(bits.length);
    for (let i = 0; i < bits.length; i++) {
        bits[i] = big ? 1n << BigInt(i) : 1 << i;
        lows[i] = big ? bits[i] - 1n : bits[i] - 1;
    }

    let timedOut = false;
    const cache = new Map();
    function patterns(clue, n) {
        const key = n + ':' + clue.join(',');
        const hit = cache.get(key);
        if (hit) return hit;
        const out = [];
        let need = clue.length - 1;
        for (const v of clue) need += v;
        if (clue.length === 0) {
            out.push(zero);
        } else if (need <= n) {
            let ticks = 0;
            const rec = (i, pos, mask) => {
                if (timedOut) return;
                if ((++ticks & 2047) === 0 && now() - t0 > TM) { timedOut = true; return; }
                if (i === clue.length) { out.push(mask); return; }
                const len = clue[i];
                let tail = 0;
                for (let k = i + 1; k < clue.length; k++) tail += clue[k];
                tail += clue.length - i - 1;
                const last = n - len - tail;
                for (let start = pos; start <= last && !timedOut; start++) {
                    const shifted = big ? lows[len] << BigInt(start) : lows[len] << start;
                    rec(i + 1, start + len + 1, mask | shifted);
                }
            };
            rec(0, 0, zero);
            if (timedOut) return [];
        }
        cache.set(key, out);
        return out;
    }

    const rowSets = [], colSets = [];
    for (let r = 0; r < R; r++) {
        const p = patterns(rowClues[r], C);
        if (timedOut) { res.timeout = true; return res; }
        if (p.length === 0) return res;
        rowSets.push(new Set(p));
    }
    for (let c = 0; c < C; c++) {
        const p = patterns(colClues[c], R);
        if (timedOut) { res.timeout = true; return res; }
        if (p.length === 0) return res;
        colSets.push(new Set(p));
    }

    function propagate(rs, cs, todo) {
        let work = 0;
        while (todo.length) {
            if ((++work & 255) === 0 && now() - t0 > TM) { timedOut = true; return false; }
            const item = todo.pop(), kind = item[0], idx = item[1];
            const sets = kind === 0 ? rs : cs;
            const width = kind === 0 ? C : R;
            const other = kind === 0 ? cs : rs;
            const otherWidth = kind === 0 ? R : C;
            const cand = sets[idx];
            if (!cand || cand.size === 0) return false;
            let one = lows[width], any = zero;
            cand.forEach(m => { one &= m; any |= m; });
            const zeroBits = lows[width] & ~any;
            const crossBit = bits[idx];
            for (let k = 0; k < otherWidth; k++) {
                const b = bits[k];
                const mustOne = Boolean(one & b);
                if (!mustOne && !Boolean(zeroBits & b)) continue;
                const next = new Set();
                other[k].forEach(m => { if (Boolean(m & crossBit) === mustOne) next.add(m); });
                if (next.size === 0) return false;
                if (next.size !== other[k].size) {
                    other[k] = next;
                    todo.push([1 - kind, k]);
                }
            }
        }
        return true;
    }

    function rec(rs, cs, todo) {
        if (now() - t0 > TM) { timedOut = true; return; }
        if (!propagate(rs, cs, todo)) return;
        let best = null;
        for (let i = 0; i < R; i++) {
            if (rs[i].size > 1 && (!best || rs[i].size < best.size)) best = { size: rs[i].size, kind: 0, idx: i };
        }
        for (let j = 0; j < C; j++) {
            if (cs[j].size > 1 && (!best || cs[j].size < best.size)) best = { size: cs[j].size, kind: 1, idx: j };
        }
        if (!best) {
            const grid = new Array(R);
            for (let i = 0; i < R; i++) {
                const mask = rs[i].values().next().value;
                const row = new Array(C);
                for (let j = 0; j < C; j++) row[j] = Boolean(mask & bits[j]);
                grid[i] = row;
            }
            res.solutions.push(grid);
            return;
        }
        const list = Array.from((best.kind === 0 ? rs : cs)[best.idx]);
        list.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
        for (let t = 0; t < list.length; t++) {
            if (timedOut || res.solutions.length >= MX) return;
            const r2 = new Array(R), c2 = new Array(C);
            for (let i = 0; i < R; i++) r2[i] = new Set(rs[i]);
            for (let j = 0; j < C; j++) c2[j] = new Set(cs[j]);
            (best.kind === 0 ? r2 : c2)[best.idx] = new Set([list[t]]);
            rec(r2, c2, [[best.kind, best.idx]]);
            if (timedOut) return;
        }
    }

    const todo = [];
    for (let r = 0; r < R; r++) todo.push([0, r]);
    for (let c = 0; c < C; c++) todo.push([1, c]);
    rec(rowSets, colSets, todo);
    res.timeout = timedOut;
    return res;
};

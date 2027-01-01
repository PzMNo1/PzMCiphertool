/* 31_lits.js — LITS solver: window.solveLITS({rows,cols,hBorders,vBorders}) → {solutions,timeout} */
window.solveLITS = function ({ rows: R, cols: C, hBorders: hB, vBorders: vB }) {
    const TM = 3500, MX = 100, t0 = performance.now(), N = R * C;
    let out = false;
    const SH = {
        L: [[[0,0],[1,0],[2,0],[2,1]],[[0,0],[0,1],[0,2],[1,0]],[[0,0],[0,1],[1,1],[2,1]],[[0,2],[1,0],[1,1],[1,2]],
            [[0,1],[1,1],[2,1],[2,0]],[[0,0],[1,0],[1,1],[1,2]],[[0,0],[0,1],[1,0],[2,0]],[[0,0],[0,1],[0,2],[1,2]]],
        I: [[[0,0],[1,0],[2,0],[3,0]],[[0,0],[0,1],[0,2],[0,3]]],
        T: [[[0,0],[0,1],[0,2],[1,1]],[[0,0],[1,0],[2,0],[1,1]],[[1,0],[1,1],[1,2],[0,1]],[[1,0],[0,1],[1,1],[2,1]]],
        S: [[[0,1],[0,2],[1,0],[1,1]],[[0,0],[1,0],[1,1],[2,1]],[[0,0],[0,1],[1,1],[1,2]],[[0,1],[1,0],[1,1],[2,0]]]
    };
    // BFS区域
    const vis = new Uint8Array(N), regs = [];
    for (let i = 0; i < N; i++) {
        if (vis[i]) continue;
        const q = [i], cells = []; vis[i] = 1;
        while (q.length) {
            const p = q.shift(), r = p / C | 0, c = p % C; cells.push(p);
            const add = n => { if (!vis[n]) { vis[n] = 1; q.push(n); } };
            if (r > 0 && !hB[r-1][c]) add(p-C);
            if (r < R-1 && !hB[r][c]) add(p+C);
            if (c > 0 && !vB[r][c-1]) add(p-1);
            if (c < C-1 && !vB[r][c]) add(p+1);
        }
        regs.push(cells);
    }
    // 枚举每区域合法放置
    const opts = [];
    for (const reg of regs) {
        if (reg.length < 4) return { solutions: [], timeout: false };
        const rs = new Set(reg), o = [], sg = new Set();
        for (const t in SH) for (const sh of SH[t]) for (const a of reg) {
            const ar = a/C|0, ac = a%C, cs = [];
            let ok = true;
            for (const [dr,dc] of sh) { const n = (ar+dr)*C+ac+dc; if (ar+dr<0||ar+dr>=R||ac+dc<0||ac+dc>=C||!rs.has(n)){ok=false;break;} cs.push(n); }
            if (!ok) continue;
            const s = new Set(cs);
            if (cs.some(p => { const r=p/C|0,c=p%C; return r<R-1&&c<C-1&&s.has(p+1)&&s.has(p+C)&&s.has(p+C+1); })) continue;
            cs.sort((a,b) => a-b); const k = cs.join(',');
            if (sg.has(k)) continue; sg.add(k); o.push({t,cs});
        }
        if (!o.length) return { solutions: [], timeout: false };
        opts.push(o);
    }
    // Map each cell to its room, then prefer placements with many contacts
    // across room borders. Global connectivity requires such contacts.
    const roomAt = new Int16Array(N); roomAt.fill(-1);
    for (let ri = 0; ri < regs.length; ri++) for (const p of regs[ri]) roomAt[p] = ri;
    for (let ri = 0; ri < opts.length; ri++) {
        for (const o of opts[ri]) {
            let score = 0;
            for (const p of o.cs) {
                const r = p / C | 0, c = p % C;
                if (r > 0 && roomAt[p-C] !== ri) score++;
                if (r + 1 < R && roomAt[p+C] !== ri) score++;
                if (c > 0 && roomAt[p-1] !== ri) score++;
                if (c + 1 < C && roomAt[p+1] !== ri) score++;
            }
            o._score = score;
        }
        opts[ri].sort((a,b) => b._score - a._score);
    }
    // Precompute option masks so pairwise same-type adjacency and 2x2
    // conflicts can be checked while propagating domains.
    const optMask = opts.map(os => os.map(o => {
        let m = 0n;
        for (const p of o.cs) m |= 1n << BigInt(p);
        return m;
    }));
    const nearMask = opts.map((os, ri) => os.map((o, oi) => {
        let m = 0n;
        for (const p of o.cs) {
            const r = p / C | 0, c = p % C;
            if (r > 0) m |= 1n << BigInt(p - C);
            if (r + 1 < R) m |= 1n << BigInt(p + C);
            if (c > 0) m |= 1n << BigInt(p - 1);
            if (c + 1 < C) m |= 1n << BigInt(p + 1);
        }
        return m;
    }));
    const squareMasks = [];
    for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) {
        const p = r * C + c;
        squareMasks.push((1n << BigInt(p)) | (1n << BigInt(p + 1)) |
            (1n << BigInt(p + C)) | (1n << BigInt(p + C + 1)));
    }
    const pairMemo = new Map();
    function pairOK(ri, oi, rj, oj) {
        const key = `${ri},${oi},${rj},${oj}`;
        const old = pairMemo.get(key);
        if (old !== undefined) return old;
        const a = optMask[ri][oi], b = optMask[rj][oj];
        // A selected LITS shape may not touch an equal shape orthogonally.
        if (opts[ri][oi].t === opts[rj][oj].t && ((nearMask[ri][oi] & b) !== 0n)) {
            pairMemo.set(key, false); return false;
        }
        const u = a | b;
        for (const sm of squareMasks) if ((u & sm) === sm) {
            pairMemo.set(key, false); return false;
        }
        pairMemo.set(key, true); return true;
    }
    const G = new Int8Array(N), TG = new Array(N).fill(null), res = [];
    function no2x2At(cs) {
        for (const p of cs) {
            const r = p / C | 0, c = p % C;
            for (let y = Math.max(0, r - 1); y <= Math.min(R - 2, r); y++) {
                for (let x = Math.max(0, c - 1); x <= Math.min(C - 2, c); x++) {
                    const i0 = y * C + x;
                    if (G[i0] && G[i0 + 1] && G[i0 + C] && G[i0 + C + 1]) return false;
                }
            }
        }
        return true;
    }
    function conn() {
        let s=-1, tot=0;
        for (let i=0;i<N;i++) if(G[i]){tot++;if(s<0)s=i;}
        if (!tot) return false;
        const seen=new Uint8Array(N), q=[s]; seen[s]=1; let cnt=1,h=0;
        while(h<q.length){const p=q[h++],r=p/C|0,c=p%C;const tv=n=>{if(G[n]&&!seen[n]){seen[n]=1;cnt++;q.push(n);}};if(r>0)tv(p-C);if(r<R-1)tv(p+C);if(c>0)tv(p-1);if(c<C-1)tv(p+1);}
        return cnt===tot;
    }
    function connPossible(domains) {
        let potential = 0n;
        for (let ri=0; ri<opts.length; ri++) if (domains[ri] !== null) {
            for (const oi of domains[ri]) potential |= optMask[ri][oi];
        }
        let start = -1;
        for (let i=0;i<N;i++) if (G[i]) { start=i; break; }
        if (start < 0) return true;
        const seen = new Uint8Array(N), q = [start]; seen[start]=1; let h=0;
        while (h<q.length) {
            const p=q[h++], r=p/C|0, c=p%C;
            const visit = n => { if (!seen[n] && (G[n] || ((potential >> BigInt(n)) & 1n))) { seen[n]=1; q.push(n); } };
            if (r>0) visit(p-C); if (r+1<R) visit(p+C); if (c>0) visit(p-1); if (c+1<C) visit(p+1);
        }
        for (let i=0;i<N;i++) if (G[i] && !seen[i]) return false;
        return true;
    }
    function solve(depth, domains) {
        if (out||res.length>=MX) return;
        if (!(depth&3)&&performance.now()-t0>TM){out=true;return;}
        if (depth===opts.length){if(conn())res.push(G.slice());return;}
        let best = -1, bestDomain = null;
        for (let ri=0;ri<opts.length;ri++) if (domains[ri] !== null) {
            const d = domains[ri];
            if (!d.length) return;
            if (bestDomain === null || d.length < bestDomain.length) { best=ri; bestDomain=d; if (d.length===1) break; }
        }
        for (const oi of bestDomain) {
            const o = opts[best][oi];
            // Pairwise propagation against every unassigned region.
            const next = domains.slice(); next[best] = null;
            let feasible = true;
            for (let ri=0;ri<opts.length && feasible;ri++) if (next[ri] !== null) {
                const filtered = next[ri].filter(oj => pairOK(best, oi, ri, oj));
                if (!filtered.length) feasible = false;
                next[ri] = filtered;
            }
            if (!feasible) continue;
            for(const p of o.cs){G[p]=1;TG[p]=o.t;}
            if (no2x2At(o.cs) && connPossible(next)) solve(depth+1, next);
            for(const p of o.cs){G[p]=0;TG[p]=null;}
            if(out||res.length>=MX) return;
        }
    }
    const initialDomains = opts.map(os => os.map((_, i) => i));
    solve(0, initialDomains);
    return { solutions: res.map(g => { const s=[]; for(let r=0;r<R;r++) s.push(Array.from(g.subarray(r*C,r*C+C))); return s; }), timeout: out };
};

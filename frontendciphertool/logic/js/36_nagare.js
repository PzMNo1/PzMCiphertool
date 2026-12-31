/* 36_nagare.js — window.solveNagare({rows,cols,clues}) → {solutions,timeout}
 * clues = {"r,c":"black"|"wind-U/D/L/R"|"path-U/D/L/R"}
 * solution = {h:int8[R][C-1], v:int8[R-1][C]}
 *   h[r][c]: 0/2=no, 1=right(→), -1=left(←)
 *   v[r][c]: 0/2=no, 1=down(↓), -1=up(↑)
 *
 * Search: every cell chooses a local directed configuration (unused, or one
 * incoming plus one outgoing edge). Black cells are unused, path clues fix the
 * outgoing direction, and precomputed wind-ray requirements restrict the two
 * flow directions of visited cells. Cell-domain propagation plus MRV
 * branching replaces the raw edge backtracking. Limits are unchanged.
 */
(function () {
'use strict';
function solveNagareNew({ rows: R, cols: C, clues }) {
  const TM = 3500, MX = 20, t0 = performance.now();
  let out = false;
  const N = R * C;
  const U = 0, D = 1, L = 2, Rr = 3;
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const OPP = [1, 0, 3, 2];
  const SON = { U: 0, D: 1, L: 2, R: 3 };

  const black = new Uint8Array(N);
  const pathDir = new Int8Array(N).fill(-1);
  const windDir = new Int8Array(N).fill(-1);
  for (const k in clues) {
    const [r, c] = k.split(',').map(Number), p = r * C + c, v = clues[k];
    if (v === 'black') black[p] = 1;
    else if (v.startsWith('wind-')) windDir[p] = SON[v[5]];
    else if (v.startsWith('path-')) pathDir[p] = SON[v[5]];
  }

  // Wind requirements imposed on visited cells along each wind ray.
  const windReq = new Int8Array(N);
  for (let p = 0; p < N; p++) {
    if (windDir[p] < 0) continue;
    const d = windDir[p], r = p / C | 0, c = p % C;
    let y = r + DIRS[d][0], x = c + DIRS[d][1];
    while (y >= 0 && y < R && x >= 0 && x < C) {
      const q = y * C + x;
      if (black[q] || windDir[q] >= 0) break;
      windReq[q] |= 1 << d;
      y += DIRS[d][0]; x += DIRS[d][1];
    }
  }

  const nH = R * (C - 1), nV = (R - 1) * C, nE = nH + nV;
  const hi = (r, c) => r * (C - 1) + c, vi = (r, c) => nH + r * C + c;
  const edgeA = new Int16Array(nE), edgeB = new Int16Array(nE);
  for (let r = 0; r < R; r++) for (let c = 0; c < C - 1; c++) { const e = hi(r, c), a = r * C + c; edgeA[e] = a; edgeB[e] = a + 1; }
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C; c++) { const e = vi(r, c), a = r * C + c; edgeA[e] = a; edgeB[e] = a + C; }

  const inc = Array.from({ length: N }, () => []);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const p = r * C + c;
    if (r > 0) inc[p].push({ dir: U, e: vi(r - 1, c), other: p - C, out: edgeA[vi(r - 1, c)] === p ? 1 : -1 });
    if (r < R - 1) inc[p].push({ dir: D, e: vi(r, c), other: p + C, out: edgeA[vi(r, c)] === p ? 1 : -1 });
    if (c > 0) inc[p].push({ dir: L, e: hi(r, c - 1), other: p - 1, out: edgeA[hi(r, c - 1)] === p ? 1 : -1 });
    if (c < C - 1) inc[p].push({ dir: Rr, e: hi(r, c), other: p + 1, out: edgeA[hi(r, c)] === p ? 1 : -1 });
  }

  function emptyVals(p) { return inc[p].map(() => 2); }

  const configsAt = Array.from({ length: N }, () => []);
  for (let p = 0; p < N; p++) {
    if (black[p]) {
      configsAt[p].push({ A: -1, B: -1, vals: emptyVals(p) });
      continue;
    }
    const avail = inc[p].map((x) => x.dir);
    const req = windReq[p];
    const add = (A, B) => {
      const flowMask = (1 << OPP[A]) | (1 << B);
      if (req & ~flowMask) return;
      const vals = inc[p].map((x) => {
        if (x.dir === A) return -x.out; // incoming from direction A
        if (x.dir === B) return x.out;   // outgoing in direction B
        return 2;
      });
      configsAt[p].push({ A, B, vals });
    };
    if (pathDir[p] >= 0) {
      const B = pathDir[p];
      if (!avail.includes(B)) continue;
      for (const A of avail) if (A !== B) add(A, B);
    } else {
      configsAt[p].push({ A: -1, B: -1, vals: emptyVals(p) });
      for (const A of avail) for (const B of avail) if (A !== B) add(A, B);
    }
  }

  function consistent(p, cfg, E) {
    for (let i = 0; i < inc[p].length; i++) {
      const e = inc[p][i].e, v = E[e], want = cfg.vals[i];
      if (v !== 0 && v !== want) return false;
    }
    return true;
  }

  function propagate(E) {
    let changed = true;
    while (changed) {
      changed = false;
      const force = new Int8Array(nE);
      const setForce = (e, v) => {
        if (force[e] && force[e] !== v) return false;
        force[e] = v;
        return true;
      };
      for (let p = 0; p < N; p++) {
        const feasible = configsAt[p].filter((cfg) => consistent(p, cfg, E));
        if (!feasible.length) return false;
        for (let i = 0; i < inc[p].length; i++) {
          let first = 0, mixed = false;
          for (const cfg of feasible) {
            const v = cfg.vals[i];
            if (!first) first = v;
            else if (v !== first) { mixed = true; break; }
          }
          if (!mixed && !setForce(inc[p][i].e, first)) return false;
        }
      }
      let edgeChanged = false;
      for (let e = 0; e < nE; e++) {
        if (!force[e]) continue;
        if (E[e] !== 0) { if (E[e] !== force[e]) return false; }
        else { E[e] = force[e]; edgeChanged = true; }
      }
      if (edgeChanged) changed = true;
    }
    return true;
  }

  function finalCheck(E) {
    const inD = new Int16Array(N), outD = new Int16Array(N), flowMask = new Int16Array(N), next = new Int16Array(N).fill(-1);
    for (let e = 0; e < nE; e++) {
      const v = E[e];
      if (v !== 1 && v !== -1) continue;
      const from = v === 1 ? edgeA[e] : edgeB[e], to = v === 1 ? edgeB[e] : edgeA[e];
      outD[from]++; inD[to]++; next[from] = to;
      const fr = from / C | 0, fc = from % C, tr = to / C | 0, tc = to % C;
      const d = tr < fr ? U : tr > fr ? D : tc < fc ? L : Rr;
      flowMask[from] |= 1 << d; flowMask[to] |= 1 << d;
    }
    let start = -1, total = 0;
    for (let p = 0; p < N; p++) {
      if (black[p]) { if (inD[p] || outD[p]) return false; continue; }
      if (inD[p] !== outD[p] || inD[p] > 1) return false;
      if (inD[p] === 1) { total++; if (start < 0) start = p; }
    }
    if (start < 0) return false;
    let cur = start, cnt = 0;
    do {
      cnt++;
      cur = next[cur];
      if (cur < 0) return false;
    } while (cur !== start);
    if (cnt !== total) return false;
    for (let p = 0; p < N; p++) if (pathDir[p] >= 0) {
      if (!(outD[p] === 1 && next[p] >= 0)) return false;
      const d = pathDir[p];
      const tr = next[p] / C | 0, tc = next[p] % C, r = p / C | 0, c = p % C;
      const ad = tr < r ? U : tr > r ? D : tc < c ? L : Rr;
      if (ad !== d) return false;
    }
    for (let p = 0; p < N; p++) if (windDir[p] >= 0) {
      const d = windDir[p], r = p / C | 0, c = p % C;
      let y = r + DIRS[d][0], x = c + DIRS[d][1];
      while (y >= 0 && y < R && x >= 0 && x < C) {
        const q = y * C + x;
        if (black[q] || windDir[q] >= 0) break;
        if (inD[q] === 1 && !(flowMask[q] & (1 << d))) return false;
        y += DIRS[d][0]; x += DIRS[d][1];
      }
    }
    return true;
  }

  const res = [];
  let nodes = 0;
  const seen = new Uint8Array(N);

  function dfs(E) {
    if (out || res.length >= MX) return;
    if (!(++nodes & 31) && performance.now() - t0 > TM) { out = true; return; }
    if (!propagate(E)) return;

    const inDeg = new Int16Array(N), outDeg = new Int16Array(N);
    for (let e = 0; e < nE; e++) {
      const v = E[e];
      if (v === 1) { outDeg[edgeA[e]]++; inDeg[edgeB[e]]++; }
      else if (v === -1) { outDeg[edgeB[e]]++; inDeg[edgeA[e]]++; }
    }

    // Active connected components; a component with in=out=1 everywhere is a
    // directed cycle and cannot connect to anything else.
    seen.fill(0);
    let activeComponents = 0, cycleCount = 0;
    for (let p = 0; p < N; p++) {
      if ((inDeg[p] === 0 && outDeg[p] === 0) || seen[p]) continue;
      activeComponents++;
      const q = [p], cells = [];
      seen[p] = 1;
      for (let h = 0; h < q.length; h++) {
        const x = q[h]; cells.push(x);
        for (const z of inc[x]) {
          const v = E[z.e];
          if (v !== 1 && v !== -1) continue;
          const y = z.other;
          if (!seen[y]) { seen[y] = 1; q.push(y); }
        }
      }
      let allBalanced = true;
      for (const x of cells) if (inDeg[x] !== 1 || outDeg[x] !== 1) { allBalanced = false; break; }
      if (allBalanced) { cycleCount++; }
    }
    if (cycleCount > 0) {
      if (activeComponents !== 1 || cycleCount !== 1) return;
      for (let p = 0; p < N; p++) if (pathDir[p] >= 0 && !(inDeg[p] === 1 && outDeg[p] === 1)) return;
      const sol = Int8Array.from(E);
      for (let e = 0; e < nE; e++) if (sol[e] === 0) sol[e] = 2;
      if (!finalCheck(sol)) return;
      res.push(sol);
      return;
    }

    let best = -1, bestConfigs = null;
    for (let p = 0; p < N; p++) {
      const feasible = configsAt[p].filter((cfg) => consistent(p, cfg, E));
      if (!feasible.length) return;
      if (feasible.length <= 1) continue;
      if (!bestConfigs || feasible.length < bestConfigs.length) { best = p; bestConfigs = feasible; }
    }
    if (best < 0) return;

    for (const cfg of bestConfigs) {
      const E2 = Int8Array.from(E);
      for (let i = 0; i < inc[best].length; i++) E2[inc[best][i].e] = cfg.vals[i];
      dfs(E2);
      if (out || res.length >= MX) return;
    }
  }

  dfs(new Int8Array(nE));

  const solutions = res.map((e) => {
    const h = [], v = [];
    for (let r = 0; r < R; r++) { h.push([]); for (let c = 0; c < C - 1; c++) h[r].push(e[hi(r, c)]); }
    for (let r = 0; r < R - 1; r++) { v.push([]); for (let c = 0; c < C; c++) v[r].push(e[vi(r, c)]); }
    return { h, v };
  });
  return { solutions, timeout: out };
}

window.solveNagare = solveNagareNew;

})();

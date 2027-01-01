/* 33_masyu.js - window.solveMasyu({rows, cols, circles}) -> {solutions, timeout}
 * circles = {"r,c":"w"|"b"} (white / black)
 * solution = {h:bool[R][C-1], v:bool[R-1][C]}
 *
 * Search: local-pair propagation plus MRV cell branching. A cell's final local
 * shape must be one of its allowed pairs; circles restrict the shape and add
 * the neighbour rules (white: at least one adjacent loop cell turns; black:
 * both adjacent loop cells are straight). Closed cycles are accepted only when
 * they are the single loop and include every circle. Limits are unchanged.
 */
(function () {
'use strict';
function solveMasyuNew({ rows: R, cols: C, circles }) {
  const TM = 3500, MX = 20, t0 = performance.now();
  let out = false;
  const N = R * C;
  const circleMap = circles || {};
  const ctype = new Int8Array(N); // 0 no circle, 1 white, 2 black
  for (const k in circleMap) {
    const [r, c] = k.split(',').map(Number), p = r * C + c;
    ctype[p] = circleMap[k] === 'w' ? 1 : 2;
  }

  const nH = R * (C - 1), nV = (R - 1) * C, nE = nH + nV;
  const hi = (r, c) => r * (C - 1) + c, vi = (r, c) => nH + r * C + c;
  const edgeA = new Int16Array(nE), edgeB = new Int16Array(nE);
  for (let r = 0; r < R; r++) for (let c = 0; c < C - 1; c++) { const e = hi(r, c), a = r * C + c; edgeA[e] = a; edgeB[e] = a + 1; }
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C; c++) { const e = vi(r, c), a = r * C + c; edgeA[e] = a; edgeB[e] = a + C; }

  // For each cell, its incident edges by absolute direction.
  const U = 0, D = 1, L = 2, Rr = 3;
  const inc = Array.from({ length: N }, () => []);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const p = r * C + c;
    if (r > 0) inc[p].push({ dir: U, e: vi(r - 1, c), other: p - C });
    if (r < R - 1) inc[p].push({ dir: D, e: vi(r, c), other: p + C });
    if (c > 0) inc[p].push({ dir: L, e: hi(r, c - 1), other: p - 1 });
    if (c < C - 1) inc[p].push({ dir: Rr, e: hi(r, c), other: p + 1 });
  }

  function isStraightDirs(a, b) {
    return (a === U && b === D) || (a === D && b === U) || (a === L && b === Rr) || (a === Rr && b === L);
  }

  // Precompute the allowed local pairs for each cell and, for non-circles,
  // the unused state. A pair is { edges:[e1,e2], dirs:[d1,d2], straight, nbrs:[{p,e}...] }.
  const pairsAt = Array.from({ length: N }, () => []);
  for (let p = 0; p < N; p++) {
    const list = inc[p];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const straight = isStraightDirs(a.dir, b.dir);
      if (ctype[p] === 1 && !straight) continue;
      if (ctype[p] === 2 && straight) continue;
      pairsAt[p].push({
        edges: [a.e, b.e],
        dirs: [a.dir, b.dir],
        straight,
        nbrs: [{ p: a.other, e: a.e }, { p: b.other, e: b.e }],
      });
    }
  }

  function pairUsable(p, pair, E, extra) {
    // `extra` is an edge required to be on in this pair (or -1).
    if (extra >= 0 && pair.edges[0] !== extra && pair.edges[1] !== extra) return false;
    if (extra >= 0 && E[extra] === -1) return false;
    for (const x of inc[p]) {
      const inPair = pair.edges[0] === x.e || pair.edges[1] === x.e;
      if (inPair) { if (E[x.e] === -1) return false; }
      else if (E[x.e] === 1) return false;
    }
    return true;
  }

  function unusedUsable(p, E) {
    for (const x of inc[p]) if (E[x.e] === 1) return false;
    return true;
  }

  // Can cell q have a local pair of the requested shape that includes edge e?
  // This is a relaxation used for the white/black neighbour conditions: it
  // does not recurse into q's own neighbour conditions.
  function neighbourCan(q, e, wantStraight, E) {
    if (E[e] === -1) return false;
    for (const pair of pairsAt[q]) {
      if (!pairUsable(q, pair, E, e)) continue;
      if (pair.straight !== wantStraight) continue;
      return true;
    }
    return false;
  }

  function configsAt(p, E) {
    const out = [];
    for (const pair of pairsAt[p]) {
      if (!pairUsable(p, pair, E, -1)) continue;
      if (ctype[p] === 1) {
        // White: at least one of the two neighbours must turn.
        let ok = false;
        for (const nb of pair.nbrs) if (neighbourCan(nb.p, nb.e, false, E)) { ok = true; break; }
        if (!ok) continue;
      } else if (ctype[p] === 2) {
        // Black: both neighbours must be straight.
        let ok = true;
        for (const nb of pair.nbrs) if (!neighbourCan(nb.p, nb.e, true, E)) { ok = false; break; }
        if (!ok) continue;
      }
      out.push({ unused: false, pair });
    }
    if (ctype[p] === 0 && unusedUsable(p, E)) out.push({ unused: true });
    return out;
  }

  function propagate(E) {
    let changed = true;
    while (changed) {
      changed = false;
      const force = new Int8Array(nE);
      const applyForce = (e, v) => {
        if (force[e] && force[e] !== v) return false;
        force[e] = v;
        return true;
      };
      for (let p = 0; p < N; p++) {
        const cfgs = configsAt(p, E);
        if (!cfgs.length) return false;
        for (const x of inc[p]) {
          let first = null, mixed = false;
          for (const cfg of cfgs) {
            let v = -1;
            if (!cfg.unused) {
              const pair = cfg.pair;
              if (pair.edges[0] === x.e || pair.edges[1] === x.e) v = 1;
            }
            if (first === null) first = v;
            else if (v !== first) { mixed = true; break; }
          }
          if (mixed) continue;
          if (!applyForce(x.e, first)) return false;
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
    const deg = new Int16Array(N);
    for (let e = 0; e < nE; e++) if (E[e] === 1) { deg[edgeA[e]]++; deg[edgeB[e]]++; }
    let start = -1, total = 0;
    for (let p = 0; p < N; p++) {
      if (deg[p] !== 0 && deg[p] !== 2) return false;
      if (deg[p] === 2) { total++; if (start < 0) start = p; }
    }
    if (!total) return false;
    function dirstate(p) {
      const r = p / C | 0, c = p % C;
      return {
        u: r > 0 && E[vi(r - 1, c)] === 1,
        d: r < R - 1 && E[vi(r, c)] === 1,
        l: c > 0 && E[hi(r, c - 1)] === 1,
        r: c < C - 1 && E[hi(r, c)] === 1,
      };
    }
    function straight(p) { const d = dirstate(p); return (d.u && d.d) || (d.l && d.r); }
    function turn(p) { const d = dirstate(p); return ((d.u || d.d) && (d.l || d.r)); }
    for (let p = 0; p < N; p++) if (ctype[p]) {
      if (deg[p] !== 2) return false;
      const d = dirstate(p), st = straight(p);
      if (ctype[p] === 1) {
        if (!st) return false;
        let turned = false;
        if (d.u && turn(p - C)) turned = true;
        if (d.d && turn(p + C)) turned = true;
        if (d.l && turn(p - 1)) turned = true;
        if (d.r && turn(p + 1)) turned = true;
        if (!turned) return false;
      } else {
        if (st) return false;
        if (d.u && !straight(p - C)) return false;
        if (d.d && !straight(p + C)) return false;
        if (d.l && !straight(p - 1)) return false;
        if (d.r && !straight(p + 1)) return false;
      }
    }
    const seen = new Uint8Array(N), q = [start];
    seen[start] = 1;
    let cnt = 0;
    for (let h = 0; h < q.length; h++) {
      const p = q[h]; cnt++;
      const d = dirstate(p);
      const go = (n) => { if (!seen[n]) { seen[n] = 1; q.push(n); } };
      if (d.u) go(p - C);
      if (d.d) go(p + C);
      if (d.l) go(p - 1);
      if (d.r) go(p + 1);
    }
    return cnt === total;
  }

  const res = [];
  let nodes = 0;

  function dfs(E) {
    if (out || res.length >= MX) return;
    if (!(++nodes & 31) && performance.now() - t0 > TM) { out = true; return; }
    if (!propagate(E)) return;

    const deg = new Int16Array(N);
    for (let e = 0; e < nE; e++) if (E[e] === 1) { deg[edgeA[e]]++; deg[edgeB[e]]++; }

    // Immediate closed cycles.
    const seen = new Uint8Array(N);
    let activeComponents = 0, hasCycle = false, cycleOk = false;
    for (let p = 0; p < N; p++) {
      if (deg[p] === 0 || seen[p]) continue;
      activeComponents++;
      const q = [p], cells = [];
      seen[p] = 1;
      for (let h = 0; h < q.length; h++) {
        const x = q[h]; cells.push(x);
        const r = x / C | 0, c = x % C;
        const go = (n) => { if (!seen[n] && deg[n] > 0) { seen[n] = 1; q.push(n); } };
        if (r > 0 && E[vi(r - 1, c)] === 1) go(x - C);
        if (r < R - 1 && E[vi(r, c)] === 1) go(x + C);
        if (c > 0 && E[hi(r, c - 1)] === 1) go(x - 1);
        if (c < C - 1 && E[hi(r, c)] === 1) go(x + 1);
      }
      let allTwo = true;
      for (const x of cells) if (deg[x] !== 2) { allTwo = false; break; }
      if (allTwo) {
        hasCycle = true;
        if (activeComponents === 1 && cells.every((x) => !ctype[x] || deg[x] === 2)) cycleOk = true;
      }
    }
    if (hasCycle) {
      if (!cycleOk || activeComponents !== 1) return;
      const sol = Int8Array.from(E);
      for (let e = 0; e < nE; e++) if (sol[e] === 0) sol[e] = -1;
      if (!finalCheck(sol)) return;
      res.push(sol);
      return;
    }

    // Branch on the unresolved cell with the fewest local configurations.
    let best = -1, bestConfigs = null;
    for (let p = 0; p < N; p++) {
      const cfgs = configsAt(p, E);
      if (!cfgs.length) return; // defensive; propagation already checks this
      if (cfgs.length <= 1) continue;
      if (!bestConfigs || cfgs.length < bestConfigs.length) { best = p; bestConfigs = cfgs; }
    }
    if (best < 0) return;

    for (const cfg of bestConfigs) {
      const E2 = Int8Array.from(E);
      for (const x of inc[best]) {
        let on = false;
        if (!cfg.unused) on = cfg.pair.edges[0] === x.e || cfg.pair.edges[1] === x.e;
        E2[x.e] = on ? 1 : -1;
      }
      dfs(E2);
      if (out || res.length >= MX) return;
    }
  }

  dfs(new Int8Array(nE));

  const solutions = res.map((e) => {
    const h = [], v = [];
    for (let r = 0; r < R; r++) { h.push([]); for (let c = 0; c < C - 1; c++) h[r].push(e[hi(r, c)] === 1); }
    for (let r = 0; r < R - 1; r++) { v.push([]); for (let c = 0; c < C; c++) v[r].push(e[vi(r, c)] === 1); }
    return { h, v };
  });
  return { solutions, timeout: out };
}

window.solveMasyu = solveMasyuNew;

})();

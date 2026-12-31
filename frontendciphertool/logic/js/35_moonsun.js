/* 35_moonsun.js — window.solveMoonsun({rows,cols,hBorders,vBorders,symbols}) → {solutions,timeout}
 * symbols = {"r,c":"moon"|"sun"}
 * solution = {h:bool[R][C-1], v:bool[R-1][C]} — loop edges
 *
 * Search: branch-and-propagate. Regions choose one symbol type; all symbols of
 * that type are forced onto the loop and the other type is forced off. Local
 * degree propagation, cell-completion branching (with MRV), early rejection of
 * closed cycles that cannot be the single loop, and a final independent check
 * keep the search small. Timeout and solution limits are unchanged.
 */
(function () {
'use strict';
function solveMoonsunNew({ rows: R, cols: C, hBorders: hB, vBorders: vB, symbols: sym }) {
  const TM = 3500, MX = 20, t0 = performance.now();
  let out = false;
  const N = R * C;

  // Regions (identical component construction to the original solver).
  const regOf = new Int16Array(N).fill(-1), regs = [];
  for (let i = 0; i < N; i++) {
    if (regOf[i] >= 0) continue;
    const id = regs.length, q = [i], cells = [];
    regOf[i] = id;
    while (q.length) {
      const p = q.shift(), r = p / C | 0, c = p % C;
      cells.push(p);
      const go = (n) => { if (regOf[n] < 0) { regOf[n] = id; q.push(n); } };
      if (r > 0 && !hB[r - 1][c]) go(p - C);
      if (r < R - 1 && !hB[r][c]) go(p + C);
      if (c > 0 && !vB[r][c - 1]) go(p - 1);
      if (c < C - 1 && !vB[r][c]) go(p + 1);
    }
    regs.push(cells);
  }
  const regMoons = regs.map(() => []), regSuns = regs.map(() => []);
  const symType = new Int8Array(N); // 1 = moon, 2 = sun
  for (const k in sym) {
    const [r, c] = k.split(',').map(Number), p = r * C + c;
    if (sym[k] === 'moon') { regMoons[regOf[p]].push(p); symType[p] = 1; }
    else { regSuns[regOf[p]].push(p); symType[p] = 2; }
  }

  const nH = R * (C - 1), nV = (R - 1) * C, nE = nH + nV;
  const hi = (r, c) => r * (C - 1) + c, vi = (r, c) => nH + r * C + c;
  const edgeA = new Int16Array(nE), edgeB = new Int16Array(nE), inc = Array.from({ length: N }, () => []);
  for (let r = 0; r < R; r++) for (let c = 0; c < C - 1; c++) {
    const e = hi(r, c), a = r * C + c, b = a + 1;
    edgeA[e] = a; edgeB[e] = b; inc[a].push(e); inc[b].push(e);
  }
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C; c++) {
    const e = vi(r, c), a = r * C + c, b = a + C;
    edgeA[e] = a; edgeB[e] = b; inc[a].push(e); inc[b].push(e);
  }

  const RC = new Int8Array(regs.length); // 0 unknown, 1 moon, 2 sun

  function propagate(E, RC) {
    let changed = true;
    while (changed) {
      changed = false;
      const deg = new Int16Array(N), unk = new Int16Array(N);
      for (let e = 0; e < nE; e++) {
        const v = E[e];
        if (v === 1) { deg[edgeA[e]]++; deg[edgeB[e]]++; }
        else if (v === 0) { unk[edgeA[e]]++; unk[edgeB[e]]++; }
      }

      // Region types.
      for (let ri = 0; ri < regs.length; ri++) {
        const moons = regMoons[ri], suns = regSuns[ri];
        if (!moons.length && !suns.length) return false;
        if (RC[ri] === 0) {
          let moonPossible = moons.length > 0, sunPossible = suns.length > 0;
          if (moonPossible) {
            for (const p of moons) if (deg[p] + unk[p] < 2) { moonPossible = false; break; }
            if (moonPossible) for (const p of suns) if (deg[p] > 0) { moonPossible = false; break; }
          }
          if (sunPossible) {
            for (const p of suns) if (deg[p] + unk[p] < 2) { sunPossible = false; break; }
            if (sunPossible) for (const p of moons) if (deg[p] > 0) { sunPossible = false; break; }
          }
          if (!moonPossible && !sunPossible) return false;
          if (!moonPossible) { RC[ri] = 2; changed = true; }
          else if (!sunPossible) { RC[ri] = 1; changed = true; }
        }
        if (RC[ri] === 1) {
          for (const p of moons) if (deg[p] + unk[p] < 2) return false;
          for (const p of suns) if (deg[p] > 0) return false;
        } else if (RC[ri] === 2) {
          for (const p of suns) if (deg[p] + unk[p] < 2) return false;
          for (const p of moons) if (deg[p] > 0) return false;
        }
      }

      // Local degree/region constraints. Forces are computed from this
      // snapshot and then merged; a second pass sees their consequences.
      const force = new Int8Array(nE);
      const forceEdge = (e, v) => {
        if (force[e] && force[e] !== v) return false;
        force[e] = v;
        return true;
      };
      for (let p = 0; p < N; p++) {
        const reg = regOf[p], rc = RC[reg], st = symType[p];
        let required = false, forbidden = false;
        if (st) {
          if (rc === 1) { required = st === 1; forbidden = st === 2; }
          else if (rc === 2) { required = st === 2; forbidden = st === 1; }
        }
        if (forbidden) {
          if (deg[p] > 0) return false;
          for (const e of inc[p]) if (E[e] === 0 && !forceEdge(e, -1)) return false;
        } else if (required || deg[p] > 0) {
          if (deg[p] > 2 || deg[p] + unk[p] < 2) return false;
          const need = 2 - deg[p];
          if (need < 0) return false;
          if (need === 0) {
            for (const e of inc[p]) if (E[e] === 0 && !forceEdge(e, -1)) return false;
          } else if (need === unk[p]) {
            for (const e of inc[p]) if (E[e] === 0 && !forceEdge(e, 1)) return false;
          }
        } else if (deg[p] === 0) {
          if (unk[p] < 2) {
            for (const e of inc[p]) if (E[e] === 0 && !forceEdge(e, -1)) return false;
          }
        } else {
          return false;
        }
      }

      let edgeChanged = false;
      for (let e = 0; e < nE; e++) {
        if (!force[e]) continue;
        if (E[e] !== 0) {
          if (E[e] !== force[e]) return false;
        } else { E[e] = force[e]; edgeChanged = true; }
      }
      if (edgeChanged) changed = true;
    }
    return true;
  }

  function requiredCells(RC) {
    const out = [];
    for (let p = 0; p < N; p++) {
      const rc = RC[regOf[p]], st = symType[p];
      if ((rc === 1 && st === 1) || (rc === 2 && st === 2)) out.push(p);
    }
    return out;
  }

  function finalCheck(E, RC) {
    const deg = new Int16Array(N);
    for (let e = 0; e < nE; e++) if (E[e] === 1) { deg[edgeA[e]]++; deg[edgeB[e]]++; }
    let total = 0;
    for (let p = 0; p < N; p++) {
      if (deg[p] !== 0 && deg[p] !== 2) return false;
      if (deg[p] === 2) total++;
    }
    if (!total) return false;
    for (const rc of RC) if (!rc) return false;
    for (let ri = 0; ri < regs.length; ri++) {
      let hitM = 0, hitS = 0;
      for (const p of regMoons[ri]) if (deg[p] === 2) hitM++;
      for (const p of regSuns[ri]) if (deg[p] === 2) hitS++;
      if (hitM && hitS) return false;
      if (!hitM && !hitS) return false;
      if (RC[ri] === 1 && (hitM !== regMoons[ri].length || hitS)) return false;
      if (RC[ri] === 2 && (hitS !== regSuns[ri].length || hitM)) return false;
    }
    let start = -1;
    for (let p = 0; p < N; p++) if (deg[p] === 2) { start = p; break; }
    const seen = new Uint8Array(N), q = [start];
    seen[start] = 1;
    let cnt = 0;
    for (let h = 0; h < q.length; h++) {
      const p = q[h]; cnt++;
      const r = p / C | 0, c = p % C;
      const go = (n) => { if (!seen[n]) { seen[n] = 1; q.push(n); } };
      if (r > 0 && E[vi(r - 1, c)] === 1) go(p - C);
      if (r < R - 1 && E[vi(r, c)] === 1) go(p + C);
      if (c > 0 && E[hi(r, c - 1)] === 1) go(p - 1);
      if (c < C - 1 && E[hi(r, c)] === 1) go(p + 1);
    }
    return cnt === total;
  }

  const res = [];
  let nodes = 0;

  function combos(arr, k, start, pick, out) {
    if (pick.length === k) { out.push(pick.slice()); return; }
    for (let i = start; i <= arr.length - (k - pick.length); i++) {
      pick.push(arr[i]);
      combos(arr, k, i + 1, pick, out);
      pick.pop();
    }
  }

  function dfs(E, RC) {
    if (out || res.length >= MX) return;
    if (!(++nodes & 31) && performance.now() - t0 > TM) { out = true; return; }
    if (!propagate(E, RC)) return;

    const deg = new Int16Array(N);
    for (let e = 0; e < nE; e++) if (E[e] === 1) { deg[edgeA[e]]++; deg[edgeB[e]]++; }

    // Find active components and immediate closed cycles.
    const seen = new Uint8Array(N);
    let activeComponents = 0, cycleStart = -1, pathComponents = 0;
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
      if (allTwo) { cycleStart = p; }
      else pathComponents++;
    }

    if (cycleStart >= 0) {
      // A closed cycle cannot connect to any other active component. It is a
      // solution only if it is the only active component, all region choices
      // are fixed, and every required symbol is on it.
      if (activeComponents !== 1) return;
      for (let ri = 0; ri < regs.length; ri++) if (!RC[ri]) return;
      for (const p of requiredCells(RC)) if (deg[p] !== 2) return;
      const solution = Int8Array.from(E);
      for (let e = 0; e < nE; e++) if (solution[e] === 0) solution[e] = -1;
      if (!finalCheck(solution, RC)) return;
      res.push(solution);
      return;
    }
    if (!pathComponents && !E.some((v) => v === 0)) return;

    // First resolve region type choices; there are usually very few.
    let unknownRegion = -1, unknownRegionSize = -1;
    for (let ri = 0; ri < regs.length; ri++) {
      if (RC[ri] !== 0) continue;
      const size = regMoons[ri].length + regSuns[ri].length;
      if (size > unknownRegionSize) { unknownRegion = ri; unknownRegionSize = size; }
    }
    if (unknownRegion >= 0) {
      for (const type of [1, 2]) {
        const E2 = Int8Array.from(E), RC2 = Int8Array.from(RC);
        RC2[unknownRegion] = type;
        dfs(E2, RC2);
        if (out || res.length >= MX) return;
      }
      return;
    }

    // Choose the unresolved cell with the fewest local completions.
    let best = -1, bestOptions = Infinity, bestMust = false, bestNeed = 0, bestUnknown = null;
    for (let p = 0; p < N; p++) {
      const reg = regOf[p], rc = RC[reg], st = symType[p];
      const required = (st === 1 && rc === 1) || (st === 2 && rc === 2);
      const forbidden = st > 0 && rc > 0 && !required;
      if (forbidden || deg[p] === 2) continue;
      const pInc = inc[p];
      const unkEdges = [];
      for (const e of pInc) if (E[e] === 0) unkEdges.push(e);
      const must = required || deg[p] > 0;
      let options;
      if (must) {
        const need = 2 - deg[p];
        if (need < 0 || need > unkEdges.length) return;
        if (need === 0 || need === unkEdges.length) continue;
        options = combosCount(unkEdges.length, need);
      } else {
        // Optional cell, degree 0. It may be unused or take exactly two edges.
        if (unkEdges.length < 2) continue;
        options = 1 + combosCount(unkEdges.length, 2);
      }
      if (options < bestOptions || (options === bestOptions && must && !bestMust)) {
        best = p; bestOptions = options; bestMust = must; bestNeed = must ? 2 - deg[p] : 2; bestUnknown = unkEdges;
      }
    }
    if (best < 0) {
      // Nothing left to branch on; the state must already be a completed loop
      // or an empty board, which the checks above would have handled.
      return;
    }

    if (bestMust) {
      // Choose bestNeed unknown edges to be on, the rest off.
      const lists = [];
      combos(bestUnknown, bestNeed, 0, [], lists);
      for (const on of lists) {
        const onSet = new Set(on);
        const E2 = Int8Array.from(E);
        for (const e of bestUnknown) E2[e] = onSet.has(e) ? 1 : -1;
        dfs(E2, Int8Array.from(RC));
        if (out || res.length >= MX) return;
      }
    } else {
      // Optional cell: first try leaving it unused, then each pair of edges.
      const E0 = Int8Array.from(E);
      for (const e of bestUnknown) E0[e] = -1;
      dfs(E0, Int8Array.from(RC));
      if (out || res.length >= MX) return;
      const pairs = [];
      combos(bestUnknown, 2, 0, [], pairs);
      for (const on of pairs) {
        const onSet = new Set(on);
        const E2 = Int8Array.from(E);
        for (const e of bestUnknown) E2[e] = onSet.has(e) ? 1 : -1;
        dfs(E2, Int8Array.from(RC));
        if (out || res.length >= MX) return;
      }
    }
  }

  function combosCount(n, k) {
    if (k < 0 || k > n) return 0;
    let r = 1;
    for (let i = 1; i <= k; i++) r = r * (n - k + i) / i;
    return r;
  }

  dfs(Int8Array.from(new Int8Array(nE)), Int8Array.from(RC));

  const solutions = res.map((e) => {
    const h = [], v = [];
    for (let r = 0; r < R; r++) { h.push([]); for (let c = 0; c < C - 1; c++) h[r].push(e[hi(r, c)] === 1); }
    for (let r = 0; r < R - 1; r++) { v.push([]); for (let c = 0; c < C; c++) v[r].push(e[vi(r, c)] === 1); }
    return { h, v };
  });
  return { solutions, timeout: out };
}

window.solveMoonsun = solveMoonsunNew;

})();

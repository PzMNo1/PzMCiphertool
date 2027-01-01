window.solveSkyscrapers = function (puzzle) {
    const { n, clues = {}, fixed = {} } = puzzle;
    const TL = 3500, MX = 20, t0 = performance.now();
    let timeout = false, work = 0;
    const res = [];
    const failed = () => ({ solutions: [], timeout });
    if (!Number.isInteger(n) || n < 1) return failed();

    // A domain contains complete permutations satisfying both visibility
    // clues and all givens in one row or column. Crossing lines exchange the
    // values supported at their shared cell until no domain changes.
    const givens = new Int16Array(n * n);
    for (const key of Object.keys(fixed)) {
        const match = /^(\d+),(\d+)$/.exec(key);
        if (!match) return failed();
        const r = Number(match[1]), c = Number(match[2]), v = fixed[key];
        if (r >= n || c >= n || !Number.isInteger(v) || v < 1 || v > n) return failed();
        givens[r * n + c] = v;
    }
    function expired() {
        if ((++work & 1023) === 0 && performance.now() - t0 > TL) timeout = true;
        return timeout;
    }
    // Share the permutation table across all line domains. Storing each
    // permutation once also avoids repeated generation for matching clues.
    let count = 1;
    for (let v = 2; v <= n; v++) count *= v;
    const permutations = new Uint8Array(count * n), groups = new Map();
    const row = new Uint8Array(n);
    let nextPermutation = 0;
    function generate(pos, used, highest, visible) {
        if (expired()) return;
        if (pos === n) {
            let reverse = 0, high = 0;
            for (let j = n - 1; j >= 0; j--) if (row[j] > high) { high = row[j]; reverse++; }
            const key = visible * (n + 1) + reverse;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(nextPermutation);
            permutations.set(row, nextPermutation++ * n);
            return;
        }
        for (let v = 1; v <= n; v++) {
            const bit = 1 << v;
            if (used & bit) continue;
            row[pos] = v;
            generate(pos + 1, used | bit, Math.max(highest, v), visible + (v > highest));
            if (timeout) return;
        }
    }
    generate(0, 0, 0, 0);
    if (timeout) return failed();
    const lines = [];
    for (let axis = 0; axis < 2; axis++) for (let i = 0; i < n; i++) {
        const a = (clues[axis ? 'top' : 'left'] || [])[i];
        const b = (clues[axis ? 'bottom' : 'right'] || [])[i];
        if ((a != null && (!Number.isInteger(a) || a < 1 || a > n)) ||
            (b != null && (!Number.isInteger(b) || b < 1 || b > n))) return failed();
        const given = [];
        for (let j = 0; j < n; j++) {
            const v = givens[axis ? j * n + i : i * n + j];
            if (v) given.push([j, v]);
        }
        const candidates = [];
        for (const [key, group] of groups) {
            if ((a != null && Math.floor(key / (n + 1)) !== a) ||
                (b != null && key % (n + 1) !== b)) continue;
            for (const candidate of group) {
                if (expired()) return failed();
                if (given.every(([j, v]) => permutations[candidate * n + j] === v)) candidates.push(candidate);
            }
        }
        if (!candidates.length) return failed();
        lines.push(candidates);
    }

    function propagate(domains, initial) {
        const supports = domains.map((domain) => {
            const masks = new Int32Array(n);
            for (const candidate of domain) for (let j = 0; j < n; j++) masks[j] |= 1 << permutations[candidate * n + j];
            return masks;
        });
        const queue = initial ? initial.slice() : Array.from({ length: 2 * n }, (_, i) => i);
        const queued = new Uint8Array(2 * n);
        for (const i of queue) queued[i] = 1;
        for (let head = 0; head < queue.length; head++) {
            if (expired()) return false;
            const i = queue[head], axis = i >= n, line = i % n;
            queued[i] = 0;
            const previous = domains[i], kept = [], masks = new Int32Array(n);
            for (const candidate of previous) {
                if (expired()) return false;
                let ok = true;
                for (let j = 0; j < n; j++) {
                    const cross = axis ? j : n + j;
                    if (!(supports[cross][line] & (1 << permutations[candidate * n + j]))) { ok = false; break; }
                }
                if (ok) {
                    kept.push(candidate);
                    for (let j = 0; j < n; j++) masks[j] |= 1 << permutations[candidate * n + j];
                }
            }
            if (!kept.length) return false;
            if (kept.length === previous.length) continue;
            domains[i] = kept;
            for (let j = 0; j < n; j++) if (supports[i][j] !== masks[j]) {
                supports[i][j] = masks[j];
                const cross = axis ? j : n + j;
                if (!queued[cross]) { queued[cross] = 1; queue.push(cross); }
            }
        }
        return true;
    }
    function search(domains, initial) {
        if (timeout || res.length >= MX || !propagate(domains, initial)) return;
        let best = -1;
        for (let i = 0; i < 2 * n; i++) if (domains[i].length > 1 &&
            (best < 0 || domains[i].length < domains[best].length)) best = i;
        if (best < 0) {
            res.push(domains.slice(0, n).map((domain) => Array.from(permutations.subarray(domain[0] * n, (domain[0] + 1) * n))));
            return;
        }
        for (const candidate of domains[best]) {
            const next = domains.slice();
            next[best] = [candidate];
            // The chosen line's support changed before propagation starts.
            const crossing = Array.from({ length: n }, (_, j) => best < n ? n + j : j);
            search(next, crossing);
            if (timeout || res.length >= MX) return;
        }
    }
    search(lines);
    return { solutions: res, timeout };
};

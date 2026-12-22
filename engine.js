// Kafes bulmaca motoru: üretici + mantık çözücü. Hem tarayıcıda hem Node'da çalışır.
// Çözücü tahmin yapmaz; bir bulmacayı bitirebiliyorsa çözüm tektir.
(function (root) {
  const bits = m => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
  const valOf = m => 31 - Math.clz32(m) + 1;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(str) {
    let h = 2166136261;
    for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  }
  function shuffle(a, r) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function latin(n, r) {
    const g = Array(n * n).fill(0), R = Array(n).fill(0), C = Array(n).fill(0);
    const go = i => {
      if (i === n * n) return true;
      const y = (i / n) | 0, x = i % n;
      for (const v of shuffle([...Array(n).keys()], r)) {
        const b = 1 << v;
        if (R[y] & b || C[x] & b) continue;
        g[i] = v + 1; R[y] |= b; C[x] |= b;
        if (go(i + 1)) return true;
        R[y] ^= b; C[x] ^= b;
      }
      return false;
    };
    go(0);
    return g;
  }

  const near = (i, n) => {
    const y = (i / n) | 0, x = i % n, o = [];
    if (y) o.push(i - n); if (y < n - 1) o.push(i + n);
    if (x) o.push(i - 1); if (x < n - 1) o.push(i + 1);
    return o;
  };

  function cagesFor(n, o, r) {
    const id = Array(n * n).fill(-1), cs = [];
    for (const s of shuffle([...Array(n * n).keys()], r)) {
      if (id[s] >= 0) continue;
      let u = r(), want = 1;
      while (want < o.sizes.length && (u -= o.sizes[want - 1]) > 0) want++;
      const c = [s]; id[s] = cs.length;
      while (c.length < want) {
        const opt = [...new Set(c.flatMap(i => near(i, n)))].filter(i => id[i] < 0);
        if (!opt.length) break;
        const p = opt[Math.floor(r() * opt.length)];
        id[p] = cs.length; c.push(p);
      }
      cs.push(c);
    }
    // Fazla tek hücreleri komşu kafeslere kat.
    let singles = cs.filter(c => c.length === 1).length;
    for (const c of shuffle([...cs], r)) {
      if (singles <= o.singles) break;
      if (c.length !== 1) continue;
      const to = shuffle(near(c[0], n), r).map(i => cs[id[i]]).filter(d => d !== c && d.length < o.sizes.length);
      if (!to.length) continue;
      const d = to.sort((a, b) => a.length - b.length)[0];
      if (d.length === 1) singles--;
      d.push(c[0]); id[c[0]] = cs.indexOf(d); c.length = 0; singles--;
    }
    return cs.filter(c => c.length).map(c => c.sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]);
  }

  function label(vals, ops, r) {
    if (vals.length === 1) return { op: '=', t: vals[0] };
    const pick = [];
    if (ops.includes('+')) pick.push(['+', vals.reduce((a, b) => a + b)]);
    if (ops.includes('×')) pick.push(['×', vals.reduce((a, b) => a * b)]);
    if (vals.length === 2) {
      const [a, b] = vals[0] > vals[1] ? vals : [vals[1], vals[0]];
      if (ops.includes('−')) pick.push(['−', a - b], ['−', a - b]);
      if (ops.includes('÷') && a % b === 0) pick.push(['÷', a / b], ['÷', a / b], ['÷', a / b]);
    }
    const [op, t] = pick[Math.floor(r() * pick.length)];
    return { op, t };
  }

  function holds(op, t, v) {
    if (op === '=') return v[0] === t;
    if (op === '+') return v.reduce((a, b) => a + b) === t;
    if (op === '×') return v.reduce((a, b) => a * b) === t;
    const a = Math.max(v[0], v[1]), b = Math.min(v[0], v[1]);
    return op === '−' ? a - b === t : a === b * t;
  }

  function tuples(n, c) {
    const out = [], v = [];
    const go = (k, acc) => {
      if (k === c.cells.length) { if (holds(c.op, c.t, v)) out.push([...v]); return; }
      const i = c.cells[k];
      for (let d = 1; d <= n; d++) {
        const a = c.op === '×' ? acc * d : acc + d;
        if (c.op === '×' && c.t % a) continue;
        if (c.op === '+' && a > c.t) break;
        let ok = true;
        for (let j = 0; j < k; j++) if (v[j] === d) {
          const q = c.cells[j];
          if (q % n === i % n || ((q / n) | 0) === ((i / n) | 0)) { ok = false; break; }
        }
        if (!ok) continue;
        v[k] = d; go(k + 1, a); v.length = k;
      }
    };
    go(0, c.op === '×' ? 1 : 0);
    return out;
  }

  // İnsan gibi, en kolay teknikten başlayarak çözer. grid: oyuncunun doğru girdileri (isteğe bağlı).
  function solve(p, grid, until) {
    const n = p.n, N = n * n, full = (1 << n) - 1;
    const cand = Array(N).fill(full), done = Array(N).fill(false), why = Array(N).fill(null);
    const steps = []; let score = 0, left = N;
    const lines = [];
    for (let k = 0; k < n; k++) {
      lines.push({ kind: 'row', k, cells: [...Array(n).keys()].map(x => k * n + x) });
      lines.push({ kind: 'col', k, cells: [...Array(n).keys()].map(y => y * n + k) });
    }
    if (grid) grid.forEach((v, i) => { if (v) cand[i] = 1 << (v - 1); });
    const tup = p.cages.map(c => tuples(n, c));
    const cut = (i, m, w) => {
      const x = cand[i] & m;
      if (x === cand[i]) return false;
      cand[i] = x; why[i] = w; return true;
    };
    const place = () => {
      let any = false;
      for (let i = 0; i < N; i++) if (!done[i] && bits(cand[i]) === 1) {
        done[i] = true; any = true; left--;
        if (!grid || !grid[i]) steps.push({ cell: i, val: valOf(cand[i]), why: why[i] || { t: 'cell' } });
        const y = (i / n) | 0, x = i % n;
        for (let k = 0; k < n; k++) {
          if (k !== x) cut(y * n + k, ~cand[i], { t: 'cell' });
          if (k !== y) cut(k * n + x, ~cand[i], { t: 'cell' });
        }
      }
      return any;
    };
    const hidden = () => {
      for (const L of lines) for (let v = 0; v < n; v++) {
        const at = L.cells.filter(i => cand[i] >> v & 1);
        if (at.length === 1 && !done[at[0]]) { cut(at[0], 1 << v, { t: L.kind, k: L.k }); score += 1; return true; }
      }
      return false;
    };
    const cage = () => {
      let best = null;
      p.cages.forEach((c, ci) => {
        if (c.cells.every(i => done[i])) return;
        const keep = tup[ci].filter(v => v.every((d, k) => cand[c.cells[k]] >> (d - 1) & 1));
        tup[ci] = keep;
        const u = c.cells.map((_, k) => keep.reduce((m, v) => m | 1 << (v[k] - 1), 0));
        if (u.some((m, k) => m !== cand[c.cells[k]]) && (!best || keep.length < best.len)) best = { ci, u, len: keep.length };
      });
      if (!best) return false;
      p.cages[best.ci].cells.forEach((i, k) => cut(i, best.u[k], { t: 'cage', k: best.ci }));
      score += p.cages[best.ci].cells.length === 1 ? 0 : 1 + Math.log2(best.len + 1) * 0.8;
      return true;
    };
    // Kafesin bir satır/sütunda mutlaka kullandığı sayı, o çizginin kalanından elenir.
    const lock = () => {
      for (let ci = 0; ci < p.cages.length; ci++) {
        const c = p.cages[ci];
        if (c.cells.length < 2 || !tup[ci].length) continue;
        for (const L of lines) {
          const ks = c.cells.map((i, k) => L.cells.includes(i) ? k : -1).filter(k => k >= 0);
          if (ks.length < 2) continue;
          let must = full;
          for (const v of tup[ci]) must &= ks.reduce((m, k) => m | 1 << (v[k] - 1), 0);
          if (!must) continue;
          let hit = false;
          for (const i of L.cells) if (!c.cells.includes(i) && !done[i]) hit = cut(i, ~must, { t: 'lock', k: ci }) || hit;
          if (hit) { score += 4; return true; }
        }
      }
      return false;
    };
    const subset = size => {
      for (const L of lines) {
        const open = L.cells.filter(i => !done[i]);
        if (open.length <= size) continue;
        const walk = (s, from, m) => {
          if (s.length === size) {
            if (bits(m) !== size) return false;
            let hit = false;
            for (const i of open) if (!s.includes(i)) hit = cut(i, ~m, { t: 'set', k: L.k, line: L.kind }) || hit;
            return hit;
          }
          for (let j = from; j < open.length; j++) {
            const q = m | cand[open[j]];
            if (bits(q) <= size && walk([...s, open[j]], j + 1, q)) return true;
          }
          return false;
        };
        if (walk([], 0, 0)) { score += size * 3; return true; }
      }
      return false;
    };
    while (left) {
      if (cand.some(m => !m)) return { solved: false, broken: true, steps, score };
      const moved = place() || hidden() || cage() || lock() || subset(2) || subset(3);
      if (until && steps.length) break;
      if (!moved) return { solved: false, steps, score };
    }
    return { solved: !left, steps, score, grid: cand.map(valOf) };
  }

  function make(n, o, r) {
    for (let tries = 1; tries < 4000; tries++) {
      const sol = latin(n, r);
      const p = { n, cages: cagesFor(n, o, r).map(cells => ({ cells, ...label(cells.map(i => sol[i]), o.ops, r) })) };
      const s = solve(p);
      if (s.solved) return { ...p, sol, score: Math.round(s.score), tries };
    }
    return null;
  }

  const AB = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  function pack(p) {
    const m = Array(p.n * p.n);
    p.cages.forEach((c, k) => c.cells.forEach(i => { m[i] = AB[k]; }));
    return [p.score, m.join(''), p.sol.join(''), p.cages.map(c => c.t + c.op).join('')].join(' ');
  }
  function unpack(s) {
    const [score, m, sol, ops] = s.split(' ');
    const cages = [...ops.matchAll(/(\d+)(\D)/g)].map(x => ({ t: +x[1], op: x[2], cells: [] }));
    [...m].forEach((ch, i) => cages[AB.indexOf(ch)].cells.push(i));
    return { n: Math.sqrt(m.length), score: +score, sol: [...sol].map(Number), cages };
  }

  const api = { rng, hash, shuffle, make, solve, holds, tuples, pack, unpack };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);

// ナンプレの問題を作る・解く部分（画面とは分ける）
// 問題は「人と同じ考え方だけで最後まで解ける」ことを確かめて作る。だから答えは必ず1つで、勘に頼る所がない
const Engine = (() => {
  const ALL = 511, bit = v => 1 << (v - 1);
  const cnt = Array.from({ length: 512 }, (_, m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; });
  const low = m => 32 - Math.clz32(m & -m), high = m => 32 - Math.clz32(m);
  const R = i => Math.floor(i / 9), C = i => i % 9, B = i => Math.floor(R(i) / 3) * 3 + Math.floor(C(i) / 3);

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // 種類ごとの「同じ数字を入れられない9マスの組」
  function shape(kind) {
    const units = [], names = [];
    for (let n = 0; n < 9; n++) {
      const row = [], col = [], box = [];
      for (let i = 0; i < 81; i++) { if (R(i) === n) row.push(i); if (C(i) === n) col.push(i); if (B(i) === n) box.push(i); }
      units.push(row, col, box); names.push("よこの列", "たての列", "太い枠");
    }
    if (kind === "diag") {
      units.push([0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => k * 10), [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => 8 + k * 8));
      names.push("ななめの列", "ななめの列");
    }
    const peers = Array.from({ length: 81 }, () => new Set());
    units.forEach(u => u.forEach(a => u.forEach(b => { if (a !== b) peers[a].add(b); })));
    return { units, names, peers: peers.map(s => [...s]) };
  }
  const shapes = {}; const shapeOf = k => shapes[k] || (shapes[k] = shape(k));

  // 答えの盤を作る
  function fill(kind, r) {
    const { peers } = shapeOf(kind);
    for (;;) {
      const g = Array(81).fill(0), c = Array(81).fill(ALL); let steps = 0;
      const go = () => {
        if (++steps > 3000) return false;
        let best = -1, bn = 10;
        for (let i = 0; i < 81; i++) if (!g[i] && cnt[c[i]] < bn) { bn = cnt[c[i]]; best = i; }
        if (best < 0) return true;
        if (!bn) return false;
        const vs = []; for (let v = 1; v <= 9; v++) if (c[best] & bit(v)) vs.push(v);
        for (const v of shuffle(vs, r)) {
          const touched = []; g[best] = v;
          for (const p of peers[best]) if (!g[p] && c[p] & bit(v)) { c[p] &= ~bit(v); touched.push(p); }
          if (go()) return true;
          g[best] = 0; touched.forEach(p => c[p] |= bit(v));
        }
        return false;
      };
      if (go()) return g;
    }
  }
  // 不等号：太い枠の中で隣り合うマスの大小 [小さい方, 大きい方]
  function signsOf(sol) {
    const out = [];
    for (let i = 0; i < 81; i++) for (const j of [C(i) % 3 < 2 ? i + 1 : -1, R(i) % 3 < 2 ? i + 9 : -1])
      if (j >= 0) out.push(sol[i] < sol[j] ? [i, j] : [j, i]);
    return out;
  }

  // 人の解き方で進める。tier 1：1マス・1列だけ見れば決まる／2：2マスの組・枠と列の重なり／3：3マスの組・四角の形
  class Solver {
    constructor(kind, signs, given) {
      Object.assign(this, shapeOf(kind)); this.signs = signs || [];
      this.g = Array(81).fill(0); this.c = Array(81).fill(ALL); this.left = 81;
      given.forEach((v, i) => { if (v) this.put(i, v); });
    }
    put(i, v) { this.g[i] = v; this.c[i] = bit(v); this.left--; for (const p of this.peers[i]) if (!this.g[p]) this.c[p] &= ~bit(v); }
    bounds() {
      let ch = false, again = true;
      while (again) { again = false;
        for (const [a, b] of this.signs) {
          if (!this.c[a] || !this.c[b]) return ch;
          const na = this.c[a] & (bit(high(this.c[b])) - 1), nb = this.c[b] & ~((bit(low(this.c[a])) << 1) - 1);
          if (na !== this.c[a] || nb !== this.c[b]) { this.c[a] = na; this.c[b] = nb; ch = again = true; }
        } }
      return ch;
    }
    single() {
      for (let u = 0; u < this.units.length; u++) for (let v = 1; v <= 9; v++) {
        let at = -1, n = 0;
        for (const i of this.units[u]) { if (this.g[i] === v) { n = 9; break; } if (!this.g[i] && this.c[i] & bit(v)) { n++; at = i; } }
        if (n === 1) return { i: at, v, why: this.names[u], unit: this.units[u] };
      }
      for (let i = 0; i < 81; i++) if (!this.g[i] && cnt[this.c[i]] === 1) return { i, v: low(this.c[i]), why: "" };
      return null;
    }
    drop(i, m) { if (this.g[i] || !(this.c[i] & m)) return false; this.c[i] &= ~m; return true; }
    overlap() {
      let ch = false;
      for (const u of this.units) for (let v = 1; v <= 9; v++) {
        const at = u.filter(i => !this.g[i] && this.c[i] & bit(v));
        if (at.length < 2 || at.length > 3) continue;
        for (const w of this.units) if (w !== u && at.every(i => w.includes(i)))
          for (const i of w) if (!at.includes(i) && this.drop(i, bit(v))) ch = true;
      }
      return ch;
    }
    groups(k) {
      let ch = false;
      for (const u of this.units) {
        const open = u.filter(i => !this.g[i]); if (open.length <= k) continue;
        const pick = (start, set, m) => {
          if (set.length === k) { if (cnt[m] === k) for (const i of open) if (!set.includes(i) && this.drop(i, m)) ch = true; return; }
          for (let x = start; x < open.length; x++) { const n = m | this.c[open[x]]; if (cnt[n] <= k) pick(x + 1, [...set, open[x]], n); }
        };
        pick(0, [], 0);
        const where = v => open.reduce((m, i, x) => this.c[i] & bit(v) ? m | (1 << x) : m, 0);
        const w = Array.from({ length: 10 }, (_, v) => v ? where(v) : 0);
        const pickV = (start, m, vs, n) => {
          if (n === k) { if (cnt[m] === k) open.forEach((i, x) => { if (m & (1 << x) && this.drop(i, ALL & ~vs)) ch = true; }); return; }
          for (let v = start; v <= 9; v++) if (w[v]) { const q = m | w[v]; if (cnt[q] <= k) pickV(v + 1, q, vs | bit(v), n + 1); }
        };
        pickV(1, 0, 0, 0);
      }
      return ch;
    }
    xwing() {
      let ch = false;
      for (let v = 1; v <= 9; v++) for (const flip of [false, true]) {
        const at = (a, b) => flip ? b * 9 + a : a * 9 + b;
        const m = Array.from({ length: 9 }, (_, a) => { let q = 0; for (let b = 0; b < 9; b++) { const i = at(a, b); if (!this.g[i] && this.c[i] & bit(v)) q |= 1 << b; } return q; });
        for (let a = 0; a < 9; a++) if (cnt[m[a]] === 2) for (let d = a + 1; d < 9; d++) if (m[d] === m[a])
          for (let x = 0; x < 9; x++) if (x !== a && x !== d) for (let b = 0; b < 9; b++) if (m[a] & (1 << b) && this.drop(at(x, b), bit(v))) ch = true;
      }
      return ch;
    }
    // 次に決まる1マスを探す（ヒントにも使う）。hard は候補を減らす手を挟んだか
    next(tier) {
      let hard = false;
      for (;;) {
        if (this.signs.length) this.bounds();
        const s = this.single(); if (s) return { ...s, hard };
        if (tier < 2) return null;
        hard = true;
        if (this.overlap() || this.groups(2)) continue;
        if (tier < 3) return null;
        if (this.groups(3) || this.xwing()) continue;
        return null;
      }
    }
    run(tier) { while (this.left) { const s = this.next(tier); if (!s) return false; this.put(s.i, s.v); } return true; }
  }
  const solvable = (kind, signs, given, tier) => new Solver(kind, signs, given).run(tier);

  // 難しさ：tier＝使う考え方の上限、clues＝はじめの数字を減らす下限、need＝この考え方では解けないこと
  const LEVELS = {
    easy:   { name: "やさしい",   tier: 1, clues: { plain: 40, diag: 38, sign: 24 } },
    normal: { name: "ふつう",     tier: 1, clues: { plain: 30, diag: 26, sign: 10 } },
    hard:   { name: "むずかしい", tier: 2, clues: { plain: 24, diag: 18, sign: 0 }, need: 1 },
    master: { name: "達人",       tier: 3, clues: { plain: 22, diag: 12, sign: 0 }, need: 2 },
  };
  function make(kind, level, seed, max = 200) {
    const L = LEVELS[level], r = rng(seed); let keep = null;
    for (let t = 0; t < max; t++) {
      const sol = fill(kind, r), signs = kind === "sign" ? signsOf(sol) : [], g = sol.slice();
      let n = 81;
      for (const i of shuffle([...Array(41).keys()], r)) { // 点対称に減らして、見た目を整える
        const pair = i === 40 ? [40] : [i, 80 - i];
        if (n - pair.length < L.clues[kind]) continue;
        const old = pair.map(p => g[p]); pair.forEach(p => g[p] = 0);
        if (solvable(kind, signs, g, L.tier)) n -= pair.length; else pair.forEach((p, x) => g[p] = old[x]);
      }
      keep = { kind, level, seed, given: g, sol, signs, tries: t + 1, ok: true };
      if (!L.need || !solvable(kind, signs, g, L.need)) return keep;
    }
    keep.ok = false; return keep;
  }
  return { make, Solver, LEVELS, shapeOf, solvable, rng };
})();

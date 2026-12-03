/* Dnevna križaljka: slaganje križaljke iz banke riječi (server/krizaljka-rijeci.js).
 *
 * Križaljka je "slobodna" (kao u novinskim zabavnim prilozima za djecu): riječi se križaju
 * vodoravno i okomito, a ostala polja su prazna. Ista dnevna oznaka (npr. '2026-12-03') uvijek daje
 * istu križaljku, a server je jednom složenu sprema, pa je za sve igrače ista cijeli dan.
 *
 * Polja se broje redom (lijevo→desno, gore→dolje): idx = r * w + c.
 * Rješenje (sol) je niz slova duljine w*h, '' za prazno polje. Igraču se šalje samo raspored polja i opisi.
 */
'use strict';
const SRC = require('./krizaljka-rijeci.js');

const LETTERS = 'ABCČĆDĐEFGHIJKLMNOPRSŠTUVZŽ';
const MAXW = 11, MAXH = 11;

function parseBank(src) {
  const out = [];
  for (const line of String(src).split('\n')) {
    const t = line.trim();
    if (!t) continue;
    const [w, ...clues] = t.split('|').map(s => s.trim());
    out.push({ w, a: [...w], clues: clues.filter(Boolean) });
  }
  return out;
}
const BANK = parseBank(SRC);

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, r) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

/** jedan pokušaj slaganja na W×H mreži; vraća { grid, words } */
function attempt(r, pool, W, H, target) {
  const grid = new Array(W * H).fill('');
  const dirs = new Array(W * H).fill(0); // bit 1 = vodoravno zauzeto, bit 2 = okomito
  const words = [];
  const used = new Set();
  const at = (y, x) => (y < 0 || x < 0 || y >= H || x >= W) ? '' : grid[y * W + x];

  // koliko se križa (-1 = ne stane); dir 1 = vodoravno, 2 = okomito
  function fit(a, y0, x0, dir) {
    const dy = dir === 2 ? 1 : 0, dx = dir === 1 ? 1 : 0, n = a.length;
    if (y0 < 0 || x0 < 0 || y0 + dy * (n - 1) >= H || x0 + dx * (n - 1) >= W) return -1;
    if (at(y0 - dy, x0 - dx) || at(y0 + dy * n, x0 + dx * n)) return -1;
    let x = 0;
    for (let k = 0; k < n; k++) {
      const y = y0 + dy * k, xx = x0 + dx * k, i = y * W + xx, ch = grid[i];
      if (ch) {
        if (ch !== a[k] || (dirs[i] & dir)) return -1;
        x++;
      } else if (at(y + dx, xx + dy) || at(y - dx, xx - dy)) return -1; // ne smije dirati susjedno slovo sa strane
    }
    return x === n ? -1 : x; // ne smije cijela riječ ležati na postojećim slovima
  }
  function place(e, y0, x0, dir) {
    const dy = dir === 2 ? 1 : 0, dx = dir === 1 ? 1 : 0;
    e.a.forEach((ch, k) => { const i = (y0 + dy * k) * W + x0 + dx * k; grid[i] = ch; dirs[i] |= dir; });
    words.push({ e, y: y0, x: x0, dir });
    used.add(e.w);
  }

  // prva riječ: duža, vodoravno, otprilike na sredini
  const first = pool.find(e => e.a.length >= 6 && e.a.length <= Math.min(W, 9));
  if (!first) return { grid, words };
  place(first, Math.floor(H / 2) - 1 + Math.floor(r() * 3), Math.floor(r() * (W - first.a.length + 1)), 1);

  while (words.length < target) {
    let best = null, bestS = -1;
    const start = Math.floor(r() * pool.length);
    let tried = 0;
    for (let q = 0; q < pool.length && tried < 220; q++) {
      const e = pool[(start + q) % pool.length];
      if (used.has(e.w)) continue;
      tried++;
      for (let k = 0; k < e.a.length; k++) {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] !== e.a[k]) continue;
          const y = Math.floor(i / W), x = i % W;
          for (const dir of [1, 2]) {
            if (dirs[i] & dir) continue;
            const y0 = dir === 2 ? y - k : y, x0 = dir === 1 ? x - k : x;
            const c = fit(e.a, y0, x0, dir);
            if (c < 1) continue;
            // više križanja i duže riječi su bolje; malo slučajnosti za raznolikost
            const s = c * 6 + e.a.length + r() * 4;
            if (s > bestS) { bestS = s; best = [e, y0, x0, dir]; }
          }
        }
      }
    }
    if (!best) break;
    place(...best);
  }
  return { grid, words };
}

/** ocjena složene križaljke: što više riječi i križanja, to bolje */
function rate(res) {
  const cells = res.grid.filter(Boolean).length;
  const letters = res.words.reduce((s, w) => s + w.e.a.length, 0);
  return res.words.length * 12 + (letters - cells) * 4 + cells * 0.5;
}

/**
 * Složi križaljku za zadani dan.
 * opts.avoid – skup riječi koje su bile u zadnjih nekoliko dana (izbjegavaju se dok ima drugih)
 * Vraća { d, w, h, sol: [...], across: [...], down: [...], words: [...] } (s rješenjem; za igrača vidi publicView).
 */
function generate(day, opts) {
  opts = opts || {};
  const avoid = opts.avoid || new Set();
  const target = opts.target || 24;
  const tries = opts.tries || 40;
  let pool = BANK.filter(e => !avoid.has(e.w));
  if (pool.length < 200) pool = BANK.slice();
  let best = null, bestR = -1;
  for (let t = 0; t < tries; t++) {
    const r = rng(hashStr(day + '#' + t));
    const res = attempt(r, shuffle(pool.slice(), r), MAXW, MAXH, target);
    const s = rate(res);
    if (s > bestR) { bestR = s; best = { res, r }; }
  }
  return finish(day, best.res, best.r);
}

function finish(day, res, r) {
  const { grid, words } = res;
  // obreži na najmanji pravokutnik
  let y0 = MAXH, y1 = -1, x0 = MAXW, x1 = -1;
  grid.forEach((ch, i) => { if (!ch) return; const y = Math.floor(i / MAXW), x = i % MAXW; y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); });
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const sol = new Array(w * h).fill('');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sol[y * w + x] = grid[(y + y0) * MAXW + x + x0];
  // brojevi polja: redom po početnim poljima
  const ws = words.map(o => ({ e: o.e, y: o.y - y0, x: o.x - x0, dir: o.dir }));
  const starts = [...new Set(ws.map(o => o.y * w + o.x))].sort((a, b) => a - b);
  const num = new Map(starts.map((i, k) => [i, k + 1]));
  const entry = o => ({ n: num.get(o.y * w + o.x), r: o.y, c: o.x, len: o.e.a.length, q: o.e.clues[Math.floor(r() * o.e.clues.length)] });
  const across = ws.filter(o => o.dir === 1).map(entry).sort((a, b) => a.n - b.n);
  const down = ws.filter(o => o.dir === 2).map(entry).sort((a, b) => a.n - b.n);
  return { d: day, w, h, sol, across, down, words: ws.map(o => o.e.w) };
}

/** ono što igrač smije vidjeti: raspored polja (1 = slovo, 0 = prazno) i opisi, bez rješenja */
function publicView(p) {
  return { d: p.d, w: p.w, h: p.h, cells: p.sol.map(ch => ch ? 1 : 0).join(''), across: p.across, down: p.down };
}

/** sve vodoravne i okomite nizove od 2+ slova (za test: moraju biti točno riječi s opisima) */
function runs(p) {
  const out = [];
  for (const dir of [1, 2]) {
    const A = dir === 1 ? p.h : p.w, B = dir === 1 ? p.w : p.h;
    for (let a = 0; a < A; a++) {
      let s = '', st = null;
      for (let b = 0; b <= B; b++) {
        const y = dir === 1 ? a : b, x = dir === 1 ? b : a;
        const ch = b < B ? p.sol[y * p.w + x] : '';
        if (ch) { if (!s) st = [y, x]; s += ch; }
        else { if (s.length >= 2) out.push({ dir, r: st[0], c: st[1], w: s }); s = ''; }
      }
    }
  }
  return out;
}

module.exports = { BANK, LETTERS, MAXW, MAXH, parseBank, generate, publicView, runs, hashStr };

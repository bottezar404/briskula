// Križaljka: banka riječi, slaganje (ispravna križaljka, ista za isti dan) i server
// (otvaranje, provjera, otkrivanje slova, rješavanje, bodovi, niz dana, ljestvica, dukati).
// Pokreni: node test/krizaljka.js
'use strict';
process.env.PORT = 0; process.env.BRK_DATA_FILE = ':memory:'; delete process.env.DATABASE_URL;
process.env.BRK_KRIZ_DAY = '2026-12-03';
const assert = require('assert');
const WebSocket = require('ws');
const K = require('../server/krizaljka.js');

{ // banka riječi: samo hrvatska slova, bez LJ/NJ/DŽ, bez ponavljanja, opis ne otkriva riječ
  const seen = new Set();
  for (const e of K.BANK) {
    assert(new RegExp('^[' + K.LETTERS + ']{3,10}$').test(e.w), 'slova: ' + e.w);
    assert(!/LJ|NJ|DŽ/.test(e.w), 'dvoslov: ' + e.w);
    assert(!seen.has(e.w), 'dvaput: ' + e.w); seen.add(e.w);
    assert(e.clues.length >= 1, 'opis: ' + e.w);
    for (const q of e.clues) {
      assert(q.length >= 4 && q.length <= 90, 'duljina opisa: ' + e.w);
      assert(!q.toUpperCase().includes(e.w), 'opis otkriva riječ: ' + e.w + ' – ' + q);
    }
  }
  assert(K.BANK.length >= 600, 'dovoljno riječi: ' + K.BANK.length);
  console.log('banka riječi ok (' + K.BANK.length + ')');
}
{ // slaganje: isti dan = ista križaljka; svi nizovi od 2+ slova su riječi s opisom; sve je povezano
  const a = K.generate('2026-12-03', { tries: 12 }), b = K.generate('2026-12-03', { tries: 12 });
  assert.deepStrictEqual(a, b, 'deterministično');
  const bank = new Map(K.BANK.map(e => [e.w, e]));
  let words = 0, cells = 0;
  for (const day of ['2026-12-03', '2026-12-04', '2027-01-01', '2027-02-28', '2027-07-15']) {
    const p = K.generate(day, { tries: 12 });
    assert(p.w <= K.MAXW && p.h <= K.MAXH && p.sol.length === p.w * p.h);
    const runs = K.runs(p);
    const ent = [...p.across.map(e => ({ ...e, dir: 1 })), ...p.down.map(e => ({ ...e, dir: 2 }))];
    assert.strictEqual(runs.length, ent.length, 'nema slučajnih nizova slova (' + day + ')');
    for (const r of runs) {
      const e = ent.find(x => x.dir === r.dir && x.r === r.r && x.c === r.c);
      assert(e && e.len === [...r.w].length, 'niz ima opis: ' + r.w);
      assert(bank.has(r.w) && bank.get(r.w).clues.includes(e.q), 'prava riječ i opis: ' + r.w);
    }
    assert.strictEqual(new Set(p.words).size, p.words.length, 'bez ponavljanja riječi');
    // brojevi: 1.. redom po poljima
    const nums = [...new Set(ent.map(e => e.n))].sort((x, y) => x - y);
    assert.deepStrictEqual(nums, nums.map((_, i) => i + 1));
    // povezanost: sva slova dostupna iz prvog preko susjeda
    const start = p.sol.findIndex(Boolean), seen = new Set([start]), st = [start];
    while (st.length) { const i = st.pop(), y = Math.floor(i / p.w), x = i % p.w; for (const [dy, dx] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const yy = y + dy, xx = x + dx, j = yy * p.w + xx; if (yy >= 0 && xx >= 0 && yy < p.h && xx < p.w && p.sol[j] && !seen.has(j)) { seen.add(j); st.push(j); } } }
    assert.strictEqual(seen.size, p.sol.filter(Boolean).length, 'povezano');
    // igrač ne dobiva rješenje
    const v = K.publicView(p);
    assert(!('sol' in v) && !('words' in v) && v.cells.length === p.w * p.h);
    assert(!JSON.stringify(v).includes(p.words[0] + '"'), 'nema riječi u javnom prikazu');
    words += p.words.length; cells += p.sol.filter(Boolean).length;
  }
  assert(words / 5 >= 13, 'dovoljno riječi po križaljci: ' + words / 5);
  // izbjegavanje riječi iz prijašnjih dana
  const p1 = K.generate('2026-12-05', { tries: 8 }), p2 = K.generate('2026-12-06', { tries: 8, avoid: new Set(p1.words) });
  assert(!p2.words.some(w => p1.words.includes(w)), 'nove riječi');
  console.log('slaganje ok (prosječno', (words / 5).toFixed(1), 'riječi,', (cells / 5).toFixed(0), 'polja)');
}

// ---------- server ----------
const server = require('../server/index.js');
const Shop = require('../public/shop.js');
function client(port, name) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const c = { ws, msgs: [], waiters: [] };
  ws.on('message', d => { const m = JSON.parse(d); c.msgs.push(m); c.waiters = c.waiters.filter(w => !w(m)); });
  c.send = m => ws.send(JSON.stringify(m));
  c.pos = 0;
  c.until = (f, what) => new Promise((res, rej) => {
    for (let i = c.pos; i < c.msgs.length; i++) if (f(c.msgs[i])) { c.pos = i + 1; return res(c.msgs[i]); }
    const t = setTimeout(() => rej(new Error('timeout: ' + (what || f))), 8000);
    c.waiters.push(m => f(m) ? (clearTimeout(t), c.pos = c.msgs.length, res(m), true) : false);
  });
  c.open = new Promise(r => ws.on('open', () => { c.send({ type: 'hello', name, av: 'e3' }); r(); }));
  return c;
}
const uniq = 'z' + Date.now().toString(36).slice(-6);
(async () => {
  await new Promise(r => server.listening ? r() : server.on('listening', r));
  await server.accounts.ready;
  const ACC = server.accounts, port = server.address().port;
  const a = client(port, 'Ana'), b = client(port, 'Bruno'), guest = client(port, 'Gost');
  await a.open; await b.open; await guest.open;
  a.send({ type: 'register', agree: true, uname: 'ana_' + uniq, pass: 'tajna123' });
  b.send({ type: 'register', agree: true, uname: 'bruno_' + uniq, pass: 'tajna123' });
  const acA = await a.until(m => m.type === 'account' && m.user, 'račun A');
  await b.until(m => m.type === 'account' && m.user, 'račun B');
  assert.deepStrictEqual(acA.user.kriz, { n: 0, pts: 0, streak: 0, bs: 0, best: 0, today: null });
  const ua = ACC.byUname('ana_' + uniq), ub = ACC.byUname('bruno_' + uniq);

  // gost ne može otvoriti križaljku
  guest.send({ type: 'krizOpen' });
  await guest.until(m => m.type === 'needLogin', 'gost');

  // jučer: Ana riješi jučerašnju (za niz dana)
  process.env.BRK_KRIZ_DAY = '2026-12-02';
  a.send({ type: 'krizOpen' });
  const y = await a.until(m => m.type === 'kriz', 'jučerašnja');
  const ySol = ACC.krizPuzzle('2026-12-02').sol;
  a.send({ type: 'krizSolve', g: ySol });
  const yd = await a.until(m => m.type === 'krizDone', 'jučer riješeno');
  assert.strictEqual(yd.streak, 1);
  assert.strictEqual(y.p.d, '2026-12-02');

  // danas
  process.env.BRK_KRIZ_DAY = '2026-12-03';
  a.send({ type: 'krizOpen' });
  const o = await a.until(m => m.type === 'kriz', 'otvorena');
  const P = ACC.krizPuzzle('2026-12-03'), sol = P.sol;
  assert.strictEqual(o.p.d, '2026-12-03');
  assert(!o.sol && !o.done && o.pen === 0 && o.el >= 0 && o.el < 2000);
  assert(!JSON.stringify(o).includes(P.words.find(w => w.length >= 5)), 'rješenje se ne šalje');
  assert.strictEqual(o.p.cells, sol.map(x => x ? 1 : 0).join(''));
  // nema ponovljenih riječi s jučerašnjom
  assert(!P.words.some(w => ACC.krizPuzzle('2026-12-02').words.includes(w)), 'nove riječi');
  // ponovno otvaranje: vrijeme se ne resetira
  ua.kriz.day.at -= 120000; // "prije dvije minute"
  a.send({ type: 'krizOpen' });
  const o2 = await a.until(m => m.type === 'kriz', 'ponovno');
  assert(o2.el >= 120000, 'vrijeme teče od prvog otvaranja');

  // provjera: dva kriva slova
  const idx = sol.map((ch, i) => ch ? i : -1).filter(i => i >= 0);
  const g = sol.map(() => '');
  g[idx[0]] = sol[idx[0]]; g[idx[1]] = sol[idx[1]] === 'A' ? 'B' : 'A'; g[idx[2]] = sol[idx[2]] === 'A' ? 'B' : 'A';
  a.send({ type: 'krizCheck', g });
  const ch = await a.until(m => m.type === 'krizChk', 'provjera');
  assert.deepStrictEqual(ch.bad, [idx[1], idx[2]]);
  assert.strictEqual(ch.pen, ACC.KRIZ.chk);
  // otkrij slovo
  a.send({ type: 'krizHint', i: idx[3] });
  const h = await a.until(m => m.type === 'krizHint', 'slovo');
  assert.deepStrictEqual([h.i, h.ch, h.pen], [idx[3], sol[idx[3]], ACC.KRIZ.chk + ACC.KRIZ.hint]);
  a.send({ type: 'krizHint', i: -5 }); a.send({ type: 'krizHint', i: sol.indexOf('') });
  // otkriveno slovo se vidi i nakon ponovnog otvaranja
  a.send({ type: 'krizOpen' });
  const o3 = await a.until(m => m.type === 'kriz', 'nakon slova');
  assert.deepStrictEqual(o3.rev, { [idx[3]]: sol[idx[3]] });
  assert.strictEqual(o3.pen, ACC.KRIZ.chk + ACC.KRIZ.hint, 'krivi indeksi ne kažnjavaju');
  // krivo rješenje: bez kazne, samo poruka
  const almost = sol.slice(); almost[idx[5]] = almost[idx[5]] === 'A' ? 'E' : 'A';
  a.send({ type: 'krizSolve', g: almost });
  const wr = await a.until(m => m.type === 'krizWrong', 'krivo');
  assert.strictEqual(wr.wrong, undefined, 'broj krivih slova se ne javlja');
  assert.strictEqual(ua.kriz.day.pen, ACC.KRIZ.chk + ACC.KRIZ.hint);
  // točno (mala slova i smeće se očiste)
  const duk0 = ua.duk;
  a.send({ type: 'krizSolve', g: sol.map(x => x.toLowerCase()) });
  const d = await a.until(m => m.type === 'krizDone', 'riješeno');
  assert(d.ok && d.ms >= 120000 && d.pen === 50 && d.tot === Math.round(d.ms / 1000) + 50);
  assert.strictEqual(d.pts, Math.max(100, 1000 - Math.floor(d.tot / 3)));
  assert.strictEqual(d.streak, 2, 'drugi dan zaredom');
  assert.deepStrictEqual(d.sol, sol);
  assert.strictEqual(ua.duk - duk0, Shop.EARN.kriz, 'dukati');
  const ac = await a.until(m => m.type === 'account' && m.user && m.user.kriz.n === 2, 'račun');
  assert.deepStrictEqual(ac.user.kriz.today, { started: true, done: true, ms: d.ms, pen: 50, pts: d.pts });
  assert.strictEqual(ac.user.kriz.streak, 2);
  assert.strictEqual(ac.user.kriz.pts, yd.pts + d.pts);
  // drugi put se ne može riješiti ni dobiti dukate
  a.send({ type: 'krizSolve', g: sol });
  a.send({ type: 'krizHint', i: idx[0] });
  await new Promise(r => setTimeout(r, 120));
  assert(!a.msgs.slice(a.pos).some(m => m.type === 'krizDone' || m.type === 'krizHint'));
  assert.strictEqual(ua.kriz.n, 2);
  // otvaranje riješene: dobije rješenje
  a.send({ type: 'krizOpen' });
  const o4 = await a.until(m => m.type === 'kriz', 'riješena');
  assert(o4.done && o4.done.pts === d.pts); assert.deepStrictEqual(o4.sol, sol);

  // Bruno riješi brže → prvi na dnevnoj ljestvici
  b.send({ type: 'krizOpen' });
  await b.until(m => m.type === 'kriz', 'B otvorio');
  ub.kriz.day.at -= 60000;
  b.send({ type: 'krizSolve', g: sol });
  const db = await b.until(m => m.type === 'krizDone', 'B riješio');
  assert.strictEqual(db.streak, 1);
  b.send({ type: 'krizTop', cat: 'day' });
  const td = await b.until(m => m.type === 'krizTop', 'ljestvica');
  assert.strictEqual(td.cat, 'day');
  const ri = td.top.findIndex(x => x.me), ai = td.top.findIndex(x => x.tot === d.tot && x.pts === d.pts);
  assert(ri >= 0 && ai > ri, 'brži je ispred');
  assert(td.top[ri].tot < td.top[ai].tot);
  a.send({ type: 'krizTop', cat: 'all' });
  const ta = await a.until(m => m.type === 'krizTop', 'ukupna');
  assert.strictEqual(ta.cat, 'all');
  const me = ta.top.find(x => x.me);
  assert(me && me.pts === yd.pts + d.pts && me.n === 2);

  // sutra: niz se nastavlja samo ako riješiš; preksutra bez rješavanja niz pada na 0
  process.env.BRK_KRIZ_DAY = '2026-12-05';
  assert.strictEqual(ACC.krizOf(ua).streak, 0, 'niz prekinut');
  assert.strictEqual(ACC.krizOf(ua).bs, 2, 'najduži niz ostaje');
  assert.strictEqual(ACC.krizOf(ua).today, null);
  console.log('server: otvaranje, provjera, slova, rješenje, bodovi, niz i ljestvica ok');
  for (const c of [a, b, guest]) c.ws.close();
  server.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
